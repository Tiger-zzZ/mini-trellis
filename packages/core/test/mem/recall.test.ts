/**
 * Document discovery and unified recall.
 *
 * Fixtures are synthetic files in a temp git repo. No real session store is
 * touched: dialogue coverage lives in the adapter suites.
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { discoverDocs } from "../../src/mem/docs.js";
import { excerptAround, queryTerms } from "../../src/mem/lexical.js";
import {
  parseDocLineage,
  resolveSupersededBy,
} from "../../src/mem/lineage.js";
import { MEM_PLATFORMS } from "../../src/mem/platforms.js";
import { readMemRefs, recallMem } from "../../src/mem/recall.js";

let root: string;

function write(rel: string, body: string): void {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, body);
}

beforeEach(() => {
  for (const adapter of Object.values(MEM_PLATFORMS))
    vi.spyOn(adapter, "list").mockReturnValue([]);
  root = fs.mkdtempSync(path.join(os.tmpdir(), "trellis-recall-"));
  execFileSync("git", ["init", "-q"], { cwd: root });
});

afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

const RETRY_RULE =
  "OrbitCallback transient failures allow at most 4 total attempts. Permanent failures allow 1 attempt.";

function claudeSessions(
  sessions: {
    id: string;
    created?: string;
    turns: { role: "user" | "assistant"; text: string }[];
  }[],
): void {
  const adapter = MEM_PLATFORMS.claude;
  vi.mocked(adapter.list).mockReturnValue(
    sessions.map((session) => ({
      id: session.id,
      platform: "claude" as const,
      cwd: root,
      filePath: session.id,
      ...(session.created ? { created: session.created } : {}),
    })),
  );
  vi.spyOn(adapter, "extract").mockImplementation((session) => {
    return sessions.find((item) => item.id === session.id)?.turns ?? [];
  });
}

describe("JSONL recall integrity", () => {
  it("discovers each history store once per read batch and refreshes it on the next call", () => {
    claudeSessions(
      ["first", "second"].map((id) => ({
        id,
        turns: [{ role: "user" as const, text: "parcel dispatch " + id }],
      })),
    );
    const refs = recallMem({
      cwd: root,
      query: "parcel",
      source: "history",
    }).hits.map((h) => h.ref);
    expect(refs).toHaveLength(2);
    const list = vi.mocked(MEM_PLATFORMS.claude.list).mockClear();
    expect(readMemRefs({ cwd: root, refs }).reads).toHaveLength(2);
    expect(list).toHaveBeenCalledTimes(1);
    list.mockReturnValue([]);
    expect(readMemRefs({ cwd: root, refs }).reads).toHaveLength(0);
    expect(list).toHaveBeenCalledTimes(2);
  });

  it("scans only selected sources and keeps history gaps distinct from scan and output limits", () => {
    write("docs/notes.md", "# Dispatch\nParcel totals include returns.");
    const entry = { type: "message", role: "user", content: [{ type: "input_text", text: "Parcel totals were confirmed." }] };
    const events = [
      { type: "compacted", payload: { replacement_history: [entry] } },
      { type: "response_item", payload: { type: "agent_message", content: [
        { type: "input_text", text: "Message Type: FINAL_ANSWER\nTask name: /root/child\nSender: /root/child\nPayload:\n" },
        { type: "encrypted_content", encrypted_content: "opaque" },
      ] } },
    ];
    write("rollout.jsonl", events.map(e => JSON.stringify(e)).join("\n"));
    const list = vi.mocked(MEM_PLATFORMS.codex.list).mockReturnValue([{
      platform: "codex", id: "fixture", cwd: root, filePath: path.join(root, "rollout.jsonl"),
    }]);
    const docs = recallMem({ cwd: root, query: "parcel totals" });
    expect(docs).toMatchObject({ source: "docs", incomplete: false, warnings: [] });
    expect(docs.hits.map(h => h.sourceKind)).toEqual(["doc"]);
    expect(list).not.toHaveBeenCalled();

    const cancelled = (rel: string) => rel === "docs";
    const history = recallMem({ cwd: root, query: "parcel totals", source: "history", cancelled });
    expect(history).toMatchObject({ incomplete: false, truncated: false });
    expect(history.warnings.map(w => [w.code, w.kind])).toEqual([
      ["codex-compaction-assistant-dropped", "history-gap"],
      ["codex-inter-agent-encrypted", "history-gap"],
    ]);
    const read = readMemRefs({ cwd: root, refs: [history.hits[0].ref] });
    expect(read.reads[0]?.text).toContain("Parcel totals were confirmed.");
    expect(read.warnings).toEqual(history.warnings);
    write("docs/z.md", "Other");
    const all = recallMem({ cwd: root, query: "parcel totals", source: "all", limit: 1, cancelled: rel => rel === "docs/z.md" });
    expect(all).toMatchObject({ incomplete: true, truncated: true, totalHits: 2 });
    expect(all.warnings.map(w => w.code)).toContain("doc-search-incomplete");
    expect(all.warnings).toEqual(expect.arrayContaining(history.warnings));
  });

  it("reports missing history content in recall and read", () => {
    const filePath = path.join(root, "claude.jsonl");
    fs.writeFileSync(filePath, JSON.stringify({ type: "user", message: {
      role: "user", content: "Confirmed: callback retries allow 2 attempts.",
    } }) + '\n{"type":"user","message":{"content":"Correction: 4 attempts');
    vi.mocked(MEM_PLATFORMS.claude.list).mockReturnValue([
      { id: "selected", platform: "claude", cwd: root, filePath },
    ]);
    const result = recallMem({ source: "history", cwd: root, query: "callback retries" });
    expect(result.hits).toHaveLength(1);
    expect(result.incomplete).toBe(false);
    expect(result.warnings[0]?.kind).toBe("history-gap");
    expect(result.warnings.map((w) => w.code)).toContain("session-history-incomplete");
    const expanded = readMemRefs({ cwd: root, refs: [result.hits[0].ref] });
    expect(expanded.warnings.map((w) => w.code)).toContain("session-history-incomplete");
  });
});

describe("SQLite recall lifecycle", () => {
  function openCodeSessions(): void {
    vi.mocked(MEM_PLATFORMS.opencode.list).mockReturnValue(
      ["one", "two", "three"].map((id, index) => ({
        id,
        platform: "opencode" as const,
        cwd: root,
        filePath: "shared-opencode.db",
        updated: `2026-11-06T00:00:0${index * 2}Z`,
      })),
    );
  }

  it("scans a shared database once across interleaved sessions and refreshes on the next recall", () => {
    openCodeSessions();
    claudeSessions([
      {
        id: "other-host",
        created: "2026-11-06T00:00:03Z",
        turns: [{ role: "assistant", text: "注释规范：说明业务约束。" }],
      },
    ]);
    const adapter = MEM_PLATFORMS.opencode;
    const prepare = vi.spyOn(adapter, "prepare").mockReturnValue(undefined);
    const release = vi.spyOn(adapter, "release").mockReturnValue(undefined);
    const extract = vi
      .spyOn(adapter, "extract")
      .mockImplementation((session) => [
        {
          role: "assistant",
          text: `注释规范：记录 ${session.id} 的业务约束。`,
        },
      ]);

    const first = recallMem({ source: "history", cwd: root, query: "注释 规范", limit: 10 });
    expect(first.hits.map((hit) => hit.sessionId).sort()).toEqual([
      "one",
      "other-host",
      "three",
      "two",
    ]);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledTimes(1);
    expect(extract).toHaveBeenCalledTimes(3);

    extract.mockReturnValue([
      { role: "assistant", text: "注释规范：更新后的约束。" },
    ]);
    const second = recallMem({ source: "history", cwd: root, query: "注释 规范", limit: 10 });
    expect(
      second.hits.some((hit) => hit.excerpt.includes("更新后的约束")),
    ).toBe(true);
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(release).toHaveBeenCalledTimes(2);
  });

  it("releases the prepared database when reading a later session fails", () => {
    openCodeSessions();
    const adapter = MEM_PLATFORMS.opencode;
    const prepare = vi.spyOn(adapter, "prepare").mockReturnValue(undefined);
    const release = vi.spyOn(adapter, "release").mockReturnValue(undefined);
    vi.spyOn(adapter, "extract")
      .mockReturnValueOnce([{ role: "assistant", text: "注释规范。" }])
      .mockImplementationOnce(() => {
        throw new Error("synthetic read failure");
      });
    expect(() => recallMem({ source: "history", cwd: root, query: "注释 规范" })).toThrow(
      "synthetic read failure",
    );
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledTimes(1);
  });
});

describe("0.3.2 recall", () => {
  it("keeps the answer document when repeated user questions match every query term", () => {
    write(
      ".trellis/spec/retry-budget.md",
      `# Retry budget\n\n${RETRY_RULE}\n`,
    );
    claudeSessions([
      { id: "ask-1", turns: [{ role: "user", text: "OrbitCallback retry policy" }] },
      { id: "ask-2", turns: [{ role: "user", text: "What is the OrbitCallback retry policy?" }] },
      { id: "ask-3", turns: [{ role: "user", text: "Please explain our OrbitCallback retry policy" }] },
    ]);
    const result = recallMem({ source: "all", cwd: root, query: "OrbitCallback retry policy" });
    const docAt = result.hits.findIndex(
      (hit) => hit.path === ".trellis/spec/retry-budget.md",
    );
    expect(docAt).toBeGreaterThanOrEqual(0);
    expect(docAt).toBeLessThan(3);
    expect(result.hits[docAt]?.excerpt).toContain("at most 4 total attempts");
    const read = readMemRefs({
      cwd: root,
      refs: [result.hits[docAt]?.ref ?? ""],
    });
    expect(read.reads[0]?.text).toContain("at most 4 total attempts");
    expect(read.reads[0]?.text).toContain("Permanent failures allow 1 attempt");
    expect(result.hits.some((hit) => hit.sourceKind === "doc")).toBe(true);
    expect(result.hits.every((hit) => hit.section === "user")).toBe(false);
  });

  it("keeps the answer document when user questions add instructions but no answer", () => {
    write(".trellis/spec/retry-budget.md", `# Retry budget\n\n${RETRY_RULE}\n`);
    claudeSessions([
      {
        id: "current",
        turns: [{
          role: "user",
          text: "What is the OrbitCallback retry policy? Include the numeric limits, any excluded case, and the note path.",
        }],
      },
      {
        id: "again",
        turns: [{
          role: "user",
          text: "Please look up the OrbitCallback retry policy and quote the limits.",
        }],
      },
      {
        id: "third",
        turns: [{
          role: "user",
          text: "I need the OrbitCallback retry policy from the notes.",
        }],
      },
    ]);
    const result = recallMem({ source: "all", cwd: root, query: "OrbitCallback retry policy" });
    const docAt = result.hits.findIndex(
      (hit) => hit.path === ".trellis/spec/retry-budget.md",
    );
    expect(docAt).toBeGreaterThanOrEqual(0);
    expect(docAt).toBeLessThan(3);
    expect(result.hits[docAt]?.excerpt).toContain("at most 4 total attempts");
    expect(result.hits.filter((hit) => hit.section === "user").every(
      (hit) => hit.strength === "weak",
    )).toBe(true);
  });

  it("does not present a user question that only restates the query as a strong answer", () => {
    claudeSessions([
      {
        id: "ask-only",
        turns: [{ role: "user", text: "What is the OrbitCallback retry policy?" }],
      },
    ]);
    const result = recallMem({ source: "all", cwd: root, query: "OrbitCallback retry policy" });
    expect(result.hits.some((hit) => hit.strength === "strong")).toBe(false);
    expect(result.hits[0]?.section).toBe("user");
    expect(result.hits[0]?.excerpt.toLowerCase()).toContain("orbitcallback retry policy");
    expect(result.hits[0]?.excerpt).not.toContain("at most 4");
  });

  it("keeps an assistant answer next to a question that only restates the query", () => {
    claudeSessions([
      { id: "ask-1", turns: [{ role: "user", text: "OrbitCallback retry policy" }] },
      {
        id: "ask-2",
        turns: [{ role: "user", text: "What is the OrbitCallback retry policy?" }],
      },
      {
        id: "ask-3",
        turns: [{ role: "user", text: "Please explain our OrbitCallback retry policy" }],
      },
      {
        id: "answered",
        turns: [
          { role: "user", text: "OrbitCallback retry policy" },
          { role: "assistant", text: RETRY_RULE },
        ],
      },
    ]);
    const result = recallMem({ source: "all", cwd: root, query: "OrbitCallback retry policy" });
    const answer = result.hits.find(
      (hit) => hit.section === "assistant" && hit.excerpt.includes("at most 4"),
    );
    expect(answer?.excerpt).toContain("Permanent failures allow 1 attempt");
    const read = readMemRefs({ cwd: root, refs: [answer?.ref ?? ""] });
    expect(read.reads[0]?.text).toContain("assistant:");
    expect(read.reads[0]?.text).toContain("at most 4 total attempts");
    expect(read.reads[0]?.text).toContain("user:");
  });

  it("keeps a user correction of the retry count", () => {
    claudeSessions([
      {
        id: "confirm",
        turns: [
          {
            role: "assistant",
            text: "OrbitCallback retry policy allows 3 total attempts.",
          },
          {
            role: "user",
            text: "No. OrbitCallback retry policy allows 4 total attempts, not 3.",
          },
        ],
      },
    ]);
    const result = recallMem({
      source: "all",
      cwd: root,
      query: "OrbitCallback retry policy",
      limit: 5,
    });
    const user = result.hits.find((hit) => hit.section === "user");
    expect(user?.strength).toBe("strong");
    expect(user?.excerpt).toContain("4 total attempts");
    expect(user?.excerpt).toContain("not 3");
    const read = readMemRefs({ cwd: root, refs: [user?.ref ?? ""] });
    expect(read.reads[0]?.text).toContain("user:");
    expect(read.reads[0]?.text).toContain("4 total attempts");
    expect(read.reads[0]?.text).toContain("not 3");
  });

  it.each([
    [
      "retry policy",
      "The retry policy is a fixed interval.",
      "Confirmed: the retry policy now uses exponential backoff.",
      "exponential backoff",
    ],
    [
      "重试规则",
      "重试规则是固定间隔。",
      "确认：重试规则改用指数退避。",
      "指数退避",
    ],
  ])(
    "keeps a confirmation that states a new rule without a number: %s",
    (query, oldRule, confirmation, marker) => {
      claudeSessions([
        {
          id: "old-rule",
          turns: [
            { role: "assistant", text: oldRule },
            { role: "user", text: confirmation },
          ],
        },
      ]);
      const result = recallMem({ source: "all", cwd: root, query, limit: 5 });
      const user = result.hits.find((hit) => hit.section === "user");
      expect(user?.strength).toBe("strong");
      expect(user?.excerpt).toContain(marker);
      expect(result.hits.some((hit) => hit.excerpt.includes(oldRule.slice(0, 8)))).toBe(
        true,
      );
    },
  );

  it.each(["user", "assistant"] as const)(
    "keeps a %s answer in the default hits when three archived bodies match",
    (role) => {
      for (const name of ["alpha", "beta", "gamma"]) {
        write(
          `.trellis/research/08-15-${name}/legacy/decision.md`,
          `# Earlier decision\n\nThe retry policy allows at most 9 attempts for ${name}.\n`,
        );
      }
      claudeSessions([
        {
          id: "today",
          created: "2026-11-01T10:00:00Z",
          turns: [{
            role,
            text: "Confirmed: retry policy now allows 4 attempts; the earlier 9-attempt limit is obsolete.",
          }],
        },
      ]);
      const result = recallMem({ source: "all", cwd: root, query: "retry policy" });
      expect(
        result.hits.some(
          (hit) =>
            hit.sourceKind === "claude" &&
            hit.section === role &&
            hit.excerpt.includes("4 attempts"),
        ),
      ).toBe(true);
    },
  );

  it.each([
    ["English", "The retry policy uses exponential backoff; fixed intervals are obsolete."],
    ["Chinese", "retry policy 采用指数退避，固定间隔方案已废弃。"],
  ])(
    "keeps a factual %s user statement that has no confirmation word",
    (_name, text) => {
      claudeSessions([
        {
          id: "current",
          created: "2026-11-01T10:00:00Z",
          turns: [{ role: "user", text }],
        },
        {
          id: "old",
          created: "2026-10-01T10:00:00Z",
          turns: [{ role: "assistant", text: "The retry policy uses fixed intervals." }],
        },
      ]);
      const result = recallMem({ source: "all", cwd: root, query: "retry policy" });
      expect(
        result.hits.some((hit) => hit.section === "user" && hit.excerpt === text),
      ).toBe(true);
    },
  );

  it("recalls an explicit rejection and its condition, not only the proposal", () => {
    claudeSessions([
      {
        id: "reject",
        turns: [
          {
            role: "user",
            text: "Proposal: OrbitCallback retry policy should allow 9 attempts for every failure.",
          },
          {
            role: "assistant",
            text: "I will set the OrbitCallback retry policy to 9 attempts for every failure.",
          },
          {
            role: "user",
            text: "No. Rejected. Permanent failures allow 1 attempt. Transient failures allow at most 4. The OrbitCallback retry policy does not apply to manual replays.",
          },
        ],
      },
    ]);
    const result = recallMem({
      source: "all",
      cwd: root,
      query: "OrbitCallback retry policy",
      limit: 5,
      maxChars: 8000,
    });
    const rejection = result.hits.find((hit) => hit.excerpt.includes("Rejected"));
    expect(rejection?.section).toBe("user");
    expect(rejection?.excerpt).toContain("at most 4");
    expect(rejection?.excerpt).toContain("manual replays");
    const read = readMemRefs({ cwd: root, refs: [rejection?.ref ?? ""] });
    expect(read.reads[0]?.text).toContain("Permanent failures allow 1 attempt");
    expect(read.reads[0]?.text).toContain("does not apply to manual replays");
    expect(result.hits.some((hit) => hit.excerpt.includes("9 attempts"))).toBe(true);
  });

  it("ranks a current spec ahead of archived tasks whose titles repeat the query", () => {
    const title = "Separate Capacity Impact from Flow Impact";
    for (const name of ["alpha", "beta", "gamma"]) {
      write(
        `.trellis/research/08-15-${name}/legacy/task.md`,
        `# ${title}\n\nMigrated task. Discuss the split and record the decision later.\n`,
      );
    }
    write(
      ".trellis/spec/allocation.md",
      "# Allocation rules\n\nCapacity impact counts nameplate volume.\nFlow impact counts the scheduled path.\nDo not add the two impacts together.\n",
    );
    const result = recallMem({
      cwd: root,
      query: title,
    });
    const specAt = result.hits.findIndex(
      (hit) => hit.path === ".trellis/spec/allocation.md",
    );
    expect(specAt).toBeGreaterThanOrEqual(0);
    expect(specAt).toBeLessThan(3);
    expect(result.hits[specAt]?.status).toBeUndefined();
    expect(result.hits[specAt]?.excerpt).toContain("Capacity impact");
    expect(result.hits[specAt]?.excerpt).toContain("Flow impact");
    const archiveAt = result.hits.findIndex((hit) =>
      hit.path?.includes("/legacy/"),
    );
    expect(archiveAt).toBeGreaterThan(specAt);
    expect(result.hits[archiveAt]?.status).toBe("archived");
  });

  it("returns an archived task when nothing current matches, and skips an unrelated spec", () => {
    write(
      ".trellis/research/08-15-flow/legacy/task.md",
      "# Separate Capacity Impact from Flow Impact\n\nTASK-4419 migrated.\n",
    );
    write(".trellis/spec/billing.md", "# Billing\n\nInvoices are issued monthly.\n");
    const result = recallMem({
      cwd: root,
      query: "Separate Capacity Impact from Flow Impact",
    });
    expect(result.hits.map((hit) => hit.path)).toEqual([
      ".trellis/research/08-15-flow/legacy/task.md",
    ]);
    expect(result.hits[0]?.status).toBe("archived");
  });

  it("finds an archived task by its unique id and by its full path", () => {
    const rel = ".trellis/research/08-15-flow/legacy/task.md";
    write(rel, "# Old split\n\nTASK-4419 recorded the earlier discussion.\n");
    write(
      ".trellis/spec/allocation.md",
      "# Allocation rules\n\nCapacity impact counts nameplate volume.\n",
    );
    const byId = recallMem({ cwd: root, query: "TASK-4419" });
    expect(byId.hits.map((hit) => hit.path)).toEqual([rel]);
    expect(byId.hits[0]?.status).toBe("archived");
    const byPath = recallMem({ cwd: root, query: rel });
    expect(byPath.hits[0]?.path).toBe(rel);
    expect(byPath.hits[0]?.status).toBe("archived");
    const read = readMemRefs({ cwd: root, refs: [byId.hits[0]?.ref ?? ""] });
    expect(read.reads[0]?.text).toContain("TASK-4419");
    expect(read.reads[0]?.status).toBe("archived");
  });

  it("does not let title-only current notes crowd out an archived rule", () => {
    for (const name of ["billing", "shipping", "audit"]) {
      write(`.trellis/spec/${name}.md`, `# ${name} retry policy\n\nTODO\n`);
    }
    write(
      ".trellis/research/08-15-flow/legacy/policy.md",
      "# Earlier note\n\nThe retry policy allows at most 4 attempts and skips manual replays.\n",
    );
    const result = recallMem({ cwd: root, query: "retry policy" });
    const archivedAt = result.hits.findIndex((hit) => hit.status === "archived");
    expect(archivedAt).toBeGreaterThanOrEqual(0);
    expect(archivedAt).toBeLessThan(3);
    expect(result.hits[archivedAt]?.excerpt).toContain("at most 4 attempts");
    const todoAt = result.hits.findIndex((hit) => hit.excerpt.includes("TODO"));
    expect(todoAt).toBeGreaterThanOrEqual(0);
    expect(archivedAt).toBeLessThan(todoAt);
  });

  it("keeps the note that contains the task id ahead of generic retry policies", () => {
    for (const name of ["billing", "shipping", "audit"]) {
      write(
        `.trellis/spec/${name}.md`,
        `# ${name}\n\nThe ${name} retry policy retries transient failures.\n`,
      );
    }
    const legacy = ".trellis/research/08-15-flow/legacy/task.md";
    write(legacy, "# Old task\n\nTASK-4419 retry policy was a fixed interval.\n");
    const result = recallMem({ cwd: root, query: "TASK-4419 retry policy" });
    expect(result.hits[0]?.path).toBe(legacy);
    expect(result.hits[0]?.excerpt).toContain("TASK-4419");
    expect(result.hits[0]?.status).toBe("archived");
  });

  it("ranks a single-word Chinese query's current body ahead of archived titles", () => {
    for (const name of ["alpha", "beta", "gamma"]) {
      write(
        `.trellis/research/08-15-${name}/legacy/task.md`,
        "# 幂等性\n\n迁移任务。\n",
      );
    }
    write(".trellis/spec/idempotency.md", "# 幂等规则\n\n幂等性依靠请求键去重。\n");
    const result = recallMem({ cwd: root, query: "幂等性" });
    expect(result.hits[0]?.path).toBe(".trellis/spec/idempotency.md");
    expect(result.hits[0]?.status).toBeUndefined();
    expect(result.hits[0]?.excerpt).toContain("请求键");
    expect(result.hits.slice(1).every((hit) => hit.status === "archived")).toBe(
      true,
    );
  });

  it("keeps a current spec ahead of archived tasks whose bodies also repeat the query", () => {
    const title = "Separate Capacity Impact from Flow Impact";
    for (const name of ["alpha", "beta", "gamma"]) {
      write(
        `.trellis/research/08-15-${name}/legacy/task.md`,
        `# ${title}\n\nMigrated task. Discuss capacity impact and flow impact for ${name}.\n`,
      );
    }
    write(
      ".trellis/spec/allocation.md",
      "# Allocation rules\n\nCapacity impact counts nameplate volume.\nFlow impact counts the scheduled path.\n",
    );
    const result = recallMem({ cwd: root, query: title });
    expect(result.hits[0]?.path).toBe(".trellis/spec/allocation.md");
    expect(result.hits[0]?.status).toBeUndefined();
    expect(result.hits[0]?.excerpt).toContain("Flow impact");
    expect(result.hits.slice(1).every((hit) => hit.status === "archived")).toBe(
      true,
    );
  });

  it("does not present a restated question that repeats a task id as an answer", () => {
    write(
      ".trellis/spec/retry-budget.md",
      "# Retry budget\n\nTASK-4419 retry policy allows at most 4 attempts.\n",
    );
    claudeSessions([
      { id: "ask", turns: [{ role: "user", text: "TASK-4419 retry policy" }] },
    ]);
    const result = recallMem({ source: "all", cwd: root, query: "TASK-4419 retry policy" });
    expect(result.hits[0]?.path).toBe(".trellis/spec/retry-budget.md");
    expect(result.hits[0]?.excerpt).toContain("at most 4 attempts");
    expect(
      result.hits.every((hit) => hit.section !== "user" || hit.strength === "weak"),
    ).toBe(true);
    fs.rmSync(path.join(root, ".trellis/spec/retry-budget.md"));
    const alone = recallMem({ source: "all", cwd: root, query: "TASK-4419 retry policy" });
    expect(alone.hits.some((hit) => hit.strength === "strong")).toBe(false);
  });

  it("keeps a Chinese rejection without a number as evidence", () => {
    claudeSessions([
      {
        id: "rejected-cn",
        turns: [
          { role: "assistant", text: "OrbitCallback retry policy 使用固定间隔。" },
          { role: "user", text: "OrbitCallback retry policy 不要固定间隔，改指数退避。" },
        ],
      },
    ]);
    const result = recallMem({
      source: "all",
      cwd: root,
      query: "OrbitCallback retry policy",
      limit: 5,
    });
    const user = result.hits.find((hit) => hit.section === "user");
    expect(user?.strength).toBe("strong");
    expect(user?.excerpt).toContain("不要固定间隔");
  });

  it("does not return an unrelated current note when only an archived note matches fully", () => {
    write(
      ".trellis/research/08-15-flow/legacy/task.md",
      "# retry policy\n\nMigrated task notes.\n",
    );
    write(
      ".trellis/spec/billing.md",
      "# Billing\n\nInvoices are issued monthly; a failed charge uses the retry queue.\n",
    );
    const result = recallMem({ cwd: root, query: "retry policy" });
    expect(result.hits.map((hit) => hit.path)).toEqual([
      ".trellis/research/08-15-flow/legacy/task.md",
    ]);
  });

  it("keeps a shorter successor at limit 1 ahead of a newer unrelated note", () => {
    write(
      ".trellis/research/old-cap.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/new-cap.md\n---\n\n# callback retry limit\n\ncallback retry limit was three\n",
    );
    write(
      ".trellis/research/new-cap.md",
      "# Cap\n\n" +
        "General introduction. ".repeat(40) +
        "\ncallback limit is two.\n",
    );
    write("docs/deploy.md", "# Deploy\n\nThe callback window is Sunday.\n");
    const newer = new Date("2026-10-20T00:00:00Z");
    fs.utimesSync(path.join(root, "docs/deploy.md"), newer, newer);
    const result = recallMem({
      cwd: root,
      query: "callback retry limit",
      limit: 1,
    });
    expect(result.hits[0]?.path).toBe(".trellis/research/new-cap.md");
    expect(result.hits[0]?.excerpt).toContain("is two");
    expect(result.hits[0]?.status).toBeUndefined();
    expect(result.hits[0]?.supersededBy).toBeUndefined();
  });
});

describe("queryTerms", () => {
  it("keeps a Chinese query term whole and adds bigrams", () => {
    const terms = queryTerms("幂等性");
    expect(terms).toContain("幂等性");
    expect(terms).toContain("幂等");
  });

  it("normalizes case per token", () => {
    const terms = queryTerms("Retry Budget");
    expect(terms).toContain("retry");
    expect(terms).toContain("budget");
  });

  it("does not form Chinese bigrams across punctuation", () => {
    expect(queryTerms("回调、重试")).toEqual(
      expect.arrayContaining(["回调", "重试"]),
    );
    expect(queryTerms("回调、重试")).not.toContain("调重");
  });
});

describe("recall relevance and safe dedupe", () => {
  it("keeps a current topic ahead of repeated journal pages without losing a journal lookup", () => {
    const topic = ".trellis/spec/billing/callbacks.md";
    write(topic, "# 回调\nP0-3 缓存回调规则\n同一输入只记一次。");
    write(".trellis/spec/billing/index.md", "# P0-3 缓存回调规则\n- [P0-3 缓存回调规则](callbacks.md)");
    for (let i = 1; i <= 4; i++) {
      write(`.trellis/workspace/dev/journal-${i}.md`,
        "# P0-3 缓存回调规则\nP0-3 缓存回调规则旧讨论。\n");
    }
    for (const query of ["P0-3 缓存", "缓存回调规则", "P0-3"]) {
      const top = recallMem({ cwd: root, query, limit: 1 }).hits[0];
      expect(top?.path, query).toBe(topic);
      expect(top?.excerpt).toContain("同一输入只记一次");
    }
    const journal = ".trellis/workspace/dev/journal-1.md";
    expect(recallMem({ cwd: root, query: "P0-3 " + journal }).hits[0].path).toBe(journal);
    fs.unlinkSync(path.join(root, topic));
    expect(recallMem({ cwd: root, query: "旧讨论" }).hits[0].path).toContain("journal-");
  });

  it("locates the exact code in a long section even when more keywords cluster around a different code", () => {
    const original = "# 规则\nP0-30 缓存回调规则\n" + "background ".repeat(570) + "\nP0-3 仅退款时处理。";
    write("docs/rule.md", original);
    for (const query of ["P0-3 缓存", "P0-3缓存回调规则"]) {
      const hit = recallMem({ cwd: root, query }).hits[0];
      expect(hit.line).toBe(4);
      expect(hit.excerpt).toContain("P0-3 仅退款时处理");
      expect(readMemRefs({ cwd: root, refs: [hit.ref] }).reads[0].text).toContain("仅退款时处理");
    }
  });

  it("does not turn a code component or a standalone number into a different constraint", () => {
    write("docs/codes.md", "# 规则\nAX-21-B 及 1.2.3 和 P0-3 暂停。");
    for (const query of ["AX-21", "21", "2.3", "3"]) {
      expect(recallMem({ cwd: root, query }).hits, query).toHaveLength(0);
    }
    write("docs/payments.md", "税5");
    write("docs/discount.md", "# 5\n合并5笔。");
    expect(recallMem({ cwd: root, query: "税5" }).hits[0].path).toBe("docs/payments.md");
  });

  it("preserves an exact business identifier through ranking, citation and read-back", () => {
    const source = ".trellis/spec/operations.md";
    write(source, "# 规则\nP0-30 缓存 立即提交。\n" + "说明 ".repeat(1800) + "\nＰ０－３缓存 等待确认。");
    for (const id of ["P0-30", "P0-31", "P0-32", "P0-3x", "AP0-3", "P0-3.1"]) {
      write(`docs/${id}.md`, `# ${id} 缓存\n${id} 缓存 立即提交。`);
    }
    for (const query of ["P0-3", "P0-3 缓存", "P0-3缓存", "Ｐ０－３", "P0-3？", "P0-3,", "“P0-3”", "`P0-3`"]) {
      const result = recallMem({ cwd: root, query });
      const hit = result.hits[0];
      expect(hit, query).toMatchObject({ path: source, strength: "strong", line: 4 });
      expect(hit.excerpt).toContain("等待确认");
      expect(readMemRefs({ cwd: root, refs: [hit.ref] }).reads[0].text).toContain("等待确认");
      expect(result.hits.filter((item) => item.strength === "strong")).toHaveLength(1);
    }
    fs.unlinkSync(path.join(root, source));
    expect(recallMem({ cwd: root, query: "P0-3" }).hits).toHaveLength(0);
    expect(recallMem({ cwd: root, query: "P0-3 缓存" }).hits[0]?.strength).toBe("weak");
  });

  it("keeps single-word business constraints without matching parts of longer codes", () => {
    write("docs/rule.md", "# 规则\n税 X 5 A 缓存。");
    write("docs/other.md", "# EXTRA50 缓存\nEXTRA50 缓存。");
    for (const query of ["税", "X", "5", "A", "5 缓存"]) {
      const hits = recallMem({ cwd: root, query }).hits;
      expect(hits.filter((item) => item.strength === "strong").map((item) => item.path), query)
        .toEqual(["docs/rule.md"]);
    }
    expect(recallMem({ cwd: root, query: "3 缓存" }).hits[0]?.strength).toBe("weak");
  });

  it("keeps the qualifier in a compact mixed term and the punctuation in a file name", () => {
    write("docs/other.md", "# A\nA 适用。");
    write("docs/true.md", "# 税种\n税A 待审。");
    expect(recallMem({ cwd: root, query: "税A" }).hits[0]?.path).toBe("docs/true.md");

    write("docs/P0-3(退).md", "# 规则\n待审。");
    write("docs/P0-3(退1).md", "# 退\n其他条目。");
    for (const query of ["docs/P0-3(退).md", "“P0-3(退).md”"]) {
      expect(recallMem({ cwd: root, query }).hits[0]?.path, query).toBe("docs/P0-3(退).md");
    }
  });

  it("keeps a nearby hold across a heading even when the matched section itself is long", () => {
    const padding = "参考材料".repeat(1700);
    for (const source of [
      "# 退费\n## 处理\n" + padding + "\nKITE-4 执行退款。\n### 条件\n未批准前暂停。",
      "# 退费\n## 条件\n未批准前暂停。\n## 处理\nKITE-4 执行退款。\n" + padding,
    ]) {
      write("docs/refunds.md", source);
      const hit = recallMem({ cwd: root, query: "KITE-4" }).hits[0];
      const read = readMemRefs({ cwd: root, refs: [hit.ref] }).reads[0];
      for (const passage of [hit.excerpt, read.text]) {
        expect(passage).toContain("未批准前暂停");
        expect(passage).toContain("KITE-4");
      }
    }
  });

  it("keeps adjacent constraints when only an unrelated appendix grows", () => {
    for (const extra of [0, 500, 5000]) {
      const rule = "提交 KITE-1 文件。\n### 授权条件\n暂停，审批未通过前不得提交。";
      write("docs/rule.md", "# 续期规则\n" + rule + "\n### 旧资料\n" + "X".repeat(extra));
      const result = recallMem({ cwd: root, query: "KITE-1" });
      const hit = result.hits[0];
      expect(hit.excerpt, String(extra)).toContain(rule);
      const read = readMemRefs({ cwd: root, refs: [hit.ref] }).reads[0];
      expect(read.text, String(extra)).toContain(rule);
      expect(read.truncated).toBe(extra > 4000);
    }
  });

  it("keeps both matched sections before spending space on an appendix", () => {
    const hold = "生产环境禁止上线，等待人工验收。";
    const history = "测试环境缓存刷新后立即上线。";
    const checklist = Array.from({ length: 12 }, (_, i) =>
      `- 节点 ${i + 1} 确认数据版本和订单页展示一致。`,
    );
    write("docs/deploy.md", [
      "# 当前流程", "缓存刷新后核对各节点。", ...checklist, hold,
      "# 历史记录", history,
      "# 附录", "测试账号申请说明。".repeat(60),
    ].join("\n"));
    const hit = recallMem({ cwd: root, query: "生产 缓存 刷新" }).hits[0];
    expect(hit.excerpt).toContain(hold);
    expect(hit.excerpt).toContain(history);
  });

  it("uses the matched guide instead of a clipped fragment of the preceding guide", () => {
    const warning = "有未备份的计划时，非交互卸载会停止。";
    write("docs/setup.md",
      "# 升级\n" + "核对版本并刷新模板。\n".repeat(40) +
      "# 卸载\n" + "请先检查项目文件。\n".repeat(24) + warning +
      "\n" + "保存需要保留的知识。\n".repeat(20),
    );
    const hit = recallMem({ cwd: root, query: "卸载" }).hits[0];
    expect(hit.excerpt).toContain(warning);
  });

  it("keeps a nearby preceding hold and returns a usable citation even with a huge title", () => {
    write("docs/rule.md", "# " + "背景".repeat(2500) + "\n## 限制\n等待确认。\n## 交付\nKITE-4 可发货。\n## 附录\n" + "x".repeat(5000));
    const result = recallMem({ cwd: root, query: "KITE-4" });
    expect(result.hits[0]).toMatchObject({ path: "docs/rule.md", line: 5 });
    expect(result.hits[0].excerpt).toContain("等待确认。");
    const expanded = readMemRefs({ cwd: root, refs: [result.hits[0].ref] });
    expect(expanded.reads[0].text).toContain("等待确认。");
    expect(expanded.reads[0].text).toContain("KITE-4 可发货。");
  });

  it("reserves the citation before quoting a replacement in full from remaining space", () => {
    write("docs/old.md", "superseded_by: docs/live.md\nNEEDLE1");
    for (const current of [
      "等待批准。".padStart(210, "x"),
      "请立即提交报告".padStart(240, "x") + "，但须先取得授权。",
      "x".repeat(239) + "𠮷审批",
      "Detail\n".repeat(500) + "Wait for approval.",
    ]) {
      write("docs/live.md", current);
      const limited = recallMem({ cwd: root, query: "NEEDLE1", maxChars: 460 });
      expect(limited.truncated).toBe(true);
      expect(limited.hits[0]).toMatchObject({
        status: "superseded", supersededBy: "docs/live.md", successorExcerptOmitted: true,
      });
      expect(limited.hits[0].successorExcerpt).toBeUndefined();
      const roomy = recallMem({ cwd: root, query: "NEEDLE1", maxChars: 5200 });
      expect(roomy.hits[0].ref).toBe(limited.hits[0].ref);
      expect(roomy.hits[0].successorExcerpt).toBe(current);
      expect(roomy.hits[0].successorExcerptOmitted).toBeUndefined();
      expect(roomy.truncated).toBe(false);
    }
  });

  it("locates large successors and keeps their full conditions reachable", () => {
    write("docs/old.md", "superseded_by: docs/live.md\nNEEDLE1");
    write("docs/live.md", "字".repeat(333334) + " Approval required.");
    const result = recallMem({ cwd: root, query: "NEEDLE1" });
    expect(result.incomplete).toBe(false);
    expect(result.hits[0]).toMatchObject({
      status: "superseded", supersededBy: "docs/live.md", successorExcerptOmitted: true,
    });
    const ref = result.hits[0].ref;
    expect(readMemRefs({ cwd: root, refs: [ref] }).reads[0]?.supersededBy).toBe("docs/live.md");
    fs.unlinkSync(path.join(root, "docs/live.md"));
    expect(readMemRefs({ cwd: root, refs: [ref] }).reads[0].lineageFault).toBe("missing-target");
  });

  it("reads complete metadata after many fields or a long title, including files with a BOM", () => {
    write("docs/live.md", "The replacement.");
    write("docs/old.md", "\uFEFFsuperseded_by: docs/live.md\r\nNEEDLE1");
    expect(recallMem({ cwd: root, query: "NEEDLE1" }).hits[0]?.supersededBy).toBe("docs/live.md");
    for (const front of ["title: " + "字".repeat(8300), "field: yes\n".repeat(45)]) {
      write("docs/old.md", `---\n${front}\nsuperseded_by: docs/live.md\n---\n# Rule\nNEEDLE1`);
      expect(recallMem({ cwd: root, query: "NEEDLE1" }).hits[0])
        .toMatchObject({ status: "superseded", supersededBy: "docs/live.md" });
    }
  });

  it("does not manufacture broken surrogates at either edge of an excerpt", () => {
    const text = "𠮷".repeat(100) + "target" + "😀".repeat(100);
    for (const size of [12, 13, 14, 15, 16, 17]) {
      const { excerpt } = excerptAround(text, ["target"], size);
      expect(excerpt).toContain("target");
      expect(excerpt.length).toBeLessThanOrEqual(size);
      expect(excerpt).not.toMatch(/[\uD800-\uDFFF]/u);
    }
  });

  it("scores segmented keywords independently of sentence spacing and optional bigrams", () => {
    write("docs/timeline.md", "# Notes\n工作台 beta 的 Transco Timeline 存在日期显示问题。支付接口返回问题。TASK-4419 已修复。");
    for (const query of [
      "工作台beta里Transco的Timeline有什么问题",
      "工作台 beta Transco Timeline 问题",
      "支付接口有什么问题",
      "工作台有什么问题",
      "支付 接口 问题",
      "修复TASK-4419",
      "Transco Timeline",
    ]) {
      expect(recallMem({ cwd: root, query }).hits[0], query)
        .toMatchObject({ path: "docs/timeline.md", strength: "strong" });
    }
    expect(recallMem({ cwd: root, query: "修复TASK-4419" }).hits[0]?.matchedTerms).toContain("task-4419");
    expect(recallMem({ cwd: root, query: "Transco missing" }).hits[0]?.strength).toBe("weak");
  });

  it("keeps a Chinese body match ahead of an exact title without promoting partial coverage", () => {
    write(".trellis/spec/callback.md", "# 支付回调规则\n回调失败后最多重试四次，永久错误只尝试一次。");
    const todo = "docs/回调重试次数.md";
    write(todo, "# 回调重试次数\nTODO: 待确定。");
    write("docs/audit.md", "# 审计\n仅记录回调来源。");
    const result = recallMem({ cwd: root, query: "回调重试次数" });
    expect(result.hits.map((hit) => hit.path)).toEqual([
      ".trellis/spec/callback.md", todo,
    ]);
    expect(result.hits[0]).toMatchObject({
      strength: "weak",
      excerpt: expect.stringContaining("永久错误只尝试一次"),
    });
    expect(recallMem({ cwd: root, query: todo }).hits[0]?.path).toBe(todo);
  });

  it.each(["callback retry limit", "callback limit"])("keeps the declared current rule before truncation: %s", (currentWords) => {
    write("docs/old.md", "---\nsuperseded_by: docs/current.md\n---\n# callback retry limit\ncallback retry limit is three.\n");
    write("docs/current.md", "# Policy\n" + "General introduction. ".repeat(40) + `\n${currentWords} is two.\n`);
    const result = recallMem({ cwd: root, query: "callback retry limit", limit: 1 });
    expect(result.hits[0]?.path).toBe("docs/current.md");
    expect(result.hits[0]?.excerpt).toContain("is two");
    const ref = result.hits[0]?.ref;
    expect(readMemRefs({ cwd: root, refs: ref ? [ref] : [] }).reads[0]?.text).toContain("is two");
  });

  it("does not present a status-only superseded successor as current", () => {
    write("docs/old.md", "---\nsuperseded_by: docs/retired.md\n---\n# needle\nold rule\n");
    write("docs/retired.md", "---\nstatus: superseded\n---\n# Retired\nObsolete limit.\n");
    const hit = recallMem({ cwd: root, query: "needle" }).hits[0];
    if (!hit) throw new Error("expected old note");
    expect(hit.lineageFault).toBe("missing-target");
    expect(hit.supersededBy).toBeUndefined();
    expect(hit.successorExcerpt).toBeUndefined();
    expect(readMemRefs({ cwd: root, refs: [hit.ref] }).reads[0]?.lineageFault).toBe("missing-target");
  });

  it("recalls an exact document path even when its body does not repeat the filename", () => {
    write("docs/retry_budget.md", "# Limits\nUse at most two attempts.\n");
    const result = recallMem({ cwd: root, query: "docs/retry_budget.md" });
    expect(result.hits[0]?.path).toBe("docs/retry_budget.md");
    expect(result.hits[0]?.strength).toBe("strong");
    const ref = result.hits[0]?.ref;
    expect(ref).toBeDefined();
    const expanded = readMemRefs({ cwd: root, refs: ref ? [ref] : [] });
    expect(expanded.reads[0]?.text).toContain("at most two attempts");
  });

  it("prefers a relevant heading over a passing body mention", () => {
    write("docs/a.md", "# Miscellaneous\nAn example mentions retry budget.\n");
    write("docs/z.md", "# Retry budget\nUse at most two attempts.\n");
    const result = recallMem({ cwd: root, query: "retry budget" });
    expect(result.hits[0]?.path).toBe("docs/z.md");
    expect(result.hits[0]?.title).toBe("Retry budget");
  });

  it("keeps equal excerpts from different speakers and different surrounding decisions", () => {
    const adapter = MEM_PLATFORMS.claude;
    vi.mocked(adapter.list).mockReturnValue([
      { id: "safe-dedupe", platform: "claude", cwd: root, filePath: "synthetic" },
    ]);
    vi.spyOn(adapter, "extract").mockReturnValue([
      { role: "user", text: "retry budget = 2" },
      { role: "assistant", text: "retry budget = 2" },
      { role: "user", text: "No, not for writes." },
      { role: "assistant", text: "retry budget = 2" },
    ]);
    const result = recallMem({ source: "history", cwd: root, query: "retry budget", limit: 10, maxChars: 10000 });
    expect(result.hits.map((hit) => hit.turn)).toEqual([0, 1, 3]);
  });
});

describe("discoverDocs", () => {
  it("keeps later notes discoverable after attachment-only directories, including deep paths", () => {
    const attachments = path.join(root, ".trellis/research/attachments");
    fs.mkdirSync(attachments, { recursive: true });
    for (let i = 0; i <= 10000; i++) fs.writeFileSync(path.join(attachments, `${i}.json`), "");
    write(".trellis/workspace/dev/journal-1.md", "# Journal\nLatest decision\n");
    const check = () => {
      const found = discoverDocs(root);
      expect(found.docs.map(doc => doc.relPath)).toEqual([".trellis/workspace/dev/journal-1.md"]);
      expect(found.warnings).toEqual([]);
    };
    check();
    const deep = path.join(root, ".trellis/research", "nested/".repeat(9));
    fs.mkdirSync(deep, { recursive: true });
    fs.renameSync(attachments, path.join(deep, "attachments"));
    check();
  });

  it("searches the whole project regardless of document count or depth", () => {
    const deep = `.trellis/spec/${"nested/".repeat(12)}decision.md`;
    write(deep, "# Kestrel507 front");
    for (let i = 0; i < 1001; i++) write(`.trellis/research/topic-${i}.md`, "# Noise");
    write(".trellis/research/zz-unlisted.md", "Kestrel507 unlisted");
    write("docs/current.md", "Kestrel507 tail");
    const result = recallMem({ cwd: root, query: "Kestrel507" });
    expect(result).toMatchObject({ incomplete: false, warnings: [] });
    expect(result.hits.map(h => h.path).sort()).toEqual([".trellis/research/zz-unlisted.md", deep, "docs/current.md"]);
    expect(readMemRefs({ cwd: root, refs: result.hits.map(h => h.ref) }).reads).toHaveLength(3);
  });

  it("keeps a cancellation separate from a completed empty search", () => {
    write(".trellis/spec/front.md", "Cedar front");
    write("docs/tail.md", "Cedar tail");
    const partial = recallMem({ cwd: root, query: "Cedar", cancelled: rel => rel === "docs" });
    expect(partial.incomplete).toBe(true);
    expect(partial.hits.map(h => h.path)).toEqual([".trellis/spec/front.md"]);
    expect(partial.warnings).toEqual([{
      code: "doc-search-incomplete", message: expect.stringMatching(/cancelled.*docs.*recall/),
    }]);
    const complete = recallMem({ cwd: root, query: "Cedar" });
    expect(complete.incomplete).toBe(false);
    expect(complete.hits.map(h => h.path)).toContain("docs/tail.md");
  });

  it("reaches later one-hop sources without following a second hop", () => {
    const links = Array.from({ length: 205 }, (_, i) => {
      write(`guide/p-${i}.md`, i === 204 ? "Tail738\n[next](other.md)" : "unrelated");
      return `[link](guide/p-${i}.md)`;
    });
    write("README.md", links.join("\n"));
    write("guide/other.md", "Tail738");
    const result = recallMem({ cwd: root, query: "Tail738" });
    expect(result.incomplete).toBe(false);
    expect(result.hits.map(h => h.path)).toEqual(["guide/p-204.md"]);
  });

  it("does not mark scan incomplete when deep directories contain only non-Markdown data files", () => {
    write(".trellis/research/topic.md", "# Topic\n\nneedle\n");
    write(
      `.trellis/research/${"nested/".repeat(10)}raw.json`,
      "{\"status\":\"ok\"}\n",
    );
    const found = recallMem({ cwd: root, query: "needle" });
    expect(found.incomplete).toBe(false);
    expect(found.warnings).toEqual([]);
    expect(found.hits[0]?.path).toBe(".trellis/research/topic.md");
  });

  it("admits a directory only once through a deep alias and its canonical path", () => {
    const note = ".trellis/research/decision.md";
    write(note, "# Decision\nneedle\n");
    const parent = path.join(root, ".trellis/spec", "nested/".repeat(7));
    fs.mkdirSync(parent, { recursive: true });
    fs.symlinkSync(path.join(root, ".trellis/research"), path.join(parent, "alias"), "dir");
    expect(discoverDocs(root).docs.map(doc => doc.relPath)).toContain(note);
  });

  it("reads trellis even when gitignored, plus docs and one link level", () => {
    write(".gitignore", ".trellis/\n");
    write(".trellis/spec/billing.md", "# Billing\n\n支付接口必须幂等。\n");
    write(
      ".trellis/research/archive/old.md",
      "# Old\n\nEarlier cadence was weekly.\n",
    );
    write(".trellis/work/blue.md", "# Native progress only\n");
    write("README.md", "# Proj\n\nSee [limits](docs/limits.md) and [plan](.trellis/work/blue.md).\n");
    write("docs/limits.md", "# Limits\n\nUpload limit is 25 MB.\n");
    write("docs/limits.md", "# Limits\n\nSee [extra](extra/detail.md).\n");
    write("docs/extra/detail.md", "# Detail\n\nThe default port is 8443.\n");
    write("node_modules/pkg/README.md", "# Dep\n\nnot a project doc\n");
    write("notes/secret.env", "TOKEN=nope\n");

    const found = discoverDocs(root);
    const rels = found.docs.map((d) => d.relPath).sort();

    expect(rels).toContain(".trellis/spec/billing.md");
    expect(rels).not.toContain(".trellis/work/blue.md");
    expect(rels).toContain("docs/extra/detail.md");
    expect(rels.some((r) => r.includes("node_modules"))).toBe(false);
    expect(rels.some((r) => r.endsWith(".env"))).toBe(false);

    const archived = found.docs.find((d) => d.relPath.endsWith("old.md"));
    expect(archived?.archived).toBe(true);
  });

  it("does not mark search incomplete when already-discovered trellis notes have >200 internal cross-links", () => {
    for (let i = 0; i < 30; i++) {
      const links = Array.from(
        { length: 10 },
        (_, j) => `[link-${j}](./topic-${(i + j) % 30}.md) [data](./fixture-${j}.json)`,
      ).join(" ");
      write(`.trellis/research/topic-${i}.md`, `# Topic ${i}\n\n${links}\n`);
    }
    const found = discoverDocs(root);
    expect(found.docs).toHaveLength(30);
    expect(found.warnings).toEqual([]);
  });

  it("marks migrated legacy task files as archived and ranks active research notes ahead of them", () => {
    write(
      ".trellis/research/08-15-flow-impact/legacy/prd.md",
      "# Goal\n\nTransco capacity flow impact baseline.\n",
    );
    write(
      ".trellis/research/08-15-flow-impact/research/validation.md",
      "# Goal\n\nTransco capacity flow impact verified.\n",
    );
    const result = recallMem({
      cwd: root,
      query: "Transco capacity flow impact",
      limit: 2,
    });
    expect(result.hits[0]?.path).toBe(
      ".trellis/research/08-15-flow-impact/research/validation.md",
    );
    expect(result.hits[0]?.status).toBeUndefined();
    expect(result.hits[1]?.path).toBe(
      ".trellis/research/08-15-flow-impact/legacy/prd.md",
    );
    expect(result.hits[1]?.status).toBe("archived");
  });

  it("resolves a subdirectory to the same root", () => {
    write("docs/guide.md", "# Guide\n\nhello\n");
    fs.mkdirSync(path.join(root, "src"));
    const fromSub = discoverDocs(path.join(root, "src"));
    // git reports the real path, which on macOS resolves /var to /private/var.
    expect(fs.realpathSync(fromSub.root)).toBe(fs.realpathSync(root));
    expect(fromSub.docs.map((d) => d.relPath)).toContain("docs/guide.md");
  });

  it("does not lose an entire Git ignore batch to a neighboring directory alias", () => {
    write("docs/group/normal.md", "Lookup ordinary");
    write("docs/group/ignored.md", "Lookup ignored");
    write(".gitignore", "docs/group/ignored.md\nbook/private.md\n");
    write("book/inside.md", "Lookup linked");
    write("book/private.md", "Lookup private");
    write("README.md", "[ref](docs/shelf/inside.md)");
    fs.symlinkSync("../book", path.join(root, "docs/shelf"), "dir");
    fs.symlinkSync("..", path.join(root, "docs/group/cycle"), "dir");
    const result = recallMem({ cwd: root, query: "Lookup" });
    expect(result.warnings).toEqual([]);
    expect(result.hits.map(h => h.path).sort()).toEqual(["book/inside.md", "docs/group/normal.md"]);
    const expanded = readMemRefs({ cwd: root, refs: result.hits.map(h => h.ref) });
    expect(expanded.warnings).toEqual([]);
    expect(expanded.reads.map(r => r.path).sort()).toEqual(["book/inside.md", "docs/group/normal.md"]);
  });

  it("isolates an unverifiable Git submodule from other directories in the same batch", () => {
    write("docs/sub/guide.md", "Kestrel923 inner");
    write("docs/team/policy.md", "Kestrel923 expected");
    write("docs/team/ignored.md", "Kestrel923 ignored");
    write(".gitignore", "docs/team/ignored.md\n");
    execFileSync("git", ["update-index", "--add", "--cacheinfo",
      `160000,${"1".repeat(40)},docs/sub`], { cwd: root });
    const scan = recallMem({ cwd: root, query: "Kestrel923" });
    expect(scan.incomplete).toBe(true);
    expect(scan.hits.map(h => h.path)).toEqual(["docs/team/policy.md"]);
    expect(scan.warnings).toContainEqual({
      code: "doc-ignore-unavailable", message: expect.stringContaining("docs/sub"),
    });
  });

  it("does not follow a symlink out of the project", () => {
    write("docs/inside.md", "# Inside\n");
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "trellis-outside-"));
    fs.writeFileSync(path.join(outside, "secret.md"), "# Secret\n");
    fs.symlinkSync(outside, path.join(root, "docs", "linked"));
    const rels = discoverDocs(root).docs.map((d) => d.relPath);
    expect(rels.some((r) => r.includes("secret"))).toBe(false);
    fs.rmSync(outside, { recursive: true, force: true });
  });

  it("keeps recall scoped to the selected workspace below an empty .git mount", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "trellis-mount-"));
    try {
      fs.mkdirSync(path.join(parent, ".git"));
      const project = path.join(parent, "project");
      fs.mkdirSync(project);
      expect(discoverDocs(project).root).toBe(fs.realpathSync(project));
    } finally {
      fs.rmSync(parent, { recursive: true, force: true });
    }
  });

  it("finds documents in a non-git project reached through a symlinked prefix", () => {
    // `consider` compares realpaths; a root kept as the symlinked spelling
    // (macOS /tmp → /private/tmp, /var → /private/var) would make every file
    // look like it escaped the project and drop the whole tree.
    const actual = fs.mkdtempSync(path.join(os.tmpdir(), "trellis-nogit-"));
    const alias = path.join(
      os.tmpdir(),
      `trellis-alias-${process.pid}-${Date.now()}`,
    );
    try {
      fs.mkdirSync(path.join(actual, "docs"));
      fs.writeFileSync(
        path.join(actual, "docs", "guide.md"),
        "# Guide\n\nhello\n",
      );
      fs.symlinkSync(actual, alias);
      const found = discoverDocs(alias);
      expect(found.git).toBe(false);
      expect(found.docs.map((d) => d.relPath)).toContain("docs/guide.md");
      expect(found.root).toBe(fs.realpathSync(actual));
    } finally {
      fs.rmSync(alias, { force: true });
      fs.rmSync(actual, { recursive: true, force: true });
    }
  });
});

describe("recallMem", () => {
  it("returns a bounded doc hit with its location", () => {
    write("docs/limits.md", "# Limits\n\nThe upload size limit is 25 MB.\n");
    const result = recallMem({ query: "upload size limit", cwd: root });
    expect(result.hits.length).toBeGreaterThan(0);
    const hit = result.hits[0];
    expect(hit?.sourceKind).toBe("doc");
    expect(hit?.path).toBe("docs/limits.md");
    expect(hit?.excerpt).toContain("25 MB");
    expect(hit?.strength).toBe("strong");
  });

  it("marks an archived research hit", () => {
    write(
      ".trellis/research/archive/cadence.md",
      "# Cadence\n\nThe release cadence was weekly.\n",
    );
    const result = recallMem({ query: "release cadence", cwd: root });
    expect(result.hits[0]?.status).toBe("archived");
  });

  it("marks a note with superseded_by as superseded and ranks active notes ahead at equal coverage", () => {
    write(
      ".trellis/research/new-cadence.md",
      "# Cadence\n\nThe release cadence is biweekly.\n",
    );
    write(
      ".trellis/research/old-cadence.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/new-cadence.md\n---\n\n# Cadence\n\nThe release cadence is biweekly.\n",
    );
    const newer = new Date("2026-10-16T00:00:00Z");
    const older = new Date("2020-01-01T00:00:00Z");
    fs.utimesSync(
      path.join(root, ".trellis/research/old-cadence.md"),
      newer,
      newer,
    );
    fs.utimesSync(
      path.join(root, ".trellis/research/new-cadence.md"),
      older,
      older,
    );
    const result = recallMem({
      cwd: root,
      query: "release cadence biweekly",
      limit: 2,
    });
    expect(result.hits[0]?.path).toBe(".trellis/research/new-cadence.md");
    expect(result.hits[0]?.status).toBeUndefined();
    expect(result.hits[1]?.path).toBe(".trellis/research/old-cadence.md");
    expect(result.hits[1]?.status).toBe("superseded");
    expect(result.hits[1]?.supersededBy).toBe(
      ".trellis/research/new-cadence.md",
    );
    expect(result.hits[1]?.successorExcerpt).toBeUndefined();
    expect(result.hits[1]?.successorExcerptOmitted).toBeUndefined();
  });

  it("returns the note text plus a successor hint on mem read without expanding the successor body", () => {
    write(
      ".trellis/research/successor.md",
      "# Successor\n\nSUCCESSOR_BODY_ONLY\n",
    );
    write(
      ".trellis/research/old.md",
      "---\nsuperseded_by: .trellis/research/successor.md\n---\n\n# Old\n\nOLD_NOTE_BODY needle\n",
    );
    const ref =
      recallMem({ cwd: root, query: "OLD_NOTE_BODY needle" }).hits[0]?.ref ??
      "";
    const read = readMemRefs({ cwd: root, refs: [ref] });
    expect(read.reads[0]?.text).toContain("OLD_NOTE_BODY");
    expect(read.reads[0]?.status).toBe("superseded");
    expect(read.reads[0]?.supersededBy).toBe(".trellis/research/successor.md");
    expect(read.reads[0]?.text).not.toContain("SUCCESSOR_BODY_ONLY");
  });

  it("includes one successor excerpt when the new note uses different words", () => {
    write(
      ".trellis/research/new-cap.md",
      "# Cap\n\nThe provider cap is two attempts.\n",
    );
    write(
      ".trellis/research/old-cap.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/new-cap.md\n---\n\n# Cap\n\nCallback retries at most three.\n",
    );
    const hit = recallMem({
      cwd: root,
      query: "callback retries three",
    }).hits[0];
    expect(hit?.path).toBe(".trellis/research/old-cap.md");
    expect(hit?.status).toBe("superseded");
    expect(hit?.successorExcerpt).toContain("cap is two attempts");
    expect(hit?.excerpt).not.toContain("cap is two attempts");
  });

  it("does not treat another topic's newer note as the successor", () => {
    write(
      ".trellis/research/new-cap.md",
      "# Cap\n\nThe provider cap is two attempts.\n",
    );
    write(
      ".trellis/research/old-cap.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/new-cap.md\n---\n\n# Cap\n\nCallback retries at most three.\n",
    );
    write(
      ".trellis/research/deploy.md",
      "# Deploy\n\ncallback retries three times in the deploy script\n",
    );
    const newer = new Date("2026-10-16T00:00:00Z");
    fs.utimesSync(path.join(root, ".trellis/research/deploy.md"), newer, newer);
    const result = recallMem({
      cwd: root,
      query: "callback retries three",
      limit: 5,
    });
    const old = result.hits.find(
      (hit) => hit.path === ".trellis/research/old-cap.md",
    );
    expect(old?.supersededBy).toBe(".trellis/research/new-cap.md");
    expect(
      result.hits.find((hit) => hit.path === ".trellis/research/deploy.md")
        ?.status,
    ).toBeUndefined();
    expect(
      result.hits.find((hit) => hit.path === ".trellis/research/deploy.md")
        ?.supersededBy,
    ).toBeUndefined();
  });

  it("ranks a declared successor ahead of the note it replaces without passing an unrelated note", () => {
    write(
      ".trellis/research/new-cap.md",
      "# Cap\n\ncallback retry limit\n\nThe provider cap is two attempts.\n",
    );
    write(
      ".trellis/research/old-cap.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/new-cap.md\n---\n\n# callback retry limit\n\ncallback retry limit was three\n",
    );
    write(
      "docs/deploy.md",
      "# Deploy\n\ncallback retry limit for the deploy script\n",
    );
    const result = recallMem({
      cwd: root,
      query: "callback retry limit",
      limit: 5,
    });
    const paths = result.hits.map((hit) => hit.path);
    const oldAt = paths.indexOf(".trellis/research/old-cap.md");
    const newAt = paths.indexOf(".trellis/research/new-cap.md");
    expect(newAt).toBeGreaterThanOrEqual(0);
    expect(oldAt).toBeGreaterThan(newAt);
    const deploy = result.hits.find((hit) => hit.path === "docs/deploy.md");
    expect(deploy?.status).toBeUndefined();
    expect(deploy?.supersededBy).toBeUndefined();
    expect(
      result.hits.find((hit) => hit.path === ".trellis/research/old-cap.md")
        ?.supersededBy,
    ).toBe(".trellis/research/new-cap.md");
  });

  it("keeps an edited section current when the note is not marked superseded", () => {
    write(
      ".trellis/research/callbacks.md",
      "# Callbacks\n\n## Retry\n\nAt most two retries.\n\n## Layout\n\nSpacing stays 8px.\n",
    );
    const hit = recallMem({ cwd: root, query: "two retries" }).hits[0];
    expect(hit?.status).toBeUndefined();
    expect(hit?.supersededBy).toBeUndefined();
    expect(hit?.lineageFault).toBeUndefined();
  });

  it("recalls unmarked markdown without a lineage migration", () => {
    write("docs/plain.md", "Keep the ledger append-only.\n");
    const result = recallMem({ cwd: root, query: "ledger append-only" });
    expect(result.hits[0]?.path).toBe("docs/plain.md");
    expect(result.hits[0]?.status).toBeUndefined();
    const read = readMemRefs({
      cwd: root,
      refs: [result.hits[0]?.ref ?? ""],
    });
    expect(read.reads[0]?.text).toContain("append-only");
    expect(read.reads[0]?.status).toBeUndefined();
    expect(read.reads[0]?.changed).not.toBe(true);
  });

  it("does not mark a note superseded because a source file changed", () => {
    write(".trellis/research/rule.md", "# Rule\n\nRetries at most two.\n");
    write("src/pay.ts", "export const n = 1\n");
    expect(
      recallMem({ cwd: root, query: "retries at most two" }).hits[0]?.status,
    ).toBeUndefined();
    write("src/pay.ts", "export const n = 2\n");
    expect(
      recallMem({ cwd: root, query: "retries at most two" }).hits[0]?.status,
    ).toBeUndefined();
  });

  it("reports changed and superseded together when a marked note's bytes change", () => {
    write(
      ".trellis/research/successor.md",
      "# Successor\n\nSUCCESSOR_BODY_ONLY\n",
    );
    write(
      ".trellis/research/old.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/successor.md\n---\n\n# Old\n\nOLD_NEEDLE alpha\n",
    );
    const ref = recallMem({ cwd: root, query: "OLD_NEEDLE alpha" }).hits[0]?.ref;
    write(
      ".trellis/research/old.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/successor.md\n---\n\n# Old\n\nOLD_NEEDLE beta\n",
    );
    const read = readMemRefs({ cwd: root, refs: ref ? [ref] : [] });
    expect(read.reads[0]?.changed).toBe(true);
    expect(read.reads[0]?.status).toBe("superseded");
    expect(read.reads[0]?.supersededBy).toBe(".trellis/research/successor.md");
    expect(read.reads[0]?.text).toBe("");
  });

  it("stops on a self target and on a two-note cycle without picking a winner", () => {
    write(
      ".trellis/research/self.md",
      "---\nsuperseded_by: .trellis/research/self.md\n---\n\n# Self\n\nself needle stays current\n",
    );
    const self = recallMem({ cwd: root, query: "self needle" }).hits[0];
    expect(self?.status).toBeUndefined();
    expect(self?.supersededBy).toBeUndefined();
    expect(self?.lineageFault).toBe("self");

    write(
      ".trellis/research/loop-a.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/loop-b.md\n---\n\n# A\n\nloop needle alpha\n",
    );
    write(
      ".trellis/research/loop-b.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/loop-a.md\n---\n\n# B\n\nloop needle beta\n",
    );
    const loop = recallMem({ cwd: root, query: "loop needle alpha" }).hits[0];
    expect(loop?.path).toBe(".trellis/research/loop-a.md");
    expect(loop?.status).toBe("superseded");
    expect(loop?.supersededBy).toBe(".trellis/research/loop-b.md");
    expect(loop?.lineageFault).toBe("cycle");
    expect(loop?.successorExcerpt).toBeUndefined();
  });

  it("does not read a successor outside the document source scope or a gitignored ordinary file", () => {
    write("src/hidden-rule.md", "# Hidden\n\nFINAL_RULE two attempts\n");
    write(".gitignore", "docs/ignored-rule.md\n");
    write("docs/ignored-rule.md", "# Ignored\n\nIGNORED_RULE two attempts\n");
    write(
      ".trellis/research/out-of-scope.md",
      "---\nstatus: superseded\nsuperseded_by: src/hidden-rule.md\n---\n\n# Old\n\nSOURCE_SCOPE_NEEDLE three\n",
    );
    write(
      ".trellis/research/gitignored.md",
      "---\nstatus: superseded\nsuperseded_by: docs/ignored-rule.md\n---\n\n# Old\n\nGITIGNORE_NEEDLE three\n",
    );
    const outside = recallMem({ cwd: root, query: "SOURCE_SCOPE_NEEDLE" });
    const ignored = recallMem({ cwd: root, query: "GITIGNORE_NEEDLE" });
    expect(JSON.stringify(outside.hits[0])).not.toContain("FINAL_RULE");
    expect(outside.hits[0]?.supersededBy).toBeUndefined();
    expect(outside.hits[0]?.lineageFault).toBe("missing-target");
    expect(JSON.stringify(ignored.hits[0])).not.toContain("IGNORED_RULE");
    expect(ignored.hits[0]?.supersededBy).toBeUndefined();
    expect(ignored.hits[0]?.lineageFault).toBe("missing-target");
    const outsideRead = readMemRefs({
      cwd: root,
      refs: outside.hits[0]?.ref ? [outside.hits[0].ref] : [],
    });
    expect(outsideRead.reads[0]?.supersededBy).toBe(
      outside.hits[0]?.supersededBy,
    );
    expect(outsideRead.reads[0]?.lineageFault).toBe(
      outside.hits[0]?.lineageFault,
    );
    expect(outsideRead.reads[0]?.text ?? "").not.toContain("FINAL_RULE");
  });

  it("still follows a gitignored successor inside .trellis spec, research, or workspace", () => {
    write(".gitignore", ".trellis/\n");
    write(
      ".trellis/research/kept.md",
      "# Kept\n\nKEPT_RULE two attempts\n",
    );
    write(
      ".trellis/research/old.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/kept.md\n---\n\n# Old\n\nKEPT_SCOPE_NEEDLE three\n",
    );
    const hit = recallMem({ cwd: root, query: "KEPT_SCOPE_NEEDLE" }).hits[0];
    expect(hit?.supersededBy).toBe(".trellis/research/kept.md");
    expect(hit?.successorExcerpt).toContain("KEPT_RULE");
    expect(hit?.lineageFault).toBeUndefined();
  });

  it("walks a replacement chain to the last current note for recall and read", () => {
    write(
      ".trellis/research/current.md",
      "# Current\n\nFINAL_CURRENT two attempts\n",
    );
    write(
      ".trellis/research/middle.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/current.md\n---\n\n# Middle\n\nMIDDLE_RULE still three\n",
    );
    write(
      ".trellis/research/parent.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/middle.md\n---\n\n# Parent\n\nCHAIN_NEEDLE three\n",
    );
    const hit = recallMem({ cwd: root, query: "CHAIN_NEEDLE" }).hits[0];
    const read = readMemRefs({
      cwd: root,
      refs: hit?.ref ? [hit.ref] : [],
    });
    expect(hit?.supersededBy).toBe(".trellis/research/current.md");
    expect(hit?.successorExcerpt).toContain("FINAL_CURRENT");
    expect(hit?.successorExcerpt).not.toContain("MIDDLE_RULE");
    expect(read.reads[0]?.supersededBy).toBe(hit?.supersededBy);
    expect(read.reads[0]?.lineageFault).toBe(hit?.lineageFault);
    expect(read.reads[0]?.status).toBe("superseded");
    expect(read.reads[0]?.text).not.toContain("FINAL_CURRENT");
    expect(read.reads[0]?.text).toContain("CHAIN_NEEDLE");
  });

  it("ranks a status-only superseded note after the current note with the same words", () => {
    write(
      ".trellis/research/current.md",
      "# Cap\n\ncallback retry limit is two\n",
    );
    write(
      ".trellis/research/old.md",
      "---\nstatus: superseded\n---\n\n# Cap\n\ncallback retry limit is two\n",
    );
    const newer = new Date("2026-10-16T00:00:00Z");
    fs.utimesSync(path.join(root, ".trellis/research/old.md"), newer, newer);
    const result = recallMem({
      cwd: root,
      query: "callback retry limit",
      limit: 2,
    });
    expect(result.hits[0]?.path).toBe(".trellis/research/current.md");
    expect(result.hits[0]?.status).toBeUndefined();
    expect(result.hits[1]?.status).toBe("superseded");
    expect(result.hits[1]?.supersededBy).toBeUndefined();
    expect(result.hits[1]?.lineageFault).toBeUndefined();
  });

  it("follows a successor reached by one in-repo link and ignores a gitignored or excluded one", () => {
    write("notes/visible.md", "# Visible\n\nLINKED_VISIBLE two attempts\n");
    write("docs/index.md", "[rule](../notes/visible.md)\n");
    write(
      ".trellis/research/linked.md",
      "---\nstatus: superseded\nsuperseded_by: notes/visible.md\n---\n\n# Old\n\nLINKED_NEEDLE three\n",
    );
    const linked = recallMem({ cwd: root, query: "LINKED_NEEDLE" }).hits[0];
    const linkedRead = readMemRefs({
      cwd: root,
      refs: linked?.ref ? [linked.ref] : [],
    });
    expect(linked?.supersededBy).toBe("notes/visible.md");
    expect(linked?.successorExcerpt).toContain("LINKED_VISIBLE");
    expect(linkedRead.reads[0]?.supersededBy).toBe(linked?.supersededBy);
    expect(linkedRead.reads[0]?.lineageFault).toBe(linked?.lineageFault);

    write(".gitignore", "notes/hidden.md\n");
    write("notes/hidden.md", "# Hidden\n\nLINKED_HIDDEN\n");
    write("docs/index.md", "[hidden](../notes/hidden.md)\n");
    write(
      ".trellis/research/ignored-link.md",
      "---\nstatus: superseded\nsuperseded_by: notes/hidden.md\n---\n\n# Old\n\nHIDDEN_LINK_NEEDLE three\n",
    );
    write(
      "node_modules/pkg/README.md",
      "# Dep\n\nNODE_MODULES_RULE\n",
    );
    write(
      ".trellis/research/excluded.md",
      "---\nstatus: superseded\nsuperseded_by: node_modules/pkg/README.md\n---\n\n# Old\n\nEXCLUDED_NEEDLE three\n",
    );
    const hidden = recallMem({ cwd: root, query: "HIDDEN_LINK_NEEDLE" });
    const excluded = recallMem({ cwd: root, query: "EXCLUDED_NEEDLE" });
    expect(hidden.hits[0]?.lineageFault).toBe("missing-target");
    expect(hidden.hits[0]?.supersededBy).toBeUndefined();
    expect(JSON.stringify(hidden.hits[0])).not.toContain("LINKED_HIDDEN");
    expect(excluded.hits[0]?.lineageFault).toBe("missing-target");
    expect(JSON.stringify(excluded.hits[0])).not.toContain("NODE_MODULES_RULE");
    for (const hit of [hidden.hits[0], excluded.hits[0]]) {
      const read = readMemRefs({
        cwd: root,
        refs: hit?.ref ? [hit.ref] : [],
      });
      expect(read.reads[0]?.lineageFault).toBe(hit?.lineageFault);
      expect(read.reads[0]?.supersededBy).toBe(hit?.supersededBy);
    }
  });

  it("reports the same fault for an external symlink on recall and read", () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "recall-lineage-"));
    try {
      fs.writeFileSync(path.join(outside, "note.md"), "OUTSIDE_SECRET\n");
      fs.mkdirSync(path.join(root, "docs"), { recursive: true });
      fs.symlinkSync(
        path.join(outside, "note.md"),
        path.join(root, "docs/alias.md"),
      );
      write(
        ".trellis/research/alias.md",
        "---\nstatus: superseded\nsuperseded_by: docs/alias.md\n---\n\n# Old\n\nALIAS_NEEDLE three\n",
      );
      const hit = recallMem({ cwd: root, query: "ALIAS_NEEDLE" }).hits[0];
      const read = readMemRefs({
        cwd: root,
        refs: hit?.ref ? [hit.ref] : [],
      });
      expect(hit?.lineageFault).toBe("missing-target");
      expect(hit?.supersededBy).toBeUndefined();
      expect(JSON.stringify(hit)).not.toContain("OUTSIDE_SECRET");
      expect(read.reads[0]?.lineageFault).toBe(hit?.lineageFault);
      expect(read.reads[0]?.supersededBy).toBeUndefined();
      expect(read.reads[0]?.text ?? "").not.toContain("OUTSIDE_SECRET");
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  it("does not let nested front matter change the whole note", () => {
    write(".trellis/research/other.md", "# Other\n\nNESTED_TARGET\n");
    write(
      ".trellis/research/current.md",
      "---\ntitle: cap\nmeta:\n  status: superseded\n  superseded_by: .trellis/research/other.md\n---\n\n# Cap\n\nNESTED_META_NEEDLE three\n",
    );
    const hit = recallMem({ cwd: root, query: "NESTED_META_NEEDLE" }).hits[0];
    expect(hit?.status).toBeUndefined();
    expect(hit?.supersededBy).toBeUndefined();
    expect(hit?.lineageFault).toBeUndefined();
    expect(JSON.stringify(hit)).not.toContain("NESTED_TARGET");
  });

  it("follows long chains to the final rule without naming an intermediate as current", () => {
    let previous = ".trellis/research/end.md";
    write(previous, "# End\n\nFAR_RULE\n");
    for (let i = 8; i >= 0; i--) {
      const rel = `.trellis/research/hop-${i}.md`;
      write(
        rel,
        `---\nstatus: superseded\nsuperseded_by: ${previous}\n---\n\n# Hop ${i}\n\nHOP_${i}_BODY\n`,
      );
      previous = rel;
    }
    const hit = recallMem({ cwd: root, query: "HOP_0_BODY" }).hits[0];
    expect(hit?.status).toBe("superseded");
    expect(hit?.supersededBy).toBe(".trellis/research/end.md");
    expect(hit?.successorExcerpt).toContain("FAR_RULE");
    expect(hit?.lineageFault).toBeUndefined();
  });

  it("does not stop on the intermediate note when that note points further", () => {
    write(
      ".trellis/research/grandchild.md",
      "# Grandchild\n\nGRANDCHILD_ONLY\n",
    );
    write(
      ".trellis/research/child.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/grandchild.md\n---\n\n# Child\n\nCAP_TWO_ATTEMPTS\n",
    );
    write(
      ".trellis/research/parent.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/child.md\n---\n\n# Parent\n\nOLD_THREE_RETRIES\n",
    );
    const hit = recallMem({ cwd: root, query: "OLD_THREE_RETRIES" }).hits[0];
    const read = readMemRefs({
      cwd: root,
      refs: hit?.ref ? [hit.ref] : [],
    });
    expect(hit?.supersededBy).toBe(".trellis/research/grandchild.md");
    expect(hit?.successorExcerpt).toContain("GRANDCHILD_ONLY");
    expect(hit?.successorExcerpt).not.toContain("CAP_TWO_ATTEMPTS");
    expect(read.reads[0]?.supersededBy).toBe(hit?.supersededBy);
    expect(read.reads[0]?.lineageFault).toBe(hit?.lineageFault);
  });

  it("leaves dialogue and journal identity unmarked when a note is superseded", () => {
    write(
      ".trellis/research/new-cap.md",
      "# Cap\n\nThe provider cap is two attempts.\n",
    );
    write(
      ".trellis/research/old-cap.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/new-cap.md\n---\n\n# Cap\n\nCallback retries at most three.\n",
    );
    write(
      ".trellis/workspace/tester/journal-1.md",
      "# Journal\n\nCallback retries at most three.\n",
    );
    vi.mocked(MEM_PLATFORMS.claude.list).mockReturnValue([
      {
        id: "old-dialogue",
        platform: "claude",
        cwd: root,
        filePath: "synthetic",
      },
    ]);
    vi.spyOn(MEM_PLATFORMS.claude, "extract").mockReturnValue([
      { role: "assistant", text: "Callback retries at most three." },
    ]);
    const result = recallMem({
      source: "all",
      cwd: root,
      query: "callback retries three",
      limit: 6,
    });
    const dialogue = result.hits.find((hit) => hit.sessionId === "old-dialogue");
    const journal = result.hits.find((hit) =>
      hit.path?.endsWith("journal-1.md"),
    );
    expect(dialogue?.status).toBeUndefined();
    expect(dialogue?.supersededBy).toBeUndefined();
    expect(journal?.status).toBeUndefined();
    expect(journal?.supersededBy).toBeUndefined();
    expect(
      result.hits.find((hit) => hit.path === ".trellis/research/old-cap.md")
        ?.status,
    ).toBe("superseded");
  });

  it("accepts a heading/preamble lineage mark without YAML front matter", () => {
    write(".trellis/research/next.md", "# Next\n\nactive needle body\n");
    write(
      ".trellis/research/prior.md",
      "# Superseded\nstatus: superseded\nsuperseded_by: .trellis/research/next.md\n\n# Prior\n\nprior needle body\n",
    );
    const hit = recallMem({ cwd: root, query: "prior needle" }).hits.find(
      (item) => item.path === ".trellis/research/prior.md",
    );
    expect(hit?.status).toBe("superseded");
    expect(hit?.supersededBy).toBe(".trellis/research/next.md");
  });

  it("ignores a missing or escaping superseded_by path without crashing", () => {
    write(
      ".trellis/research/orphan.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/research/does-not-exist.md\n---\n\n# Orphan\n\norphan needle\n",
    );
    write(
      ".trellis/research/escape.md",
      "---\nsuperseded_by: ../../etc/passwd\n---\n\n# Escape\n\nescape needle\n",
    );
    const orphan = recallMem({ cwd: root, query: "orphan needle" });
    expect(orphan.hits[0]?.status).toBe("superseded");
    expect(orphan.hits[0]?.supersededBy).toBeUndefined();
    expect(orphan.hits[0]?.lineageFault).toBe("missing-target");
    const escape = recallMem({ cwd: root, query: "escape needle" });
    expect(escape.hits[0]?.status).toBeUndefined();
    expect(escape.hits[0]?.supersededBy).toBeUndefined();
    expect(escape.hits[0]?.lineageFault).toBe("escapes-project");
    expect(resolveSupersededBy(root, "../secret.md")).toBeUndefined();
    expect(resolveSupersededBy(root, "/etc/passwd")).toBeUndefined();
    expect(
      parseDocLineage("---\nsuperseded_by: ../outside.md\n---\n", root)
        .superseded,
    ).toBe(false);
  });

  it("marks a partial overlap as weak and prefers full coverage", () => {
    write("docs/full.md", "# Full\n\nThe upload size limit is 25 MB.\n");
    write("docs/partial.md", "# Partial\n\nThe upload failed.\n");
    const result = recallMem({
      query: "upload size limit",
      cwd: root,
      limit: 3,
    });
    const full = result.hits.find((h) => h.path === "docs/full.md");
    const partial = result.hits.find((h) => h.path === "docs/partial.md");
    expect(full?.strength).toBe("strong");
    expect(partial).toBeUndefined();
  });

  it("falls back to one weak match when nothing covers the whole query", () => {
    write("docs/partial.md", "# Partial\n\nThe upload failed.\n");
    const result = recallMem({ query: "upload size limit", cwd: root });
    expect(result.hits).toHaveLength(1);
    expect(result.hits[0]?.strength).toBe("weak");
  });

  it("reports no match instead of inventing one", () => {
    write("docs/guide.md", "# Guide\n\nNothing relevant here.\n");
    const result = recallMem({ query: "kubernetes operator", cwd: root });
    expect(result.hits).toEqual([]);
    expect(result.incomplete).toBe(false);
  });

  it("expands a doc ref back to its source", () => {
    write("docs/limits.md", "# Limits\n\nThe upload size limit is 25 MB.\n");
    const result = recallMem({ query: "upload size", cwd: root });
    const ref = result.hits[0]?.ref;
    expect(ref).toBeDefined();
    const read = readMemRefs({ refs: [ref ?? ""], cwd: root });
    expect(read.reads[0]?.text).toContain("25 MB");
    expect(read.warnings).toEqual([]);
  });

  it("refuses a ref that escapes the project", () => {
    const read = readMemRefs({ refs: ["doc:../secret.md:1"], cwd: root });
    expect(read.reads).toEqual([]);
    expect(read.warnings[0]?.code).toBe("ref-invalid");
  });
});

function docRef(rel: string): string {
  return `doc:v1:${Buffer.from(JSON.stringify({ kind: "doc", path: rel, start: 0, end: 1, hash: "0".repeat(24) })).toString("base64url")}`;
}

describe("review regressions: source boundaries and evidence", () => {
  it("locates a declared successor chain after explicit cancellation", () => {
    write(".trellis/spec/retention.md",
      "---\nstatus: superseded\nsuperseded_by: docs/retention-new.md\n---\n\n# Cedar retention\nThirty days.\n");
    write("docs/retention-new.md",
      "---\nstatus: superseded\nsuperseded_by: docs/retention-current.md\n---\n\n# Intermediate\nFourteen days.\n");
    write("docs/retention-current.md", "# Current\nSeven days.\n");
    const cancelled = (rel: string) => rel === "docs";
    const result = recallMem({ cwd: root, query: "cedar retention", cancelled });
    const hit = result.hits[0];
    expect(result.incomplete).toBe(true);
    expect(result.warnings.filter(w => w.code === "doc-search-incomplete")).toHaveLength(1);
    expect(hit?.path).toBe(".trellis/spec/retention.md");
    expect(hit?.supersededBy).toBe("docs/retention-current.md");
    expect(hit?.successorExcerpt).toContain("Seven days.");
    expect(hit?.lineageFault).toBeUndefined();
    expect(result.hits).toHaveLength(1);
    const read = readMemRefs({ cwd: root, refs: [hit?.ref ?? ""] }).reads[0];
    expect(read?.changed).toBe(false);
    expect(read?.supersededBy).toBe(hit?.supersededBy);
    expect(read?.lineageFault).toBeUndefined();
  });

  it.each([
    ["docs/absent.md", "missing-target"],
    ["docs/ignored.md", "missing-target"],
    ["notes/unverified.md", "bounded"],
    ["docs/cycle.md", "cycle"],
  ])("classifies successor %s after discovery is cancelled", (target, fault) => {
    write(".gitignore", ".trellis/\ndocs/ignored.md\n");
    write(".trellis/spec/retention.md",
      `---\nstatus: superseded\nsuperseded_by: ${target}\n---\n\n# Cedar retention\nThirty days.\n`);
    write("docs/ignored.md", "Excluded rule");
    write("notes/unverified.md", "Indirect rule");
    write("docs/index.md", "[rule](../notes/unverified.md)");
    write("docs/cycle.md",
      "---\nstatus: superseded\nsuperseded_by: .trellis/spec/retention.md\n---\n\n# Cycle\n");
    const cancelled = (rel: string) => rel === "docs";
    const result = recallMem({ cwd: root, query: "cedar retention", cancelled });
    const hit = result.hits[0];
    expect(result.incomplete).toBe(true);
    expect(result.warnings.filter(w => w.code === "doc-search-incomplete")).toHaveLength(1);
    expect(hit?.path).toBe(".trellis/spec/retention.md");
    expect(hit?.lineageFault).toBe(fault);
    expect(hit?.successorExcerpt).toBeUndefined();
    const read = readMemRefs({ cwd: root, cancelled, refs: [hit?.ref ?? ""] }).reads[0];
    expect(read?.lineageFault).toBe(fault);
    expect(read?.changed).toBe(false);
  });

  it.each([
    ["notes/结论.md", "notes/结论.md"],
    ["notes/%E7%BB%93%E8%AE%BA.md#scope", "notes/结论.md"],
    ["notes/结论%201.md", "notes/结论 1.md"],
    ['<notes/结论 1.md> "evidence"', "notes/结论 1.md"],
    ["notes/file%23a%2520.mdx", "notes/file#a%20.mdx"],
  ])("discovers and rechecks a local Markdown destination %s", (destination, file) => {
    write("README.md", "[conclusion](" + destination + ")");
    write(file, "KestrelVerify\n[more](other.md)");
    write("notes/other.md", "SecondHopReceipt");
    const result = recallMem({ cwd: root, query: "KestrelVerify" });
    expect(result.hits.map((hit) => hit.path)).toEqual([file]);
    const refs = [result.hits[0].ref];
    expect(readMemRefs({ cwd: root, refs }).reads[0]).toMatchObject({ path: file, changed: false });
    expect(discoverDocs(root).docs.map((doc) => doc.relPath)).not.toContain("notes/other.md");
    write("README.md", "# Link removed");
    expect(readMemRefs({ cwd: root, refs }).reads).toEqual([]);
  });

  it("keeps invalid, ignored, unrelated and out-of-scope paths out of decoded links", () => {
    write(".gitignore", "notes/hidden file.md\n");
    write("notes/hidden file.md", "Ignored");
    write("notes/other.md", "Unlinked");
    write(".trellis/work/plan.md", "Task only");
    write("README.md", [
      "[invalid](notes/%FF.md)", "[ignored](notes/hidden%20file.md)",
      "[other](https%3A%2F%2Fexample.org/notes/other.md)",
      "[absolute](" + encodeURI(path.join(root, "notes/other.md")) + ")",
      "[task](%2Etrellis/work/plan.md)", "[invalid](notes/bad%00path.md)",
      "[valid](notes/real%20file.md)",
    ].join("\n"));
    write("notes/real file.md", "Local");
    expect(discoverDocs(root).docs.map((doc) => doc.relPath).sort())
      .toEqual(["README.md", "notes/real file.md"]);
  });

  it("rechecks a known document and its one-hop link even when a legacy lookup is cancelled", () => {
    write("docs/release.md", "# ReleaseLocator\n[receipt](../notes/receipt.md)\n");
    write("notes/receipt.md", "# SignedReceipt\nThis decision was accepted.\n");
    const direct = recallMem({ cwd: root, query: "ReleaseLocator" }).hits[0]?.ref ?? "";
    const linked = recallMem({ cwd: root, query: "SignedReceipt" }).hits[0]?.ref ?? "";
    // Earlier v1 refs have no link provenance; validate those via discovery.
    const legacy = JSON.parse(Buffer.from(linked.slice("doc:v1:".length), "base64url").toString()) as Record<string, unknown>;
    delete legacy.linkedFrom;
    const oldRef = `doc:v1:${Buffer.from(JSON.stringify(legacy)).toString("base64url")}`;
    expect(readMemRefs({ cwd: root, refs: [oldRef] }).reads[0]?.path).toBe("notes/receipt.md");
    for (let i = 0; i < 1001; i++) write(`.trellis/research/filler-${i}.md`, "unrelated");

    const expanded = readMemRefs({ cwd: root, refs: [direct, linked] });
    expect(expanded.reads.map(r => r.path)).toEqual(["docs/release.md", "notes/receipt.md"]);
    expect(expanded.warnings).toEqual([]);
    const partial = readMemRefs({ cwd: root, refs: [oldRef, docRef("docs/gone.md")], cancelled: rel => rel === "docs" });
    expect(partial.reads).toEqual([]);
    expect(partial.warnings.map(w => w.code)).toEqual([
      "doc-search-incomplete", "ref-scope-unverified", "ref-outside-project",
    ]);

    write("docs/release.md", "# ReleaseLocator\nThe receipt link was removed.\n");
    const changed = readMemRefs({ cwd: root, refs: [direct, linked] });
    expect(changed.reads).toMatchObject([{ path: "docs/release.md", changed: true, text: "" }]);
    write("docs/release.md", "[receipt](../notes/receipt.md)");
    write(".gitignore", "docs/release.md\n");
    expect(readMemRefs({ cwd: root, refs: [direct, linked] }).reads).toEqual([]);
  });

  it("revalidates surviving direct and linked sources when a recorded alias disappears", () => {
    write("docs/rule.md", "DirectReceipt");
    write("notes/rule.md", "LinkedReceipt");
    fs.symlinkSync("docs/rule.md", path.join(root, "README.md"));
    fs.symlinkSync("../notes/rule.md", path.join(root, "docs/alias.md"));
    const direct = recallMem({ cwd: root, query: "DirectReceipt" }).hits[0]?.ref ?? "";
    const linked = recallMem({ cwd: root, query: "LinkedReceipt" }).hits[0]?.ref ?? "";
    fs.unlinkSync(path.join(root, "README.md"));
    fs.unlinkSync(path.join(root, "docs/alias.md"));
    write("README.md", "[receipt](notes/rule.md)");
    expect(readMemRefs({ cwd: root, refs: [direct, linked] }).reads.map(r => r.path))
      .toEqual(["docs/rule.md", "notes/rule.md"]);
    write("README.md", "No receipt");
    expect(readMemRefs({ cwd: root, refs: [linked] }).reads).toEqual([]);
    fs.unlinkSync(path.join(root, "docs/rule.md"));
    fs.symlinkSync("../notes/rule.md", path.join(root, "docs/rule.md"));
    expect(readMemRefs({ cwd: root, refs: [direct] }).reads[0])
      .toMatchObject({ path: "docs/rule.md", changed: true, text: "" });
  });

  it("only accepts a recorded edge from a directly admitted seed", () => {
    write("docs/index.md", "[note](../notes/linked.md)");
    write("notes/linked.md", "[other](other.md)");
    write("notes/other.md", "Second-level material");
    const forged = `doc:v1:${Buffer.from(JSON.stringify({
      kind: "doc", path: "notes/other.md", linkedFrom: "notes/linked.md",
      start: 0, end: 1, hash: "0".repeat(24),
    })).toString("base64url")}`;
    expect(readMemRefs({ cwd: root, refs: [forged] }).reads).toEqual([]);
  });

  it("applies ignore and exclusion policy to links, root files and aliases", () => {
    write(".gitignore", "docs/private.md\nCLAUDE.md\n");
    write("docs/private.md", "secret notes");
    write("CLAUDE.md", "ignored root");
    write("node_modules/pkg/README.md", "dependency");
    write(".hidden/note.md", "hidden");
    write(
      "README_CN.md",
      "[private](docs/private.md) [dep](node_modules/pkg/README.md) [hidden](.hidden/note.md)",
    );
    fs.symlinkSync(
      path.join(root, "docs/private.md"),
      path.join(root, "docs/alias.md"),
    );
    expect(discoverDocs(root).docs.map((d) => d.relPath)).toEqual([
      "README_CN.md",
    ]);
  });

  it("rejects external symlinks and arbitrary files through versioned read refs", () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "recall-outside-"));
    try {
      fs.writeFileSync(path.join(outside, "note.md"), "outside");
      write(".env", "SYNTHETIC_ENV");
      fs.symlinkSync(
        path.join(outside, "note.md"),
        path.join(root, "README.md"),
      );
      const result = readMemRefs({
        cwd: root,
        refs: [docRef("README.md"), docRef(".env"), docRef("../note.md")],
      });
      expect(result.reads).toEqual([]);
      expect(result.warnings).toHaveLength(3);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  it("rejects a previously discovered file replaced by an external symlink", () => {
    write("docs/rule.md", "approved refund");
    const ref =
      recallMem({ cwd: root, query: "approved refund" }).hits[0]?.ref ?? "";
    const outside = fs.mkdtempSync(
      path.join(os.tmpdir(), "recall-replacement-"),
    );
    try {
      fs.writeFileSync(path.join(outside, "note.md"), "outside");
      fs.unlinkSync(path.join(root, "docs/rule.md"));
      fs.symlinkSync(
        path.join(outside, "note.md"),
        path.join(root, "docs/rule.md"),
      );
      expect(readMemRefs({ cwd: root, refs: [ref] }).reads).toEqual([]);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  it("expands the actual late evidence instead of the first token occurrence", () => {
    write(
      "docs/decision.md",
      "# Intro\nalpha\n" +
        "filler\n".repeat(100) +
        "# Decision\nalpha beta RELEASE_ALLOWED",
    );
    const hit = recallMem({ cwd: root, query: "alpha beta" }).hits[0];
    expect(hit?.section).toBe("Decision");
    expect(hit?.line).toBeGreaterThan(100);
    const read = readMemRefs({ cwd: root, refs: [hit?.ref ?? ""] });
    expect(read.reads[0]?.text).toContain("RELEASE_ALLOWED");
  });

  it("keeps distant old and current sections in one hit and expands both from its ref", () => {
    const relative = "docs/history.md";
    const old = "OrbitCallback retry policy: 9 attempts were proposed and rejected.";
    const current = "OrbitCallback allows at most 4 total attempts. Permanent failures allow 1 attempt.";
    const text = `# Callback history\n## Rejected\n${old}\n` +
      "historical background\n".repeat(500) + `\n## Current\n${current}\n`;
    write(relative, text);
    const result = recallMem({ cwd: root, query: "OrbitCallback retry policy" });
    expect(result.hits).toHaveLength(1);
    expect(result.truncated).toBe(true);
    const { excerpt, ref } = result.hits[0];
    expect(excerpt).toContain(old);
    expect(excerpt).toContain(current);
    const currentLine = text.slice(0, text.indexOf(current)).split("\n").length;
    expect(excerpt).toContain(`[line ${currentLine}]`);
    const expanded = readMemRefs({ cwd: root, refs: [ref] });
    expect(expanded.reads[0]?.text).toContain(old);
    expect(expanded.reads[0]?.text).toContain(current);
    expect(expanded.truncated).toBe(true);

    const legacy = JSON.parse(Buffer.from(ref.split(":")[2], "base64url").toString()) as {
      secondary?: unknown;
    };
    delete legacy.secondary;
    const oldRef = `doc:v1:${Buffer.from(JSON.stringify(legacy)).toString("base64url")}`;
    expect(readMemRefs({ cwd: root, refs: [oldRef] }).reads[0]?.text).toContain(old);

    write(relative, text.replace("4 total", "3 total"));
    const changed = readMemRefs({ cwd: root, refs: [ref] });
    expect(changed.reads[0]).toMatchObject({ changed: true, text: "" });
  });

  it("keeps ancestor qualifications and labels fenced examples with their actual heading", () => {
    const oldScope = "These examples were rejected and only apply to v1.";
    write(
      "docs/history.md",
      `# Callback history\n## Old examples\n${oldScope}\n\n### Earlier example\n` +
        "```markdown\n## callback retry policy\nUse 9 attempts.\n```\n" +
        "\n## History\n" + "background\n".repeat(500) +
        "\n## Current\nOrbitCallback retries are capped at 4 attempts.\n",
    );
    const hit = recallMem({ cwd: root, query: "OrbitCallback callback retry policy" }).hits[0];
    expect(hit?.section).toBe("Earlier example");
    expect(hit?.excerpt).toContain(oldScope);
    expect(hit?.excerpt).toContain("Use 9 attempts");
    expect(hit?.excerpt).toContain("capped at 4 attempts");
    const expanded = readMemRefs({ cwd: root, refs: [hit.ref] });
    expect(expanded.reads[0]?.text).toContain(oldScope);
    expect(expanded.reads[0]?.text).toContain("capped at 4 attempts");
    expect(readMemRefs({ cwd: root, refs: [hit.ref], maxChars: 275 }).truncated).toBe(true);
  });

  it("marks same-line-count replacement as changed and does not return unrelated evidence", () => {
    write("docs/decision.md", "# Decision\n\nPayment refund approved.");
    const hit = recallMem({ cwd: root, query: "Payment refund" }).hits[0];
    write("docs/decision.md", "# Decision\n\nUnrelated replacement.");
    const result = readMemRefs({ cwd: root, refs: [hit?.ref ?? ""] });
    expect(result.reads[0]?.changed).toBe(true);
    expect(result.reads[0]?.text).toBe("");
    expect(result.warnings.some((w) => w.code === "ref-changed")).toBe(true);
  });

  it("reports moved or deleted sources without throwing", () => {
    write("docs/decision.md", "refund approved");
    const ref = recallMem({ cwd: root, query: "refund" }).hits[0]?.ref ?? "";
    fs.renameSync(
      path.join(root, "docs/decision.md"),
      path.join(root, "docs/moved.md"),
    );
    const result = readMemRefs({ cwd: root, refs: [ref] });
    expect(result.reads).toEqual([]);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it("ranks greater query coverage ahead of three first-token-only candidates", () => {
    for (let i = 0; i < 3; i++) write(`docs/a${i}.md`, "alpha");
    write("docs/z.md", "alpha beta");
    const result = recallMem({ cwd: root, query: "alpha beta gamma" });
    expect(result.hits[0]?.path).toBe("docs/z.md");
    expect(result.hits[0]?.strength).toBe("weak");
    expect(result.incomplete).toBe(false);
    expect(result.truncated).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it("keeps no-shared-word lexical misses explicit", () => {
    write("docs/payment.md", "避免重复扣款");
    expect(recallMem({ cwd: root, query: "幂等" }).hits).toEqual([]);
  });

  it("honors the complete evidence record budget including refs", () => {
    write("docs/long.md", "needle " + "padding ".repeat(300));
    for (const maxChars of [0, 10, 400, 800]) {
      const result = recallMem({ cwd: root, query: "needle", maxChars });
      expect(
        result.hits.reduce((n, h) => n + JSON.stringify(h).length, 0),
      ).toBeLessThanOrEqual(maxChars);
      if (maxChars < 800) expect(result.truncated).toBe(true);
    }
  });

  it("applies read budget across a batch, not once per ref", () => {
    write("docs/a.md", "needle " + "abc ".repeat(1000));
    write("docs/b.md", "needle " + "def ".repeat(1000));
    const refs = recallMem({ cwd: root, query: "needle" }).hits.map(
      (h) => h.ref,
    );
    const result = readMemRefs({ cwd: root, refs, maxChars: 1000 });
    expect(result.reads).toHaveLength(2);
    expect(result.reads.every((r) => r.text.includes("needle"))).toBe(true);
    expect(
      result.reads.reduce((n, r) => n + JSON.stringify(r).length, 0),
    ).toBeLessThanOrEqual(1000);
    expect(result.truncated).toBe(true);
  });

  it("maps compatibility ligatures and combining sequences to original offsets", () => {
    for (const prefix of [
      "ﬃ".repeat(300),
      "e\u0301".repeat(300),
      "Ａ".repeat(300),
    ]) {
      const text = prefix + " TARGET_DECISION " + "x".repeat(500);
      const w = excerptAround(text, ["target_decision"], 80);
      expect(w.excerpt).toContain("TARGET_DECISION");
      expect(text.slice(w.anchorStart, w.anchorEnd)).toBe("TARGET_DECISION");
      expect(w.excerpt.length).toBeLessThanOrEqual(80);
    }
  });

  it("matches past the old byte and query limits, preserving split UTF-8", () => {
    const text = "a".repeat(16 * 65536 - 1) + "订单签名 Kestrel775";
    write("docs/large.md", text);
    const result = recallMem({ cwd: root, query: "unused ".repeat(330) + "Kestrel775" });
    expect(result.incomplete).toBe(false);
    expect(result.warnings).toEqual([]);
    expect(result.hits[0]?.excerpt).toContain("订单签名 Kestrel775");
    const read = readMemRefs({ cwd: root, refs: [result.hits[0].ref] });
    expect(read.reads[0].text).toContain("订单签名 Kestrel775");
  });

  it("reports invalid refs rather than silently returning nothing", () => {
    const result = readMemRefs({
      cwd: root,
      refs: ["doc:v1:broken", "session:bad", "nonsense"],
    });
    expect(result.reads).toEqual([]);
    expect(result.warnings).toHaveLength(3);
  });

  it("preserves a dialogue hit when a preceding turn exceeds the entire read budget", () => {
    vi.mocked(MEM_PLATFORMS.claude.list).mockReturnValue([
      {
        id: "synthetic",
        platform: "claude",
        cwd: root,
        filePath: "synthetic.jsonl",
      },
    ]);
    const extract = vi.spyOn(MEM_PLATFORMS.claude, "extract").mockReturnValue([
      { role: "user", text: "background ".repeat(1000) },
      { role: "assistant", text: "needle CONFIRMED_DECISION" },
      { role: "user", text: "Only for test accounts." },
    ]);
    const ref = recallMem({ source: "history", cwd: root, query: "needle" }).hits[0]?.ref ?? "";
    const result = readMemRefs({ cwd: root, refs: [ref] });
    expect(result.reads[0]?.text).toContain(
      "assistant: needle CONFIRMED_DECISION",
    );
    expect(result.reads[0]?.text).toContain("user: Only for test accounts.");
    expect(result.reads[0]?.truncated).toBe(true);
    extract.mockReturnValue([{ role: "user", text: "rewritten conversation" }]);
    expect(readMemRefs({ cwd: root, refs: [ref] }).reads[0]?.changed).toBe(
      true,
    );
  });
  it("refuses a session ref from another project even when its id is known", () => {
    vi.mocked(MEM_PLATFORMS.claude.list).mockReturnValue([
      {
        id: "foreign",
        platform: "claude",
        cwd: root + "-other",
        filePath: "foreign.jsonl",
      },
    ]);
    const extract = vi.spyOn(MEM_PLATFORMS.claude, "extract");
    const ref =
      "session:v1:" +
      Buffer.from(
        JSON.stringify({
          kind: "session",
          platform: "claude",
          id: "foreign",
          turn: 0,
          start: 0,
          end: 1,
          hash: "0".repeat(24),
        }),
      ).toString("base64url");
    const result = readMemRefs({ cwd: root, refs: [ref] });
    expect(result.reads).toEqual([]);
    expect(result.warnings.some((w) => w.code === "ref-missing")).toBe(true);
    expect(extract).not.toHaveBeenCalled();
  });

  it("keeps the lexical fallback and original offsets without Intl.Segmenter", async () => {
    const original = Intl.Segmenter;
    try {
      Object.defineProperty(Intl, "Segmenter", {
        configurable: true,
        writable: true,
        value: undefined,
      });
      vi.resetModules();
      const fallback = await import("../../src/mem/lexical.js");
      expect(fallback.queryTerms("支付接口幂等性")).toContain("幂等");
      expect(
        fallback.excerptAround(
          "e\u0301".repeat(100) + " TARGET " + "end".repeat(100),
          ["target"],
          40,
        ).excerpt,
      ).toContain("TARGET");
    } finally {
      Object.defineProperty(Intl, "Segmenter", {
        configurable: true,
        writable: true,
        value: original,
      });
      vi.resetModules();
    }
  });
});

describe("progressive document recall", () => {
  const journal = ".trellis/workspace/dev/journal-2.md";
  const rule = "docs/policy.md";
  const query = "Cedar checkout retention";
  const current = "# Policy\n## Signed orders\nCedar checkout retention is 30 days.\n## Fees\nSeparate billing terms.";
  const event = "更正。签名订单只保留 7 天，未签名订单不保留。";
  const link = "[依据](../../../docs/policy.md#signed-orders)";

  it.each(["Cedar ", ""])("pairs an incoming note (%s) before the first page without inferring supersession", prefix => {
    write(rule, current);
    write(journal, `# 核对结果\n${prefix}${event}${link}`);
    const result = recallMem({ cwd: root, query });
    expect(result.hits.map(h => h.path)).toEqual([rule, journal]);
    expect(result.hits[0].excerpt).toContain("30 days");
    expect(result.hits[1]).toMatchObject({ strength: "weak", relatedTo: rule });
    expect(result.hits[1].excerpt).toContain(event);
    expect(result.hits.every(h => !h.status && !h.supersededBy)).toBe(true);
    write(journal, event);
    expect(recallMem({ cwd: root, query }).hits.map(h => h.path)).toEqual([rule]);
  });

  it("keeps the related section ahead of links to other sections and repeated speculation", () => {
    write(rule, current);
    write(".trellis/workspace/dev/journal-1.md", "# Other\nCedar fees [prices](../../../docs/policy.md#fees)");
    write(journal, "# Correction\n" + event + link);
    for (let i = 0; i < 12; i++)
      write(`.trellis/research/example-${i}.md`, `# Draft\n${query} was thirty days for sample ${i}. [fees](../../docs/policy.md#fees)`);
    const result = recallMem({ cwd: root, query, limit: 2 });
    expect(result.hits.map(h => h.path)).toEqual([rule, journal]);
    expect(result.hits[1].relatedTo).toBe(rule);
    expect(result.hits[1].excerpt).toContain(event);
    expect(result.next).toBeTruthy();
    expect(recallMem({ cwd: root, query: ".trellis/research/example-8.md" }).hits[0].path)
      .toBe(".trellis/research/example-8.md");
  });

  it("keeps a parent link after nesting the rule without promoting sibling sections", () => {
    write(rule, current.replace(query, "### Exceptions\nOther cases.\n### Scope\n#### Current rule\n" + query));
    write(journal, event + link);
    write(".trellis/research/prices.md", "税费另算。[依据](../../docs/policy.md#fees)");
    write(".trellis/research/exceptions.md", "另有例外。[依据](../../docs/policy.md#exceptions)");
    const found = recallMem({ cwd: root, query });
    expect(found.totalHits).toBe(2);
    expect(found.hits.map(h => h.path)).toEqual([rule, journal]);
    expect(found.hits[1]).toMatchObject({ relatedTo: rule, strength: "weak" });
    expect(found.hits[1].excerpt).toContain(event);
    expect(found.hits.every(h => !h.status && !h.supersededBy)).toBe(true);
  });

  it("finds a guide's focused section among scattered mentions and partial draft titles", () => {
    const topic = "station report timezone";
    const guide = "docs/export.md";
    write("docs/a.md", "# Station\nCheck status.\n## Report\nUse CSV.\n## Timezone\nLocal.");
    for (let i = 0; i < 4; i++)
      write(`.trellis/research/draft-${i}.md`, `# Station report\nTimezone undecided in draft ${i}.`);
    write(guide, "# Export guide\n## Report settings\nEach station report uses the\nsite timezone.");
    const first = recallMem({ cwd: root, query: topic, limit: 1 });
    expect(first.hits[0]).toMatchObject({ path: guide, excerpt: expect.stringContaining("site timezone") });
    expect(first.totalHits).toBe(6);
    expect(recallMem({ cwd: root, query: ".trellis/research/draft-2.md" }).hits[0].path)
      .toBe(".trellis/research/draft-2.md");
  });

  it("keeps a rule and its original research reachable after replacing copied text with a link", () => {
    const owner = ".trellis/spec/partner/receipt.md";
    const topic = ".trellis/research/window.md";
    write(owner, [
      "# Cedar 合作方回执", "## 自动投递", "适用于 Cedar v1、v2。",
      "签名有效且幂等的 v2 blue 总共 4 次。参见[更正](../../workspace/dev/journal-2.md#session-2-窗口复核)。",
      "## 人工重发", "自动投递不影响人工审批。",
    ].join("\n"));
    write(".trellis/spec/partner/index.md", "# Partners\n- [Cedar 回执](receipt.md) 约定自动投递和人工边界。");
    write("docs/setup.md", "# 接入\nCedar 回执见[自动投递规则](../" + owner + "#自动投递)。");
    write(topic, "# Cedar 回执的自动投递窗口\n## 试点\n曾放宽至七次。现行规则见[约定](../spec/partner/receipt.md#自动投递)。");
    write(journal, "## Session 2: 窗口复核\n更正[自动投递](../../spec/partner/receipt.md#自动投递)。\n## Session 3: 排版\nCedar 回执自动投递。");
    const current = recallMem({ cwd: root, query: "Cedar 回执 自动投递" }).hits;
    expect(current[0]).toMatchObject({ path: owner, excerpt: expect.stringContaining("4 次") });
    expect(current[1]).toMatchObject({ path: journal, relatedTo: owner });
    const research = recallMem({ cwd: root, query: "Cedar 自动投递窗口" }).hits;
    expect(research.map(hit => hit.path)).toContain(topic);
  });

  it.each(["# Cedar\n## Invoice", "# Cedar invoice"])("keeps the citation specific to a child of %s", heading => {
    write("docs/other.md", "# Cedar\n## Invoice\nCheck totals.\n## Dispatch\nCedar shipment history.");
    write(".trellis/research/draft.md", "# Cedar invoice dispatch\nDraft for discussion.");
    write(journal, "Updated exception. [See rule](../../../docs/policy.md#dispatch)");
    write(".trellis/research/prices.md", "Other details. [Unrelated](../../docs/policy.md#prices)");
    write(rule, heading + "\n#### Dispatch\nUse the signed service.\n#### Prices\nTax included.");
    const result = recallMem({ cwd: root, query: "Cedar invoice dispatch" });
    expect(result.hits[0].path).toBe(rule);
    expect(result.hits[1]).toMatchObject({ path: journal, relatedTo: rule });
    expect(result.totalHits).toBe(4);
  });

  it("recognizes a complete subheading in an ordinary note, excluding examples in fences", () => {
    write("docs/intro.md", "# Formatting\nExample for the catalogue.\n~~~md\n## 月报 导出 范围\n~~~\n");
    write(".trellis/spec/other.md", "# 月报\n导出字段如下。\n## 其他\n范围未定。");
    const note = ".trellis/research/field-notes.md";
    write(note, "# 对账手册\n## 数据来源\n### 月报导出范围\n仅限已经确认的站点。");
    const result = recallMem({ cwd: root, query: "月报 导出 范围" });
    expect(result.hits[0]).toMatchObject({ path: note, excerpt: expect.stringContaining("仅限已经确认") });
  });

  it("keeps distinct accounts of the same section beside the source despite exact draft titles", () => {
    const policy = ".trellis/research/pickup.md";
    const topic = "Harbor parcel pickup";
    write(policy, "# Operations\n## Signed consignments\n### Timetable\nHarbor parcel pickup runs on Tuesdays.");
    const anchor = "[手册](../../research/pickup.md#signed-consignments)";
    const invoices = ".trellis/workspace/dev/journal-1.md";
    write(invoices, "发票按月核对。" + anchor);
    write(".trellis/workspace/audit/journal-1.md", "发票按月核对。" + anchor);
    write(journal, "已核实的包裹改为周四提取。" + anchor);
    for (let i = 0; i < 4; i++) write(`docs/draft-${i}.md`, `# ${topic}\n${topic} draft ${i}.`);
    const found = recallMem({ cwd: root, query: topic });
    expect(found.hits[0].path).toBe(policy);
    expect(found.hits.map(h => h.path)).toContain(journal);
    expect(found.hits.filter(h => h.excerpt.includes("发票按月核对"))).toHaveLength(1);
    expect(found.hits.slice(1).every(h => h.relatedTo === policy)).toBe(true);
    expect(found.hits.every(h => !h.status && !h.supersededBy)).toBe(true);
    expect(recallMem({ cwd: root, query: "docs/draft-2.md" }).hits[0].path).toBe("docs/draft-2.md");
    expect(found.totalHits).toBe(8);
    expect(recallMem({ cwd: root, query: topic, continuation: found.next }).hits[0].path)
      .toMatch(/^docs\/draft-/);
  });

  it("keeps a cited topic ahead of a broad section link to a less specific document", () => {
    write("docs/restore.md", "# Backup restore\nVerify the backup before a restore.");
    write("docs/release.md", "# Release notes\n## New features\nAdded backup and restore.");
    write("docs/see-also.md", "Check [manual](restore.md).");
    write("docs/news.md", "See [announcement](release.md#new-features).");
    const hits = recallMem({ cwd: root, query: "backup restore" }).hits;
    expect(hits[0].path).toBe("docs/restore.md");
    expect(hits[1].relatedTo).toBe("docs/restore.md");
  });

  it("does not let research cross-references replace a more direct topic", () => {
    write("docs/restore.md", "# Backup restore\nVerify the backup before a restore.");
    write(".trellis/research/trial.md", "# Trial\n## Lab\nBackup and restore were simulated.");
    write(".trellis/research/steps.md", "Repeat the [test](trial.md#lab).");
    const hits = recallMem({ cwd: root, query: "backup restore" }).hits;
    expect(hits[0].path).toBe("docs/restore.md");
    expect(hits.find(h => h.path === ".trellis/research/steps.md")?.relatedTo)
      .toBe(".trellis/research/trial.md");
  });

  it("keeps a research correction when the topic is named only in the cited heading", () => {
    write(rule, "# Cedar checkout retention\n30 days.");
    write(".trellis/research/updates.md", event + "[依据](../../docs/policy.md)");
    write(".trellis/research/index.md", "[More](../../docs/policy.md)");
    const found = recallMem({ cwd: root, query });
    expect(found.hits.map(h => h.path)).toEqual([rule, ".trellis/research/updates.md"]);
    expect(found.hits[1].relatedTo).toBe(rule);
    expect(found.hits[1].excerpt).toContain(event);
  });

  it("compares consecutive events citing one section without opening the excluded destination", () => {
    write(".gitignore", "docs/internal/\n");
    write("docs/internal/design.md", "KEY_EXCLUDED_99");
    const same = "[Evidence](../../../docs/internal/design.md#provider)";
    const path = ".trellis/workspace/dev/journal-1.md";
    write(path, "# Project\n## Session 72: Integration\n### Main Changes\n" + same +
      "\n### Testing\nCedar checkout retention was 30 days.\n" + "filler\n".repeat(150) +
      "## Session 73: Follow-up\n### Summary\nUpdated to 7 days for signed orders.\n" +
      "### Main Changes\n" + same + "\n");
    const hit = recallMem({ cwd: root, query }).hits[0];
    expect(hit.excerpt).toContain("30 days");
    expect(hit.excerpt).toContain("Updated to 7 days");
    expect(hit.status).toBeUndefined();
    expect(hit.relatedTo).toBeUndefined();
    expect(recallMem({ cwd: root, query: "KEY_EXCLUDED_99" }).hits).toEqual([]);
  });

  it("does not spend both excerpt windows on identical sections around a distinct middle rule", () => {
    const previous = "## Retention\nCedar checkout retention is 30 days.\n";
    write(rule, "# Policy\n" + previous.repeat(100) +
      previous.replace("30 days", "7 days for signed orders") + previous.repeat(100));
    const hit = recallMem({ cwd: root, query }).hits[0];
    expect(hit.excerpt).toContain("30 days");
    expect(hit.excerpt).toContain("7 days for signed orders");
    expect(readMemRefs({ cwd: root, refs: [hit.ref] }).reads[0].next).toBeTruthy();
  });

  it.each(["one document", "many documents"])("keeps a different matching sentence among numbered copies and unrelated drafts in %s", mode => {
    const sections = Array.from({ length: 25 }, (_, i) =>
      `## Cedar checkout retention\nCedar checkout retention allows ${i === 12 ? 7 : 30} days. Source ${i}.\n`);
    sections.splice(1, 0,
      "## Cedar checkout retention\nSandbox trials only.\n",
      "## Cedar checkout retention\nBilling and design proposals.\n");
    if (mode === "one document") write(rule, sections.join("\n"));
    else sections.forEach((text, i) => write(`docs/r-${String(i).padStart(2, "0")}.md`, text));
    const page = recallMem({ cwd: root, query });
    expect(page.hits.some(h => h.excerpt.includes("allows 30 days"))).toBe(true);
    expect(page.hits.some(h => h.excerpt.includes("allows 7 days"))).toBe(true);
    if (mode === "many documents") expect(page.totalHits).toBe(sections.length);
  });

  it("keeps the original and an independently matching event under pressure in either direction", () => {
    const original = ".trellis/spec/retention.md";
    write(original, "# Cedar retention\ncedar retention is thirty days.");
    for (let i = 0; i < 2; i++)
      write(`.trellis/spec/retention-${i}.md`, `# Cedar retention\nThe cedar retention reference uses thirty days for rollout ${i}.`);
    write(journal, "# Session 8: retention correction\nCedar retention is now seven days.");
    const hits = recallMem({ cwd: root, query: "cedar retention" }).hits;
    expect(hits.map(h => h.path)).toEqual(expect.arrayContaining([original, journal]));
    expect(hits.find(h => h.path === journal)?.excerpt).toContain("seven days");

    const callback = ".trellis/spec/callbacks.md";
    write(callback, "# ParcelBridge callbacks\nParcelBridge callback failures permit two attempts. Never retry permanent failures.");
    for (let i = 1; i <= 4; i++)
      write(`.trellis/workspace/lab/journal-${i}.md`, `# ParcelBridge callback retry budget\nParcelBridge callback retry budget was five attempts in meeting ${i}.`);
    const mixed = recallMem({ cwd: root, query: "ParcelBridge callback retry budget" }).hits;
    expect(mixed.find(h => h.path === callback)?.excerpt).toContain("Never retry permanent");
    expect(mixed.some(h => h.excerpt.includes("five attempts"))).toBe(true);
  });

  it("visits deferred matches and identical copies once, rejecting drift between pages", () => {
    for (let i = 0; i < 4; i++) write(`docs/rule-${i}.md`, current);
    write("docs/other.md", "Cedar alone");
    const options = { cwd: root, query, limit: 2 };
    const first = recallMem(options);
    expect(first.totalHits).toBe(5);
    expect(first.next).toBeTruthy();
    const second = recallMem({ ...options, continuation: first.next });
    expect(recallMem({ ...options, continuation: first.next })).toEqual(second);
    const last = recallMem({ ...options, continuation: second.next });
    expect(last.next).toBeUndefined();
    expect(last.hits.map(h => h.path)).toEqual(["docs/other.md"]);
    const all = [...first.hits, ...second.hits, ...last.hits];
    expect(new Set(all.map(h => h.path)).size).toBe(5);
    expect(recallMem({ ...options, continuation: first.next, query: query.toUpperCase() }).hits).toEqual([]);
    write("docs/rule-3.md", current.replace("30", "7"));
    const stale = recallMem({ ...options, continuation: first.next });
    expect(stale.hits).toEqual([]);
    expect(stale.warnings[0]?.code).toBe("recall-page-invalid");
  });

  it("binds result pages to shared replacement content even when its preview is omitted", () => {
    for (const name of ["a", "b"])
      write(`docs/${name}.md`, `superseded_by: docs/next.md\n# Huron export\nRevision ${name}`);
    write("docs/next.md", "superseded_by: docs/final.md\nIntermediate note");
    const target = "docs/final.md";
    const body = "# Applicable\n" + "details ".repeat(150);
    write(target, body + "Last condition A");
    const options = { cwd: root, query: "Huron export", limit: 1, maxChars: 800 };
    const first = recallMem(options);
    expect(first.hits[0].successorExcerptOmitted).toBe(true);
    expect(first.next).toBeTruthy();
    const more = { ...options, continuation: first.next };
    const second = recallMem(more);
    expect(second.hits[0].path).not.toBe(first.hits[0].path);
    write("docs/unrelated.md", "Different subject");
    expect(recallMem({ ...more, maxChars: 2000 }).warnings).toEqual([]);
    expect(recallMem(more)).toEqual(second);
    write(target, body + "Last condition B");
    const stale = recallMem(more);
    expect(stale.hits).toEqual([]);
    expect(stale.warnings[0]?.code).toBe("recall-page-invalid");
  });

  it("keeps discovered pages usable when a scan is interrupted and restarts on a different result set", () => {
    for (const file of ["a", "b", "c", "d"]) write(`docs/${file}.md`, `Kestrel ${file}`);
    const options = { cwd: root, query: "Kestrel", limit: 1, cancelled: (p: string) => p === "docs/c.md" };
    const first = recallMem(options);
    expect(first.incomplete).toBe(true);
    expect(first.warnings[0]?.message).toContain("docs/c.md");
    expect(first.warnings[0]?.message).toContain("mem recall");
    expect(first.next).toBeDefined();
    const second = recallMem({ ...options, continuation: first.next });
    expect(second.hits[0]?.path).not.toBe(first.hits[0]?.path);
    expect(second.incomplete).toBe(true);
    expect(recallMem({ ...options, cancelled: undefined, continuation: first.next }).warnings[0].code)
      .toBe("recall-page-invalid");
    const fresh = recallMem({ ...options, limit: 4, cancelled: undefined });
    expect(fresh.incomplete).toBe(false);
    expect(fresh.hits).toHaveLength(4);
  });

  it("keeps citations available when escaped text or matched terms alone exceed the page", () => {
    const token = "x".repeat(3000);
    write(rule, token + " tail");
    const result = recallMem({ cwd: root, query: token, maxChars: 800, includeStatus: true });
    expect(result.hits[0]).toMatchObject({ path: rule, omittedTerms: 1 });
    expect(JSON.stringify(result).length).toBeLessThanOrEqual(800);
    expect(readMemRefs({ cwd: root, refs: [result.hits[0].ref] }).reads[0]?.text).toContain("tail");
    write(rule, "TAIL945 " + "\"\n".repeat(500));
    const escaped = recallMem({ cwd: root, query: "TAIL945", maxChars: 660, includeStatus: true });
    expect(JSON.stringify(escaped).length).toBeLessThanOrEqual(660);
    expect(escaped.hits[0].excerpt).toContain("TAIL945");
  });

  it("charges separators only for the records actually shown on a small page", () => {
    for (let i = 0; i < 710; i++) write(`docs/item-${i}.md`, `Cedar record ${i}`);
    const options = { cwd: root, query: "Cedar", maxChars: 700, limit: 710, includeStatus: true };
    const first = recallMem(options);
    expect(first.hits.length).toBeGreaterThan(0);
    expect(first.next).toBeTruthy();
    expect(JSON.stringify(first).length).toBeLessThanOrEqual(options.maxChars);
    expect(recallMem({ ...options, continuation: first.next }).hits[0].path).not.toBe(first.hits[0].path);
  });

  it("reconstructs long lines across grapheme boundaries without a mutable reader", () => {
    const text = "Cedar " + "e\u0301👩🏽‍💻".repeat(160);
    write(rule, text);
    const ref = recallMem({ cwd: root, query: "Cedar" }).hits[0].ref;
    const options = { cwd: root, refs: [ref], maxChars: 520, includeStatus: true };
    let part = readMemRefs(options).reads[0];
    let recovered = part.text.replace(/…$/, "");
    while (part.next) {
      part = readMemRefs({ ...options, continuation: part.next }).reads[0];
      expect(part.offset).toBe(recovered.length);
      expect(part.text).toMatch(/^(?:e\u0301|👩🏽‍💻)+$/u);
      recovered += part.text;
    }
    expect(recovered).toBe(text);
  });

  it("continues through omitted ranges of two anchored sections and invalidates the old version", () => {
    const text = "# History\n## Old\nLedgerProof deployment verified in staging.\n" +
      "Layout note 💫 and \"quotes\".\n".repeat(45) +
      "SQLite 3.42 only, one worker. PostgreSQL concurrency unverified.\n" +
      "背景\n".repeat(420) + "## Later\nLedgerProof deployment verified by reviewers.";
    write(rule, text);
    const hit = recallMem({ cwd: root, query: "LedgerProof deployment verified" }).hits[0];
    expect(hit.excerptTruncated).toBe(true);
    const options = { cwd: root, refs: [hit.ref], maxChars: 700 };
    const first = readMemRefs(options).reads[0];
    expect(first.next).toBeTruthy();
    expect(first.text).not.toContain("SQLite");
    expect(readMemRefs(options).reads[0]).toEqual(first);
    const tokens = new Set<string>();
    let part = first;
    let omitted = "";
    while (part.next) {
      const continuation = part.next;
      expect(tokens.has(continuation)).toBe(false);
      tokens.add(continuation);
      part = readMemRefs({ ...options, continuation }).reads[0];
      expect(JSON.stringify(part).length).toBeLessThanOrEqual(options.maxChars);
      expect(part.text.length).toBeGreaterThan(0);
      expect(part.text).not.toMatch(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/);
      const offset = part.offset ?? -1;
      expect(text.slice(offset, offset + part.text.length)).toBe(part.text);
      omitted += part.text;
    }
    expect(part.truncated).toBe(false);
    expect(omitted).toContain("SQLite 3.42 only, one worker. PostgreSQL concurrency unverified.");
    expect(readMemRefs({ ...options, continuation: first.next + "x" }).warnings[0]?.code)
      .toBe("ref-page-invalid");
    write(rule, text.replace("3.42", "3.43"));
    expect(readMemRefs({ ...options, continuation: first.next }).reads[0])
      .toMatchObject({ changed: true, text: "" });
  });

  it("retains each direct edge when several candidates share a cyclic chain", () => {
    const edges = { a: "c", b: "c", c: "d", d: "c" };
    for (const [from, to] of Object.entries(edges))
      write(`docs/${from}.md`, `superseded_by: docs/${to}.md\n# History\nCyclicParcel`);
    const { hits } = recallMem({ cwd: root, query: "CyclicParcel", limit: 4 });
    expect(hits).toHaveLength(4);
    for (const [from, to] of Object.entries(edges)) {
      expect(hits.find(h => h.path === `docs/${from}.md`)).toMatchObject({
        supersededBy: `docs/${to}.md`, lineageFault: "cycle",
      });
    }
  });

  it("returns a fresh ref for the verified end of a long chain and refuses a cycle or lost access", () => {
    for (let i = 0; i < 10; i++)
      write(`docs/r${i}.md`, `superseded_by: docs/r${i + 1}.md\n# History\n${i ? "entry" : "AmberParcel"}`);
    const last = "docs/r10.md";
    write(last, "# Current\n" + "details ".repeat(160) + "Permanent failures allow one attempt.");
    const old = recallMem({ cwd: root, query: "AmberParcel", maxChars: 740 }).hits[0];
    expect(old.successorExcerptOmitted).toBe(true);
    expect(old.successorExcerpt).toBeUndefined();
    const options = { cwd: root, refs: [old.ref], successor: true, maxChars: 740 };
    const replacement = readMemRefs(options).reads[0];
    expect(replacement.path).toBe(last);
    expect(replacement.ref).not.toBe(old.ref);
    expect(replacement.next).toBeTruthy();
    expect(readMemRefs({ cwd: root, refs: [replacement.ref], continuation: replacement.next }).reads[0].text)
      .toContain("Permanent failures allow one attempt.");
    write(last, "superseded_by: docs/r0.md\n# End");
    const cycle = readMemRefs(options);
    expect(cycle.reads).toEqual([]);
    expect(cycle.warnings[0]?.message).toContain("cycle");
    write(".gitignore", last + "\n");
    expect(readMemRefs(options).reads).toEqual([]);
    expect(readMemRefs({ cwd: root, refs: [replacement.ref], continuation: replacement.next }).reads).toEqual([]);
  });

  it("keeps every requested ref reachable, even across a batch too large for its budget", () => {
    for (let i = 0; i < 34; i++) write(`docs/n${i}.md`, `Cedar record ${i}`);
    const refs = recallMem({ cwd: root, query: "Cedar record", limit: 34, maxChars: 30000 }).hits.map(h => h.ref);
    expect(refs.length).toBe(34);
    const all = readMemRefs({ cwd: root, refs, maxChars: 30000 });
    expect(all.reads.map(r => r.ref)).toEqual(refs);
    const first = readMemRefs({ cwd: root, refs, maxChars: 1200 });
    expect(first.unreadFrom).toBeGreaterThan(0);
    expect(first.unreadFrom).toBe(first.reads.length);
    const rest = readMemRefs({ cwd: root, refs: refs.slice(first.unreadFrom), maxChars: 30000 });
    expect(first.reads.concat(rest.reads)).toEqual(all.reads);
  });
});
