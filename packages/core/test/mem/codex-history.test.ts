import * as fs from "node:fs";
import * as path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { fakeHome } = vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require("node:fs") as typeof import("node:fs");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const os = require("node:os") as typeof import("node:os");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const path = require("node:path") as typeof import("node:path");
  return { fakeHome: fs.mkdtempSync(path.join(os.tmpdir(), "codex-history-")) };
});

vi.mock("node:os", async () => {
  const actual = await vi.importActual<typeof import("node:os")>("node:os");
  return { ...actual, homedir: () => fakeHome };
});

const {
  listMemSessions,
  searchMemSessions,
  readMemContext,
  extractMemDialogue,
  recallMem,
  readMemRefs,
} = await import("../../src/mem/index.js");

const fixture = fs.readFileSync(
  new URL("./fixtures/codex-history.jsonl.zst", import.meta.url),
);
const plainFixture = fs.readFileSync(
  new URL("./fixtures/codex-history.jsonl", import.meta.url),
);
const sessionId = "compressed-codex-session";
const cwd = "/tmp/codex-compressed-project";
const filter = { platform: "codex" as const, cwd };
const message = "The memory leak is resolved. 防止以后重复排查 🙂";
const name = `rollout-2026-12-01T10-00-00-${sessionId}.jsonl`;

function write(directory: string, suffix = ".zst", bytes = fixture): string {
  const file = path.join(fakeHome, ".codex", directory, name + suffix);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
  return file;
}

beforeEach(() =>
  fs.rmSync(path.join(fakeHome, ".codex"), { recursive: true, force: true }),
);
afterAll(() => fs.rmSync(fakeHome, { recursive: true, force: true }));

describe("Codex compressed and archived history", () => {
  it.each(["sessions/2026/12/01", "archived_sessions"])(
    "finds and expands compressed history in %s through the public API",
    (directory) => {
      const file = write(directory);
      expect(listMemSessions({ filter })).toMatchObject([
        { id: sessionId, cwd, filePath: file, created: "2026-12-01T10:00:00Z" },
      ]);
      expect(
        listMemSessions({ filter: { ...filter, cwd: "/another-project" } }),
      ).toEqual([]);
      const search = searchMemSessions({ keyword: "防止以后重复排查", filter });
      expect(search.matches.map((hit) => hit.session.id)).toEqual([sessionId]);
      expect(search.warnings).toEqual([]);
      const context = readMemContext({ sessionId, filter, grep: "resolved" });
      expect(context.turns[0]?.text).toBe(message);
      const extracted = extractMemDialogue({ sessionId, filter });
      expect(extracted.groups[0]?.turns).toEqual([
        { role: "user", text: message },
        {
          role: "assistant",
          text: "Confirmed. Keep the final resolution in the runbook.",
        },
      ]);
      const recall = recallMem({
        cwd,
        query: "memory leak",
        source: "history",
        platform: "codex",
      });
      expect(recall.hits[0]?.sessionId).toBe(sessionId);
      const read = readMemRefs({
        cwd,
        refs: recall.hits.map((hit) => hit.ref),
        maxChars: 6000,
      });
      expect(read.reads[0]?.text).toContain(message);
      expect(read.warnings).toEqual([]);
      expect(fs.readFileSync(file)).toEqual(fixture);
      expect(fs.readdirSync(path.dirname(file))).toEqual([path.basename(file)]);
    },
  );

  it("prefers the plain sibling and returns one session across both stores", () => {
    write("sessions/2026/12/01");
    const plain = write("sessions/2026/12/01", "", plainFixture);
    write("archived_sessions");
    expect(listMemSessions({ filter })).toMatchObject([
      { id: sessionId, filePath: plain },
    ]);
    fs.unlinkSync(plain);
    expect(listMemSessions({ filter })).toHaveLength(1);
    expect(
      searchMemSessions({ keyword: "resolved", filter }).matches,
    ).toHaveLength(1);
  });

  it("includes plain archived sessions when the active store is absent", () => {
    const plain = write("archived_sessions", "", plainFixture);
    expect(listMemSessions({ filter })).toMatchObject([
      { id: sessionId, filePath: plain },
    ]);
  });

  it("reports corrupt compressed history while retaining readable sessions", () => {
    write("sessions/2026/12/01", ".zst", Buffer.from("private-broken-history"));
    write("archived_sessions", "", plainFixture);
    const warnings: { code: string; message: string }[] = [];
    expect(
      listMemSessions({
        filter,
        onWarning: (warning) => warnings.push(warning),
      }),
    ).toHaveLength(1);
    expect(warnings.map((warning) => warning.code)).toContain(
      "session-history-unreadable",
    );
    expect(JSON.stringify(warnings)).not.toContain("private-broken-history");
  });
});
