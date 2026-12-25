import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildDoctorReport } from "../../src/commands/doctor.js";
import { buildRefreshPlan } from "../../src/commands/refresh.js";
import { getConfiguredPlatforms } from "../../src/configurators/index.js";
import {
  readManifest,
  updateManifestForTemplates,
  writeManifest,
} from "../../src/utils/managed-manifest.js";

const cli = fileURLToPath(
  new URL("../../bin/mini-trellis.js", import.meta.url),
);
const skills = ".minimax/skills";
const remember = `${skills}/mini-trellis-remember/SKILL.md`;
const guide = `${skills}/mini-trellis-session-insight/references/organize-history.md`;
const config = ".minimax/hooks.json";
const hook = ".minimax/hooks/session-start.py";
const runtime = ".trellis/.runtime/hooks/minimax.json";
let root: string;
let cwd: string;

function run(...args: string[]): string {
  return execFileSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
}

function write(relative: string, content: string): void {
  const file = path.join(cwd, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function read(relative: string): string {
  return fs.readFileSync(path.join(cwd, relative), "utf8");
}

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mini-mcode-")));
  cwd = path.join(root, "测试 project");
  fs.mkdirSync(cwd);
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("MiniMax Code project integration", () => {
  it.each(["init", "refresh"])("offers one MiniMax flag for %s", (command) => {
    const help = run(command, "--help");
    expect(help).toContain("--mcode");
    expect(help).not.toContain("--minimax");
    expect(() => run(command, "--minimax")).toThrow(
      /unknown option.*--minimax/,
    );
    expect(fs.readdirSync(cwd)).toEqual([]);
  });

  it("installs native skills and a project hook and repairs missing references on refresh", () => {
    write(".minimax/config.yaml", "user: true\n");
    write(`${skills}/custom/SKILL.md`, "personal");
    expect(getConfiguredPlatforms(cwd).size).toBe(0);
    const output = run("init", "--mcode", "-y");
    expect(output).toContain("/mini-trellis-remember");
    expect(output).toContain("enable mini-trellis-session-start");
    expect(read("AGENTS.md")).toContain("mini-trellis-task");
    expect(JSON.parse(run("platforms", "--json"))).toEqual({
      platforms: [
        { id: "minimax", displayName: "MiniMax Code", configDir: ".minimax" },
      ],
    });
    for (const name of [
      "remember",
      "update-spec",
      "session-insight",
      "plan",
      "task",
    ]) {
      const skill = read(`${skills}/mini-trellis-${name}/SKILL.md`);
      expect(skill).toContain(`name: mini-trellis-${name}\n`);
      expect(skill).not.toContain("{{");
    }
    for (const file of [".agents", ".claude"]) {
      expect(fs.existsSync(path.join(cwd, file))).toBe(false);
    }
    expect(JSON.parse(read(config))).toEqual({
      hooks: {
        SessionStart: [
          {
            hooks: [
              {
                type: "command",
                name: "mini-trellis-session-start",
                command: expect.stringContaining(` ${hook}`),
                timeout: 10,
              },
            ],
          },
        ],
      },
    });
    const checks = buildDoctorReport(cwd).checks.filter((check) =>
      check.name.startsWith("minimax"),
    );
    expect(checks).toMatchObject([
      { name: "minimax", level: "ok" },
      { name: "minimax-trigger", level: "ok" },
      { name: "minimax-runtime", level: "unknown" },
    ]);
    const original = read(guide);
    expect(original).toContain("MiniMax Code");
    fs.unlinkSync(path.join(cwd, guide));
    expect(buildDoctorReport(cwd).checks).toContainEqual(
      expect.objectContaining({
        name: "managed-capabilities",
        level: "error",
        detail: expect.stringContaining(guide),
      }),
    );
    const preview = JSON.parse(
      run("refresh", "--mcode", "--dry-run", "--json"),
    );
    expect(preview.items).toContainEqual(
      expect.objectContaining({ path: guide, action: "add" }),
    );
    expect(fs.existsSync(path.join(cwd, guide))).toBe(false);
    run("refresh");
    expect(read(guide)).toBe(original);
    expect(
      buildRefreshPlan(cwd, ["minimax"]).items.every(
        (item) => item.action === "unchanged",
      ),
    ).toBe(true);
    run("uninstall", "-y");
    for (const file of [remember, hook, config])
      expect(fs.existsSync(path.join(cwd, file))).toBe(false);
    expect(read(".minimax/config.yaml")).toBe("user: true\n");
    expect(read(`${skills}/custom/SKILL.md`)).toBe("personal");
  });

  it("offers task support to a 0.4.8 install without reporting damage", () => {
    run("init", "--mcode", "-y");
    const manifest = readManifest(cwd);
    for (const file of Object.keys(manifest.files)) {
      if (
        /mini-trellis-(plan|task)\//.test(file) ||
        file.endsWith("/task_record.py")
      )
        fs.unlinkSync(path.join(cwd, file));
    }
    writeManifest(cwd, {
      ...manifest,
      files: Object.fromEntries(
        Object.entries(manifest.files).filter(([file]) =>
          fs.existsSync(path.join(cwd, file)),
        ),
      ),
    });
    const before = buildDoctorReport(cwd);
    expect(before.ok).toBe(true);
    expect(before.checks).toContainEqual(
      expect.objectContaining({ name: "task-support", level: "warn" }),
    );
    run("refresh");
    expect(buildDoctorReport(cwd).checks.map((c) => c.name)).not.toContain(
      "task-support",
    );
    expect(read(`${skills}/mini-trellis-task/SKILL.md`)).toContain(
      "mini-trellis-task",
    );
  });

  it("adds MiniMax next to Codex and Claude and warns about instruction precedence", () => {
    write("AGENTS.md", "项目手写规则\n");
    write("CLAUDE.md", "Team rules\n");
    run("init", "--codex", "--claude", "-y", "-u", "tester");
    expect(getConfiguredPlatforms(cwd).has("minimax")).toBe(false);
    const shared = ".agents/skills/mini-trellis-remember/SKILL.md";
    const claude = ".claude/skills/mini-trellis-session-insight/SKILL.md";
    const before = [read(shared), read(claude)];
    const catalog = ".trellis/scripts/common/knowledge_catalog.py";
    const parser = read(catalog);
    fs.unlinkSync(path.join(cwd, catalog));
    expect(run("init", "--mcode", "-y")).toContain("CLAUDE.md");
    expect(read(catalog)).toBe(parser);
    expect(read("CLAUDE.md")).toBe("Team rules\n");
    expect(read("AGENTS.md")).toContain("项目手写规则");
    expect(buildDoctorReport(cwd).checks).toContainEqual(
      expect.objectContaining({
        name: "minimax-instructions",
        level: "warn",
        detail: expect.stringContaining("AGENTS.md"),
      }),
    );
    write("CLAUDE.md", "  \n");
    expect(
      buildDoctorReport(cwd).checks.some(
        (check) => check.name === "minimax-instructions",
      ),
    ).toBe(false);
    const report = JSON.parse(run("refresh", "--mcode", "--json"));
    expect(report.platforms).toEqual(["minimax"]);
    expect([read(shared), read(claude)]).toEqual(before);
  });

  it("sends just the catalog via additionalContext and isolates native sessions from inherited hosts", () => {
    run("init", "--mcode", "-y");
    write(".trellis/research/example.md", "private topic body");
    write(
      ".trellis/index.md",
      "- [回执重试](.trellis/research/example.md) — 调整上限时阅读\n",
    );
    const outer = path.join(root, "outer.env");
    const invoke = (session: string, source = "startup", project = cwd) => {
      const stdout = execFileSync("python3", [hook], {
        cwd,
        encoding: "utf8",
        input: JSON.stringify({
          cwd,
          session_id: session,
          hook_event_name: "SessionStart",
          source,
        }),
        env: {
          ...process.env,
          MINIMAX_PROJECT_DIR: project,
          CLAUDE_PROJECT_DIR: root,
          CODEX_PROJECT_DIR: root,
          CLAUDE_ENV_FILE: outer,
          TRELLIS_CONTEXT_ID: "claude_outer",
        },
      });
      return JSON.parse(stdout);
    };
    expect(invoke("one", "startup", root)).toEqual({});
    const first = invoke("one");
    expect(first).toEqual({
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: expect.stringContaining(
          ".trellis/research/example.md — 回执重试 — 调整上限时阅读",
        ),
      },
    });
    const text = first.hookSpecificOutput.additionalContext;
    expect(text).toContain("/mini-trellis-remember");
    expect(text).not.toContain("private topic body");
    expect(invoke("one")).toEqual({});
    expect(invoke("one", "resume")).toEqual({});
    expect(JSON.parse(read(runtime))).toMatchObject({
      platform: "minimax",
      last_status: "deduped",
      last_output_chars: 0,
    });
    expect(invoke("two").hookSpecificOutput.additionalContext).toContain(
      "调整上限时阅读",
    );
    write(
      ".trellis/index.md",
      "- [更新后的入口](.trellis/research/example.md)\n",
    );
    expect(
      invoke("one", "resume").hookSpecificOutput.additionalContext,
    ).toContain("更新后的入口");
    expect(
      invoke("one", "clear").hookSpecificOutput.additionalContext,
    ).toContain("更新后的入口");
    const compact = invoke("one", "compact").hookSpecificOutput
      .additionalContext;
    expect(compact).toContain("MiniMax Code conversation history is not read");
    expect(compact).not.toContain("mem context");
    expect(fs.existsSync(outer)).toBe(false);
    expect(fs.readdirSync(path.dirname(path.join(cwd, runtime)))).toEqual([
      "minimax.json",
    ]);
    expect(buildDoctorReport(cwd).checks).toContainEqual(
      expect.objectContaining({ name: "minimax-runtime", level: "ok" }),
    );
  });

  it("keeps user hooks during init, refresh, repair and uninstall", () => {
    const other = { type: "command", name: "custom", command: "echo hello" };
    const original = {
      enabled: false,
      hooks: {
        SessionStart: [{ matcher: "startup", hooks: [other] }],
        Stop: [{ hooks: [other] }],
      },
    };
    write(config, JSON.stringify(original));
    expect(getConfiguredPlatforms(cwd).has("minimax")).toBe(false);
    expect(
      buildDoctorReport(cwd).checks.some((c) => c.name.startsWith("minimax")),
    ).toBe(false);
    run("init", "--mcode", "-y");
    expect(readManifest(cwd).files[config]).toBeUndefined();
    write(config, JSON.stringify(original));
    expect(buildDoctorReport(cwd).checks).toContainEqual(
      expect.objectContaining({ name: "minimax-config", level: "error" }),
    );
    expect(buildRefreshPlan(cwd, ["minimax"]).items).toContainEqual(
      expect.objectContaining({ path: config, action: "merge" }),
    );
    run("refresh", "--mcode");
    const registered = JSON.parse(read(config));
    expect(registered.hooks.SessionStart).toHaveLength(2);
    const companion = { type: "command", command: "echo companion" };
    registered.hooks.SessionStart[1].hooks.push(companion);
    write(config, JSON.stringify(registered));
    run("init", "--mcode", "-y");
    run("refresh", "--mcode");
    expect(read(config)).toBe(JSON.stringify(registered));
    write(remember, "locally edited skill");
    run("uninstall", "-y");
    expect(read(remember)).toBe("locally edited skill");
    expect(fs.existsSync(path.join(cwd, hook))).toBe(false);
    expect(JSON.parse(read(config))).toEqual({
      ...original,
      hooks: {
        ...original.hooks,
        SessionStart: [...original.hooks.SessionStart, { hooks: [companion] }],
      },
    });
  });

  it("keeps CRLF checkouts of known hooks eligible for refresh without trusting script edits", () => {
    run("init", "--mcode", "-y");
    const current = read(hook);
    const previous = "# previous template\n" + current;
    write(hook, previous);
    updateManifestForTemplates(cwd, new Map([[hook, previous]]));

    for (const template of [current, previous]) {
      const crlf = template.replaceAll("\n", "\r\n");
      write(hook, crlf);
      expect(buildDoctorReport(cwd).ok).toBe(true);
      expect(buildRefreshPlan(cwd, ["minimax"]).items).toContainEqual(
        expect.objectContaining({ path: hook, canOverwrite: true }),
      );
      expect(read(hook)).toBe(crlf);
    }

    const custom = read(hook) + "print('local')\r\n";
    write(hook, custom);
    expect(buildDoctorReport(cwd).ok).toBe(false);
    expect(buildRefreshPlan(cwd, ["minimax"]).items).toMatchObject([
      {
        path: hook,
        action: "conflict",
        detail: expect.stringContaining("existing script"),
      },
    ]);
    expect(read(hook)).toBe(custom);
  });

  it("ignores an unrelated MiniMax startup script during normal Codex maintenance", () => {
    run("init", "--codex", "-y");
    const custom = "print('my project hook')";
    const settings = JSON.stringify({
      hooks: {
        SessionStart: [
          { hooks: [{ type: "command", command: `python3 ${hook}` }] },
        ],
      },
    });
    write(hook, custom);
    write(config, settings);
    expect([...getConfiguredPlatforms(cwd)]).toEqual(["codex"]);
    expect(JSON.parse(run("refresh", "--json")).platforms).toEqual(["codex"]);
    expect(
      buildDoctorReport(cwd).checks.some((c) => c.name.startsWith("minimax")),
    ).toBe(false);
    expect(buildRefreshPlan(cwd, ["minimax"]).items).toMatchObject([
      {
        path: hook,
        action: "conflict",
        detail: expect.stringContaining("existing script"),
      },
    ]);
    expect(() => run("refresh", "--mcode")).toThrow();
    run("uninstall", "-y");
    expect(read(hook)).toBe(custom);
    expect(read(config)).toBe(settings);
  });

  it("uses installation records to repair MiniMax when all its skills are missing", () => {
    run("init", "--mcode", "-y");
    fs.renameSync(path.join(cwd, skills), path.join(root, "removed-skills"));
    expect(JSON.parse(run("refresh", "--json")).platforms).toEqual(["minimax"]);
    expect(read(remember)).toContain("name: mini-trellis-remember");
  });

  it("rejects a conflicting script and invalid or duplicate registrations before writing", () => {
    write(hook, "print('my script')");
    expect(() => run("init", "--mcode", "-y")).toThrow(/existing script/);
    expect(read(hook)).toContain("my script");
    expect(fs.existsSync(path.join(cwd, config))).toBe(false);
    fs.unlinkSync(path.join(cwd, hook));
    write(config, '{"hooks":{"SessionStart":{}}}');
    expect(() => run("init", "--mcode", "--force", "-y")).toThrow(
      /must be an array/,
    );
    expect(fs.readdirSync(cwd)).toEqual([".minimax"]);
    fs.unlinkSync(path.join(cwd, config));
    run("init", "--mcode", "-y");
    const installed = JSON.parse(read(config));
    const unsupported = JSON.parse(read(config));
    unsupported.hooks.SessionStart[0].hooks[0].timeout = 11;
    installed.hooks.SessionStart.push(installed.hooks.SessionStart[0]);
    fs.unlinkSync(path.join(cwd, guide));
    for (const content of [
      "{",
      JSON.stringify(installed),
      JSON.stringify(unsupported),
    ]) {
      write(config, content);
      expect(buildRefreshPlan(cwd, ["minimax"]).items).toMatchObject([
        { path: config, action: "conflict" },
      ]);
      expect(() => run("refresh", "--mcode")).toThrow();
      expect(buildDoctorReport(cwd).ok).toBe(false);
      expect(read(config)).toBe(content);
      expect(fs.existsSync(path.join(cwd, guide))).toBe(false);
    }
  });

  it("warns when the managed block can fall beyond mcode's instruction budget", () => {
    const rules = "项目规则\n".repeat(3000);
    write("AGENTS.md", rules);
    expect(run("init", "--mcode", "-y")).toContain("32 KiB");
    expect(read("AGENTS.md").startsWith(rules.trimEnd())).toBe(true);
    expect(buildDoctorReport(cwd).checks).toContainEqual(
      expect.objectContaining({
        name: "minimax-instructions",
        level: "warn",
        detail: expect.stringContaining("32 KiB"),
      }),
    );
  });

  it("preserves a same-named skill skipped during init", () => {
    write(remember, "existing local instructions");
    run("init", "--mcode", "-y");
    expect(readManifest(cwd).files[remember]).toBeUndefined();
    expect(buildRefreshPlan(cwd, ["minimax"]).items).toContainEqual(
      expect.objectContaining({ path: remember, action: "conflict" }),
    );
    run("uninstall", "-y");
    expect(read(remember)).toBe("existing local instructions");
    expect(fs.existsSync(path.join(cwd, guide))).toBe(false);
  });

  it.skipIf(process.platform === "win32")(
    "allows a linked project directory but reports SKILL.md links ignored by mcode",
    () => {
      const local = path.join(cwd, "local-skills");
      fs.mkdirSync(local);
      fs.mkdirSync(path.join(cwd, ".minimax"));
      fs.symlinkSync(local, path.join(cwd, skills), "dir");
      run("init", "--mcode", "-y");
      expect(read(remember)).toContain("name: mini-trellis-remember");
      const link = path.join(cwd, remember);
      const target = path.join(cwd, "my-remember.md");
      fs.renameSync(link, target);
      fs.symlinkSync(target, link);
      const issue = expect.stringContaining("ignores symlinked SKILL.md");
      expect(buildDoctorReport(cwd).checks).toContainEqual(
        expect.objectContaining({
          name: "minimax",
          level: "error",
          detail: issue,
        }),
      );
      expect(buildRefreshPlan(cwd, ["minimax"]).items).toContainEqual(
        expect.objectContaining({
          path: remember,
          action: "conflict",
          detail: issue,
        }),
      );
      expect(() => run("init", "--mcode", "--force", "-y")).toThrow(
        /symlinked SKILL.md/,
      );
      run("uninstall", "-y");
      expect(fs.readlinkSync(link)).toBe(target);
      expect(read("my-remember.md")).toContain("name: mini-trellis-remember");
    },
  );

  it("does not register a second hook through a link to another host", () => {
    run("init", "--codex", "--mcode", "-y");
    const original = read(".codex/hooks.json");
    fs.renameSync(
      path.join(cwd, ".minimax"),
      path.join(root, "original-minimax"),
    );
    fs.symlinkSync(
      path.join(cwd, ".codex"),
      path.join(cwd, ".minimax"),
      "junction",
    );
    expect(() => run("init", "--mcode", "-y")).toThrow(
      /protected project directory/,
    );
    expect(buildRefreshPlan(cwd, ["minimax"]).ok).toBe(false);
    expect(() => run("uninstall", "-y")).toThrow(/protected project directory/);
    expect(read(".codex/hooks.json")).toBe(original);
    expect(fs.existsSync(path.join(cwd, ".codex/skills"))).toBe(false);
  });

  it("refuses a linked profile outside the project before any writes", () => {
    const outside = path.join(root, "profile");
    fs.mkdirSync(outside);
    fs.symlinkSync(outside, path.join(cwd, ".minimax"), "junction");
    write(remember, "profile skill");
    expect(() => run("init", "--mcode", "--force", "-y")).toThrow(
      /escapes project root/,
    );
    expect(fs.readdirSync(cwd)).toEqual([".minimax"]);
    expect(buildRefreshPlan(cwd, ["minimax"]).ok).toBe(false);
    expect(buildDoctorReport(cwd).checks).toContainEqual(
      expect.objectContaining({
        name: "minimax",
        level: "error",
        detail: expect.stringContaining("escapes project root"),
      }),
    );
    fs.mkdirSync(path.join(cwd, ".trellis"));
    expect(() => run("uninstall", "-y")).toThrow(/escapes project root/);
    expect(read(remember)).toBe("profile skill");
  });
});
