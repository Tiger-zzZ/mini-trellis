/**
 * `mini-trellis migrate`: switching a project that Trellis set up over to
 * mini-trellis. Trellis is not installed in CI, so the residue is planted by
 * hand using the paths a real `trellis init` writes.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

vi.mock("figlet", () => ({
  default: { textSync: vi.fn(() => "mini-trellis") },
}));
vi.mock("inquirer", () => ({
  default: { prompt: vi.fn() },
}));

import inquirer from "inquirer";

import { buildDoctorReport } from "../../src/commands/doctor.js";
import { init, type InitOptions } from "../../src/commands/init.js";
import {
  migrate,
  collectTrellisResidue,
  buildMigratePlan,
  legacyHostPlatforms,
} from "../../src/commands/migrate.js";
import { buildTasksConvergePlan } from "../../src/commands/migrate-tasks.js";
import { setWriteMode } from "../../src/utils/file-writer.js";
import { hashContent } from "../../src/utils/managed-manifest.js";
import { resetResolvedPythonCommand } from "../../src/configurators/shared.js";

const noop = (): void => undefined;

/** `migrate()` refuses to prompt without a TTY, and the test runner has none. */
function interactiveTty(): void {
  vi.spyOn(process, "stdin", "get").mockReturnValue({
    isTTY: true,
  } as unknown as typeof process.stdin);
}

/**
 * Roots a real `trellis init` leaves behind, minus anything mini-trellis
 * ships. Directories are named as directories so cleanup removes the whole
 * tree, not just the file inside it.
 */
const TRELLIS_RESIDUE: [string, "file" | "dir"][] = [
  [".claude/agents/trellis-check.md", "file"],
  [".claude/commands/trellis", "dir"],
  [".claude/skills/trellis-brainstorm", "dir"],
  [".claude/hooks/inject-workflow-state.py", "file"],
  [".claude/hooks/statusline.py", "file"],
  [".codex/agents/trellis-implement.toml", "file"],
  [".codex/hooks/inject-workflow-state.py", "file"],
  [".opencode/agents/trellis-check.md", "file"],
  [".opencode/commands/trellis", "dir"],
  [".opencode/skills/trellis-check", "dir"],
  [".opencode/plugins/inject-workflow-state.js", "file"],
  [".pi/agents/trellis-research.md", "file"],
  [".pi/prompts/trellis-continue.md", "file"],
  [".pi/skills/trellis-meta", "dir"],
  [".pi/extensions/trellis", "dir"],
  [".agents/skills/trellis-finish-work", "dir"],
  [".trellis/workflow.md", "file"],
  [".trellis/scripts/task.py", "file"],
  [".trellis/scripts/common/task_store.py", "file"],
  [".trellis/scripts/common/task_context.py", "file"],
  [".trellis/scripts/common/task_utils.py", "file"],
  [".trellis/scripts/common/task_queue.py", "file"],
  [".trellis/scripts/common/cli_adapter.py", "file"],
  [".trellis/.template-hashes.json", "file"],
  [".trellis/.version", "file"],
];

function plant(root: string, rel: string, body = "trellis\n"): void {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, body);
}

function plantAll(root: string): void {
  for (const [rel, kind] of TRELLIS_RESIDUE) {
    if (kind === "dir") {
      fs.mkdirSync(path.join(root, rel), { recursive: true });
      plant(root, `${rel}/SKILL.md`);
    } else {
      plant(root, rel);
    }
  }
}

function removeAll(root: string): void {
  for (const [rel] of TRELLIS_RESIDUE) {
    fs.rmSync(path.join(root, rel), { recursive: true, force: true });
  }
}

function exists(root: string, rel: string): boolean {
  return fs.existsSync(path.join(root, rel));
}

function snapshot(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  const visit = (rel: string): void => {
    for (const entry of fs.readdirSync(path.join(root, rel), {
      withFileTypes: true,
    })) {
      const child = path.join(rel, entry.name);
      const abs = path.join(root, child);
      if (entry.isDirectory()) {
        files[child] = "directory";
        visit(child);
      } else if (entry.isSymbolicLink()) {
        files[child] = `link:${fs.readlinkSync(abs)}`;
      } else {
        files[child] = fs.readFileSync(abs).toString("base64");
      }
    }
  };
  visit("");
  return files;
}

