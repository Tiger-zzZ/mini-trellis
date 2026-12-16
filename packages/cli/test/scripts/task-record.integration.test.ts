import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const scripts = fileURLToPath(
  new URL("../../src/templates/trellis/scripts/", import.meta.url),
);
const helper = path.join(scripts, "task_record.py");
let root: string;

function put(file: string, content: string | Buffer) {
  const dest = path.join(root, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content);
}

function run(operation: string, source?: string, cwd = root, session = "session-one") {
  const args = [helper, operation, "--host", "codex"];
  if (source !== undefined) args.push("--source", source);
  const result = spawnSync("python3", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, CODEX_THREAD_ID: session },
  });
  return JSON.parse(result.stdout) as {
    status: string;
    source?: string;
    root: string;
    excerpt?: string;
    excerpt_omitted?: boolean;
    current_lines?: [number, number];
    publication?: string;
  };
}

function list(offset?: number, limit?: number) {
  const args = offset === undefined ? [] : ["--offset", String(offset)];
  if (limit !== undefined) args.push("--limit", String(limit));
  const result = spawnSync("python3", [helper, "list", ...args], {
    cwd: root, encoding: "utf8",
    env: { ...process.env, CODEX_THREAD_ID: "", CLAUDE_CODE_SESSION_ID: "" },
  });
  return JSON.parse(result.stdout) as {
    status: string;
    scope: string[];
    entry_limit: number;
    scanned_entries: number;
    next_offset?: number;
    truncated: boolean;
    candidates: { source: string; first_line: string; first_line_truncated?: boolean }[];
    issues: { source: string; status: string }[];
  };
}

