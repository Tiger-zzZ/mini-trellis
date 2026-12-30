/**
 * Phase 6 surface checks that do not need a fresh git repo:
 * four-host flags, remember-only commands, and template maps.
 */

import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AI_TOOLS } from "../../src/types/ai-tools.js";
import {
  collectPlatformTemplates,
  getInitToolChoices,
  PLATFORM_IDS,
} from "../../src/configurators/index.js";
import {
  getBundledSkillTemplates,
  getCommandTemplates,
  getSkillTemplates,
} from "../../src/templates/common/index.js";
import { runMem } from "../../src/commands/mem.js";
import {
  renderTemplateMap,
  resetResolvedPythonCommand,
  setResolvedPythonCommand,
} from "../../src/configurators/shared.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

const FORBIDDEN_BASENAMES = new Set([
  "start.md",
  "continue.md",
  "finish-work.md",
]);

function posixKeys(files: Map<string, string> | undefined): string[] {
  return [...(files?.keys() ?? [])].sort();
}

describe("host CLI surface", () => {
  it.each([
    "/opt/python/bin/python3",
    "py -3.12",
    '"C:\\User Tools\\python3.exe"',
  ])("renders %s once in settings and task instructions", (launcher) => {
    setResolvedPythonCommand(launcher);
    try {
      const files = renderTemplateMap(collectPlatformTemplates("codex") ?? new Map());
      const hooks = JSON.parse(files.get(".codex/hooks.json") ?? "{}");
      expect(hooks.hooks.SessionStart[0].hooks[0].command).toBe(
        launcher + " -X utf8 .codex/hooks/session-start.py",
      );
      expect(files.get(".agents/skills/mini-trellis-task/references/file-operations.md"))
        .toContain("`" + launcher + " .trellis/scripts/task_record.py list`");
    } finally {
      resetResolvedPythonCommand();
    }
  });
  it("exposes the supported project hosts", () => {
    expect(Object.keys(AI_TOOLS).sort()).toEqual([
      "antigravity",
      "claude-code",
      "codebuddy",
      "codex",
      "cursor",
      "droid",
      "dsh",
      "kiro",
      "minimax",
      "omp",
      "opencode",
      "pi",
      "trae",
      "zcode",
    ]);
    expect(
      getInitToolChoices()
        .map((t) => t.key)
        .sort(),
    ).toEqual([
      "antigravity",
      "claude",
      "codebuddy",
      "codex",
      "cursor",
      "droid",
      "dsh",
      "kiro",
      "mcode",
      "omp",
      "opencode",
      "pi",
      "trae",
      "zcode",
    ]);
  });

  it("registers DeepSeek and Cursor without the hosts this release skips", () => {
    const src = readFileSync(join(ROOT, "src/cli/index.ts"), "utf-8");
    expect(src).toMatch(/\.option\("--claude"/);
    expect(src).toMatch(/\.option\("--codex"/);
    expect(src).toMatch(/\.option\("--opencode"/);
    expect(src).toMatch(/\.option\("--pi"/);
    expect(src).toMatch(/\.option\("--omp"/);
    expect(src).toMatch(/\.option\("--dsh"/);
    expect(src).toMatch(/\.option\("--cursor"/);
    expect(src).toMatch(/\.option\("--trae"/);
    expect(src).toMatch(/\.option\("--antigravity"/);
    expect(src).toMatch(/\.option\("--droid"/);
    expect(src).not.toMatch(/--gemini|--kimi|--copilot/);
  });
});

describe("remember-only command templates", () => {
  it("ships the recording command and the three supporting skills", () => {
    expect(getCommandTemplates().map((t) => t.name)).toEqual(["remember"]);
    expect(getSkillTemplates().map((t) => t.name)).toEqual(["update-spec"]);
    expect(getBundledSkillTemplates().map((t) => t.name)).toEqual([
      "mini-trellis-plan",
      "mini-trellis-session-insight",
      "mini-trellis-task",
    ]);
  });
});

describe("platform template maps", () => {
  it("ships the same bounded discovery and continuation instructions in Plan and Task", () => {
    const discovery = readFileSync(join(ROOT, "src/templates/common/find-plans.md"), "utf8").trimEnd();
    for (const host of PLATFORM_IDS) {
      const files = [...(collectPlatformTemplates(host) ?? [])];
      for (const suffix of [
        "mini-trellis-plan/SKILL.md",
        "mini-trellis-task/references/file-operations.md",
      ]) {
        const file = files.find(([name]) => name.endsWith(suffix));
        expect(file?.[1], host + " " + suffix).toContain(discovery);
      }
    }
  });

  it("renders the same topic-writing guidance in both writers for every host", () => {
    const guidance = readFileSync(join(ROOT, "src/templates/common/write-topic.md"), "utf8").trimEnd();
    for (const host of PLATFORM_IDS) {
      const files = [...(collectPlatformTemplates(host) ?? [])];
      for (const name of ["remember", "update-spec"]) {
        const writers = files.filter(([file]) =>
          file.endsWith(`/mini-trellis-${name}/SKILL.md`) ||
          file.endsWith(`/mini-trellis/${name}.md`) ||
          file.endsWith(`/mini-trellis-${name}.md`),
        );
        expect(writers.length, `${host} ${name}`).toBeGreaterThan(0);
        for (const [file, content] of writers) {
          expect(content, file).toContain(guidance);
          expect(content, file).not.toContain("{{WRITE_TOPIC}}");
          // Host-specific front matter and the skill preamble can override the shared instructions.
          expect(content, file).not.toMatch(/Edit an existing README or docs/i);
          expect(content, file).toContain("relative Markdown link");
          expect(content, file).toContain("documentation work");
        }
      }
    }
  });

  it("checks linked corrections on direct reads without granting edits to project docs", () => {
    for (const host of PLATFORM_IDS) {
      const files = [...(collectPlatformTemplates(host) ?? [])];
      for (const name of ["session-insight", "plan", "task"]) {
        const skill = files.find(([path]) => path.endsWith(`/mini-trellis-${name}/SKILL.md`));
        const label = `${host} ${name}`;
        expect(skill?.[1], label).toContain("mem related");
        expect(skill?.[1], label).not.toContain("update the owning README/docs");
      }
    }
  });

  it("writes mini-trellis remember/session-insight and no start/finish-work", () => {
    const claude = posixKeys(collectPlatformTemplates("claude-code"));
    const codex = posixKeys(collectPlatformTemplates("codex"));
    const opencode = posixKeys(collectPlatformTemplates("opencode"));
    const pi = posixKeys(collectPlatformTemplates("pi"));
    const all = [...claude, ...codex, ...opencode, ...pi];

    expect(claude).toContain(".claude/commands/mini-trellis/remember.md");
    expect(claude).toContain(".claude/hooks/session-start.py");
    expect(claude).toContain(
      ".claude/skills/mini-trellis-session-insight/SKILL.md",
    );
    expect(claude).toContain(
      ".claude/skills/mini-trellis-update-spec/SKILL.md",
    );

    expect(codex).toContain(".agents/skills/mini-trellis-remember/SKILL.md");
    expect(codex).toContain(".codex/hooks.json");
    expect(codex).toContain(".codex/hooks/session-start.py");

    expect(opencode).toContain(".opencode/commands/mini-trellis/remember.md");
    expect(opencode).toContain(".opencode/plugins/mini-trellis/index.js");
    expect(opencode).not.toContain(".opencode/plugins/session-start.js");
    expect(opencode).not.toContain(
      ".opencode/plugins/inject-workflow-state.js",
    );
    expect(opencode).not.toContain(
      ".opencode/plugins/inject-subagent-context.js",
    );

    expect(pi).toContain(".pi/extensions/mini-trellis/index.ts");
    expect(pi).toContain(".pi/prompts/mini-trellis-remember.md");
    expect(pi).not.toContain(".pi/extensions/trellis/index.ts");

    const dsh = posixKeys(collectPlatformTemplates("dsh"));
    const cursor = posixKeys(collectPlatformTemplates("cursor"));
    expect(dsh).toContain(".dsh/skills/mini-trellis-remember/SKILL.md");
    expect(dsh).toContain(".dsh/skills/mini-trellis-session-insight/SKILL.md");
    expect(dsh.some((rel) => rel.startsWith(".agents/"))).toBe(false);
    expect(dsh.some((rel) => rel.includes("trellis-agent"))).toBe(false);
    expect(dsh.join("\n")).not.toMatch(/trellis_wait|beforeSubmitPrompt/);
    expect(
      collectPlatformTemplates("dsh")?.get(
        ".dsh/skills/mini-trellis-session-insight/SKILL.md",
      ),
    ).toMatch(/no project SessionStart/);
    expect(
      collectPlatformTemplates("dsh")?.get(
        ".dsh/skills/mini-trellis-session-insight/SKILL.md",
      ),
    ).toMatch(/~\/\.dsh\/sessions/);

    expect(cursor).toContain(".cursor/hooks/session-start.py");
    expect(cursor).toContain(".cursor/skills/mini-trellis-remember/SKILL.md");
    expect(cursor.some((rel) => rel.startsWith(".agents/"))).toBe(false);
    expect(cursor.some((rel) => rel.includes("/agents/"))).toBe(false);
    const cursorHooks = JSON.parse(
      collectPlatformTemplates("cursor")?.get(".cursor/hooks.json") ?? "{}",
    ) as { hooks: Record<string, unknown> };
    expect(Object.keys(cursorHooks.hooks)).toEqual(["sessionStart"]);
    expect(JSON.stringify(cursorHooks)).not.toMatch(/beforeSubmitPrompt/);
    expect(
      collectPlatformTemplates("cursor")?.get(
        ".cursor/skills/mini-trellis-session-insight/SKILL.md",
      ),
    ).toMatch(/conversation history is not parsed/);
    const cursorInsight = collectPlatformTemplates("cursor")?.get(
      ".cursor/skills/mini-trellis-session-insight/SKILL.md",
    );
    expect(cursorInsight).toMatch(/AGENTS\.md/);
    expect(cursorInsight).not.toMatch(
      /can receive the short SessionStart context/,
    );

    for (const rel of [...all, ...dsh, ...cursor]) {
      const base = rel.split("/").pop() ?? rel;
      expect(FORBIDDEN_BASENAMES.has(base)).toBe(false);
    }
  });
});

describe("mem help", () => {
  it("lists project knowledge and session commands in top-level help mem", () => {
    const text = execFileSync(
      process.execPath,
      [join(ROOT, "bin/mini-trellis.js"), "help", "mem"],
      { encoding: "utf8" },
    );
    expect(text).toContain("recall|read|related|journal|list|search");
    expect(text).toContain("project documents");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not teach --phase or task.py", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    runMem(["help"]);
    const text = log.mock.calls.map((c) => String(c[0])).join("\n");
    expect(text).toMatch(/mini-trellis mem/);
    expect(text).not.toMatch(/--phase/);
    expect(text).not.toMatch(/task\.py/);
    expect(text).not.toMatch(/brainstorm|finish-work/);
  });
});

describe("session_context has no update probe", () => {
  it("never spawns a version check or teaches trellis update", () => {
    const src = readFileSync(
      join(ROOT, "src/templates/trellis/scripts/common/session_context.py"),
      "utf-8",
    );
    const hook = readFileSync(
      join(ROOT, "src/templates/shared-hooks/session-start.py"),
      "utf-8",
    );
    for (const text of [src, hook]) {
      expect(text).not.toMatch(/get_update_hint|update available/);
      expect(text).not.toMatch(/run trellis update|@mindfoldhq\/trellis/);
    }
  });
});