describe("migrate", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "mini-trellis-migrate-")),
    );
    vi.spyOn(process, "cwd").mockReturnValue(tmpDir);
    // The failure paths call process.exit; throw instead so the assertions run
    // rather than the worker dying.
    vi.spyOn(process, "exit").mockImplementation((code) => {
      throw new Error(`exit ${code}`);
    });
    vi.spyOn(console, "log").mockImplementation(noop);
    vi.spyOn(console, "warn").mockImplementation(noop);
    vi.spyOn(console, "error").mockImplementation(noop);
    resetResolvedPythonCommand();
    await init({
      yes: true,
      force: true,
      user: "tester",
      claude: true,
      codex: true,
      opencode: true,
      opencodeVersion: "1",
      pi: true,
    });
    plantAll(tmpDir);
    // User content that must survive the migration.
    plant(tmpDir, ".trellis/spec/guides/index.md", "# Thinking Guides\n");
    plant(tmpDir, ".trellis/workspace/tester/journal-1.md", "my notes\n");
    // One active and one archived Trellis task: memory-layer content plus the
    // workflow files that leave the topic.
    plant(tmpDir, ".trellis/tasks/01-old/task.json", "{}\n");
    plant(tmpDir, ".trellis/tasks/01-old/prd.md", "# PRD\n");
    plant(tmpDir, ".trellis/tasks/01-old/design.md", "# Design\n");
    plant(tmpDir, ".trellis/tasks/01-old/research/other.md", "# Other\n");
    plant(
      tmpDir,
      ".trellis/tasks/01-old/research/note.md",
      "see `.trellis/tasks/01-old/research/other.md`, `.trellis/tasks/01-old/prd.md`\n",
    );
    plant(tmpDir, ".trellis/tasks/archive/2026-09/02-old/task.json", "{}\n");
    plant(
      tmpDir,
      ".trellis/tasks/archive/2026-09/02-old/research/cold.md",
      "# Cold\n",
    );
    plant(
      tmpDir,
      ".trellis/.runtime/sessions/s.json",
      `${JSON.stringify(
        {
          platform: "claude",
          current_task: ".trellis/tasks/01-old",
          current_run: null,
        },
        null,
        2,
      )}\n`,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetResolvedPythonCommand();
    setWriteMode("ask");
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("finds Trellis residue but never mini-trellis's own files", () => {
    const found = collectTrellisResidue(tmpDir);

    expect(found).toContain(".claude/commands/trellis");
    expect(found).toContain(".pi/extensions/trellis");
    expect(found).toContain(".trellis/workflow.md");
    expect(found).toContain(".trellis/scripts/task.py");

    // `.opencode/lib/trellis-context.js` carries the Trellis name but is
    // mini-trellis's own module, imported by the OpenCode SessionStart plugin.
    expect(found).not.toContain(".opencode/lib/trellis-context.js");
    // Trellis's config parser is still imported by mini-trellis's scripts.
    expect(found).not.toContain(".trellis/scripts/common/trellis_config.py");
    // mini-trellis's own surfaces must never match.
    for (const rel of found) {
      expect(rel).not.toContain("mini-trellis");
    }
  });

  it("changes nothing on --dry-run", () => {
    const before = collectTrellisResidue(tmpDir);
    return migrate({ dryRun: true }).then(() => {
      expect(collectTrellisResidue(tmpDir)).toEqual(before);
      expect(exists(tmpDir, ".trellis/.version")).toBe(true);
      expect(exists(tmpDir, ".claude/commands/trellis")).toBe(true);
      expect(exists(tmpDir, ".claude/hooks/statusline.py")).toBe(true);
      expect(exists(tmpDir, ".trellis/tasks/01-old/task.json")).toBe(true);
      expect(exists(tmpDir, ".trellis/research/01-old")).toBe(false);
      expect(vi.mocked(console.log).mock.calls.at(-1)?.[0]).toContain(
        "After reviewing this plan, run: mini-trellis migrate",
      );
    });
  });

  it("adds a missing local-state ignore file only when migration runs", async () => {
    const ignorePath = path.join(tmpDir, ".trellis/.gitignore");
    fs.rmSync(ignorePath);
    await migrate({ dryRun: true });
    expect(fs.existsSync(ignorePath)).toBe(false);
    expect(vi.mocked(console.log).mock.calls.flat().join("\n")).toContain(
      "add missing local-state ignore rules",
    );

    await migrate({ yes: true });
    const rules = fs.readFileSync(ignorePath, "utf8");
    expect(rules).toContain(".runtime/");
    expect(rules).toContain(".developer");
  });

  it("preserves an existing user ignore file during migration", async () => {
    const ignorePath = path.join(tmpDir, ".trellis/.gitignore");
    const custom =
      "# User-owned rules\n.runtime/\n.developer\nprivate-notes/\n";
    fs.writeFileSync(ignorePath, custom);
    await migrate({ yes: true });
    expect(fs.readFileSync(ignorePath, "utf8")).toBe(custom);
  });

  it("removes the Trellis surface and keeps the memory data", async () => {
    const plan = buildMigratePlan(tmpDir);
    const removed = plan.deletions.length + (plan.dropsVersion ? 1 : 0);
    await migrate({ yes: true });

    const output = vi
      .mocked(console.log)
      .mock.calls.map((c) => String(c[0]))
      .join("\n");
    expect(output).toContain(`Will be deleted (${removed}):`);
    expect(output).toContain(`${removed} Trellis path(s) removed`);

    expect(collectTrellisResidue(tmpDir)).toEqual([]);
    expect(exists(tmpDir, ".trellis/.version")).toBe(false);

    // Keep project notes and make the new memory guide reachable.
    expect(
      fs.readFileSync(
        path.join(tmpDir, ".trellis/spec/guides/index.md"),
        "utf-8",
      ),
    ).toBe(
      "# Thinking Guides\n\n- [Mini-Trellis Memory Layer](./mini-memory.md)\n",
    );
    expect(
      fs.readFileSync(
        path.join(tmpDir, ".trellis/workspace/tester/journal-1.md"),
        "utf-8",
      ),
    ).toBe("my notes\n");

    // The hook and its dependencies are mini-trellis's now.
    expect(exists(tmpDir, ".claude/hooks/session-start.py")).toBe(true);
    expect(exists(tmpDir, ".trellis/scripts/common/active_task.py")).toBe(true);
    expect(
      fs.readFileSync(path.join(tmpDir, ".trellis/config.yaml"), "utf-8"),
    ).toContain('session_commit_message: "[mini-trellis] journal"');
    expect(
      fs
        .readFileSync(path.join(tmpDir, ".codex/config.toml"), "utf-8")
        .match(/written by mini-trellis/g),
    ).toHaveLength(1);
  });

  it("saves edited workflow and skill attachments before retiring their entry points", async () => {
    const files = {
      ".agents/skills/trellis-check/receipts.md": "Keep invoice IDs.\n",
      ".trellis/workflow.md": "Check the settlement date.\n",
      ".trellis/scripts/add_session.py": "# export receipts\n",
      ".codex/hooks/session-start.py": "# custom hook\n",
    };
    for (const [file, text] of Object.entries(files)) plant(tmpDir, file, text);
    // Adding a second host to Trellis records the edited workflow as current.
    plant(tmpDir, ".trellis/.template-hashes.json", JSON.stringify({
      __version: 2,
      hashes: { ".trellis/workflow.md": hashContent(files[".trellis/workflow.md"]) },
    }));
    const saved = () => fs.readdirSync(path.join(tmpDir, ".trellis"))
      .filter((p) => p.startsWith(".backup-migrate-"));
    await migrate({ dryRun: true });
    expect(saved()).toEqual([]);
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining("receipts.md"));
    await migrate({ yes: true });
    expect(saved()).toHaveLength(1);
    for (const [file, text] of Object.entries(files)) {
      if (file.endsWith(".py"))
        expect(fs.readFileSync(path.join(tmpDir, file), "utf8")).not.toBe(text);
      else expect(exists(tmpDir, file)).toBe(false);
      expect(fs.readFileSync(path.join(tmpDir, ".trellis", saved()[0], file), "utf8")).toBe(text);
    }
    await migrate({ yes: true });
    expect(saved()).toHaveLength(1);
  });

  it("backs up a customized mini skill when a leftover host triggers reinstallation", async () => {
    await migrate({ yes: true });
    const skill = ".agents/skills/mini-trellis-task/SKILL.md";
    const original = fs.readFileSync(path.join(tmpDir, skill), "utf8");
    const edited = original + "\nCheck the settlement window.\n";
    plant(tmpDir, skill, edited);
    plant(tmpDir, ".cursor/commands/trellis-start.md");
    await migrate({ dryRun: true });
    expect(fs.readFileSync(path.join(tmpDir, skill), "utf8")).toBe(edited);
    await migrate({ yes: true });
    expect(fs.readFileSync(path.join(tmpDir, skill), "utf8")).toBe(original);
    const copies = fs.readdirSync(path.join(tmpDir, ".trellis"))
      .filter((p) => p.startsWith(".backup-migrate-") && exists(tmpDir, path.join(".trellis", p, skill)));
    expect(copies).toHaveLength(1);
    expect(fs.readFileSync(path.join(tmpDir, ".trellis", copies[0], skill), "utf8")).toBe(edited);
  });

  it("repairs an already migrated project without rewriting custom rules or hooks", async () => {
    await migrate({ yes: true });
    const topic = ".trellis/research/01-old/design.md";
    const hook = ".codex/hooks/session-start.py";
    const spec = ".trellis/spec/backend/error-handling.md";
    const read = (file: string) => fs.readFileSync(path.join(tmpDir, file), "utf8");
    // Original from Trellis 0.6.17. The old migration discarded its manifest.
    const original = `# Error Handling

> How errors are handled in this project.

---

## Overview

<!--
Document your project's error handling conventions here.

Questions to answer:
- What error types do you define?
- How are errors propagated?
- How are errors logged?
- How are errors returned to clients?
-->

(To be filled by the team)

---

## Error Types

<!-- Custom error classes/types -->

(To be filled by the team)

---

## Error Handling Patterns

<!-- Try-catch patterns, error propagation -->

(To be filled by the team)

---

## API Error Responses

<!-- Standard error response format -->

(To be filled by the team)

---

## Common Mistakes

<!-- Error handling mistakes your team has made -->

(To be filled by the team)
`;
    plant(tmpDir, spec, original.replaceAll("\n", "\r\n"));
    plant(tmpDir, hook, "# project hook\n");
    expect(buildDoctorReport(tmpDir).checks.map(c => c.name)).toContain("legacy-trellis");
    await migrate({ dryRun: true });
    expect(exists(tmpDir, spec)).toBe(true);
    await migrate({ yes: true });
    expect(exists(tmpDir, spec)).toBe(false);
    const custom = original + "Retry after settlement.\n";
    plant(tmpDir, spec, custom);
    plant(tmpDir, topic, "[Requirement](./prd.md)");
    expect(buildDoctorReport(tmpDir).checks.map(c => c.name)).toContain("legacy-task-links");
    expect(read(topic)).toBe("[Requirement](./prd.md)");
    await migrate({ yes: true });
    expect(read(topic)).toBe("[Requirement](./legacy/prd.md)");
    expect(read(spec)).toBe(custom);
    expect(read(hook)).toBe("# project hook\n");
    expect(buildDoctorReport(tmpDir).checks.map(c => c.name)).not.toContain("legacy-task-links");
  });

  it("replaces Trellis hook config without dropping user settings", async () => {
    fs.writeFileSync(
      path.join(tmpDir, ".claude/settings.json"),
      JSON.stringify(
        {
          env: {
            CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR: "1",
            USER_KEEP: "1",
          },
          hooks: {
            SessionStart: [
              {
                matcher: "startup",
                hooks: [
                  {
                    type: "command",
                    command: "python3 .claude/hooks/session-start.py",
                    timeout: 10,
                    statusMessage: "Loading Trellis context",
                  },
                ],
              },
            ],
            PreToolUse: [
              {
                matcher: "Task",
                hooks: [
                  {
                    type: "command",
                    command:
                      "python3 .claude/hooks/inject-subagent-context.py",
                  },
                ],
              },
            ],
            UserPromptSubmit: [
              {
                hooks: [
                  {
                    type: "command",
                    command: "python3 .claude/hooks/inject-workflow-state.py",
                  },
                  { type: "command", command: "echo keep-claude" },
                ],
              },
            ],
          },
          statusLine: {
            type: "command",
            command: "python3 .claude/hooks/statusline.py",
          },
        },
        null,
        2,
      ) + "\n",
    );
    fs.writeFileSync(
      path.join(tmpDir, ".codex/hooks.json"),
      JSON.stringify(
        {
          hooks: {
            UserPromptSubmit: [
              {
                hooks: [
                  {
                    type: "command",
                    command:
                      "python3 -X utf8 .codex/hooks/inject-workflow-state.py",
                  },
                ],
              },
              {
                hooks: [{ type: "command", command: "echo keep-codex" }],
              },
            ],
            SessionStart: [
              {
                matcher: "startup",
                hooks: [
                  {
                    type: "command",
                    command: "python3 -X utf8 .codex/hooks/session-start.py",
                    statusMessage: "Loading Trellis context",
                  },
                ],
              },
            ],
            SubagentStart: [
              {
                matcher: "trellis-implement",
                hooks: [
                  {
                    type: "command",
                    command:
                      "python3 -X utf8 .codex/hooks/inject-subagent-context.py",
                  },
                ],
              },
            ],
          },
        },
        null,
        2,
      ) + "\n",
    );
    fs.writeFileSync(
      path.join(tmpDir, ".pi/settings.json"),
      JSON.stringify(
        {
          enableSkillCommands: true,
          extensions: [
            "./extensions/trellis/index.ts",
            "./extensions/user-ext.ts",
          ],
          prompts: ["./prompts"],
          packages: [
            { source: "npm:pi-subagents" },
            { source: "npm:user-pkg" },
          ],
        },
        null,
        2,
      ) + "\n",
    );
    fs.writeFileSync(
      path.join(tmpDir, ".codex/config.toml"),
      [
        "# Project-scoped Codex defaults for Trellis workflows.",
        'project_doc_fallback_filenames = ["AGENTS.md"]',
        'model = "gpt-user"',
        "",
        "[agents]",
        "max_depth = 1",
        'model = "user-agent-model"',
        "",
      ].join("\n"),
    );
    const before = snapshot(tmpDir);
    await migrate({ dryRun: true });
    expect(snapshot(tmpDir)).toEqual(before);
    const preview = vi.mocked(console.log).mock.calls.map((c) => String(c[0])).join("\n");
    expect(preview).toContain("keeping unrelated user hooks and environment variables");
    expect(preview).toContain("replace bundled scripts; keep other files");
    expect(preview).not.toContain("Will be overwritten");

    await migrate({ yes: true });

    const claude = fs.readFileSync(
      path.join(tmpDir, ".claude/settings.json"),
      "utf-8",
    );
    expect(claude).not.toMatch(/inject-|statusline\.py|Loading Trellis context/);
    expect(claude).toContain("USER_KEEP");
    expect(claude).toContain("echo keep-claude");
    expect(claude.match(/session-start\.py/g)).toHaveLength(4);
    expect(claude).not.toContain('"statusLine"');

    const codex = fs.readFileSync(
      path.join(tmpDir, ".codex/hooks.json"),
      "utf-8",
    );
    expect(codex).not.toMatch(/inject-|Loading Trellis context/);
    expect(codex).toContain("echo keep-codex");
    expect(codex.match(/session-start\.py/g)).toHaveLength(1);
    expect(codex).toContain("Loading mini-trellis context");

    const pi = JSON.parse(
      fs.readFileSync(path.join(tmpDir, ".pi/settings.json"), "utf-8"),
    ) as {
      extensions: string[];
      packages: { source: string }[];
      enableSkillCommands: boolean;
    };
    expect(pi.extensions).toEqual([
      "./extensions/user-ext.ts",
      "./extensions/mini-trellis/index.ts",
    ]);
    expect(pi.packages).toEqual([{ source: "npm:user-pkg" }]);
    expect(pi.enableSkillCommands).toBe(true);

    const toml = fs.readFileSync(
      path.join(tmpDir, ".codex/config.toml"),
      "utf-8",
    );
    expect(toml).toContain('model = "gpt-user"');
    expect(toml).toContain('model = "user-agent-model"');
    expect(toml).not.toMatch(/max_depth\s*=\s*1/);
    expect(toml).not.toContain("for Trellis workflows");
    expect(toml.match(/written by mini-trellis/g)).toHaveLength(1);
  });

  it("repairs hook config after the Trellis scripts are already gone", async () => {
    removeAll(tmpDir);
    fs.rmSync(path.join(tmpDir, ".trellis/tasks"), {
      recursive: true,
      force: true,
    });
    fs.writeFileSync(
      path.join(tmpDir, ".codex/hooks.json"),
      JSON.stringify(
        {
          hooks: {
            UserPromptSubmit: [
              {
                hooks: [
                  {
                    type: "command",
                    command:
                      "python3 -X utf8 .codex/hooks/inject-workflow-state.py",
                  },
                ],
              },
            ],
          },
        },
        null,
        2,
      ) + "\n",
    );

    await migrate({ yes: true });

    const codex = fs.readFileSync(
      path.join(tmpDir, ".codex/hooks.json"),
      "utf-8",
    );
    expect(codex).not.toContain("inject-");
    expect(codex.match(/session-start\.py/g)).toHaveLength(1);
  });

  it.each([
    ["present on disk", ""],
    ["already missing", ""],
    ["present on disk", " --mode read"],
    ["already missing", " --mode read"],
  ])(
    "scrubs non-allowlisted Claude inject-spec-context.py hooks when script is %s with args '%s'",
    async (scriptState, scriptArgs) => {
      const legacyCommand =
        "python .claude/hooks/inject-spec-context.py" + scriptArgs;
      removeAll(tmpDir);
      fs.rmSync(path.join(tmpDir, ".trellis/tasks"), {
        recursive: true,
        force: true,
      });
      if (scriptState === "present on disk") {
        plant(
          tmpDir,
          ".claude/hooks/inject-spec-context.py",
          "# spec context injector\n",
        );
      }
      fs.writeFileSync(
        path.join(tmpDir, ".claude/settings.json"),
        JSON.stringify(
          {
            model: "user-model",
            env: {
              CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR: "1",
              USER_KEEP: "1",
            },
            hooks: {
              SessionStart: [
                {
                  matcher: "startup",
                  hooks: [
                    {
                      type: "command",
                      command: "python .claude/hooks/session-start.py",
                      timeout: 30,
                    },
                  ],
                },
                {
                  matcher: "clear",
                  hooks: [
                    {
                      type: "command",
                      command: legacyCommand,
                    },
                  ],
                },
                {
                  matcher: "compact",
                  hooks: [
                    {
                      type: "command",
                      command: legacyCommand,
                    },
                  ],
                },
              ],
              PostToolUse: [
                {
                  matcher: "Read|Edit|Write|MultiEdit",
                  hooks: [
                    {
                      type: "command",
                      command: legacyCommand,
                    },
                    {
                      type: "command",
                      command: "echo keep-post-tool",
                    },
                  ],
                },
              ],
              UserPromptSubmit: [
                {
                  hooks: [{ type: "command", command: "echo keep-prompt" }],
                },
              ],
            },
          },
          null,
          2,
        ) + "\n",
      );

      expect(legacyHostPlatforms(tmpDir)).toContain("claude-code");
      await migrate({ yes: true });

      expect(exists(tmpDir, ".claude/hooks/inject-spec-context.py")).toBe(false);
      const claudeText = fs.readFileSync(
        path.join(tmpDir, ".claude/settings.json"),
        "utf-8",
      );
      expect(claudeText).not.toContain("inject-spec-context.py");
      expect(claudeText.match(/session-start\.py/g)).toHaveLength(4);

      const parsed = JSON.parse(claudeText) as {
        model: string;
        env: Record<string, string>;
        hooks: {
          SessionStart: { matcher: string }[];
          PostToolUse: { matcher: string; hooks: { command: string }[] }[];
          UserPromptSubmit: { hooks: { command: string }[] }[];
        };
      };
      expect(parsed.model).toBe("user-model");
      expect(parsed.env.USER_KEEP).toBe("1");
      expect(parsed.hooks.SessionStart.map((g) => g.matcher)).toEqual([
        "startup",
        "resume",
        "clear",
        "compact",
      ]);
      expect(parsed.hooks.PostToolUse).toEqual([
        {
          matcher: "Read|Edit|Write|MultiEdit",
          hooks: [{ type: "command", command: "echo keep-post-tool" }],
        },
      ]);
      expect(parsed.hooks.UserPromptSubmit).toEqual([
        { hooks: [{ type: "command", command: "echo keep-prompt" }] },
      ]);
      expect(legacyHostPlatforms(tmpDir)).not.toContain("claude-code");
      expect(buildDoctorReport(tmpDir).ok).toBe(true);

      const after = snapshot(tmpDir);
      await migrate({ yes: true });
      expect(snapshot(tmpDir)).toEqual(after);
    },
  );

  it.each(["present on disk", "already missing"])(
    "scrubs non-allowlisted Codex inject-spec-context.py hooks when script is %s",
    async (scriptState) => {
      removeAll(tmpDir);
      fs.rmSync(path.join(tmpDir, ".trellis/tasks"), {
        recursive: true,
        force: true,
      });
      if (scriptState === "present on disk") {
        plant(
          tmpDir,
          ".codex/hooks/inject-spec-context.py",
          "# spec context injector\n",
        );
      }
      fs.writeFileSync(
        path.join(tmpDir, ".codex/hooks.json"),
        JSON.stringify(
          {
            hooks: {
              PostToolUse: [
                {
                  matcher: "Read|Edit|Write|MultiEdit",
                  hooks: [
                    {
                      type: "command",
                      command:
                        "python3 -X utf8 .codex/hooks/inject-spec-context.py",
                    },
                    { type: "command", command: "echo keep-codex" },
                  ],
                },
              ],
            },
          },
          null,
          2,
        ) + "\n",
      );

      expect(legacyHostPlatforms(tmpDir)).toContain("codex");
      await migrate({ yes: true });

      expect(exists(tmpDir, ".codex/hooks/inject-spec-context.py")).toBe(false);
      const codexText = fs.readFileSync(
        path.join(tmpDir, ".codex/hooks.json"),
        "utf-8",
      );
      expect(codexText).not.toContain("inject-spec-context.py");
      expect(codexText).toContain("echo keep-codex");
      expect(codexText.match(/session-start\.py/g)).toHaveLength(1);
      expect(legacyHostPlatforms(tmpDir)).not.toContain("codex");
      expect(buildDoctorReport(tmpDir).ok).toBe(true);
    },
  );

  it("repairs standalone Claude statusLine when statusline.py is already missing", async () => {
    removeAll(tmpDir);
    fs.rmSync(path.join(tmpDir, ".trellis/tasks"), {
      recursive: true,
      force: true,
    });
    fs.writeFileSync(
      path.join(tmpDir, ".claude/settings.json"),
      JSON.stringify(
        {
          env: { USER_KEEP: "1" },
          statusLine: {
            type: "command",
            command: "python3 .claude/hooks/statusline.py",
          },
        },
        null,
        2,
      ) + "\n",
    );

    expect(legacyHostPlatforms(tmpDir)).toContain("claude-code");
    await migrate({ yes: true });

    const claude = JSON.parse(
      fs.readFileSync(path.join(tmpDir, ".claude/settings.json"), "utf-8"),
    ) as { env: Record<string, string>; statusLine?: unknown };
    expect(claude.env.USER_KEEP).toBe("1");
    expect(claude.statusLine).toBeUndefined();
    expect(legacyHostPlatforms(tmpDir)).not.toContain("claude-code");
    expect(buildDoctorReport(tmpDir).ok).toBe(true);
  });

  it("does not trigger false-positive migration on non-invoked inject mentions", async () => {
    removeAll(tmpDir);
    fs.rmSync(path.join(tmpDir, ".trellis/tasks"), {
      recursive: true,
      force: true,
    });
    const claudeSettings = JSON.parse(
      fs.readFileSync(path.join(tmpDir, ".claude/settings.json"), "utf-8"),
    ) as Record<string, unknown>;
    claudeSettings.env = {
      ...((claudeSettings.env as Record<string, string>) ?? {}),
      NOTE: "inject-test",
    };
    claudeSettings.statusLine = {
      type: "command",
      command: "echo .claude/hooks/statusline.py",
    };
    (claudeSettings.hooks as Record<string, unknown>).UserPromptSubmit = [
      {
        hooks: [
          {
            type: "command",
            command: "echo .claude/hooks/inject-spec-context.py",
          },
        ],
      },
    ];
    fs.writeFileSync(
      path.join(tmpDir, ".claude/settings.json"),
      JSON.stringify(claudeSettings, null, 2) + "\n",
    );

    const codexHooks = JSON.parse(
      fs.readFileSync(path.join(tmpDir, ".codex/hooks.json"), "utf-8"),
    ) as Record<string, unknown>;
    (codexHooks.hooks as Record<string, unknown>).UserPromptSubmit = [
      {
        hooks: [
          {
            type: "command",
            command: "python3 lint.py .codex/hooks/inject-spec-context.py",
          },
        ],
      },
    ];
    fs.writeFileSync(
      path.join(tmpDir, ".codex/hooks.json"),
      JSON.stringify(codexHooks, null, 2) + "\n",
    );

    expect(legacyHostPlatforms(tmpDir)).toEqual([]);
    expect(buildDoctorReport(tmpDir).ok).toBe(true);

    const before = snapshot(tmpDir);
    await migrate({ yes: true });
    expect(snapshot(tmpDir)).toEqual(before);
  });

  it("converges task directories into research topics", async () => {
    const native = ".trellis/work/01-old.md";
    plant(tmpDir, native, "# Current original\n");
    await migrate({ yes: true });
    expect(fs.readFileSync(path.join(tmpDir, native), "utf8")).toBe("# Current original\n");

    expect(exists(tmpDir, ".trellis/tasks")).toBe(false);

    // Active and archived tasks keep their names, date prefixes included.
    expect(exists(tmpDir, ".trellis/research/01-old/research/other.md")).toBe(
      true,
    );
    expect(exists(tmpDir, ".trellis/research/01-old/design.md")).toBe(true);
    expect(
      exists(
        tmpDir,
        ".trellis/research/archive/2026-09/02-old/research/cold.md",
      ),
    ).toBe(true);

    // Workflow files leave the topic; `--yes` archives them rather than
    // deleting, so nothing the user might want back is gone.
    expect(exists(tmpDir, ".trellis/research/01-old/legacy/task.json")).toBe(
      true,
    );
    expect(exists(tmpDir, ".trellis/research/01-old/legacy/prd.md")).toBe(true);
    expect(exists(tmpDir, ".trellis/research/01-old/task.json")).toBe(false);
    expect(exists(tmpDir, ".trellis/research/01-old/prd.md")).toBe(false);
    expect(
      exists(
        tmpDir,
        ".trellis/research/archive/2026-09/02-old/legacy/task.json",
      ),
    ).toBe(true);
  });

  it("repoints task references to retained notes and archived requirements", async () => {
    await migrate({ yes: true });

    const note = fs.readFileSync(
      path.join(tmpDir, ".trellis/research/01-old/research/note.md"),
      "utf-8",
    );
    // Content that stays inside the topic moves with it.
    expect(note).toContain(".trellis/research/01-old/research/other.md");
    expect(note).not.toContain(".trellis/tasks/01-old/research/other.md");
    expect(note).toContain(".trellis/research/01-old/legacy/prd.md");
  });

  it("drops the active-task pointer with the tasks tree", async () => {
    const malformed = ".trellis/.runtime/sessions/null.json";
    plant(tmpDir, malformed, "null\n");
    await migrate({ yes: true });

    const session = JSON.parse(
      fs.readFileSync(
        path.join(tmpDir, ".trellis/.runtime/sessions/s.json"),
        "utf-8",
      ),
    ) as { current_task: unknown; platform: string };
    expect(session.current_task).toBeNull();
    expect(session.platform).toBe("claude");
    expect(fs.readFileSync(path.join(tmpDir, malformed), "utf8")).toBe("null\n");
  });

  it("deletes the workflow files when the user asks for it", async () => {
    vi.mocked(inquirer.prompt)
      .mockResolvedValueOnce({ proceed: true })
      .mockResolvedValueOnce({ disposition: "delete" });
    interactiveTty();

    await migrate();

    expect(exists(tmpDir, ".trellis/tasks")).toBe(false);
    expect(exists(tmpDir, ".trellis/research/01-old/legacy")).toBe(false);
    expect(exists(tmpDir, ".trellis/research/01-old/task.json")).toBe(false);
    expect(exists(tmpDir, ".trellis/research/01-old/design.md")).toBe(true);
  });

  it("stops instead of merging into a topic the user already has", async () => {
    plant(tmpDir, ".trellis/research/01-old/mine.md", "my own note\n");

    await expect(migrate({ yes: true })).rejects.toThrow("exit 1");

    expect(exists(tmpDir, ".trellis/tasks/01-old/task.json")).toBe(true);
    expect(exists(tmpDir, ".trellis/research/01-old/mine.md")).toBe(true);
    // Nothing else ran either: the Trellis surface is still in place.
    expect(exists(tmpDir, ".trellis/workflow.md")).toBe(true);
  });

  it("converges leftover tasks on a project with no Trellis surface", async () => {
    // What a project migrated by an older release looks like: the instruction
    // files are gone, the task directories are not. Nothing but the tasks tree
    // triggers the run, which is what the gate has to accept.
    removeAll(tmpDir);
    const inbox = ".trellis/research/README.md";
    plant(tmpDir, inbox, "# Existing project research\n");
    expect(collectTrellisResidue(tmpDir)).toEqual([]);

    await migrate({ yes: true });

    expect(exists(tmpDir, ".trellis/tasks")).toBe(false);
    expect(exists(tmpDir, ".trellis/research/01-old/legacy/task.json")).toBe(
      true,
    );
    // Converging leftover tasks must preserve the earlier project's own inbox.
    expect(fs.readFileSync(path.join(tmpDir, inbox), "utf8")).toBe("# Existing project research\n");
    expect(exists(tmpDir, ".trellis/scripts/common/active_task.py")).toBe(true);
  });

  it.each(["file", "directory"])(
    "rejects an existing legacy %s before changing any files",
    async (kind) => {
      plant(
        tmpDir,
        kind === "file"
          ? ".trellis/tasks/01-old/legacy"
          : ".trellis/tasks/01-old/legacy/notes.md",
        "keep me\n",
      );
      const before = snapshot(tmpDir);
      await expect(migrate({ dryRun: true })).rejects.toThrow("exit 1");
      await expect(migrate({ yes: true })).rejects.toThrow("exit 1");
      expect(snapshot(tmpDir)).toEqual(before);
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining("legacy"),
      );
    },
  );

  it.skipIf(process.platform === "win32")(
    "preserves dangling and directory symlinks left under tasks",
    async () => {
      plant(tmpDir, "evidence/data.csv", "original\n");
      const directoryLink = path.join(tmpDir, ".trellis/tasks/evidence-link");
      const danglingLink = path.join(tmpDir, ".trellis/tasks/missing-link");
      fs.symlinkSync(path.join(tmpDir, "evidence"), directoryLink);
      fs.symlinkSync(path.join(tmpDir, "missing"), danglingLink);
      const before = snapshot(tmpDir);
      await migrate({ dryRun: true });
      expect(snapshot(tmpDir)).toEqual(before);
      await migrate({ yes: true });
      expect(fs.lstatSync(directoryLink).isSymbolicLink()).toBe(true);
      expect(fs.lstatSync(danglingLink).isSymbolicLink()).toBe(true);
      expect(
        fs.readFileSync(path.join(tmpDir, "evidence/data.csv"), "utf-8"),
      ).toBe("original\n");
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining("kept as-is"),
      );
    },
  );

  it.skipIf(process.platform === "win32")(
    "does not follow task symlinks while counting or rewriting notes",
    async () => {
      const original = ".trellis/tasks/01-old/research/other.md\n";
      plant(tmpDir, "external.md", original);
      fs.rmSync(path.join(tmpDir, ".trellis/tasks/01-old/design.md"));
      fs.symlinkSync(
        path.join(tmpDir, "external.md"),
        path.join(tmpDir, ".trellis/tasks/01-old/design.md"),
      );
      fs.symlinkSync(".", path.join(tmpDir, ".trellis/tasks/01-old/cycle"));
      await migrate({ yes: true });
      expect(fs.readFileSync(path.join(tmpDir, "external.md"), "utf-8")).toBe(
        original,
      );
      expect(
        fs
          .lstatSync(path.join(tmpDir, ".trellis/research/01-old/design.md"))
          .isSymbolicLink(),
      ).toBe(true);
      expect(
        fs
          .lstatSync(path.join(tmpDir, ".trellis/research/01-old/legacy/cycle"))
          .isSymbolicLink(),
      ).toBe(true);
    },
  );

  it.skipIf(process.platform === "win32")(
    "treats a dangling topic destination as a conflict",
    async () => {
      fs.symlinkSync(
        path.join(tmpDir, "missing"),
        path.join(tmpDir, ".trellis/research/01-old"),
      );
      const before = snapshot(tmpDir);
      await expect(migrate({ yes: true })).rejects.toThrow("exit 1");
      expect(snapshot(tmpDir)).toEqual(before);
    },
  );

  it
    .skipIf(process.platform === "win32")
    .each([
      ".trellis/tasks",
      ".trellis/tasks/archive",
      ".trellis/research/archive/2026-09",
      ".trellis/.runtime/sessions",
    ])(
    "rejects a symlink at migration directory %s before mutation",
    async (rel) => {
      const link = path.join(tmpDir, rel);
      const target = path.join(tmpDir, "external-directory");
      fs.mkdirSync(path.dirname(link), { recursive: true });
      if (fs.existsSync(link)) fs.renameSync(link, target);
      else fs.mkdirSync(target);
      fs.symlinkSync(target, link);
      const before = snapshot(tmpDir);
      await expect(migrate({ yes: true })).rejects.toThrow(
        "Cannot converge through a symlink",
      );
      expect(snapshot(tmpDir)).toEqual(before);
    },
  );

  it.skipIf(process.platform === "win32")(
    "stops before migration writes through a script-directory link outside the project",
    async () => {
      const outside = fs.mkdtempSync(path.join(os.tmpdir(), "mini-trellis-migrate-outside-"));
      try {
        plant(outside, "add_session.py", "outside content\n");
        const scripts = path.join(tmpDir, ".trellis/scripts");
        fs.renameSync(scripts, path.join(tmpDir, "existing-scripts"));
        fs.symlinkSync(outside, scripts);
        const before = snapshot(tmpDir);
        await expect(migrate({ yes: true })).rejects.toThrow("escapes project root");
        expect(snapshot(tmpDir)).toEqual(before);
        expect(snapshot(outside)).toEqual({
          "add_session.py": Buffer.from("outside content\n").toString("base64"),
        });
      } finally {
        fs.rmSync(outside, { recursive: true, force: true });
      }
    },
  );

  it("fails before mutation when a task directory cannot be read", async () => {
    const before = snapshot(tmpDir);
    const read = fs.readdirSync;
    const spy = vi.spyOn(fs, "readdirSync").mockImplementation(((
      abs: fs.PathLike,
      options: unknown,
    ) => {
      if (String(abs) === path.join(tmpDir, ".trellis/tasks/01-old")) {
        throw Object.assign(new Error("unreadable task"), { code: "EACCES" });
      }
      return Reflect.apply(read, fs, [abs, options]);
    }) as typeof fs.readdirSync);
    await expect(migrate({ yes: true })).rejects.toThrow("unreadable task");
    spy.mockRestore();
    expect(snapshot(tmpDir)).toEqual(before);
  });

  it("repoints exact task paths before using only unambiguous archived-name fallbacks", async () => {
    plant(
      tmpDir,
      ".trellis/tasks/archive/2026-08/01-old/research/other.md",
      "archived\n",
    );
    plant(
      tmpDir,
      ".trellis/tasks/archive/2026-08/02-old/research/cold.md",
      "older archive\n",
    );
    plant(
      tmpDir,
      ".trellis/tasks/archive/2026-09/03-only/research/cold.md",
      "unique archive\n",
    );
    plant(
      tmpDir,
      ".trellis/tasks/01-old/research/refs.md",
      [
        ".trellis/tasks/01-old/research/other.md",
        ".trellis/tasks/archive/2026-08/01-old/research/other.md",
        ".trellis/tasks/archive/2026-09/02-old/research/cold.md",
        ".trellis/tasks/archive/2026-08/02-old/research/cold.md",
        ".trellis/tasks/02-old/research/cold.md",
        ".trellis/tasks/03-only/research/cold.md",
      ].join("\n"),
    );
    const plan = buildTasksConvergePlan(tmpDir);
    await migrate({ yes: true });
    expect(
      fs.readFileSync(
        path.join(tmpDir, ".trellis/research/01-old/research/refs.md"),
        "utf-8",
      ),
    ).toBe(
      [
        ".trellis/research/01-old/research/other.md",
        ".trellis/research/archive/2026-08/01-old/research/other.md",
        ".trellis/research/archive/2026-09/02-old/research/cold.md",
        ".trellis/research/archive/2026-08/02-old/research/cold.md",
        ".trellis/tasks/02-old/research/cold.md",
        ".trellis/research/archive/2026-09/03-only/research/cold.md",
      ].join("\n"),
    );
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining(
        `${plan.mentions.repoint} reference(s) repointed`,
      ),
    );
  });

  it("leaves the OpenCode SessionStart plugin loadable", async () => {
    await migrate({ yes: true });

    const plugin = path.join(tmpDir, ".opencode/plugins/session-start.js");
    expect(fs.existsSync(plugin)).toBe(true);
    const imported = [
      ...fs.readFileSync(plugin, "utf-8").matchAll(/from\s+"(\.[^"]+)"/g),
    ].map((m) => m[1]);
    for (const rel of imported) {
      expect(fs.existsSync(path.resolve(path.dirname(plugin), rel))).toBe(true);
    }
  });

  it("replaces the Trellis block in AGENTS.md and keeps the user's text", async () => {
    // What a real `trellis init` leaves at the top, plus the user's own notes.
    plant(
      tmpDir,
      "AGENTS.md",
      [
        "<!-- TRELLIS:START -->",
        "# Trellis Instructions",
        "",
        "- `.trellis/workflow.md` — development phases, when to create tasks",
        "- `.trellis/tasks/` — active and archived tasks",
        "",
        "Prefer `/trellis:finish-work` and `/trellis:continue`.",
        "<!-- TRELLIS:END -->",
        "",
        "# House rules",
        "",
        "Run the linter before every commit.",
        "",
      ].join("\n"),
    );

    await migrate({ yes: true });

    const agents = fs.readFileSync(path.join(tmpDir, "AGENTS.md"), "utf-8");
    expect(agents).toMatch(/^<!-- TRELLIS:START -->\n# mini-trellis/);
    expect(agents).toContain("Run the linter before every commit.");
    expect(agents).not.toMatch(
      /workflow\.md|\.trellis\/tasks|finish-work|\/trellis:continue/,
    );
    expect(agents).not.toMatch(/\{\{/);
    // Exactly one managed block.
    expect(agents.match(/<!-- TRELLIS:START -->/g)).toHaveLength(1);
  });

  it("does nothing when the project has no Trellis install", async () => {
    removeAll(tmpDir);
    fs.rmSync(path.join(tmpDir, ".trellis/tasks"), {
      recursive: true,
      force: true,
    });
    expect(collectTrellisResidue(tmpDir)).toEqual([]);
    // A mini-trellis project has `.trellis/.version` too, so its presence
    // alone must not count as something to migrate.
    plant(tmpDir, ".trellis/.version", "0.1.0");

    await migrate({ yes: true });

    expect(exists(tmpDir, ".trellis/.version")).toBe(true);
    expect(exists(tmpDir, ".claude/commands/mini-trellis/remember.md")).toBe(
      true,
    );
  });
});

describe("Cursor migration", () => {
  let tmpDir: string;
  const config = ".cursor/hooks.json";

  beforeEach(() => {
    tmpDir = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "mini-trellis-cursor-migrate-")),
    );
    vi.spyOn(process, "cwd").mockReturnValue(tmpDir);
    vi.spyOn(console, "log").mockImplementation(noop);
    resetResolvedPythonCommand();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetResolvedPythonCommand();
    setWriteMode("ask");
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("replaces Trellis entry points in Cursor and preserves custom ones", async () => {
    const oldFiles = [
      ".cursor/agents/trellis-implement.md",
      ".cursor/commands/trellis-continue.md",
      ".cursor/commands/trellis-finish-work.md",
      ".cursor/hooks/inject-shell-session-context.py",
      ".cursor/hooks/inject-subagent-context.py",
      ".cursor/hooks/inject-workflow-state.py",
      ".cursor/skills/trellis-before-dev/SKILL.md",
      ".cursor/skills/trellis-meta/references/overview.md",
    ];
    const userFiles = [
      ".cursor/agents/trellis-audit.md",
      ".cursor/commands/trellis-help.md",
      ".cursor/hooks/inject-custom.py",
      ".cursor/skills/trellis-custom/SKILL.md",
    ];
    for (const file of oldFiles) plant(tmpDir, file);
    for (const file of userFiles) plant(tmpDir, file, "custom\n");
    plant(tmpDir, ".cursor/hooks/session-start.py", "# Trellis startup\n");

    const userStart = { type: "prompt", prompt: "Read team notes" };
    const userTool = { command: "python3 .cursor/hooks/inject-custom.py" };
    const userShell = {
      command: "python3 lint.py .cursor/hooks/inject-shell-session-context.py",
    };
    plant(
      tmpDir,
      config,
      JSON.stringify({
        version: 1,
        custom: { keep: true },
        hooks: {
          sessionStart: [
            { command: "python3 .cursor/hooks/session-start.py", timeout: 10 },
            userStart,
          ],
          preToolUse: [
            {
              command: "python3 .cursor/hooks/inject-subagent-context.py",
              matcher: "Task|Subagent",
            },
            userTool,
          ],
          beforeSubmitPrompt: [
            { command: "python3 .cursor/hooks/inject-workflow-state.py" },
          ],
          beforeShellExecution: [
            { command: "python3 .cursor/hooks/inject-shell-session-context.py" },
            userShell,
          ],
        },
      }),
    );

    const before = snapshot(tmpDir);
    await migrate({ dryRun: true });
    expect(snapshot(tmpDir)).toEqual(before);
    await migrate({ yes: true });

    for (const file of oldFiles) expect(exists(tmpDir, file), file).toBe(false);
    for (const file of userFiles) {
      expect(fs.readFileSync(path.join(tmpDir, file), "utf8")).toBe("custom\n");
    }
    expect(exists(tmpDir, ".cursor/skills/mini-trellis-remember/SKILL.md")).toBe(
      true,
    );
    const readConfig = fs.readFileSync(path.join(tmpDir, config), "utf8");
    expect(JSON.parse(readConfig)).toEqual({
      version: 1,
      custom: { keep: true },
      hooks: {
        sessionStart: [
          userStart,
          {
            command: expect.stringMatching(
              / -X utf8 \.cursor\/hooks\/session-start\.py$/,
            ),
            timeout: 30,
          },
        ],
        preToolUse: [userTool],
        beforeShellExecution: [userShell],
      },
    });
  });

  it.each(["missing legacy script", "duplicate startup"])(
    "repairs a previously migrated Cursor project with %s",
    async (residue) => {
      await init({ yes: true, user: "tester", cursor: true });
      const file = path.join(tmpDir, config);
      const miniConfig = ".trellis/config.yaml";
      const userConfig = "# Recording preferences\nmax_journal_lines: 325\n";
      plant(tmpDir, miniConfig, userConfig);
      const clean = fs.readFileSync(file, "utf8");
      const { version, hooks } = JSON.parse(clean);
      if (residue === "duplicate startup") {
        hooks.sessionStart.unshift({
          command: 'python3 -X utf8 "./.cursor/hooks/session-start.py"',
          timeout: 10,
        });
      } else {
        hooks.beforeSubmitPrompt = [
          { command: "python3 .cursor/hooks/inject-workflow-state.py" },
        ];
      }
      plant(tmpDir, config, JSON.stringify({ version, hooks }));

      expect(buildDoctorReport(tmpDir).ok).toBe(false);
      await migrate({ yes: true });
      expect(fs.readFileSync(file, "utf8")).toEqual(clean);
      expect(fs.readFileSync(path.join(tmpDir, miniConfig), "utf8")).toBe(userConfig);
      expect(buildDoctorReport(tmpDir).ok).toBe(true);
      const after = snapshot(tmpDir);
      await migrate({ yes: true });
      expect(snapshot(tmpDir)).toEqual(after);
    },
  );

  it("leaves the project intact when the Cursor hook config is invalid", async () => {
    plant(tmpDir, ".trellis/workflow.md");
    plant(tmpDir, ".cursor/hooks/session-start.py");
    plant(tmpDir, ".cursor/hooks/inject-workflow-state.py");
    plant(tmpDir, config, '{"hooks":{"sessionStart":false}}');
    const before = snapshot(tmpDir);

    await expect(migrate({ yes: true })).rejects.toThrow(config);
    expect(snapshot(tmpDir)).toEqual(before);
  });
});

