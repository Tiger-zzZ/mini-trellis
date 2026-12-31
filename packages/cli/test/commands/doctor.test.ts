import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildDoctorReport, runDoctor } from "../../src/commands/doctor.js";
import { runRefresh } from "../../src/commands/refresh.js";
import { agentsMdContent } from "../../src/templates/markdown/index.js";

const tempDirs: string[] = [];

function makeProject(withScript = true): string {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "mini-trellis-doctor-"));
  tempDirs.push(cwd);
  fs.mkdirSync(path.join(cwd, ".trellis/scripts"), { recursive: true });
  if (withScript) fs.writeFileSync(
    path.join(cwd, ".trellis/scripts/add_session.py"),
    "# hook\n",
  );
  fs.writeFileSync(
    path.join(cwd, "AGENTS.md"),
    agentsMdContent,
  );
  return cwd;
}

afterEach(() => {
  for (const cwd of tempDirs.splice(0))
    fs.rmSync(cwd, { recursive: true, force: true });
});

describe("doctor", () => {
  it.each([
    "<!-- TRELLIS:START -->\nRead workflow.md\n",
    "<!-- TRELLIS:END -->",
    "<!-- TRELLIS:END -->\n<!-- TRELLIS:START -->",
    agentsMdContent + agentsMdContent,
  ])("reports malformed instructions before suggesting init or migration (%#)", (content) => {
    const cwd = makeProject();
    fs.writeFileSync(path.join(cwd, "AGENTS.md"), content);
    const report = buildDoctorReport(cwd);
    expect(report.ok).toBe(false);
    expect(report.checks).toContainEqual({
      name: "instructions",
      level: "error",
      detail: expect.stringMatching(/AGENTS\.md.*marker/i),
    });
  });

  it("distinguishes a preserved older task helper from a missing installation", () => {
    const cwd = makeProject(false);
    expect(runRefresh({ cwd, codex: true }).ok).toBe(true);
    const helper = path.join(cwd, ".trellis/scripts/task_record.py");
    const check = () => buildDoctorReport(cwd).checks.find(c => c.name === "task-search");
    expect(check()).toBeUndefined();
    fs.writeFileSync(helper, "# --match is missing\nraise RuntimeError()\n");
    expect(buildDoctorReport(cwd).ok).toBe(true);
    expect(check()).toMatchObject({
      level: "warn",
      detail: expect.stringMatching(/--match.*refresh --dry-run/),
    });
  });

  it("warns about the pre-3.15 task helper without executing it", () => {
    const cwd = makeProject(false);
    expect(runRefresh({ cwd, codex: true }).ok).toBe(true);
    const helper = path.join(cwd, ".trellis/scripts/task_record.py");
    fs.writeFileSync(helper, "raise RuntimeError()\nPureWindowsPath(p).is_reserved()\n");
    expect(buildDoctorReport(cwd).checks).toContainEqual(
      expect.objectContaining({
        level: "warn",
        detail: expect.stringMatching(/task_record.py.*Python 3\.15.*refresh --dry-run/),
      }),
    );
  });

  it.each([
    ["codex", ".codex/hooks.json"],
    ["claude", ".claude/settings.json"],
    ["pi", ".pi/settings.json"],
  ])("distinguishes missing registration from broken %s settings", (flag, file) => {
    const cwd = makeProject(false);
    const config = path.join(cwd, file);
    expect(runRefresh({ cwd, [flag]: true }).ok).toBe(true);
    for (const content of ["{", "null", flag === "pi" ? '{"extensions":false}' : '{"hooks":{"SessionStart":{}}}']) {
      fs.writeFileSync(config, content);
      expect(buildDoctorReport(cwd).ok).toBe(false);
      expect(runRefresh({ cwd }).ok).toBe(false);
      expect(fs.readFileSync(config, "utf8")).toBe(content);
    }
    fs.writeFileSync(config, '{"custom":"keep"}');
    expect(buildDoctorReport(cwd).ok).toBe(false);
    expect(runRefresh({ cwd }).ok).toBe(true);
    expect(buildDoctorReport(cwd).ok).toBe(true);
    expect(JSON.parse(fs.readFileSync(config, "utf8")).custom).toBe("keep");
  });

  it("does not diagnose other tools' settings as broken mini integrations", () => {
    const cwd = makeProject(false);
    for (const setting of [".codebuddy/settings.json", ".cursor/hooks.json", ".zcode/config.json"]) {
      fs.mkdirSync(path.join(cwd, path.dirname(setting)));
      fs.writeFileSync(path.join(cwd, setting), "{}");
    }
    expect(runRefresh({ cwd, claude: true }).ok).toBe(true);
    const report = buildDoctorReport(cwd);
    expect(report.ok).toBe(true);
    expect(report.platforms).toEqual(["claude-code"]);
    expect(report.checks.map((check) => check.name).join(" ")).not.toMatch(/cursor|codebuddy|zcode/);
  });

  it.each([
    ["codex", "codex", ".agents"],
    ["claude-code", "claude", ".claude"],
    ["antigravity", "antigravity", ".agents"],
    ["minimax", "mcode", ".minimax"],
  ])("reports and repairs missing managed commands, skills and helper for %s", (host, flag, folder) => {
    const cwd = makeProject(false);
    expect(runRefresh({ cwd, [flag]: true }).ok).toBe(true);
    const source = path.join(cwd, ".trellis/work/order.md");
    fs.mkdirSync(path.dirname(source), { recursive: true });
    fs.writeFileSync(source, "# Preserve this plan\n");
    const healthy = buildDoctorReport(cwd);
    expect(healthy.platforms).toEqual([host]);
    expect(healthy.ok).toBe(true);
    const removed = [
      host === "claude-code"
        ? ".claude/commands/mini-trellis/remember.md"
        : folder + "/skills/mini-trellis-remember/SKILL.md",
      folder + "/skills/mini-trellis-session-insight/SKILL.md",
      folder + "/skills/mini-trellis-update-spec/SKILL.md",
      folder + "/skills/mini-trellis-plan/SKILL.md",
      folder + "/skills/mini-trellis-task/SKILL.md",
      ".trellis/scripts/task_record.py",
    ];
    for (const file of removed) fs.unlinkSync(path.join(cwd, file));
    const damaged = buildDoctorReport(cwd);
    expect(damaged.platforms).toEqual([host]);
    expect(damaged.ok).toBe(false);
    const detail = damaged.checks.filter((check) => check.level === "error")
      .map((check) => check.detail).join("\n");
    for (const file of removed) expect(detail).toContain(file);
    expect(detail).toContain("mini-trellis refresh --dry-run");
    expect(runRefresh({ cwd, dryRun: true }).ok).toBe(true);
    expect(buildDoctorReport(cwd)).toEqual(damaged);
    expect(runRefresh({ cwd }).ok).toBe(true);
    expect(buildDoctorReport(cwd)).toEqual(healthy);
    expect(fs.readFileSync(source, "utf8")).toBe("# Preserve this plan\n");
  });

  it.each([
    [".trellis/workflow.md", "# Four phases\n"],
    [".claude/hooks/inject-workflow-state.py", "# stage injector\n"],
    [".codex/hooks/inject-subagent-context.py", "# stage injector\n"],
    ["AGENTS.md", "<!-- TRELLIS:START -->\nRead workflow.md\n<!-- TRELLIS:END -->\n"],
  ])("routes legacy %s to migration instead of init", (relative, content) => {
    const cwd = makeProject();
    fs.rmSync(path.join(cwd, ".trellis/scripts/add_session.py"));
    const file = path.join(cwd, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    const report = buildDoctorReport(cwd);
    expect(report.ok).toBe(false);
    expect(report.checks[0].detail).toContain("mini-trellis migrate --dry-run");
    expect(JSON.stringify(report)).not.toMatch(/run (?:mini-trellis )?init/);
  });

  it.each(["{", "null", '{"schema":99,"last_status":"ok"}'])(
    "does not report malformed hook metadata as a successful delivery (%s)",
    (metadata) => {
      const cwd = makeProject();
      fs.mkdirSync(path.join(cwd, ".codex/hooks"), { recursive: true });
      fs.writeFileSync(
        path.join(cwd, ".codex/hooks/session-start.py"),
        "additional_context",
      );
      fs.writeFileSync(path.join(cwd, ".codex/hooks.json"), "{}");
      fs.mkdirSync(path.join(cwd, ".trellis/.runtime/hooks"), {
        recursive: true,
      });
      fs.writeFileSync(
        path.join(cwd, ".trellis/.runtime/hooks/codex.json"),
        metadata,
      );
      expect(
        buildDoctorReport(cwd).checks.find((c) => c.name === "codex-runtime")
          ?.level,
      ).toBe("unknown");
    },
  );

  it("does not credit Codex for another host's hook receipt", () => {
    const cwd = makeProject(false);
    expect(runRefresh({ cwd, codex: true }).ok).toBe(true);
    const location = path.join(cwd, ".trellis/.runtime/hooks/codex.json");
    fs.mkdirSync(path.dirname(location), { recursive: true });
    fs.writeFileSync(location, JSON.stringify({
      schema: 1,
      platform: "claude-code",
      last_hook_at: "2026-10-10T00:00:00Z",
      last_status: "ok",
      last_output_chars: 100,
    }));
    const report = buildDoctorReport(cwd);
    expect(report.ok).toBe(true);
    expect(report.checks).toContainEqual({
      name: "codex-runtime",
      level: "unknown",
      detail: expect.stringMatching(/platform.*mismatch/i),
    });
  });

  it.each([
    ["codex", ".codex/hooks/session-start.py", ".codex/hooks.json"],
    ["claude-code", ".claude/hooks/session-start.py", ".claude/settings.json"],
    ["antigravity", ".agents/hooks/mini-trellis/session-start.py", ".agents/hooks.json"],
  ])("checks the %s startup files against the observation, not the age of the project", (host, script, settings) => {
    const cwd = makeProject(false);
    expect(runRefresh({ cwd, codex: true, claude: true, antigravity: true }).ok).toBe(true);
    const receipt = path.join(cwd, ".trellis/.runtime/hooks", host + ".json");
    fs.mkdirSync(path.dirname(receipt), { recursive: true });
    const record = (last_status: string, time: string) => fs.writeFileSync(receipt, JSON.stringify({
      schema: 1, platform: host, last_status, last_hook_at: time,
      last_output_chars: last_status === "ok" ? 100 : 0,
    }));
    const inspect = () => buildDoctorReport(cwd).checks.find(c => c.name === host + "-runtime");
    const touch = (relative: string, day: number) => {
      const date = new Date(Date.UTC(2024, 0, day));
      fs.utimesSync(path.join(cwd, relative), date, date);
    };
    for (const file of [script, settings]) touch(file, 1);
    const first = "2024-01-02T00:00:00Z";
    record("ok", first);
    expect(inspect()?.level).toBe("ok");
    for (const file of [script, settings]) {
      touch(file, 3);
      const check = inspect();
      expect(check?.level).toBe("unknown");
      expect(check?.detail).toContain(file);
      expect(check?.detail).toContain(first);
      expect(buildDoctorReport(cwd).ok).toBe(true);
      touch(file, 1);
    }
    touch(script, 3);
    record("error", first);
    expect(inspect()?.level).toBe("warn");
    record("deduped", first);
    expect(inspect()?.level).toBe("unknown");
    record("deduped", "2024-01-04T00:00:00Z");
    expect(inspect()?.level).toBe("ok");
  });

  it("finds the project from a subdirectory without suggesting a duplicate install or crossing a Git boundary", () => {
    const cwd = fs.realpathSync(makeProject(false));
    expect(runRefresh({ cwd, claude: true }).ok).toBe(true);
    const child = path.join(cwd, "nested package");
    const src = path.join(child, "src");
    fs.mkdirSync(src, { recursive: true });
    const report = buildDoctorReport(src);
    expect(report.ok).toBe(true);
    expect(report.platforms).toEqual(["claude-code"]);
    expect(report.checks.find(c => c.name === "project-root")?.detail).toContain(cwd);
    expect(report.checks.find(c => c.name === "project-root")?.detail).toContain("relative hook");
    expect(report.checks.find(c => c.name === "claude-code-runtime")?.detail).toMatch(/Claude Code.*project root/);
    expect(JSON.stringify(report)).not.toContain("run mini-trellis init");
    expect(fs.readdirSync(src)).toEqual([]);

    fs.writeFileSync(path.join(child, ".git"), "gitdir: ../worktrees/test\n");
    const independent = buildDoctorReport(src);
    expect(independent.ok).toBe(false);
    expect(independent.platforms).toEqual([]);
    expect(independent.checks.find(c => c.name === "project-root")?.detail).toContain(child);
    expect(fs.existsSync(path.join(child, ".trellis"))).toBe(false);
  });

  it("does not count a linked .trellis as a working local hook installation", () => {
    const owner = makeProject(false);
    expect(runRefresh({ cwd: owner, claude: true }).ok).toBe(true);
    const child = path.join(owner, "child");
    fs.mkdirSync(child);
    fs.symlinkSync(path.join(owner, ".trellis"), path.join(child, ".trellis"), "junction");
    const report = buildDoctorReport(child);
    expect(report.ok).toBe(false);
    expect(report.checks).toContainEqual(expect.objectContaining({
      name: "memory-layer", level: "error", detail: expect.stringMatching(/symbolic link/i),
    }));
    expect(report.platforms).toEqual([]);
  });

  it("keeps an unobserved host visible in the setup summary and identifies a deduplicated run", () => {
    const cwd = makeProject(false);
    expect(runRefresh({ cwd, codex: true }).ok).toBe(true);
    const output = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      expect(runDoctor({ cwd })).toMatchObject({
        ok: true, okScope: "setup", hookExecution: { codex: "unknown" }, modelUse: "unverified",
      });
      expect(output.mock.calls.at(-1)?.[0]).toContain("codex-runtime");
      expect(output.mock.calls.flat().join("\n")).toMatch(/recording-runtime.*optional/i);
      const file = path.join(cwd, ".trellis/.runtime/hooks/codex.json");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      for (const asset of [".codex/hooks/session-start.py", ".codex/hooks.json"])
        fs.utimesSync(path.join(cwd, asset), 1000, 1000);
      fs.writeFileSync(file, JSON.stringify({
        schema: 1, platform: "codex", last_status: "deduped",
        last_hook_at: "2023-01-01T00:00:00Z", last_output_chars: 0,
      }));
      const report = runDoctor({ cwd });
      expect(report.checks.find(c => c.name === "codex-runtime")).toMatchObject({
        level: "ok", detail: expect.stringMatching(/deduped.*2023.*0 chars/),
      });
      expect(report.hookExecution).toEqual({ codex: "ok" });
      expect(report.modelUse).toBe("unverified");
      expect(output.mock.calls.at(-1)?.[0]).not.toContain("codex-runtime");
      expect(output.mock.calls.at(-1)?.[0]).toContain("a saved rule");
      output.mockClear();
      runDoctor({ cwd, json: true });
      expect(output).toHaveBeenCalledTimes(1);
      expect(JSON.parse(output.mock.calls[0][0] as string)).toEqual(report);
      const metadata = JSON.parse(fs.readFileSync(file, "utf8"));
      for (const [last_status, last_output_chars] of [["ok", 0], ["deduped", 99]]) {
        fs.writeFileSync(file, JSON.stringify({ ...metadata, last_status, last_output_chars }));
        expect(buildDoctorReport(cwd).checks.find(c => c.name === "codex-runtime")?.level).toBe("unknown");
      }
    } finally {
      output.mockRestore();
    }
  });

  it("points to the missing catalog helper without blocking manual reading", () => {
    const cwd = makeProject(false);
    expect(runRefresh({ cwd, codex: true }).ok).toBe(true);
    fs.unlinkSync(path.join(cwd, ".trellis/scripts/common/knowledge_catalog.py"));
    const report = buildDoctorReport(cwd);
    expect(report.ok).toBe(true);
    expect(report.checks).toContainEqual(expect.objectContaining({
      name: "knowledge-catalog", level: "warn", detail: expect.stringContaining("refresh --dry-run"),
    }));
  });

  it("keeps recording unknown until observed, and rejects invalid metadata", () => {
    const cwd = makeProject();
    expect(
      buildDoctorReport(cwd).checks.find((c) => c.name === "recording-runtime")
        ?.level,
    ).toBe("unknown");
    const file = path.join(cwd, ".trellis/.runtime/writes/latest.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    for (const metadata of [
      "{",
      "null",
      '{"schema":99}',
      JSON.stringify({
        schema: 1,
        last_write_at: "2026-10-11T00:00:00Z",
        last_status: "ok",
        last_exit_code: 1,
      }),
    ]) {
      fs.writeFileSync(file, metadata);
      expect(
        buildDoctorReport(cwd).checks.find(
          (c) => c.name === "recording-runtime",
        )?.level,
      ).toBe("warn");
    }
  });

  it("reports a healthy project and detected host", () => {
    const cwd = makeProject();
    fs.mkdirSync(path.join(cwd, ".claude/hooks"), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, ".claude/hooks/session-start.py"),
      "# hook\n",
    );
    fs.writeFileSync(path.join(cwd, ".claude/settings.json"), "{}\n");
    const report = buildDoctorReport(cwd);
    expect(report.ok).toBe(true);
    expect(report.platforms).toEqual(["claude-code"]);
    expect(report.checks).toContainEqual(expect.objectContaining({
      level: "warn", detail: expect.stringContaining("mini-trellis refresh --dry-run"),
    }));
    expect(
      report.checks.some(
        (check) => check.name === "claude-code" && check.level === "ok",
      ),
    ).toBe(true);
  });

  it("reports a blocking issue when the memory layer is absent", () => {
    const cwd = fs.mkdtempSync(
      path.join(os.tmpdir(), "mini-trellis-doctor-empty-"),
    );
    tempDirs.push(cwd);
    const report = buildDoctorReport(cwd);
    expect(report.ok).toBe(false);
    expect(
      report.checks.find((check) => check.name === "memory-layer")?.level,
    ).toBe("error");
  });

  it("keeps runtime unknown until a real hook writes metadata", () => {
    const cwd = makeProject();
    fs.mkdirSync(path.join(cwd, ".claude/hooks"), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, ".claude/hooks/session-start.py"),
      "additional_context\n",
    );
    fs.writeFileSync(path.join(cwd, ".claude/settings.json"), "{}\n");
    for (const asset of [".claude/hooks/session-start.py", ".claude/settings.json"])
      fs.utimesSync(path.join(cwd, asset), 1000, 1000);
    expect(
      buildDoctorReport(cwd).checks.find(
        (check) => check.name === "claude-code-runtime",
      )?.level,
    ).toBe("unknown");
    fs.mkdirSync(path.join(cwd, ".trellis/.runtime/hooks"), {
      recursive: true,
    });
    fs.writeFileSync(
      path.join(cwd, ".trellis/.runtime/hooks/claude-code.json"),
      JSON.stringify({
        schema: 1,
        last_status: "ok",
        last_hook_at: "2026-10-10T00:00:00Z",
        last_output_chars: 512,
      }),
    );
    const runtime = buildDoctorReport(cwd).checks.find(
      (check) => check.name === "claude-code-runtime",
    );
    expect(runtime?.level).toBe("ok");
    expect(runtime?.detail).toContain("512 chars");
  });
});
