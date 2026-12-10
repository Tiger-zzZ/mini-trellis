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

function run(operation: string, source?: string, cwd = root) {
  const args = [helper, operation, "--host", "codex"];
  if (source !== undefined) args.push("--source", source);
  const result = spawnSync("python3", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, CODEX_THREAD_ID: "session-one" },
  });
  return JSON.parse(result.stdout) as {
    status: string;
    source?: string;
    root: string;
    excerpt?: string;
    excerpt_omitted?: boolean;
    publication?: string;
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
        source, excerpt: "Follow up", excerpt_omitted: true,
      });
      put(source, "# Follow up\n## Current state\nShip English.\n## Current status\nEnglish deferred.\n");
      expect(run("selected")).toMatchObject({
        source, excerpt: "Follow up", excerpt_omitted: true,
      });
      put(source, "# Legacy plan\nUnstructured scope, with important conditions.\n");
      expect(run("selected")).toMatchObject({
        source, excerpt: "Legacy plan", excerpt_omitted: true,
      });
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
