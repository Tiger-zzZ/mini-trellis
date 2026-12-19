import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildDoctorReport } from "../../src/commands/doctor.js";
import { buildRefreshPlan } from "../../src/commands/refresh.js";
import { getConfiguredPlatforms } from "../../src/configurators/index.js";
import { readManifest } from "../../src/utils/managed-manifest.js";

const cli = fileURLToPath(
  new URL("../../bin/mini-trellis.js", import.meta.url),
);
const skills = ".minimax/skills";
const remember = `${skills}/mini-trellis-remember/SKILL.md`;
const guide = `${skills}/mini-trellis-session-insight/references/organize-history.md`;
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

describe("MiniMax Code project skills", () => {
  it("installs only native skills and repairs missing references on refresh", () => {
    write(".minimax/config.yaml", "user: true\n");
    write(`${skills}/custom/SKILL.md`, "personal");
    expect(getConfiguredPlatforms(cwd).size).toBe(0);
    const output = run("init", "--minimax", "-y", "-u", "tester");
    expect(output).toContain("/mini-trellis-remember");
    expect(read("AGENTS.md")).toContain("MiniMax Code");
    expect(JSON.parse(run("platforms", "--json"))).toEqual({
      platforms: [
        { id: "minimax", displayName: "MiniMax Code", configDir: ".minimax" },
      ],
    });
    for (const name of ["remember", "update-spec", "session-insight"]) {
      const skill = read(`${skills}/mini-trellis-${name}/SKILL.md`);
      expect(skill).toContain(`name: mini-trellis-${name}\n`);
      expect(skill).not.toContain("{{");
    }
    for (const file of [
      ".agents",
      ".claude",
      ".minimax/hooks",
      ".minimax/hooks.json",
    ]) {
      expect(fs.existsSync(path.join(cwd, file))).toBe(false);
    }
    const checks = buildDoctorReport(cwd).checks.filter((check) =>
      check.name.startsWith("minimax"),
    );
    expect(checks).toEqual([
      {
        name: "minimax",
        level: "ok",
        detail: "MiniMax Code skills are present",
      },
    ]);
    const original = read(guide);
    expect(original).toContain("MiniMax Code");
    fs.unlinkSync(path.join(cwd, guide));
    expect(buildDoctorReport(cwd).checks).toContainEqual(
      expect.objectContaining({ name: "minimax", level: "warn" }),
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
    expect(fs.existsSync(path.join(cwd, remember))).toBe(false);
    expect(read(".minimax/config.yaml")).toBe("user: true\n");
    expect(read(`${skills}/custom/SKILL.md`)).toBe("personal");
  });

  it("adds mcode next to Codex and Claude and warns about instruction precedence", () => {
    write("AGENTS.md", "项目手写规则\n");
    write("CLAUDE.md", "Team rules\n");
    run("init", "--codex", "--claude", "-y", "-u", "tester");
    expect(getConfiguredPlatforms(cwd).has("minimax")).toBe(false);
    const shared = ".agents/skills/mini-trellis-remember/SKILL.md";
    const claude = ".claude/skills/mini-trellis-session-insight/SKILL.md";
    const before = [read(shared), read(claude)];
    expect(run("init", "--mcode", "-y")).toContain("CLAUDE.md");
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
    const report = JSON.parse(run("refresh", "--minimax", "--json"));
    expect(report.platforms).toEqual(["minimax"]);
    expect([read(shared), read(claude)]).toEqual(before);
  });

  it("warns when the managed block can fall beyond mcode's instruction budget", () => {
    const rules = "项目规则\n".repeat(3000);
    write("AGENTS.md", rules);
    expect(run("init", "--minimax", "-y")).toContain("32 KiB");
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
    run("init", "--minimax", "-y");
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
      run("init", "--minimax", "-y");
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
      expect(() => run("init", "--minimax", "--force", "-y")).toThrow(
        /symlinked SKILL.md/,
      );
      run("uninstall", "-y");
      expect(fs.readlinkSync(link)).toBe(target);
      expect(read("my-remember.md")).toContain("name: mini-trellis-remember");
    },
  );

  it("refuses a linked profile outside the project before any writes", () => {
    const outside = path.join(root, "profile");
    fs.mkdirSync(outside);
    fs.symlinkSync(outside, path.join(cwd, ".minimax"), "junction");
    write(remember, "profile skill");
    expect(() => run("init", "--minimax", "--force", "-y")).toThrow(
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