describe("legacy init guard", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "mini-trellis-warn-")),
    );
    vi.spyOn(process, "cwd").mockReturnValue(tmpDir);
    resetResolvedPythonCommand();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetResolvedPythonCommand();
    setWriteMode("ask");
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function runInit(): Promise<string> {
    const log = vi.spyOn(console, "log").mockImplementation(noop);
    vi.spyOn(console, "warn").mockImplementation(noop);
    vi.spyOn(console, "error").mockImplementation(noop);
    await init({ yes: true, force: true, user: "tester", claude: true });
    return log.mock.calls.map((c) => String(c[0])).join("\n");
  }

  it.each([
    [".trellis/workflow.md", "# Four phases\n"],
    [".claude/hooks/inject-workflow-state.py", "# injector\n"],
    [".codex/hooks/inject-subagent-context.py", "# injector\n"],
    ["AGENTS.md", "<!-- TRELLIS:START -->\nRead workflow.md\n<!-- TRELLIS:END -->\n"],
    [".claude/settings.json", '{"hooks":{"UserPromptSubmit":[{"hooks":[{"command":"python3 .claude/hooks/inject-workflow-state.py"}]}]}}'],
  ])("blocks every init mode without writing when %s is legacy", async (relative, body) => {
    plant(tmpDir, relative, body);
    plant(tmpDir, ".claude/hooks/session-start.py", "print('OLD START')\n");
    const before = snapshot(tmpDir);
    const log = vi.spyOn(console, "log").mockImplementation(noop);
    const modes: InitOptions[] = [
      { yes: true },
      { yes: true, claude: true },
      { yes: true, claude: true, force: true },
      { yes: true, codex: true, skipExisting: true },
    ];
    for (const options of modes) {
      await expect(init(options)).rejects.toThrow("mini-trellis migrate --dry-run");
      expect(snapshot(tmpDir)).toEqual(before);
    }
    expect(log.mock.calls.flat().join("\n")).not.toMatch(/Already initialized|mini-trellis initialized/);
  });

  it.each(["workflow", "managed block"])("migrates old SessionStart with only a legacy %s", async (shape) => {
    if (shape === "workflow") plant(tmpDir, ".trellis/workflow.md");
    else plant(tmpDir, "AGENTS.md", "<!-- TRELLIS:START -->\nRead workflow.md\n<!-- TRELLIS:END -->\n\nHouse rules\n");
    plant(tmpDir, ".claude/hooks/session-start.py", "print('OLD START')\n");
    plant(tmpDir, ".claude/settings.json", JSON.stringify({
      env: { USER_KEEP: "1" },
      hooks: { SessionStart: [{ hooks: [{ type: "command", command: "python3 .claude/hooks/session-start.py" }] }] },
    }));
    vi.spyOn(console, "log").mockImplementation(noop);
    await migrate({ yes: true });
    expect(fs.readFileSync(path.join(tmpDir, ".claude/hooks/session-start.py"), "utf8")).not.toContain("OLD START");
    expect(fs.readFileSync(path.join(tmpDir, ".claude/settings.json"), "utf8")).toContain("USER_KEEP");
    expect(exists(tmpDir, ".trellis/workflow.md")).toBe(false);
    if (shape === "managed block") {
      expect(fs.readFileSync(path.join(tmpDir, "AGENTS.md"), "utf8")).toContain("House rules");
    }
  });

  it("stays quiet on a clean project", async () => {
    const text = await runInit();
    expect(text).not.toMatch(/Trellis path/);
    expect(text.trim().split("\n").at(-1)).toContain("mini-trellis mem recall");
    await init({ yes: true, codex: true });
    expect(exists(tmpDir, ".codex/hooks/session-start.py")).toBe(true);
  });
});
