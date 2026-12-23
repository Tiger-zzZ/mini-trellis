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
const recallOptions = {
  ...filter,
  query: "memory leak",
  source: "history" as const,
};
const damaged = Buffer.from("private-broken-history");

function write(
  directory: string,
  suffix = ".zst",
  bytes = fixture,
  id = sessionId,
): string {
  const name = `rollout-2026-12-01T10-00-00-${id}.jsonl`;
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
      const recall = recallMem(recallOptions);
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

  it.each(["sessions", "archived_sessions"])(
    "selects the project copy in %s before deduplicating IDs",
    (directory) => {
      const foreign = Buffer.from(
        plainFixture
          .toString()
          .replace(cwd, cwd + "-other")
          .replace(message, "foreign-only"),
      );
      const active = write("sessions", "", foreign);
      const local = write(directory);
      expect(listMemSessions({ filter })).toMatchObject([{ filePath: local }]);
      expect(listMemSessions({ filter: { platform: "codex" } })).toMatchObject([
        { filePath: active },
      ]);
      const context = readMemContext({ sessionId, filter });
      expect(context.turns[0]?.text).toBe(message);
      const extracted = extractMemDialogue({ sessionId, filter: { cwd } });
      expect(extracted.session.filePath).toBe(local);
      expect(JSON.stringify(extracted)).not.toContain("foreign-only");
      const [hit] = recallMem(recallOptions).hits;
      expect(readMemRefs({ cwd, refs: [hit.ref] }).reads[0]?.text).toContain(
        message,
      );
    },
  );

  it.each([
    ["empty", Buffer.alloc(0)],
    [
      "missing metadata",
      Buffer.from('{"type":"response_item","payload":{}}\n'),
    ],
  ] as const)(
    "uses the compressed sibling when plain history is %s",
    (_, bytes) => {
      write("sessions", "", bytes);
      const file = write("sessions");
      expect(listMemSessions({ filter })).toMatchObject([
        { id: sessionId, filePath: file },
      ]);
      const context = readMemContext({ sessionId, filter });
      expect(context.turns[0]?.text).toBe(message);
      expect(context.warnings.map((w) => w.code)).toEqual([
        "session-history-unreadable",
      ]);
    },
  );

  it("keeps a broken active file from masking the archive in an ID lookup", () => {
    write("sessions", "", Buffer.alloc(0));
    write("archived_sessions");
    expect(readMemContext({ sessionId, filter }).turns[0]?.text).toBe(message);
  });

  it("keeps ID-only history globally without hiding a project-scoped copy", () => {
    const header = { type: "session_meta", payload: { id: sessionId } };
    const plain = write("sessions", "", Buffer.from(JSON.stringify(header)));
    const global = { filter: { platform: "codex" as const } };
    expect(listMemSessions(global)).toMatchObject([
      { id: sessionId, filePath: plain },
    ]);
    expect(listMemSessions({ filter })).toEqual([]);
    const file = write("sessions");
    expect(listMemSessions(global)).toMatchObject([
      { id: sessionId, filePath: file },
    ]);
    expect(readMemContext({ sessionId, filter }).turns[0]?.text).toBe(message);
  });

  it("does not decode a broken sibling when the plain header is readable", () => {
    write("sessions", "", plainFixture);
    write("sessions", ".zst", damaged);
    expect(readMemContext({ sessionId, filter }).warnings).toEqual([]);
  });

  it("reports corrupt compressed history while retaining readable sessions", () => {
    write("sessions/2026/12/01", ".zst", damaged);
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

  it("reports a wholly unreadable session once and keeps other recall hits", () => {
    write("sessions", ".zst", damaged, "broken-session");
    write("archived_sessions", "", plainFixture);
    const result = recallMem(recallOptions);
    expect(result.hits.map((hit) => hit.sessionId)).toEqual([sessionId]);
    expect(result.incomplete).toBe(true);
    expect(result.warnings).toMatchObject([
      {
        code: "session-history-unreadable",
        message: expect.stringMatching(
          /^cannot read session broken-session \(/,
        ),
      },
    ]);
    expect(JSON.stringify(result.warnings)).not.toContain(
      "private-broken-history",
    );
    expect(() =>
      readMemContext({ sessionId: "broken-session", filter }),
    ).toThrow(expect.objectContaining({ warnings: result.warnings }));
  });

  it("keeps decoded hits with a history gap if a later frame is damaged", () => {
    write("sessions", ".zst", Buffer.concat([fixture, damaged]));
    const result = recallMem(recallOptions);
    expect(result.hits[0]?.sessionId).toBe(sessionId);
    expect(result.incomplete).toBe(false);
    expect(result.warnings).toMatchObject([{ kind: "history-gap" }]);
    expect(JSON.stringify(result.warnings)).not.toContain(
      "private-broken-history",
    );
    const reply = recallMem({ ...recallOptions, query: "runbook" });
    const refs = [result.hits[0].ref, reply.hits[0].ref];
    const read = readMemRefs({ cwd, refs });
    expect(read.reads).toHaveLength(2);
    expect(read.warnings).toEqual(result.warnings);
  });

  it("distinguishes an unreadable ref target from an unrelated missing one", () => {
    const file = write("sessions");
    const [hit] = recallMem(recallOptions).hits;
    fs.writeFileSync(file, damaged);
    const read = () => readMemRefs({ cwd, refs: [hit.ref] });
    expect(read().warnings.map((w) => w.code)).toEqual([
      "session-history-unreadable",
    ]);
    fs.unlinkSync(file);
    write("archived_sessions", ".zst", damaged, "another-session");
    expect(read().warnings.map((w) => w.code)).toEqual([
      "session-history-unreadable",
      "ref-missing",
    ]);
  });
});