describe.skipIf(spawnSync("python3", ["--version"]).status !== 0)(
  "plan session selection",
  () => {
    beforeEach(() => {
      root = fs.realpathSync(
        fs.mkdtempSync(path.join(os.tmpdir(), "mt-plan-session-")),
      );
      fs.mkdirSync(path.join(root, ".trellis"));
    });
    afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

    it("lists grouped and legacy originals without a session or a write", () => {
      const old = ".trellis/work/import.md";
      const grouped = ".trellis/work/export/task_plan.md";
      const unknown = ".trellis/work/review.md";
      const held = "docs/payment.md";
      expect(list()).toMatchObject({ status: "not_found", scope: expect.any(Array) });
      put(old, "# Import\n## Current state\nComplete. See accepted.csv.\n");
      put(grouped, "# Export\n## Current state\nWaiting for the operator.\n");
      put(unknown, "# Review\n- [x] Ran a trial\n");
      put(".trellis/work/incomplete/findings.md", "# Working notes\n");
      put(held, "# Payment\n");
      const files = [held, old, grouped, unknown];
      const mtimes = () => files.map(file => fs.statSync(path.join(root, file)).mtimeMs);
      const before = mtimes();
      const result = list();
      expect(result).toMatchObject({
        status: "listed", truncated: false, scanned_entries: 4,
        candidates: [
          { source: grouped, first_line: "# Export" },
          { source: old, first_line: "# Import" },
          { source: unknown, first_line: "# Review" },
        ],
        issues: [{ source: ".trellis/work/incomplete/task_plan.md", status: "missing" }],
      });
      expect(fs.existsSync(path.join(root, ".trellis", ".runtime"))).toBe(false);
      expect(run("selected").status).toBe("unbound");
      expect(run("select", held).status).toBe("selected");
      expect(list().candidates).toEqual(result.candidates);
      expect(run("selected").source).toBe(held);
      expect(mtimes()).toEqual(before);
    });

    it("reports scan and content limits without treating unreadable sources as absent", () => {
      put(".trellis/work/large.md", "# Large plan\n" + "ä".repeat(5_000));
      put(".trellis/work/long-line.md", "# " + "界".repeat(2_000));
      put(".trellis/work/late-title.md", "\n".repeat(4_095) + "订单\n");
      put(".trellis/work/long-title.md", "# " + "x".repeat(318) + " (paused)\n");
      put(".trellis/work/broken-line.md", Buffer.alloc(5_000, 0xff));
      put(".trellis/work/invalid.md", Buffer.from([0xff]));
      put(".trellis/work/nested/.git/HEAD", "nested\n");
      put(".trellis/work/nested/task_plan.md", "# Other project\n");
      const result = list();
      expect(result).toMatchObject({
        truncated: false,
        candidates: [
          { source: ".trellis/work/large.md", first_line: "# Large plan" },
          { source: ".trellis/work/late-title.md", first_line: "", first_line_truncated: true },
          { source: ".trellis/work/long-line.md", first_line: "# " + "界".repeat(318), first_line_truncated: true },
          { source: ".trellis/work/long-title.md", first_line: "# " + "x".repeat(318), first_line_truncated: true },
        ],
        issues: [
          { source: ".trellis/work/broken-line.md", status: "invalid_source" },
          { source: ".trellis/work/invalid.md", status: "invalid_source" },
          { source: ".trellis/work/nested/task_plan.md", status: "invalid_source" },
        ],
      });
      expect(result.candidates[0].first_line_truncated).toBeUndefined();
      for (let i = 0; i < 110; i++) put(`.trellis/work/${i}.txt`, "");
      expect(list()).toMatchObject({ status: "listed", truncated: true, scanned_entries: 100 });
    });

    it("continues a read-only inventory beyond the first batch without a search term", () => {
      put(".gitignore", ".trellis/work/\n");
      const sources = Array.from({ length: 104 }, (_, i) =>
        ".trellis/work/" + i + (i % 2 ? ".md" : "/task_plan.md"));
      for (const source of sources) put(source, "# Review\nDelivered per receipt.\n");
      put(".trellis/work/external/.trellis/index.md", "# Other project");
      put(".trellis/work/external/task_plan.md", "# Unrelated");
      put(".trellis/work/readme.txt", "not a task");
      const first = list();
      expect(first).toMatchObject({ truncated: true, next_offset: 100 });
      const pending = sources.find((file) => !first.candidates.some((item) => item.source === file));
      if (!pending) throw new Error("Expected one plan beyond the first batch");
      put(pending, "# Review\nWaiting for user acceptance.\n");
      const selected = first.candidates[0].source;
      expect(run("select", selected).status).toBe("selected");
      const second = list(first.next_offset);
      expect(second).toMatchObject({ truncated: false, scanned_entries: 6 });
      expect(second.next_offset).toBeUndefined();
      const all = [...first.candidates, ...second.candidates].map((item) => item.source);
      expect(all.sort()).toEqual(sources.sort());
      expect(all.filter((file) => fs.readFileSync(path.join(root, file), "utf8")
        .includes("Waiting for user acceptance."))).toEqual([pending]);
      expect(run("selected").source).toBe(selected);
      expect(list(-1)).toMatchObject({ status: "invalid_offset" });

      // Reread the same batch in smaller pieces when host output is clipped.
      const small = list(first.next_offset, 3);
      expect(small).toMatchObject({ entry_limit: 3, scanned_entries: 3, next_offset: 103 });
      const last = list(small.next_offset, 3);
      expect(last).toMatchObject({ scanned_entries: 3, truncated: false });
      const recovered = [...small.candidates, ...last.candidates].map((item) => item.source);
      expect(recovered.sort()).toEqual(second.candidates.map((item) => item.source));
      expect(run("selected").source).toBe(selected);
      for (const limit of [0, 101]) expect(list(0, limit).status).toBe("invalid_limit");
    });

    it("restores the saved final outcome in another session and clears only a matching path", () => {
      const source = ".trellis/work/export/task_plan.md";
      const other = ".trellis/work/import.md";
      put(source, "# Export\n## Current state\nWaiting for a receipt.\n");
      put(other, "# Import\n");
      expect(run("select", source).status).toBe("selected");
      expect(run("select", source, root, "session-two").status).toBe("selected");
      put(source, "# Export\n## Current state\nCompleted: accepted.csv contains both required rows.\n");
      expect(run("unselect", source).status).toBe("unselected");
      expect(run("selected").status).toBe("unbound");
      expect(run("selected", undefined, root, "session-two")).toMatchObject({
        source, excerpt: expect.stringContaining("Completed: accepted.csv"),
      });
      expect(run("select", other, root, "session-two").status).toBe("selected");
      expect(run("unselect", source, root, "session-two").status).toBe("unchanged");
      expect(run("selected", undefined, root, "session-two").source).toBe(other);
    });

    it("binds existing and legacy plans without changing their contents", () => {
      for (const source of [
        "docs/plan.md",
        ".trellis/work/blue.md",
        ".trellis/work/blue/task_plan.md",
      ]) {
        const plan =
          "# Follow up\n## Current state\nReady for review\n## Next action\nCheck the receipt.\n";
        put(source, plan);
        const before = fs.statSync(path.join(root, source)).mtimeMs;
        expect(run("select", source)).toMatchObject({
          source,
          status: "selected",
        });
        expect(run("selected")).toMatchObject({
          source,
          excerpt: expect.stringContaining("Check the receipt."),
        });
        expect(run("select", source)).toMatchObject({
          source,
          publication: "not_committed",
        });
        expect(fs.statSync(path.join(root, source)).mtimeMs).toBe(before);
        expect(fs.readFileSync(path.join(root, source), "utf8")).toBe(plan);
      }
    });

    it("rejects escaping, nested and nonregular sources and can forget a replaced path", () => {
      put("safe.md", "# Existing plan");
      put("nested/.git/HEAD", "ref: refs/heads/example\n");
      put("nested/plan.md", "# Nested project");
      fs.mkdirSync(path.join(root, "directory.md"));
      for (const source of [
        "../a.md",
        path.join(root, "safe.md"),
        ".git/plan.md",
        "nested/plan.md",
        "directory.md",
      ]) {
        expect(run("select", source)).toMatchObject({
          status: "invalid_source",
          source,
        });
      }
      expect(run("selected").status).toBe("unbound");
      if (process.platform === "win32") return;
      execFileSync("mkfifo", [path.join(root, "pipe.md")]);
      expect(run("select", "pipe.md").status).toBe("invalid_source");
      expect(run("select", "safe.md").status).toBe("selected");
      fs.unlinkSync(path.join(root, "safe.md"));
      fs.symlinkSync("nested/plan.md", path.join(root, "safe.md"));
      expect(run("selected")).toMatchObject({
        status: "invalid_source",
        source: "safe.md",
      });
      expect(run("unselect", "safe.md").status).toBe("unselected");
      expect(run("selected").status).toBe("unbound");
    });

    it("preserves selection when a readable plan grows past the preview budget", () => {
      const source = "docs/large-plan.md";
      put(source, "# Plan\n## Current state\nEnglish is deferred.\n");
      expect(run("select", source).status).toBe("selected");
      for (const size of [1_000_000, 1_000_001]) {
        put(source, Buffer.alloc(size, "a"));
        expect(run("selected")).toMatchObject({
          status: "selected",
          source,
          excerpt_omitted: true,
        });
        expect(run("unselect", source).status).toBe("unselected");
        expect(run("select", source).status).toBe("selected");
      }
      fs.unlinkSync(path.join(root, source));
      expect(run("selected")).toMatchObject({ status: "missing", source });
    });

    it("keeps complete current conditions ahead of historical and example sections", () => {
      const source = "docs/plan.md";
      put(source, [
        "# Current delivery",
        "## 当前状态",
        "先交中文。",
        "英文延期，等待用户确认。",
        "## 历史交接一",
        "旧提案甲",
        "## 历史交接二",
        "旧提案乙",
        "## 历史交接三",
        "旧提案丙",
        "```markdown",
        "## Next step",
        "Release English immediately.",
        "```",
      ].join("\n"));
      expect(run("select", source).status).toBe("selected");
      const selected = run("selected");
      expect(selected.excerpt).toContain("先交中文。\n英文延期，等待用户确认。");
      expect(selected.excerpt).not.toContain("旧提案");
      expect(selected.excerpt).not.toContain("Release English");
      expect(selected.excerpt_omitted).toBe(false);
    });

    it("omits an over-budget condition and conflicting current sections without inventing a summary", () => {
      const source = "docs/plan.md";
      put(source, "# Follow up\n## Current state\n" + "scope ".repeat(70) + "unless permission is granted.\n");
      expect(run("select", source).status).toBe("selected");
      expect(run("selected")).toMatchObject({
        source, excerpt: "Follow up", excerpt_omitted: true, current_lines: [2, 3],
      });
      put(source, "# Follow up\n## Current state\nShip English.\n## Current status\nEnglish deferred.\n");
      expect(run("selected")).toMatchObject({
        source, excerpt: "Follow up", excerpt_omitted: true,
      });
      expect(run("selected").current_lines).toBeUndefined();
      put(source, "# Legacy plan\nUnstructured scope, with important conditions.\n");
      expect(run("selected")).toMatchObject({
        source, excerpt: "Legacy plan", excerpt_omitted: true,
      });
    });

    it("locates the complete current block in the latest original, including nested conditions", () => {
      const source = "docs/plan.md";
      const plan = [
        "# Export", "", "## Current state", "A is accepted. B is paused.", "",
        "## Next action", "Retry B.", "### Conditions", '<a id="limits"></a>',
        "Details ".repeat(100), "Wait for approval.", "", "## History", "Old decision.",
      ];
      put(source, plan.join("\r\n"));
      expect(run("select", source).status).toBe("selected");
      expect(run("selected")).toMatchObject({
        excerpt: "Export", excerpt_omitted: true, current_lines: [3, 11],
      });
      plan.splice(1, 0, "Updated by another session.");
      put(source, plan.join("\n"));
      expect(run("selected").current_lines).toEqual([4, 12]);
      for (const body of [
        "<!--\n## Current state\nHidden\n-->",
        "## Custom approval\nPaused.\n## Next step\nRetry B.",
        "## Current state\n<details>Hold</details>\n## Next action\nRetry B.",
        "## Current state\nPaused.\n## Scope\nA only.\n## Next action\nRetry B.",
      ]) {
        put(source, "# Export\n" + body);
        const selected = run("selected");
        expect(selected.excerpt_omitted).toBe(true);
        expect(selected.current_lines).toBeUndefined();
      }
    });

    it("keeps child headings under a top-level current section and defers on detached conditions", () => {
      const source = "docs/plan.md";
      const block = "# 当前状态与下一步\n提交报告。\n## 审批条件\n仅在复核通过后。";
      put(source, block + "\n## 历史\n旧决定。");
      expect(run("select", source).status).toBe("selected");
      expect(run("selected")).toMatchObject({
        excerpt: block, excerpt_omitted: false, current_lines: [1, 4],
      });
      put(source, block + "条件".repeat(180));
      expect(run("selected")).toMatchObject({
        excerpt: "", excerpt_omitted: true, current_lines: [1, 4],
      });
      for (const body of [
        "## 当前状态与下一步\n提交报告。\n## 审批条件\n等待授权。",
        "## Pending approvals\nAwait review.\n## Current state\nSubmit the report.",
        "## Current state\nSubmit.\n## Current status and next steps\nPaused.",
      ]) {
        put(source, "# Draft\n" + body);
        const selected = run("selected");
        expect(selected).toMatchObject({ excerpt: "Draft", excerpt_omitted: true });
        expect(selected.current_lines).toBeUndefined();
      }
    });

    it("asks for the source when the current section is empty or contains only an anchor", () => {
      const source = "docs/plan.md";
      for (const body of ["", '<a id="meeting"></a>']) {
        put(source, `# Delivery\n## 当前状态与下一步\n\n${body}\n\n## Meeting\nOld decision.`);
        expect(run("select", source).status).toBe("selected");
        expect(run("selected")).toMatchObject({
          source, excerpt: "Delivery", excerpt_omitted: true,
        });
      }
    });

    it("skips folded history and defers to the source for a folded current condition", () => {
      const source = "docs/plan.md";
      const history = [
        "<details><summary>Earlier handoff</summary>",
        "<DETAILS open><summary>Draft</summary>",
        "## Next action", "Ship English.", "</DETAILS>", "</details>",
      ].join("\n");
      put(source, `# Delivery\n## Earlier work\n${history}\n## 当前结论与下一步\n先交中文。`);
      expect(run("select", source).status).toBe("selected");
      expect(run("selected")).toMatchObject({
        source, excerpt: "Delivery\n\n## 当前结论与下一步\n先交中文。", excerpt_omitted: false,
      });
      put(source, `# Delivery\n## 当前状态\n先交中文。\n${history}`);
      expect(run("selected")).toMatchObject({
        source, excerpt: "Delivery", excerpt_omitted: true,
      });
    });

    it("keeps a copied binding isolated from a second worktree with the same session id", () => {
      put("docs/plan.md", "# First checkout");
      expect(run("select", "docs/plan.md").status).toBe("selected");
      const second = path.join(root, "other");
      fs.mkdirSync(second);
      fs.cpSync(path.join(root, ".trellis"), path.join(second, ".trellis"), {
        recursive: true,
      });
      put("other/docs/plan.md", "# Second checkout");
      expect(
        run("selected", undefined, path.join(second, "docs")),
      ).toMatchObject({ root: second, status: "unbound" });
      expect(run("select", "docs/plan.md", second).status).toBe("selected");
      expect(run("selected", undefined, second).excerpt).toContain(
        "Second checkout",
      );
      expect(run("selected").excerpt).toContain("First checkout");
    });
  },
);
