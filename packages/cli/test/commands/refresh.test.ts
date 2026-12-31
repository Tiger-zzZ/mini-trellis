import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildRefreshPlan, runRefresh } from "../../src/commands/refresh.js";
import { collectTrellisScriptTemplates } from "../../src/templates/extract.js";
import {
  hashContent,
  readManifest,
  writeManifest,
} from "../../src/utils/managed-manifest.js";

const tempDirs: string[] = [];

function project(): string {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "mini-trellis-refresh-"));
  tempDirs.push(cwd);
  return cwd;
}

afterEach(() => {
  for (const cwd of tempDirs.splice(0))
    fs.rmSync(cwd, { recursive: true, force: true });
});

describe("refresh", () => {
  it("summarizes unchanged assets without rewriting the manifest or concealing conflicts", () => {
    const cwd = project();
    const output = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      expect(runRefresh({ cwd, codex: true }).ok).toBe(true);
      const manifest = path.join(cwd, ".trellis/.mini-trellis-manifest.json");
      fs.utimesSync(manifest, 1000, 1000);
      output.mockClear();
      const next = runRefresh({ cwd });
      expect(next.items.every(item => item.action === "unchanged")).toBe(true);
      expect(fs.statSync(manifest).mtimeMs).toBe(1000000);
      expect(output.mock.calls.flat().join("\n")).toContain(`${next.items.length} unchanged`);
      expect(output.mock.calls.flat().join("\n")).not.toContain(".py");
      const relative = ".codex/hooks/session-start.py";
      fs.appendFileSync(path.join(cwd, relative), "# user\n");
      output.mockClear();
      expect(runRefresh({ cwd, dryRun: true }).ok).toBe(false);
      expect(output.mock.calls.flat().join("\n")).toContain(relative);
      expect(fs.readFileSync(path.join(cwd, relative), "utf8")).toContain("# user");
    } finally {
      output.mockRestore();
    }
  });

  it("keeps a user Claude hook in the same group without appending another startup", () => {
    const cwd = project();
    expect(runRefresh({ cwd, claude: true }).ok).toBe(true);
    const file = path.join(cwd, ".claude/settings.json");
    const config = JSON.parse(fs.readFileSync(file, "utf8"));
    config.hooks.SessionStart[0].hooks.push({ type: "command", command: "echo user" });
    fs.writeFileSync(file, JSON.stringify(config));
    expect(runRefresh({ cwd }).ok).toBe(true);
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual(config);
  });

  it("keeps unrelated host settings out of an unscoped refresh", () => {
    const cwd = project();
    const settings = {
      ".cursor/hooks.json": { version: 1 },
      ".codex/hooks.json": { hooks: {} },
      ".pi/settings.json": { extensions: ["./extensions/my-plugin.ts"] },
      ".codebuddy/settings.json": { theme: "light" },
      ".zcode/config.json": { preferences: { theme: "dark" } },
    };
    for (const [file, value] of Object.entries(settings)) {
      fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
      fs.writeFileSync(path.join(cwd, file), JSON.stringify(value));
    }
    expect(runRefresh({ cwd, claude: true }).ok).toBe(true);
    const preview = runRefresh({ cwd, dryRun: true });
    expect(preview.platforms).toEqual(["claude-code"]);
    expect(runRefresh({ cwd }).platforms).toEqual(preview.platforms);
    for (const [file, value] of Object.entries(settings)) {
      expect(fs.readFileSync(path.join(cwd, file), "utf8")).toBe(
        JSON.stringify(value),
      );
    }
  });

  it("recovers a missing Codex script from a managed install or surviving registration", () => {
    const cwd = project();
    expect(runRefresh({ cwd, codex: true }).ok).toBe(true);
    const script = path.join(cwd, ".codex/hooks/session-start.py");
    fs.unlinkSync(script);
    fs.unlinkSync(path.join(cwd, ".codex/hooks.json"));
    expect(runRefresh({ cwd }).platforms).toEqual(["codex"]);
    expect(fs.existsSync(script)).toBe(true);
    fs.unlinkSync(script);
    fs.unlinkSync(path.join(cwd, ".trellis/.mini-trellis-manifest.json"));
    expect(runRefresh({ cwd, dryRun: true }).platforms).toEqual(["codex"]);
  });

  it("updates a previously managed asset and leaves an unclaimed edit alone", () => {
    const cwd = project();
    const templates = collectTrellisScriptTemplates();
    const [relative, current] = [...templates.entries()][0];
    const filePath = path.join(cwd, ...relative.split("/"));
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, "old template\n");
    writeManifest(cwd, {
      version: 1,
      files: { [relative]: hashContent("old template\n") },
    });

    const report = buildRefreshPlan(cwd, []);
    expect(report.items.find((item) => item.path === relative)?.action).toBe(
      "update",
    );

    fs.writeFileSync(filePath, "user edit\n");
    const conflict = buildRefreshPlan(cwd, []);
    expect(conflict.items.find((item) => item.path === relative)?.action).toBe(
      "conflict",
    );
    expect(current.length).toBeGreaterThan(0);
  });

  it("removes an unchanged managed retired module only after dry-run", () => {
    const cwd = project();
    const rel = ".trellis/scripts/common/task_store.py";
    const filePath = path.join(cwd, rel);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, "retired\n");
    writeManifest(cwd, {
      version: 1,
      files: { [rel]: hashContent("retired\n") },
    });

    const dry = runRefresh({ cwd, dryRun: true });
    expect(dry.items.find((item) => item.path === rel)?.action).toBe("remove");
    expect(fs.existsSync(filePath)).toBe(true);

    expect(runRefresh({ cwd }).ok).toBe(true);
    expect(fs.existsSync(filePath)).toBe(false);
    expect(readManifest(cwd).files[rel]).toBeUndefined();
    expect(runRefresh({ cwd, dryRun: true }).items.some(item => item.path === rel)).toBe(false);
  });

  it.each(["edited", "untracked"])(
    "protects an %s retired module during preview and refresh",
    (state) => {
      const cwd = project();
      const rel = ".trellis/scripts/common/task_store.py";
      const file = path.join(cwd, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, "# local helper\n");
      if (state === "edited") {
        writeManifest(cwd, {
          version: 1,
          files: { [rel]: hashContent("retired\n") },
        });
      }
      for (const dryRun of [true, false]) {
        const report = runRefresh({ cwd, dryRun });
        const item = report.items.find((entry) => entry.path === rel);
        expect(report.ok).toBe(false);
        expect(item?.action).toBe("conflict");
        expect(item?.canOverwrite).toBeFalsy();
        expect(fs.readFileSync(file, "utf8")).toBe("# local helper\n");
        expect(fs.existsSync(path.join(cwd, "AGENTS.md"))).toBe(false);
      }
    },
  );

  it("does not write during dry-run", () => {
    const cwd = project();
    const report = runRefresh({ cwd, dryRun: true, json: true });
    expect(report.items.some((item) => item.action === "add")).toBe(true);
    expect(fs.existsSync(path.join(cwd, ".trellis/scripts"))).toBe(false);
  });
});
