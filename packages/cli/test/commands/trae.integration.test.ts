/** Project lifecycle and documented hook protocol; the Trae app is not launched. */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import inquirer from "inquirer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recallMem, readMemRefs } from "mini-trellis-core/mem";
import { init } from "../../src/commands/init.js";
import { buildDoctorReport } from "../../src/commands/doctor.js";
import { runRefresh } from "../../src/commands/refresh.js";
import { uninstall } from "../../src/commands/uninstall.js";
import {
  migrate,
  buildMigratePlan,
  legacyHostPlatforms,
  needsTrellisMigration,
} from "../../src/commands/migrate.js";
import { getConfiguredPlatforms } from "../../src/configurators/index.js";
import { resetResolvedPythonCommand } from "../../src/configurators/shared.js";
import { setWriteMode } from "../../src/utils/file-writer.js";
import {
  hashContent,
  readManifest,
  writeManifest,
} from "../../src/utils/managed-manifest.js";

const hook = ".trae/hooks/session-start.py";
const config = ".trae/hooks.json";
const topic = ".trellis/research/callback-limit.md";
let temporary: string;
let cwd: string;

function write(relative: string, content: string): void {
  const file = path.join(cwd, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function read(relative: string): string {
  return fs.readFileSync(path.join(cwd, relative), "utf8");
}

function writeLegacyTemplates(files: Record<string, string>): void {
  for (const [relative, content] of Object.entries(files))
    write(relative, content);
  write(
    ".trellis/.template-hashes.json",
    JSON.stringify({
      __version: 2,
      hashes: Object.fromEntries(
        Object.entries(files).map(([relative, content]) => [
          relative,
          hashContent(content.replaceAll("\r\n", "\n")),
        ]),
      ),
    }),
  );
}

function hookEnv(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !key.endsWith("_PROJECT_DIR"),
    ),
  );
  return {
    ...env,
    TRAE_PROJECT_DIR: cwd,
    CLAUDE_PROJECT_DIR: cwd,
    TRAE_ENV_FILE: path.join(temporary, "trae.env"),
    ...extra,
  };
}

function payload(session = "native-trae-session"): string {
  return JSON.stringify({
    cwd,
    session_id: session,
    hook_event_name: "SessionStart",
    source: "startup",
  });
}

function invoke(
  session = "native-trae-session",
  extra: NodeJS.ProcessEnv = {},
) {
  const result = spawnSync("python3", [path.join(cwd, hook)], {
    cwd,
    input: payload(session),
    encoding: "utf8",
    env: hookEnv(extra),
  });
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout);
}

function invokeAsync(script: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("python3", [path.join(cwd, script)], {
      cwd,
      env: hookEnv(),
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve(stdout) : reject(new Error(stderr)),
    );
    child.stdin.end(payload());
  });
}

function install() {
  return init({ trae: true, user: "trae-test", yes: true });
}

function commitInstallationJournal(): void {
  // These cases exercise hook removal; make the installation's notes recoverable first.
  for (const args of [
    ["init", "-q"],
    ["add", "-f", ".trellis/workspace"],
    ["-c", "user.name=Test", "-c", "user.email=test@example.com",
      "-c", "core.hooksPath=/dev/null", "commit", "-qm", "Preserve installation journal"],
  ]) execFileSync("git", args, { cwd, stdio: "pipe" });
}

beforeEach(() => {
  temporary = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "mt-trae-")),
  );
  cwd = path.join(temporary, "项目 space");
  fs.mkdirSync(cwd);
  vi.spyOn(process, "cwd").mockReturnValue(cwd);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  resetResolvedPythonCommand();
  setWriteMode("ask");
  fs.rmSync(temporary, { recursive: true, force: true });
});

