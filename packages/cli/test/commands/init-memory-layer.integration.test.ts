/**
 * Phase 6: fresh `mini-trellis init` writes a four-host memory skeleton.
 * No task.py / workflow.md / tasks/ / start-continue-finish-work.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

vi.mock("inquirer", () => ({
  default: { prompt: vi.fn() },
}));

import inquirer from "inquirer";

import { miniMemoryGuideContent } from "../../src/templates/markdown/index.js";
import { init } from "../../src/commands/init.js";
import { setWriteMode } from "../../src/utils/file-writer.js";
import { resetResolvedPythonCommand } from "../../src/configurators/shared.js";
import {
  collectPlatformTemplates,
  PLATFORM_IDS,
} from "../../src/configurators/index.js";
import { runRefresh } from "../../src/commands/refresh.js";
import {
  hashContent,
  readManifest,
  writeManifest,
} from "../../src/utils/managed-manifest.js";

function has(cmd: string, args: string[]): boolean {
  try {
    execFileSync(cmd, args, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}
const canRun = has("git", ["--version"]) && has("python3", ["--version"]);

const noop = (): void => undefined;

function git(cwd: string, ...args: string[]): void {
  execFileSync("git", ["-C", cwd, ...args], { stdio: "ignore" });
}

function exists(root: string, rel: string): boolean {
  return fs.existsSync(path.join(root, rel));
}

function walkFiles(root: string): string[] {
  const out: string[] = [];
  function walk(dir: string): void {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(abs);
      } else {
        out.push(path.relative(root, abs).split(path.sep).join("/"));
      }
    }
  }
  if (fs.existsSync(root)) walk(root);
  return out.sort();
}

describe.skipIf(!canRun)("init memory-layer skeleton", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "mini-trellis-init-")),
    );
    git(tmpDir, "init", "-q", "-b", "main");
    git(tmpDir, "config", "user.email", "t@example.com");
    git(tmpDir, "config", "user.name", "Test");
    vi.spyOn(process, "cwd").mockReturnValue(tmpDir);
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
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetResolvedPythonCommand();
    setWriteMode("ask");
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("starts without a journal name and can add it later without changing hosts", async () => {
    const project = fs.mkdtempSync(path.join(tmpDir, "first-use-"));
    vi.spyOn(process, "cwd").mockReturnValue(project);
    vi.mocked(inquirer.prompt).mockClear();
    const log = vi.mocked(console.log);
    log.mockClear();
    await init({ codex: true });
    expect(inquirer.prompt).not.toHaveBeenCalled();
    expect(exists(project, ".trellis/.developer")).toBe(false);
    expect(exists(project, ".trellis/scripts/task_record.py")).toBe(true);
    expect(exists(project, ".gitattributes")).toBe(false);
    expect(exists(project, ".trellis/workspace")).toBe(false);
    expect(exists(project, ".codex/hooks.json")).toBe(true);
    expect(exists(project, ".claude")).toBe(false);
    const output = log.mock.calls.flat().join("\n");
    expect(output).toMatch(/Codex:.*\/hooks/);
    expect(output).toContain("Leave them unchanged.");
    expect(output).not.toContain("init -u");
    expect(output).toContain("mini-trellis mem recall");
    expect(output).not.toContain('recall "tests"');
    expect(output).toMatch(/AGENTS\.md.*\.trellis/);
    expect(fs.readdirSync(path.join(project, ".trellis/research"))).toEqual([]);
    expect(fs.readdirSync(path.join(project, ".trellis/spec"))).toEqual([]);
    expect(output.split("Ask \"")[0].trim().split("\n").length).toBeLessThanOrEqual(3);
    expect(output).not.toContain("Claude Code:");

    log.mockClear();
    fs.unlinkSync(path.join(project, ".trellis/scripts/task_record.py"));
    await init({ user: "Alex Lee" });
    expect(exists(project, ".trellis/scripts/task_record.py")).toBe(false);
    expect(exists(project, ".trellis/workspace/Alex Lee/journal-1.md")).toBe(true);
    expect(exists(project, ".trellis/workspace/index.md")).toBe(true);
    expect(fs.readFileSync(path.join(project, ".gitattributes"), "utf8")).toContain("merge=union");
    expect(exists(project, ".claude")).toBe(false);
    expect(log.mock.calls.flat().join("\n")).not.toContain("/hooks");
  });

  it("leaves the project alone when no platform or journal alias is chosen", async () => {
    const helper = path.join(tmpDir, ".trellis/scripts/task_record.py");
    const instructions = path.join(tmpDir, "AGENTS.md");
    fs.unlinkSync(helper);
    fs.writeFileSync(instructions, "# Team instructions\n");
    const before = walkFiles(tmpDir);
    vi.mocked(inquirer.prompt)
      .mockResolvedValueOnce({ action: "add-platform" })
      .mockResolvedValueOnce({ tools: [] })
      .mockResolvedValueOnce({ action: "add-developer" })
      .mockResolvedValueOnce({ alias: "  " });
    for (let i = 0; i < 2; i++) {
      await init({});
      expect(walkFiles(tmpDir)).toEqual(before);
      expect(fs.readFileSync(instructions, "utf8")).toBe("# Team instructions\n");
    }
  });

  it("points a returning user at refresh when -y keeps an older task helper", async () => {
    const project = fs.mkdtempSync(path.join(tmpDir, "returning-"));
    vi.spyOn(process, "cwd").mockReturnValue(project);
    await init({ codex: true, yes: true });
    const helper = path.join(project, ".trellis/scripts/task_record.py");
    const older = "# Older task helper with list only\n";
    fs.writeFileSync(helper, older);
    const log = vi.mocked(console.log);
    log.mockClear();
    await init({ codex: true, yes: true });
    expect(fs.readFileSync(helper, "utf8")).toBe(older);
    expect(log.mock.calls.flat().join("\n")).toContain("mini-trellis refresh --dry-run");
  });

  it("shows the selected host's next step for initial and incremental setup", async () => {
    const project = fs.mkdtempSync(path.join(tmpDir, "new-host-"));
    vi.spyOn(process, "cwd").mockReturnValue(project);
    const log = vi.mocked(console.log);
    log.mockClear();
    await init({ yes: true });
    expect(exists(project, ".claude/settings.json")).toBe(true);
    expect(exists(project, ".codex")).toBe(false);
    expect(log.mock.calls.flat().join("\n")).toMatch(/Claude Code:.*project root.*hook/i);
    log.mockClear();
    await init({ codex: true, antigravity: true, yes: true });
    const added = log.mock.calls.flat().join("\n");
    expect(added).toMatch(/Codex:.*\/hooks/);
    expect(added).toContain("Antigravity:");
    expect(added).not.toContain("Claude Code:");
    expect(added).toContain("mini-trellis mem recall");
    expect(added).toContain("mini-trellis doctor");
    expect(exists(project, ".trellis/.developer")).toBe(false);
  });

  it("installs the package context helper on demand and keeps previously installed helpers repairable", async () => {
    const project = fs.mkdtempSync(path.join(tmpDir, "context-"));
    vi.spyOn(process, "cwd").mockReturnValue(project);
    await init({ codex: true, yes: true });
    const entry = ".trellis/scripts/get_context.py";
    const dependency = ".trellis/scripts/common/session_context.py";
    for (const operation of ["first", "refresh"]) {
      if (operation === "refresh") expect(runRefresh({ cwd: project }).ok).toBe(true);
      expect(exists(project, entry)).toBe(false);
      expect(exists(project, dependency)).toBe(false);
    }
    await init({ opencode: true, opencodeVersion: "2", yes: true });
    expect(exists(project, entry)).toBe(true);
    expect(exists(project, dependency)).toBe(true);
    fs.unlinkSync(path.join(project, dependency));
    expect(runRefresh({ cwd: project, codex: true }).ok).toBe(true);
    expect(exists(project, dependency)).toBe(true);
    const result = execFileSync("python3", ["-B", entry, "--mode", "packages", "--json"], {cwd: project, encoding: "utf8"});
    expect(JSON.parse(result)).toHaveProperty("mode");
  });

  it("updates the managed task and catalog scripts when adding a host", async () => {
    const project = fs.mkdtempSync(path.join(tmpDir, "legacy-"));
    vi.spyOn(process, "cwd").mockReturnValue(project);
    await init({ yes: true, claude: true });
    const scripts = [
      ".trellis/scripts/task_record.py",
      ".trellis/scripts/common/knowledge_catalog.py",
    ];
    const manifest = readManifest(project);
    for (const relative of scripts) {
      const old = "# previous release\n";
      fs.writeFileSync(path.join(project, relative), old);
      manifest.files[relative] = hashContent(old);
    }
    writeManifest(project, manifest);

    await expect(
      init({ yes: true, codex: true, skipExisting: true }),
    ).rejects.toThrow(/refresh.*--skip-existing/);
    expect(exists(project, ".codex")).toBe(false);
    expect(readManifest(project)).toEqual(manifest);

    await init({ yes: true, codex: true });

    expect(exists(project, ".codex/hooks.json")).toBe(true);
    const installed = readManifest(project);
    for (const relative of scripts) {
      const expected = fs.readFileSync(path.join(tmpDir, relative), "utf8");
      expect(fs.readFileSync(path.join(project, relative), "utf8")).toBe(expected);
      expect(installed.files[relative]).toBe(hashContent(expected));
    }
  });

  it.each(["edited", "untracked"])(
    "protects an %s shared script before adding a host",
    async (state) => {
      const relative = ".trellis/scripts/task_record.py";
      const custom = "# local task helper\n";
      fs.writeFileSync(path.join(tmpDir, relative), custom);
      const manifest = readManifest(tmpDir);
      if (state === "untracked") {
        delete manifest.files[".trellis/scripts/task_record.py"];
        writeManifest(tmpDir, manifest);
      }

      await expect(init({ yes: true, cursor: true })).rejects.toThrow(
        /task_record\.py.*refresh/,
      );
      expect(fs.readFileSync(path.join(tmpDir, relative), "utf8")).toBe(custom);
      expect(exists(tmpDir, ".cursor")).toBe(false);
      expect(readManifest(tmpDir)).toEqual(manifest);
    },
  );

  it.each([
    { label: "default host", options: { yes: true }, host: ".claude" },
    { label: "explicit host", options: { codex: true }, host: ".codex" },
    { label: "developer only", options: { yes: true, user: "A B" }, host: null },
  ])("completes a knowledge-only checkout for $label", async ({ options, host }) => {
    const project = path.join(tmpDir, "partial");
    vi.spyOn(process, "cwd").mockReturnValue(project);
    const inputs = [
      ".trellis/spec/guides/index.md",
      ".trellis/config.yaml",
      ".trellis/workspace/index.md",
      ".trellis/work/selected/task_plan.md",
    ];
    for (const rel of inputs) {
      const target = path.join(project, rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, `existing ${rel}\n`);
    }
    await init(options);
    for (const rel of [".trellis/scripts/add_session.py", ".trellis/scripts/task_record.py", ".trellis/scripts/common/paths.py", "AGENTS.md"]) {
      expect(exists(project, rel), rel).toBe(true);
    }
    if (host) expect(exists(project, host)).toBe(true);
    else {
      expect(exists(project, ".claude")).toBe(false);
      expect(exists(project, ".codex")).toBe(false);
      expect(exists(project, ".trellis/workspace/A B/index.md")).toBe(true);
      expect(fs.readFileSync(path.join(project, ".trellis/.developer"), "utf8")).toContain("name=A B");
    }

    const custom = path.join(project, ".trellis/scripts/task_record.py");
    fs.writeFileSync(custom, "# local script edit\n");
    fs.unlinkSync(path.join(project, ".trellis/scripts/init_developer.py"));
    await init(options);
    expect(exists(project, ".trellis/scripts/init_developer.py")).toBe(true);
    for (const rel of inputs) {
      expect(fs.readFileSync(path.join(project, rel), "utf8")).toBe(`existing ${rel}\n`);
    }
    const refreshed = runRefresh({ cwd: project, dryRun: true, json: true });
    expect(refreshed.items.find(item => item.path === ".trellis/scripts/task_record.py")?.action).toBe("conflict");
    expect(fs.readFileSync(custom, "utf8")).toBe("# local script edit\n");
  });

  it("rejects an invalid developer directory before a fresh or incremental install writes files", async () => {
    const project = fs.mkdtempSync(path.join(tmpDir, "blank-"));
    vi.spyOn(process, "cwd").mockReturnValue(project);
    const invalid = { yes: true, user: "Team/Service", codex: true };
    await expect(init(invalid)).rejects.toThrow(/workspace directory name/);
    await expect(init({ ...invalid, user: "Index.md" })).rejects.toThrow(/index\.md/i);
    expect(fs.readdirSync(project)).toEqual([]);
    await init({ yes: true, user: "Valid Name", claude: true });
    const before = walkFiles(project);
    await expect(init(invalid)).rejects.toThrow(/workspace directory name/);
    await expect(init({ ...invalid, user: "" })).rejects.toThrow(/workspace directory name/);
    expect(walkFiles(project)).toEqual(before);
    await init({ ...invalid, user: "Valid Name" });
    expect(exists(project, ".codex/hooks.json")).toBe(true);
  });

  it.each(["Alex Lee", "Team/Service"])("keeps personal journals opt-in even with a Git display name (%s)", async name => {
    const project = fs.mkdtempSync(path.join(tmpDir, "git-name-"));
    git(project, "init", "-q");
    git(project, "config", "user.name", name);
    vi.spyOn(process, "cwd").mockReturnValue(project);
    await init({ yes: true, codex: true });
    expect(exists(project, ".codex/hooks.json")).toBe(true);
    expect(exists(project, ".trellis/.developer")).toBe(false);
    expect(exists(project, ".trellis/workspace/Alex Lee")).toBe(false);
    expect(exists(project, ".trellis/workspace/Team")).toBe(false);
  });

  it("leaves sharing files alone when a customized helper exits without creating a journal", async () => {
    const project = fs.mkdtempSync(path.join(tmpDir, "journal-exit-"));
    vi.spyOn(process, "cwd").mockReturnValue(project);
    await init({ yes: true, codex: true });
    const helper = path.join(project, ".trellis/scripts/init_developer.py");
    fs.writeFileSync(helper, 'print("ok")\n');
    const log = vi.mocked(console.log);
    log.mockClear();
    await expect(init({ yes: true, user: "Reader" })).rejects.toThrow(/journal.*init_developer\.py/i);
    expect(log.mock.calls.flat().join("\n")).not.toContain("Journal ready");
    expect(exists(project, ".trellis/workspace/index.md")).toBe(false);
    expect(exists(project, ".gitattributes")).toBe(false);
    expect(fs.readFileSync(helper, "utf8")).toBe('print("ok")\n');
  });

  it("leaves an existing journal and project untouched when given a different name", async () => {
    const project = fs.mkdtempSync(path.join(tmpDir, "journal-name-"));
    vi.spyOn(process, "cwd").mockReturnValue(project);
    await init({ yes: true, user: "First", claude: true });
    const before = walkFiles(project);
    await expect(init({ codex: true, user: "Second" })).rejects.toThrow(/already.*journal/i);
    expect(walkFiles(project)).toEqual(before);
    expect(fs.readFileSync(path.join(project, ".trellis/.developer"), "utf8")).toContain("name=First");
  });

  it("keeps an invalid identity file and reports a failed developer setup", async () => {
    const project = path.join(tmpDir, "partial");
    const identity = path.join(project, ".trellis/.developer");
    fs.mkdirSync(path.dirname(identity), { recursive: true });
    fs.writeFileSync(identity, "unrecognized identity\n");
    vi.spyOn(process, "cwd").mockReturnValue(project);
    await expect(init({ yes: true, user: "tester" })).rejects.toThrow(/no readable developer name/);
    expect(fs.readFileSync(identity, "utf8")).toBe("unrecognized identity\n");
    expect(exists(project, ".trellis/workspace/tester")).toBe(false);
  });

  it("stops incremental init at a redirected skeleton directory and can be retried", async () => {
    const project = path.join(tmpDir, "partial");
    const target = path.join(tmpDir, "private-scripts");
    fs.mkdirSync(path.join(project, ".trellis"), { recursive: true });
    fs.mkdirSync(target);
    const scripts = path.join(project, ".trellis/scripts");
    fs.symlinkSync(target, scripts, "junction");
    vi.spyOn(process, "cwd").mockReturnValue(project);
    await expect(init({ yes: true, codex: true })).rejects.toThrow(/escapes project root/);
    expect(fs.readdirSync(target)).toEqual([]);
    fs.unlinkSync(scripts);
    await init({ yes: true, codex: true });
    expect(exists(project, ".trellis/scripts/task_record.py")).toBe(true);
  });

  it.each([false, true])(
    "restores local-state ignores on reinit without a host flag (identity=%s)",
    async (withIdentity) => {
      const ignorePath = path.join(tmpDir, ".trellis/.gitignore");
      fs.rmSync(ignorePath);
      await init({ yes: true, ...(withIdentity ? { user: "tester" } : {}) });
      expect(fs.readFileSync(ignorePath, "utf8")).toContain(".runtime/");
    },
  );

  it("repairs missing local-state ignore rules when adding a host", async () => {
    const ignorePath = path.join(tmpDir, ".trellis/.gitignore");
    fs.rmSync(ignorePath);
    await init({ yes: true, user: "tester", cursor: true });
    fs.mkdirSync(path.join(tmpDir, ".trellis/.runtime/hooks"), {
      recursive: true,
    });
    fs.writeFileSync(
      path.join(tmpDir, ".trellis/.runtime/hooks/cursor.json"),
      "{}\n",
    );
    const ignored = execFileSync(
      "git",
      [
        "-C",
        tmpDir,
        "check-ignore",
        ".trellis/.developer",
        ".trellis/.runtime/hooks/cursor.json",
      ],
      { encoding: "utf8" },
    )
      .trim()
      .split("\n");
    expect(ignored).toEqual([
      ".trellis/.developer",
      ".trellis/.runtime/hooks/cursor.json",
    ]);

    const custom =
      "# User-owned rules\n.runtime/\n.developer\nprivate-notes/\n";
    fs.writeFileSync(ignorePath, custom);
    await init({ yes: true, cursor: true });
    expect(fs.readFileSync(ignorePath, "utf8")).toBe(custom);
  });

  it("registers Claude resume on install and refresh while preserving user hooks", () => {
    const file = path.join(tmpDir, ".claude/settings.json");
    const settings = JSON.parse(fs.readFileSync(file, "utf8"));
    const resume = settings.hooks.SessionStart.find(
      (group: { matcher: string }) => group.matcher === "resume",
    );
    expect(resume?.hooks[0].command).toContain(".claude/hooks/session-start.py");
    const custom = { matcher: "resume", hooks: [{ type: "command", command: "./notify.sh" }] };
    settings.hooks.SessionStart = settings.hooks.SessionStart.filter(
      (group: { matcher: string }) => group.matcher !== "resume",
    );
    settings.hooks.SessionStart.push(custom);
    fs.writeFileSync(file, JSON.stringify(settings));
    const previous = settings.hooks.SessionStart;
    expect(runRefresh({ cwd: tmpDir, claude: true }).ok).toBe(true);
    expect(JSON.parse(fs.readFileSync(file, "utf8")).hooks.SessionStart).toEqual([...previous, resume]);
    expect(runRefresh({ cwd: tmpDir, claude: true }).items.find(
      (item) => item.path === ".claude/settings.json",
    )?.action).toBe("unchanged");
  });

  it("tracks Codex hook scripts and uses the selected Python command", async () => {
    vi.stubEnv("TRELLIS_PYTHON_CMD", "python3 -X utf8");
    try {
      await init({ yes: true, force: true, user: "tester", codex: true });
      const relative = ".codex/hooks/session-start.py";
      const actual = fs.readFileSync(path.join(tmpDir, relative), "utf8");
      expect(actual).toContain("$mini-trellis-remember");
      const configPath = ".codex/hooks.json";
      const config = fs.readFileSync(path.join(tmpDir, configPath), "utf8");
      expect(config).toContain("python3 -X utf8");
      expect(readManifest(tmpDir).files[relative]).toBe(hashContent(actual));
      expect(runRefresh({ cwd: tmpDir, codex: true }).ok).toBe(true);

      // An owned old hook can then update normally, without confirmation.
      const old = actual + "\n# previous official template\n";
      fs.writeFileSync(path.join(tmpDir, relative), old);
      const manifest = readManifest(tmpDir);
      manifest.files[relative] = hashContent(old);
      writeManifest(tmpDir, manifest);
      expect(runRefresh({ cwd: tmpDir, codex: true }).ok).toBe(true);
      expect(fs.readFileSync(path.join(tmpDir, relative), "utf8")).toBe(actual);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("keeps product instructions out of new project knowledge across four hosts", () => {
    expect(fs.readFileSync(path.join(tmpDir, ".trellis/config.yaml"), "utf8")).toContain("session_auto_commit: false");
    expect(fs.readdirSync(path.join(tmpDir, ".trellis/research"))).toEqual([]);
    expect(fs.readdirSync(path.join(tmpDir, ".trellis/spec"))).toEqual([]);
    expect(exists(tmpDir, ".trellis/scripts/add_session.py")).toBe(true);
    expect(exists(tmpDir, ".trellis/config.yaml")).toBe(true);
    expect(exists(tmpDir, "AGENTS.md")).toBe(true);

    expect(exists(tmpDir, ".claude/commands/mini-trellis/remember.md")).toBe(
      true,
    );
    expect(exists(tmpDir, ".claude/hooks/session-start.py")).toBe(true);
    expect(
      exists(tmpDir, ".claude/skills/mini-trellis-session-insight/SKILL.md"),
    ).toBe(true);
    expect(
      exists(tmpDir, ".claude/skills/mini-trellis-update-spec/SKILL.md"),
    ).toBe(true);

    expect(
      exists(tmpDir, ".agents/skills/mini-trellis-remember/SKILL.md"),
    ).toBe(true);
    expect(exists(tmpDir, ".codex/hooks.json")).toBe(true);
    expect(exists(tmpDir, ".codex/hooks/session-start.py")).toBe(true);
    const codexHooks = JSON.parse(
      fs.readFileSync(path.join(tmpDir, ".codex/hooks.json"), "utf8"),
    );
    const codexSessionStart = codexHooks.hooks.SessionStart[0];
    expect(codexSessionStart.matcher).toBe("startup|resume|clear|compact");
    expect(codexSessionStart.hooks[0].additionalContextLimit).toBe(4000);

    expect(exists(tmpDir, ".opencode/commands/mini-trellis/remember.md")).toBe(
      true,
    );
    expect(exists(tmpDir, ".opencode/plugins/session-start.js")).toBe(true);

    expect(exists(tmpDir, ".pi/extensions/mini-trellis/index.ts")).toBe(true);
    expect(exists(tmpDir, ".pi/prompts/mini-trellis-remember.md")).toBe(true);

    const config = fs.readFileSync(
      path.join(tmpDir, ".trellis/config.yaml"),
      "utf-8",
    );
    expect(config).toContain(
      'session_commit_message: "[mini-trellis] journal"',
    );

    const agents = fs.readFileSync(path.join(tmpDir, "AGENTS.md"), "utf-8");
    expect(agents).toMatch(/mini-trellis/);
    expect(agents).not.toMatch(/finish-work|continue-work|\/trellis:start/);

    // Older projects and Trellis migrations can still use the shared guide.
    expect(agents).not.toMatch(/\{\{/);
    expect(miniMemoryGuideContent).not.toMatch(/\{\{/);
    expect(agents).toMatch(/\/mini-trellis:remember/);
    expect(agents).toContain("A journal entry is optional");
    expect(miniMemoryGuideContent).toContain("Write a journal only on explicit request");
    for (const relativePath of [
      ".claude/commands/mini-trellis/remember.md",
      ".agents/skills/mini-trellis-remember/SKILL.md",
      ".opencode/commands/mini-trellis/remember.md",
      ".pi/prompts/mini-trellis-remember.md",
    ]) {
      const remember = fs.readFileSync(path.join(tmpDir, relativePath), "utf8");
      expect(remember).toContain("A verified topic completes a normal remember request");
      expect(remember).toContain("For ordinary work status, update the existing plan or report and finish");
    }

    // init never writes .trellis/.version: nothing in mini-trellis reads it,
    // and its presence only re-arms the Trellis CLI's update prompt.
    expect(exists(tmpDir, ".trellis/.version")).toBe(false);
  });

  it("does not write task.py, workflow.md, tasks/, or start/finish-work", () => {
    expect(exists(tmpDir, ".trellis/scripts/task.py")).toBe(false);
    expect(exists(tmpDir, ".trellis/workflow.md")).toBe(false);
    expect(exists(tmpDir, ".trellis/tasks")).toBe(false);
    expect(exists(tmpDir, ".trellis/work")).toBe(false);
    expect(exists(tmpDir, ".trellis/scripts/task_record.py")).toBe(true);

    const files = walkFiles(tmpDir);
    const forbidden = files.filter((rel) => {
      const base = rel.split("/").pop() ?? rel;
      return (
        base === "start.md" ||
        base === "continue.md" ||
        base === "finish-work.md" ||
        base === "task.py" ||
        base === "workflow.md" ||
        rel.includes("/commands/trellis/") ||
        rel.includes("/extensions/trellis/")
      );
    });
    expect(forbidden).toEqual([]);
  });

  it("records a new installation's session without making a git commit", () => {
    const count = () => execFileSync("git", ["rev-list", "--all", "--count"], { cwd: tmpDir, encoding: "utf8" }).trim();
    const before = count();
    execFileSync("python3", [".trellis/scripts/add_session.py", "--title", "Synthetic confirmed decision"], { cwd: tmpDir, stdio: "pipe" });
    expect(count()).toBe(before);
    expect(fs.readFileSync(path.join(tmpDir, ".trellis/workspace/tester/journal-1.md"), "utf8")).toContain("Synthetic confirmed decision");
  });

  it.each([
    ["refresh", "legacy"], ["refresh", "duplicated"], ["refresh", "custom"],
    ["init", "legacy"], ["init", "duplicated"], ["init", "custom"],
  ])("%s keeps one Codex startup hook from %s settings and preserves user handlers", async (operation, scenario) => {
    const file = path.join(tmpDir, ".codex/hooks.json");
    const config = JSON.parse(fs.readFileSync(file, "utf8"));
    const current = config.hooks.SessionStart[0];
    const managed = current.hooks[0];
    const user = { type: "command", command: "echo user-start" };
    const other = { matcher: "user-event", hooks: [{ type: "command", command: "echo user-event" }] };
    config.customSetting = { keep: true };
    config.hooks.SessionStart = [
      { ...current, hooks: [{ ...managed, additionalContextLimit: scenario === "custom" ? 6000 : 2500 }, user] },
      ...(scenario === "duplicated" ? [current] : []),
      other,
    ];
    fs.writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
    const apply = async () => {
      if (operation === "init") await init({ codex: true, yes: true });
      else expect(runRefresh({ cwd: tmpDir, json: true }).ok).toBe(true);
    };
    await apply();
    const saved = fs.readFileSync(file, "utf8");
    const result = JSON.parse(saved);
    const hooks = result.hooks.SessionStart.flatMap((group: { hooks: unknown[] }) => group.hooks);
    const mini = hooks.filter((hook: { command?: string }) => hook.command === managed.command);
    expect(mini).toEqual([{ ...managed, additionalContextLimit: scenario === "custom" ? 6000 : 4000 }]);
    expect(hooks).toContainEqual(user);
    expect(result.hooks.SessionStart).toContainEqual(other);
    expect(result.customSetting).toEqual({ keep: true });
    await apply();
    expect(fs.readFileSync(file, "utf8")).toBe(saved);
  });

  it("refreshes missing task assets for every installed host without changing a selected plan", async () => {
    await init({
      yes: true,
      user: "tester",
      droid: true,
      dsh: true,
      mcode: true,
      cursor: true,
      trae: true,
      codebuddy: true,
      zcode: true,
      kiro: true,
      omp: true,
      antigravity: true,
    });
    const files = new Set([".trellis/scripts/task_record.py", ".claude/rules/mini-trellis.md"]);
    for (const host of PLATFORM_IDS) {
      const assets = [...(collectPlatformTemplates(host)?.keys() ?? [])].filter(
        (rel) => rel.includes("/mini-trellis-task/"),
      );
      expect(assets, host).toHaveLength(3);
      const plan = [...(collectPlatformTemplates(host)?.keys() ?? [])].filter(
        (rel) => rel.includes("/mini-trellis-plan/"),
      );
      expect(plan, host).toHaveLength(3);
      for (const rel of [...assets, ...plan]) files.add(rel);
    }
    const kept = ["docs/payment.md", ".trellis/work/other.md", ...["task_plan.md","findings.md","progress.md"].map(name => ".trellis/work/native/" + name)];
    for (const rel of kept) {
      fs.mkdirSync(path.dirname(path.join(tmpDir, rel)), { recursive: true });
      fs.writeFileSync(path.join(tmpDir, rel), "# Original plan\n");
    }
    const original = new Map(
      [...files].map((rel) => [
        rel,
        fs.readFileSync(path.join(tmpDir, rel), "utf8"),
      ]),
    );
    const manifest = readManifest(tmpDir);
    for (const rel of files) {
      fs.unlinkSync(path.join(tmpDir, rel));
    }
    manifest.files = Object.fromEntries(
      Object.entries(manifest.files).filter(([rel]) => !files.has(rel)),
    );
    writeManifest(tmpDir, manifest);
    expect(runRefresh({ cwd: tmpDir, dryRun: true, json: true }).ok).toBe(true);
    expect([...files].every((rel) => !exists(tmpDir, rel))).toBe(true);
    expect(runRefresh({ cwd: tmpDir, json: true }).ok).toBe(true);
    for (const [rel, body] of original)
      expect(fs.readFileSync(path.join(tmpDir, rel), "utf8")).toBe(body);
    for (const rel of kept)
      expect(fs.readFileSync(path.join(tmpDir, rel), "utf8")).toBe(
        "# Original plan\n",
      );
  });

  it("installs and refreshes the same history reference for every host without touching knowledge", async () => {
    await init({
      yes: true,
      user: "tester",
      dsh: true,
      mcode: true,
      cursor: true,
      trae: true,
      codebuddy: true,
      zcode: true,
      kiro: true,
      omp: true,
      droid: true,
    });
    const surfaces = PLATFORM_IDS.map((host) => {
      const templates = collectPlatformTemplates(host);
      const entry = [...(templates ?? [])].find(([rel]) =>
        rel.endsWith("mini-trellis-session-insight/SKILL.md"),
      );
      if (!entry) throw new Error(`Missing session-insight for ${host}`);
      const [relative, content] = entry;
      const reference = path.posix.join(
        path.posix.dirname(relative),
        "references/organize-history.md",
      );
      const expected = templates?.get(reference);
      expect(expected).toBeDefined();
      expect(fs.readFileSync(path.join(tmpDir, relative), "utf8")).toBe(content);
      expect(fs.readFileSync(path.join(tmpDir, reference), "utf8")).toBe(
        expected,
      );
      // This checks installation/link resolution, not model compliance.
      expect(content).toContain("(references/organize-history.md)");
      return { relative, content, reference, expected };
    });
    expect(new Set(surfaces.map((surface) => surface.expected)).size).toBe(1);
    const kept = [
      "README.md",
      ".trellis/workspace/tester/journal-1.md",
      ".trellis/workspace/tester/index.md",
    ];
    fs.writeFileSync(
      path.join(tmpDir, "README.md"),
      "# Existing English project description\n",
    );
    const before = kept.map((rel) =>
      fs.readFileSync(path.join(tmpDir, rel), "utf8"),
    );
    const manifest = readManifest(tmpDir);
    const uniqueSurfaces = [
      ...new Map(surfaces.map((surface) => [surface.relative, surface])).values(),
    ];
    for (const { relative, reference } of uniqueSurfaces) {
      const previous = "# Session Insight\n\nPrevious lookup-only entry.\n";
      fs.writeFileSync(path.join(tmpDir, relative), previous);
      manifest.files[relative] = hashContent(previous);
      fs.rmSync(path.join(tmpDir, reference));
      manifest.files = Object.fromEntries(
        Object.entries(manifest.files).filter(([rel]) => rel !== reference),
      );
    }
    writeManifest(tmpDir, manifest);
    expect(runRefresh({ cwd: tmpDir, dryRun: true, json: true }).ok).toBe(true);
    expect(fs.existsSync(path.join(tmpDir, surfaces[0].reference))).toBe(false);
    expect(runRefresh({ cwd: tmpDir, json: true }).ok).toBe(true);
    for (const { relative, content, reference, expected } of surfaces) {
      expect(fs.readFileSync(path.join(tmpDir, relative), "utf8")).toBe(content);
      expect(fs.readFileSync(path.join(tmpDir, reference), "utf8")).toBe(
        expected,
      );
    }
    kept.forEach((rel, index) =>
      expect(fs.readFileSync(path.join(tmpDir, rel), "utf8")).toBe(before[index]),
    );
    const again = runRefresh({ cwd: tmpDir, json: true });
    expect(
      again.items
        .filter((item) => item.path.includes("mini-trellis-session-insight"))
        .every((item) => item.action === "unchanged"),
    ).toBe(true);
  });

  it("refreshes selected templates through full re-initialize while keeping custom memory files", async () => {
    const refreshed = [
      ".trellis/scripts/get_context.py",
      ".claude/hooks/session-start.py",
      ".codex/hooks/session-start.py",
      ".opencode/lib/session-utils.js",
      ".pi/extensions/mini-trellis/index.ts",
    ];
    const originals = refreshed.map((rel) =>
      fs.readFileSync(path.join(tmpDir, rel), "utf-8"),
    );
    for (const rel of refreshed)
      fs.writeFileSync(path.join(tmpDir, rel), "old template\n");
    fs.mkdirSync(path.join(tmpDir, ".trellis/spec/guides"), { recursive: true });
    const preserved = [
      ".trellis/config.yaml",
      ".trellis/research/README.md",
      ".trellis/workspace/index.md",
      ".trellis/spec/guides/index.md",
      ".trellis/spec/guides/mini-memory.md",
    ];
    for (const rel of preserved)
      fs.writeFileSync(path.join(tmpDir, rel), "custom content\n");
    const journalPath = path.join(
      tmpDir,
      ".trellis/workspace/tester/journal-1.md",
    );
    const journal = fs.readFileSync(journalPath, "utf-8");
    vi.spyOn(process, "stdin", "get").mockReturnValue({
      isTTY: true,
    } as unknown as typeof process.stdin);
    vi.mocked(inquirer.prompt).mockImplementation((async (
      questions: { name: string; message: string }[],
    ) => {
      const question = questions[0];
      if (question.name === "tools")
        return { tools: ["claude", "codex", "opencode", "pi"] };
      if (question.message.startsWith("mini-trellis is already initialized"))
        return { action: "full" };
      return {
        action: refreshed.some((rel) => question.message.includes(rel))
          ? "overwrite"
          : "skip",
      };
    }) as typeof inquirer.prompt);

    await init({});

    refreshed.forEach((rel, index) =>
      expect(fs.readFileSync(path.join(tmpDir, rel), "utf-8")).toBe(
        originals[index],
      ),
    );
    for (const rel of preserved)
      expect(fs.readFileSync(path.join(tmpDir, rel), "utf-8")).toBe(
        "custom content\n",
      );
    expect(fs.readFileSync(journalPath, "utf-8")).toBe(journal);
  });

  it("merges existing instructions and host JSON without dropping user settings", async () => {
    fs.writeFileSync(
      path.join(tmpDir, "AGENTS.md"),
      "# Project rules\n\n" + fs.readFileSync(path.join(tmpDir, "AGENTS.md"), "utf8"),
    );
    fs.writeFileSync(
      path.join(tmpDir, ".claude/settings.json"),
      JSON.stringify({ permissions: { allow: ["Read"] } }, null, 2) + "\n",
    );

    await init({ yes: true, claude: true, user: "tester" });

    const agents = fs.readFileSync(path.join(tmpDir, "AGENTS.md"), "utf-8");
    expect(agents).toContain("# Project rules");
    expect(agents).toContain("/mini-trellis:remember");
    const settings = JSON.parse(
      fs.readFileSync(path.join(tmpDir, ".claude/settings.json"), "utf-8"),
    ) as { permissions: { allow: string[] }; hooks?: unknown };
    expect(settings.permissions.allow).toEqual(["Read"]);
    expect(settings.hooks).toBeDefined();
  });
});
