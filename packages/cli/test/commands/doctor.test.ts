import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildDoctorReport } from "../../src/commands/doctor.js";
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