describe("Trae project integration", () => {
  it("installs a startup entry and reuses corrected project knowledge in a new session", async () => {
    await install();
    expect(getConfiguredPlatforms(cwd).has("trae")).toBe(true);
    expect(Object.keys(JSON.parse(read(config)).hooks)).toEqual([
      "SessionStart",
    ]);
    for (const skill of ["remember", "session-insight", "update-spec"])
      expect(read(`.trae/skills/mini-trellis-${skill}/SKILL.md`)).toContain(
        "mini-trellis",
      );
    const before = buildDoctorReport(cwd);
    expect(before.ok).toBe(true);
    expect(
      before.checks.find((item) => item.name === "trae-runtime")?.level,
    ).toBe("unknown");
    const context = invoke().hookSpecificOutput.additionalContext as string;
    expect(context).toContain("mini-trellis mem recall");
    expect(context).toContain("/mini-trellis-remember");
    expect(context).not.toContain("/mini-trellis:remember");
    expect(invoke()).toEqual({});
    expect(read("../trae.env")).toContain(
      "TRELLIS_CONTEXT_ID=trae_native-trae-session",
    );

    for (const [limit, title] of [
      [9, "Callback limit"],
      [4, "Correct callback limit"],
    ] as const) {
      write(
        topic,
        `# Callback limit\n\n回调最多重试 ${limit} 次。永久错误只尝试 1 次。\n`,
      );
      execFileSync(
        "python3",
        [
          ".trellis/scripts/add_session.py",
          "--title",
          title,
          "--summary",
          `确认回调重试 ${limit} 次，永久错误只尝试 1 次。`,
          "--topic",
          topic,
          "--no-commit",
        ],
        {
          cwd,
          env: { ...hookEnv(), TRELLIS_CONTEXT_ID: "trae_native-trae-session" },
          stdio: "pipe",
        },
      );
    }
    expect(
      invoke("second-session").hookSpecificOutput.additionalContext,
    ).toContain("mini-trellis mem recall");
    const recalled = recallMem({
      cwd,
      query: "callback-limit",
      source: "docs",
      limit: 3,
    });
    const hit = recalled.hits.find((item) => item.path === topic);
    if (!hit) throw new Error("The corrected project topic was not recalled");
    const text = readMemRefs({ cwd, refs: [hit.ref] }).reads[0]?.text;
    expect(text).toContain("最多重试 4 次");
    expect(text).toContain("永久错误只尝试 1 次");
    expect(text).not.toContain("最多重试 9 次");
    expect(read(".trellis/workspace/trae-test/journal-1.md")).toContain(
      "callback-limit.md",
    );
    expect(buildDoctorReport(cwd).ok).toBe(true);
  });

  it("uses the native session and env file when launched from another agent", async () => {
    await install();
    const outerEnv = path.join(temporary, "outer.env");
    fs.writeFileSync(outerEnv, "KEEP=1\n");
    const result = invoke("inner-session", {
      TRELLIS_CONTEXT_ID: "codex_outer-session",
      CODEX_THREAD_ID: "outer-session",
      CODEX_PROJECT_DIR: temporary,
      CLAUDE_ENV_FILE: outerEnv,
    });
    expect(result.hookSpecificOutput.additionalContext).toContain(
      "mini-trellis",
    );
    expect(read("../trae.env")).toContain(
      "TRELLIS_CONTEXT_ID=trae_inner-session",
    );
    expect(fs.readFileSync(outerEnv, "utf8")).toBe("KEEP=1\n");
    expect(JSON.parse(read(".trellis/.runtime/hooks/trae.json")).platform).toBe(
      "trae",
    );
  });

  it("delivers once when Trae and imported Claude startup hooks overlap", async () => {
    await init({ trae: true, claude: true, user: "trae-test", yes: true });
    const outputs = await Promise.all([
      invokeAsync(hook),
      invokeAsync(".claude/hooks/session-start.py"),
      invokeAsync(hook),
      invokeAsync(".claude/hooks/session-start.py"),
    ]);
    expect(
      outputs
        .map((value) => JSON.parse(value))
        .filter((value) => value.hookSpecificOutput),
    ).toHaveLength(1);
    expect(read("../trae.env").trim().split("\n")).toHaveLength(1);
  });

  it("updates the owned v0.4.3 helper before adding Trae to an existing project", async () => {
    await init({ codex: true, user: "trae-test", yes: true });
    const relative = ".trellis/scripts/common/recording_lock.py";
    const legacy = fs.readFileSync(
      path.join(__dirname, "../fixtures/recording-lock-v0.4.3.py"),
      "utf8",
    );
    write(relative, legacy);
    const manifest = readManifest(cwd);
    manifest.files[relative] = hashContent(legacy);
    writeManifest(cwd, manifest);
    write(topic, "existing project rule\n");
    await init({ trae: true, yes: true });
    expect(invoke().hookSpecificOutput.additionalContext).toContain(
      "mini-trellis",
    );
    expect(read(topic)).toBe("existing project rule\n");
  });

  it("retains edited hook dependencies before creating Trae assets", async () => {
    await init({ codex: true, user: "trae-test", yes: true });
    const relative = ".trellis/scripts/common/recording_lock.py";
    const edited = read(relative) + "\n# local change\n";
    write(relative, edited);
    await expect(init({ trae: true, yes: true })).rejects.toThrow(
      /required hook dependency/,
    );
    expect(read(relative)).toBe(edited);
    expect(fs.existsSync(path.join(cwd, config))).toBe(false);
  });

  it("preserves user hooks through repeated installs, refresh and uninstall", async () => {
    const user = {
      env: { KEEP: "yes" },
      hooks: {
        SessionStart: [
          {
            hooks: [
              { command: "python3 .trae/hooks/session-start.py" },
              { type: "command", command: "echo user-start" },
            ],
          },
        ],
        Stop: [{ hooks: [{ command: "echo user-stop" }] }],
      },
    };
    write(config, JSON.stringify(user));
    await install();
    await init({ trae: true, yes: true });
    expect(runRefresh({ cwd, trae: true }).ok).toBe(true);
    const installed = read(config);
    expect(runRefresh({ cwd, trae: true }).ok).toBe(true);
    expect(read(config)).toBe(installed);
    expect(JSON.parse(installed).hooks.SessionStart).toEqual(
      user.hooks.SessionStart,
    );
    expect(JSON.parse(installed).hooks.Stop).toEqual(user.hooks.Stop);
    write(".trae/skills/user/SKILL.md", "# User skill\n");
    commitInstallationJournal();
    await uninstall({ yes: true });
    const kept = JSON.parse(read(config));
    expect(kept.env).toEqual(user.env);
    expect(kept.hooks.Stop).toEqual(user.hooks.Stop);
    expect(kept.hooks.SessionStart[0].hooks).toEqual([
      { type: "command", command: "echo user-start" },
    ]);
    expect(read(".trae/skills/user/SKILL.md")).toBe("# User skill\n");
    expect(fs.existsSync(path.join(cwd, hook))).toBe(false);
  });

  it.each([
    "{",
    "null",
    "[]",
    '{"version":2}',
    '{"hooks":[]}',
    '{"hooks":{"SessionStart":{}}}',
    '{"hooks":{"SessionStart":[{"hooks":[{}]}]}}',
  ])(
    "preserves invalid config %s before changing project files",
    async (content) => {
      write(config, content);
      await expect(install()).rejects.toThrow(/Trae hooks/);
      expect(runRefresh({ cwd, trae: true }).ok).toBe(false);
      expect(
        buildDoctorReport(cwd).checks.find(
          (item) => item.name === "trae-config",
        )?.level,
      ).toBe("error");
      expect(read(config)).toBe(content);
      expect(fs.existsSync(path.join(cwd, ".trellis"))).toBe(false);
      expect(fs.existsSync(path.join(cwd, hook))).toBe(false);
    },
  );

  it("diagnoses a missing registration without mistaking a path mention for a hook", async () => {
    await install();
    const user = { command: "echo .trae/hooks/session-start.py" };
    write(
      config,
      JSON.stringify({
        version: 1,
        hooks: { SessionStart: [{ hooks: [user] }] },
      }),
    );
    expect(
      buildDoctorReport(cwd).checks.find((item) => item.name === "trae-config")
        ?.detail,
    ).toContain("not registered");
    expect(runRefresh({ cwd, trae: true }).ok).toBe(true);
    expect(buildDoctorReport(cwd).ok).toBe(true);
    commitInstallationJournal();
    await uninstall({ yes: true });
    expect(JSON.parse(read(config)).hooks.SessionStart[0].hooks).toEqual([
      user,
    ]);
  });

  it("migrates Trellis Trae hooks and workflow assets while preserving user files", async () => {
    write(".trellis/.version", "0.6.17\n");
    write(
      "AGENTS.md",
      "<!-- TRELLIS:START -->\nLegacy Trellis\n<!-- TRELLIS:END -->\n",
    );
    write(topic, "keep project rule\n");
    const legacy = {
      ".trae/commands/trellis-start.md": "legacy command\r\n",
      ".trae/agents/trellis-implement.md": "legacy agent\n",
      ".trae/skills/trellis-before-dev/SKILL.md": "legacy skill\n",
      ".trae/skills/trellis-before-dev/references/guide.md": "legacy guide\n",
      ".trae/hooks/inject-workflow-state.py": "legacy hook\n",
      ".trae/hooks/inject-shell-session-context.py": "legacy shell hook\n",
    };
    writeLegacyTemplates(legacy);
    const custom = {
      ".trae/commands/user.md": "keep command\n",
      ".trae/commands/trellis-team-review.md": "keep team command\n",
      ".trae/skills/trellis-team-review/SKILL.md": "keep team skill\n",
      ".trae/skills/trellis-team-review/references/checklist.md":
        "keep checklist\n",
      ".trae/skills/trellis-before-dev/references/team.md":
        "keep added reference\n",
    };
    for (const [relative, content] of Object.entries(custom))
      write(relative, content);
    write(
      config,
      JSON.stringify({
        version: 1,
        hooks: {
          SessionStart: [
            { hooks: [{ type: "command", command: `python3 ${hook}` }] },
          ],
          UserPromptSubmit: [
            {
              hooks: [
                { command: "python3 .trae/hooks/inject-workflow-state.py" },
                { command: "echo user" },
              ],
            },
          ],
          PreToolUse: [
            {
              matcher: "RunCommand",
              hooks: [
                {
                  command:
                    "python3 .trae/hooks/inject-shell-session-context.py",
                },
              ],
            },
          ],
        },
      }),
    );
    expect(legacyHostPlatforms(cwd)).toContain("trae");
    const plan = buildMigratePlan(cwd);
    expect(plan.reconfigure).toContain("trae");
    expect(
      plan.deletions.filter((relative) => relative.startsWith(".trae/")),
    ).toEqual(Object.keys(legacy).sort());
    await migrate({ dryRun: true });
    expect(vi.mocked(console.log).mock.calls.flat().join("\n")).toContain(
      ".trae/ files outside the deletion list",
    );
    for (const [relative, content] of Object.entries({ ...legacy, ...custom }))
      expect(read(relative)).toBe(content);
    await migrate({ yes: true });
    expect(legacyHostPlatforms(cwd)).not.toContain("trae");
    expect(JSON.parse(read(config)).hooks.UserPromptSubmit[0].hooks).toEqual([
      { command: "echo user" },
    ]);
    for (const relative of Object.keys(legacy))
      expect(fs.existsSync(path.join(cwd, relative))).toBe(false);
    for (const [relative, content] of Object.entries(custom))
      expect(read(relative)).toBe(content);
    expect(needsTrellisMigration(cwd)).toBe(false);
    expect(read(topic)).toBe("keep project rule\n");
    expect(invoke().hookSpecificOutput.additionalContext).toContain(
      "mini-trellis",
    );
  });

  it("does not mistake same-prefix custom entries for a Trellis installation", async () => {
    write(".trae/skills/trellis-team-review/SKILL.md", "team skill\n");
    write(".trae/commands/trellis-team-review.md", "team command\n");
    expect(needsTrellisMigration(cwd)).toBe(false);
    expect(buildMigratePlan(cwd).deletions).toEqual([]);
    await migrate({ dryRun: true });
    expect(vi.mocked(console.log).mock.calls.flat().join("\n")).toContain(
      ".trae/ files outside the deletion list",
    );
    await install();
    expect(read(".trae/skills/trellis-team-review/SKILL.md")).toBe(
      "team skill\n",
    );
    expect(read(".trae/commands/trellis-team-review.md")).toBe(
      "team command\n",
    );
  });

  it.each([
    ["missing", undefined],
    ["invalid", "{invalid"],
    ["unsupported", JSON.stringify({ __version: 1, hashes: {} })],
  ])(
    "keeps Trae assets with a %s Trellis manifest",
    async (_name, manifest) => {
      write(
        "AGENTS.md",
        "<!-- TRELLIS:START -->\nLegacy Trellis\n<!-- TRELLIS:END -->\n",
      );
      if (manifest !== undefined)
        write(".trellis/.template-hashes.json", manifest);
      const retained = [
        ".trae/commands/trellis-start.md",
        ".trae/skills/trellis-before-dev/SKILL.md",
        ".trae/agents/trellis-implement.md",
        ".trae/hooks/inject-workflow-state.py",
      ];
      for (const relative of retained) write(relative, "unverified content\n");
      expect(
        buildMigratePlan(cwd).deletions.some((relative) =>
          relative.startsWith(".trae/"),
        ),
      ).toBe(false);
      await migrate({ yes: true });
      for (const relative of retained)
        expect(read(relative)).toBe("unverified content\n");
      expect(vi.mocked(console.log).mock.calls.flat().join("\n")).toContain(
        ".trae/ files outside the deletion list",
      );
    },
  );

  it("keeps edited Trae templates even when their paths are recorded", async () => {
    const originals = {
      ".trae/commands/trellis-start.md": "original command\n",
      ".trae/skills/trellis-before-dev/SKILL.md": "original skill\n",
      ".trae/agents/trellis-implement.md": "original agent\n",
      ".trae/hooks/inject-workflow-state.py": "original hook\n",
    };
    writeLegacyTemplates(originals);
    for (const relative of Object.keys(originals))
      write(relative, "edited content\n");
    expect(legacyHostPlatforms(cwd)).toContain("trae");
    expect(
      buildMigratePlan(cwd).deletions.some((relative) =>
        relative.startsWith(".trae/"),
      ),
    ).toBe(false);
    await migrate({ yes: true });
    for (const relative of Object.keys(originals))
      expect(read(relative)).toBe("edited content\n");
  });

  it("stops if a Trae template changes while waiting for migration confirmation", async () => {
    const command = ".trae/commands/trellis-start.md";
    writeLegacyTemplates({ [command]: "original command\n" });
    vi.spyOn(process, "stdin", "get").mockReturnValue({
      isTTY: true,
    } as typeof process.stdin);
    vi.spyOn(inquirer, "prompt").mockImplementationOnce(async () => {
      write(command, "edited while confirming\n");
      return { proceed: true };
    });
    await expect(migrate()).rejects.toThrow("files changed after planning");
    expect(read(command)).toBe("edited while confirming\n");
    expect(
      fs.existsSync(path.join(cwd, ".trellis/.template-hashes.json")),
    ).toBe(true);
    expect(fs.existsSync(path.join(cwd, hook))).toBe(false);
  });

  it.skipIf(process.platform === "win32")(
    "rejects a Trae directory linked outside the project",
    async () => {
      await install();
      const outside = path.join(temporary, "outside-trae");
      fs.renameSync(path.join(cwd, ".trae"), outside);
      fs.symlinkSync(outside, path.join(cwd, ".trae"), "dir");
      const before = fs.readFileSync(path.join(outside, "hooks.json"), "utf8");
      await expect(init({ trae: true, yes: true })).rejects.toThrow(
        /escapes project root/,
      );
      expect(runRefresh({ cwd, trae: true }).ok).toBe(false);
      await expect(uninstall({ yes: true })).rejects.toThrow(
        /escapes project root/,
      );
      expect(fs.readFileSync(path.join(outside, "hooks.json"), "utf8")).toBe(
        before,
      );
      expect(fs.existsSync(path.join(cwd, ".trellis"))).toBe(true);
    },
  );
});
