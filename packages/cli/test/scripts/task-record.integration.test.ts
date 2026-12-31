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
    line_count?: number;
    publication?: string;
  };
}

function list(from?: number | string, limit?: number, match?: string) {
  const args: string[] = [];
  if (from !== undefined) args.push(typeof from === "string" ? "--cursor" : "--offset", String(from));
  if (limit !== undefined) args.push("--limit", String(limit));
  if (match !== undefined) args.push("--match", match);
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
    next_cursor?: string;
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

    it("finds literal IDs in paths and late text across pages without binding, ranking or hiding read failures", () => {
      const byBody = ".trellis/work/receipt/task_plan.md";
      const byPath = ".trellis/work/INV.9-backup.md";
      const bad = ".trellis/work/damaged.md";
      put(byBody, "# Review\n" + "older evidence\n".repeat(800) + "Pending inv.9 approval.\n");
      put(byPath, "# Cancelled\n");
      put(".trellis/work/other.md", "# INVX9\n");
      put(bad, Buffer.from([0xff]));
      put(".gitignore", ".trellis/work/\n");
      const paths: string[] = [];
      const failures: string[] = [];
      let cursor: string | undefined;
      do {
        const batch = list(cursor, 2, "Inv.9");
        expect(batch.status).toBe("listed");
        paths.push(...batch.candidates.map(row => row.source));
        failures.push(...batch.issues.map(row => row.source));
        cursor = batch.next_cursor;
      } while (cursor);
      expect(paths.sort()).toEqual([byBody, byPath].sort());
      expect(failures).toEqual([bad]);
      expect(list(undefined, undefined, "  ").status).toBe("invalid_match");
      expect(fs.existsSync(path.join(root, ".trellis/.runtime"))).toBe(false);
    });

    it("carries the filter on later pages and rejects switched or corrupt filters", () => {
      for (let i = 0; i < 6; i++)
        put(`.trellis/work/item-${i}.md`, "# Handoff\n## Status\n订单 A-12\n## 授权\n等复核\n");
      const filtered = list(undefined, 2, "订单 A-12");
      expect(filtered.candidates[0]).toMatchObject({
        match_line: 3, line_count: 5, section_lines: [1, 2, 4],
      });
      const next = filtered.next_cursor;
      if (!next) throw new Error("Expected a filtered continuation");
      expect(list(next, 2)).toEqual(list(next, 2, "订单 a-12"));
      expect(list(next, 2, "order")).toMatchObject({ status: "invalid_cursor" });
      expect(list(list(undefined, 1).next_cursor, 1, "订单 A-12").status).toBe("invalid_cursor");
      expect(list(next + "f", 1).status).toBe("invalid_cursor");
      const empty = list(undefined, 2, "no match");
      expect(empty).toMatchObject({ candidates: [], truncated: true });
      expect(list(empty.next_cursor, 2).candidates).toEqual([]);
    });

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
          { source: ".trellis/work/late-title.md", first_line: "订单" },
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
      const small = list(first.next_cursor, 3);
      expect(small).toMatchObject({ entry_limit: 3, scanned_entries: 3, next_offset: 103 });
      const last = list(small.next_cursor, 3);
      expect(last).toMatchObject({ scanned_entries: 3, truncated: false });
      const recovered = [...small.candidates, ...last.candidates].map((item) => item.source);
      expect(recovered.sort()).toEqual(second.candidates.map((item) => item.source));
      expect(run("selected").source).toBe(selected);
      for (const limit of [0, 101]) expect(list(0, limit).status).toBe("invalid_limit");
    });

    it("rejects an outdated continuation even if a rename leaves the count unchanged", () => {
      const work = path.join(root, ".trellis/work");
      for (const name of ["a", "b", "c", "d"]) put(".trellis/work/" + name + ".md", "# Same\n");
      // Avoid depending on filesystem timestamp resolution or enumeration order.
      fs.utimesSync(work, 1000, 1000);
      const first = list(0, 2);
      expect(first.next_cursor).toEqual(expect.any(String));
      const moved = path.join(root, first.candidates[0].source);
      fs.renameSync(moved, path.join(work, "renamed.md"));
      const stale = list(first.next_cursor, 2);
      expect(stale.status).toBe("directory_changed");
      expect(stale.candidates).toBeUndefined();
      expect(stale.next_cursor).toBeUndefined();
      expect(list("invalid").status).toBe("invalid_cursor");

      const restart = list(0, 2);
      const second = list(restart.next_cursor, 1);
      const last = list(second.next_cursor, 1);
      expect(last).toMatchObject({ status: "listed", truncated: false });
      expect(last.next_cursor).toBeUndefined();
      const paths = [restart, second, last].flatMap(page => page.candidates.map(c => c.source));
      expect(paths.sort()).toEqual(fs.readdirSync(work).map(f => ".trellis/work/" + f).sort());
      expect(fs.existsSync(path.join(root, ".trellis/.runtime"))).toBe(false);
    });

    it("distinguishes a missing work directory on the first lookup from one moved during listing", () => {
      for (const name of ["one", "two"]) put(".trellis/work/" + name + ".md", "# Review\n");
      const first = list(0, 1);
      const work = path.join(root, ".trellis/work");
      fs.renameSync(work, path.join(root, "archive"));
      expect(list(first.next_cursor).status).toBe("directory_changed");
      expect(list().status).toBe("not_found");
      put(".trellis/work/new.md", "# New\n");
      expect(list(first.next_cursor).status).toBe("directory_changed");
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

    it("locates late conditions and checks the encoding throughout a growing plan", () => {
      const source = ".trellis/work/orders/task_plan.md";
      const history = "# Orders\r\n" + "已核对历史订单。\r\n".repeat(45_000);
      const plan = history + "## 当前状态\r\n仅限已签收订单。\r\n## 下一步\r\n等待确认。\r\n";
      put(source, plan);
      expect(run("select", source).status).toBe("selected");
      expect(run("selected")).toMatchObject({
        status: "selected", source, current_lines: [45_002, 45_005], line_count: 45_005,
        excerpt: "", excerpt_omitted: true,
      });
      put(source, Buffer.concat([Buffer.from(plan), Buffer.from([0xff])]));
      expect(run("selected")).toMatchObject({ status: "invalid_source", source });
      expect(run("select", source).status).toBe("invalid_source");
    });

    it("locates visible closing sections after comments and folded history without leaking partial actions", () => {
      const source = "docs/long.md";
      const plan = [
        "# Settlement", "<!--", "## Current status", "-->", "<details>", "## Current status", "</details>",
        "## Current status", "Inspect", "## Evidence", "evidence ".repeat(600), "## 授权", "Hold",
        "## Checks", "Receipt missing",
      ];
      put(source, plan.join("\r\n"));
      expect(run("select", source).status).toBe("selected");
      expect(run("selected")).toMatchObject({
        current_lines: [8, 9], line_count: 15, section_lines: [1, 8, 10, 12, 14], excerpt: "",
      });
      put(source, Array.from({ length: 120 }, (_, i) => "## " + i + "\n" + "details ".repeat(40)).join("\n"));
      const long = run("selected") as { section_lines?: number[] };
      expect(long.section_lines?.length).toBeLessThanOrEqual(8);
      expect(long.section_lines?.at(-1)).toBe(239);
    });

    it("counts through folded material and unfinished fences without treating them as headings", () => {
      const source = "docs/review.md";
      put(source, "# Review\r\n<details>\r\n## Current status\r\n</details>\r\n\r\nWait.");
      expect(run("select", source).status).toBe("selected");
      const folded = run("selected");
      expect(folded.line_count).toBe(6);
      expect(folded.current_lines).toBeUndefined();
      put(source, "~~~\n## Current status\nWait.\n");
      const fenced = run("selected");
      expect(fenced.line_count).toBe(3);
      expect(fenced.current_lines).toBeUndefined();
    });

    it("quotes a small plan in full regardless of language or where the hold appears", () => {
      const source = "docs/plan.md";
      put(source, "# Review");
      expect(run("select", source).status).toBe("selected");
      for (const plan of [
        "# 复核\n## 当前状态\n发送报告。\n## 发布前提\n先等签字。",
        "# 复核\n## 当前状态 / Next steps\n发送报告。\n## 审批条件（法务）\n先等签字。",
        "# Send the report\nHold until signed.\n## Next step\nRelease.",
        "# Archive export\n## Current state\nSend.\n## Release prerequisites\nWait.",
        "# Draft\n## Current state\nSubmit.\n## Current status and next steps\nPaused.",
        "# 历史订单修复\n## 当前状态：\n先交中文。英文延期。",
        "# Export\n## Current state\nSend.\n## Approval conditions\nWait.",
        "# Export\n## Current state\nSend.\n## History\nYesterday.\n## Final decision\nWait.",
        "Scope and conditions without any headings.",
      ]) {
        put(source, plan);
        expect(run("selected")).toMatchObject({ source, excerpt: plan, excerpt_omitted: false });
      }
    });

    it("keeps locations for large originals without quoting an isolated title or action", () => {
      const source = "docs/plan.md";
      const plan = [
        "# Send the report", "", "## Current state", "A is accepted. B is paused.", "",
        "## Next action", "Retry B.", "### Conditions", '<a id="limits"></a>',
        "Details ".repeat(600), "Wait for approval.", "", "## History", "Old decision.",
      ];
      put(source, plan.join("\r\n"));
      expect(run("select", source).status).toBe("selected");
      expect(run("selected")).toMatchObject({
        source, excerpt: "", excerpt_omitted: true, current_lines: [3, 11],
      });
      plan.splice(1, 0, "Updated by another session.");
      put(source, plan.join("\n"));
      expect(run("selected").current_lines).toEqual([4, 12]);
      for (const title of ["今日事项 / Pending", "业务背景", "État du projet"]) {
        put(source, `# 复核\n\n## ${title}\n提交。\n### 确认\n${"资料".repeat(2400)}\n等审批。\n\n## 第二部分\n其他。`);
        expect(run("selected")).toMatchObject({
          source, excerpt: "", excerpt_omitted: true, opening_lines: [1, 7],
        });
      }
      put(source, "# 当前状态与下一步\n提交报告。\n## 审批条件\n仅在复核通过后。" + "条件".repeat(2400));
      expect(run("selected")).toMatchObject({
        excerpt: "", excerpt_omitted: true, current_lines: [1, 4],
      });
      put(source, "# Draft\n## Current state\n" + "details ".repeat(50) + "\n## Current status\nWait.");
      expect(run("selected").current_lines).toBeUndefined();
    });

    it("defers to the original for comments, folded history or fenced examples", () => {
      const source = "docs/plan.md";
      put(source, "# Review");
      expect(run("select", source).status).toBe("selected");
      for (const body of [
        "<!--\n## 当前状态\nHidden\n-->",
        "## Current state\nSend.\n<details>Hold</details>",
        "<details><DETAILS open>## Next step\nShip.</DETAILS></details>\n## 当前状态\n先交中文。",
        "## 当前状态\n先交中文。\n## 历史交接\n```markdown\n## Next step\nShip.\n```",
        "## Current state\nSend.\n~~~\n## Next step\nHold.",
      ]) {
        put(source, "# Delivery\n" + body);
        expect(run("selected")).toMatchObject({ source, excerpt: "", excerpt_omitted: true });
      }
    });

    it("paginates long Unicode labels by output size and resumes before the first omitted row", () => {
      const sources = Array.from({ length: 50 }, (_, i) => `.trellis/work/${i}.md`);
      for (const file of sources) put(file, "# " + "付".repeat(400));
      const rows: string[] = [];
      let page = list();
      expect(page.truncated).toBe(true);
      for (;;) {
        expect(Buffer.byteLength(JSON.stringify(page.candidates))).toBeLessThanOrEqual(16384);
        expect(page.candidates.every((c) => c.first_line_truncated)).toBe(true);
        rows.push(...page.candidates.map((c) => c.source));
        if (!page.truncated) break;
        expect(page.next_offset).toEqual(rows.length);
        expect(page.scanned_entries).toBeGreaterThan(0);
        expect(page.next_cursor).toEqual(expect.any(String));
        page = list(page.next_cursor);
      }
      expect(rows.sort()).toEqual(sources.sort());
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
