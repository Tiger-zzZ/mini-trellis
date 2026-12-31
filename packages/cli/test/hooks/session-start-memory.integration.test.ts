/**
 * SessionStart contract: short entry point, with research recalled on demand.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ModuleKind, transpileModule } from "typescript";

import { buildSessionContext } from "../../src/templates/opencode/lib/session-utils.js";
import { buildDoctorReport } from "../../src/commands/doctor.js";

const CLI_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const TEMPLATE_SCRIPTS = path.join(CLI_ROOT, "src/templates/trellis/scripts");
const SHARED_HOOK = path.join(
  CLI_ROOT,
  "src/templates/shared-hooks/session-start.py",
);

function hasPython(): boolean {
  try {
    execFileSync("python3", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function stampMemorySkeleton(tmp: string): void {
  const scriptsDest = path.join(tmp, ".trellis", "scripts");
  fs.mkdirSync(scriptsDest, { recursive: true });
  fs.cpSync(TEMPLATE_SCRIPTS, scriptsDest, { recursive: true });

  fs.writeFileSync(
    path.join(tmp, ".trellis", "config.yaml"),
    'session_commit_message: "[mini-trellis] journal"\n',
  );

  const guides = path.join(tmp, ".trellis", "spec", "guides");
  fs.mkdirSync(guides, { recursive: true });
  fs.writeFileSync(path.join(guides, "index.md"), "# Guides\n");
  fs.writeFileSync(path.join(guides, "mini-memory.md"), "# Mini\n");

  const research = path.join(tmp, ".trellis", "research");
  fs.mkdirSync(path.join(research, "archive"), { recursive: true });
  fs.writeFileSync(path.join(research, "README.md"), "# Research\n");
  fs.writeFileSync(path.join(research, "hot-topic.md"), "# Hot\n");
  fs.writeFileSync(path.join(research, "archive", "cold-topic.md"), "# Cold\n");
  // What `mini-trellis migrate` leaves behind: a task directory that became a
  // topic, evidence files and all.
  fs.mkdirSync(path.join(research, CONVERGED_TOPIC, "research"), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(research, CONVERGED_TOPIC, "research", "note.md"),
    "# Note\n",
  );
  fs.writeFileSync(
    path.join(research, CONVERGED_TOPIC, "research", "raw.csv"),
    "a,b\n",
  );
}

/** A migrated task directory: one topic, not one note per file inside it. */
const CONVERGED_TOPIC = "09-11-pipeline-outage-meter-flow-impact";

function assertMemoryPayload(text: string): void {
  expect(text).toContain("mini-trellis mem recall");
  expect(text).toContain("mini-trellis mem read");
  expect(text).toContain("mini-trellis mem recall <query>");
  expect(text).not.toContain(".trellis/research/hot-topic.md");
  expect(text).not.toContain(`.trellis/research/${CONVERGED_TOPIC}/`);
  expect(text).not.toContain("<first-reply-notice>");
  expect(text).not.toContain("Research notes:");
  expect(text).not.toContain("workflow.md");
  expect(text).not.toContain("task.py");
  expect(text).not.toContain("finish-work");
  expect(text).not.toContain("trellis-brainstorm");
  expect(text).toMatch(/mini-trellis mem/);
}

describe.skipIf(!hasPython())("session-start memory contract", () => {
  let tmpDir: string;

  function hook(
    host = "claude",
    sessionId?: string,
    source = "startup",
    projectEnv?: NodeJS.ProcessEnv,
    sessionCwd = tmpDir,
  ) {
    const file = path.join(tmpDir, `.${host}/hooks/session-start.py`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.copyFileSync(SHARED_HOOK, file);
    fs.writeFileSync(
      path.join(
        tmpDir,
        `.${host}/${host === "codex" ? "hooks" : host === "zcode" ? "config" : "settings"}.json`,
      ),
      "{}",
    );
    if (host === "zcode") {
      for (const name of ["remember", "session-insight", "update-spec"]) {
        const skill = path.join(tmpDir, `.agents/skills/mini-trellis-${name}/SKILL.md`);
        fs.mkdirSync(path.dirname(skill), { recursive: true });
        fs.writeFileSync(skill, `# ${name}\n`);
      }
    }
    if (host === "codebuddy") {
      const command = path.join(
        tmpDir,
        ".codebuddy/commands/mini-trellis/remember.md",
      );
      fs.mkdirSync(path.dirname(command), { recursive: true });
      fs.writeFileSync(command, "# Remember\n");
      const skill = path.join(tmpDir, ".codebuddy/skills/mini-trellis-remember/SKILL.md");
      fs.mkdirSync(path.dirname(skill), { recursive: true });
      fs.writeFileSync(skill, "# Remember\n");
    }
    const env = Object.fromEntries(
      Object.entries(process.env).filter(
        ([key]) =>
          !key.endsWith("_PROJECT_DIR") &&
          !key.endsWith("_NON_INTERACTIVE") &&
          !key.startsWith("TRELLIS_") &&
          key !== "CLAUDE_CODE_SESSION_ID" &&
          key !== "CLAUDE_ENV_FILE",
      ),
    );
    const result = spawnSync("python3", [file], {
      cwd: tmpDir,
      encoding: "utf8",
      env: { ...env, ...projectEnv },
      input: JSON.stringify({
        cwd: sessionCwd,
        source,
        session_id: sessionId,
        ...(host === "cursor" ? { cursor_version: "3.28.7" } : {}),
      }),
    });
    expect(result.status, result.stderr).toBe(0);
    if (host === "kiro") return { ...result, data: undefined, text: result.stdout };
    const data = result.stdout.trim() ? JSON.parse(result.stdout) : undefined;
    return {
      ...result,
      data,
      text: data?.hookSpecificOutput?.additionalContext ?? "",
    };
  }

  beforeEach(() => {
    tmpDir = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "mini-trellis-ss-")),
    );
    stampMemorySkeleton(tmpDir);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("reports only successful Git checks as clean or detached across hosts", () => {
    const git = (...args: string[]) => execFileSync("git", args, { cwd: tmpDir });
    const check = (expected: string) => {
      for (const text of [
        hook("codex", "git-check", "resume").text,
        buildSessionContext({ directory: tmpDir }),
      ]) {
        expect(text).toContain(expected);
      }
    };
    check("Git: unavailable.");
    git("init", "-q", "-b", "main");
    check("Git: branch main; dirty");
    fs.writeFileSync(path.join(tmpDir, ".gitignore"), ".trellis/\n.codex/\n");
    git("add", "-A");
    git("-c", "user.name=Test", "-c", "user.email=test@example.org", "commit", "-qm", "clean");
    check("Git: branch main; clean.");
    git("checkout", "--detach", "-q");
    check("Git: branch (detached); clean.");
    git("checkout", "main", "-q");
    fs.writeFileSync(path.join(tmpDir, ".git/index"), "invalid index");
    check("Git: branch main; changes unknown.");
  });

  it("omits journal hints when no developer is configured", () => {
    for (const text of [
      hook("codex", "no-journal").text,
      buildSessionContext({ directory: tmpDir }),
    ]) {
      expect(text).toContain("Git:");
      expect(text).not.toMatch(/^(Developer|Journal):/m);
    }
  });

  it.each(["claude", "codex", "codebuddy", "zcode"])(
    "%s handler deduplicates startup and rebuilds context when a lifecycle event is supplied",
    (host) => {
      const first = hook(host, "same");
      assertMemoryPayload(first.text);
      const remember =
        host === "codex" || host === "zcode" ? "$mini-trellis-remember" : host === "codebuddy" ? "mini-trellis-remember" : "/mini-trellis:remember";
      const other =
        host === "codex" || host === "zcode" ? "/mini-trellis:remember" : "$mini-trellis-remember";
      expect(first.text).toContain(remember);
      expect(first.text).not.toContain(other);
      expect(hook(host, "same").data).toEqual({});
      const platform = host === "claude" ? "claude-code" : host;
      const runtime = buildDoctorReport(tmpDir).checks.find(
        (c) => c.name === `${platform}-runtime`,
      );
      expect(runtime?.level).toBe("ok");
      expect(runtime?.detail).toContain("deduped");
      expect(runtime?.detail).toContain("0 chars");
      expect(hook(host, "new").text).toBe(first.text);
      for (const source of ["compact", "clear", "resume"]) {
        const text = hook(host, "same", source).text;
        assertMemoryPayload(text);
        expect(text).toContain(remember);
        expect(text).not.toContain(other);
        if (source === "compact")
          expect(text).toContain("This SessionStart follows compact.");
        else expect(text).not.toContain("follows compact");
        if (host === "zcode") {
          expect(text).not.toContain("local session history");
          expect(text).not.toContain("mini-trellis mem context");
          expect(text).not.toContain("same");
        }
      }
      expect(first.text).not.toContain("follows compact");
      expect(first.text).not.toContain("read back");
      expect(first.text.length).toBeLessThan(1600);
    },
  );

  it("compact SessionStart names the host session id and keeps the host remember command", () => {
    for (const host of ["claude", "codex"] as const) {
      const sessionId = "compact-session-abc123";
      const remember =
        host === "codex" ? "$mini-trellis-remember" : "/mini-trellis:remember";
      const other =
        host === "codex" ? "/mini-trellis:remember" : "$mini-trellis-remember";
      const text = hook(host, sessionId, "compact").text;
      assertMemoryPayload(text);
      expect(text).toContain("follows compact");
      expect(text).toContain(`local session ${sessionId}`);
      expect(text).toContain(
        `mini-trellis mem context ${sessionId} --platform ${host}`,
      );
      const resumed = hook(host, sessionId, "resume");
      expect(resumed.text).not.toContain(`mem context ${sessionId}`);
      const afterResume = hook(host, sessionId, "compact");
      expect(afterResume.text).toContain(
        `mini-trellis mem context ${sessionId} --platform ${host}`,
      );
      expect(text).toContain(remember);
      expect(text).not.toContain(other);
      expect(text).not.toMatch(/local session history:/);
      const again = hook(host, sessionId, "compact");
      expect(again.text).toBe(text);
      expect(again.text.length).toBeGreaterThan(0);
      expect(again.data).not.toEqual({});
    }
  });

  it("compact SessionStart stays generic when the host sends no session id", () => {
    const text = hook("claude", undefined, "compact").text;
    assertMemoryPayload(text);
    expect(text).toContain("follows compact");
    expect(text).toContain("local session history");
    expect(text).toContain("mini-trellis mem recall <query>");
    expect(text).toContain("mini-trellis mem read <ref>");
    expect(text).toContain("/mini-trellis:remember");
    expect(text).not.toMatch(/local session (?!history\b)\S+/);
    expect(text).not.toMatch(/mini-trellis mem context \S+/);

    const blank = hook("claude", "   ", "compact").text;
    expect(blank).toContain("local session history");
    expect(blank).not.toMatch(/mini-trellis mem context \S+/);
  });

  it.each(["sessionId", "sessionID"])(
    "compact SessionStart accepts the host field %s",
    (key) => {
      const file = path.join(tmpDir, ".claude/hooks/session-start.py");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.copyFileSync(SHARED_HOOK, file);
      const sessionId = "field-session-xyz";
      const result = spawnSync("python3", [file], {
        cwd: tmpDir,
        encoding: "utf8",
        input: JSON.stringify({
          cwd: tmpDir,
          source: "compact",
          [key]: sessionId,
        }),
      });
      expect(result.status, result.stderr).toBe(0);
      const text =
        JSON.parse(result.stdout).hookSpecificOutput?.additionalContext ?? "";
      expect(text).toContain(`mini-trellis mem context ${sessionId}`);
    },
  );

  it("delivers changed entry content and fails open without identity or valid state", () => {
    const first = hook("claude", "same").text;
    fs.writeFileSync(
      path.join(tmpDir, ".trellis/.developer"),
      "name=changed-developer\n",
    );
    const changed = hook("claude", "same").text;
    expect(changed).not.toBe(first);
    expect(changed).toContain("changed-developer");
    fs.unlinkSync(path.join(tmpDir, ".trellis/.developer"));
    expect(hook("claude", "same").text).toBe(first);
    const dir = path.join(tmpDir, ".trellis/.runtime/context/claude");
    for (const file of fs.readdirSync(dir))
      fs.writeFileSync(path.join(dir, file), "{");
    expect(hook("claude", "same").text).toBe(first);
    expect(hook().text).toBe(first);
    expect(hook().text).toBe(first);
  });

  it("delivers context even when runtime metadata cannot be written", () => {
    fs.writeFileSync(path.join(tmpDir, ".trellis/.runtime"), "blocked");
    const result = hook("codex", "unwritable");
    assertMemoryPayload(result.text);
    expect(result.stderr).toContain("diagnostic write failed");
    expect(
      buildDoctorReport(tmpDir).checks.find((c) => c.name === "codex-runtime")
        ?.level,
    ).toBe("unknown");
  });

  it("keeps startup output constant for 0, 100 and 1000 research topics", () => {
    const dir = path.join(tmpDir, ".trellis/research");
    fs.rmSync(dir, { recursive: true });
    fs.mkdirSync(dir);
    const lengths: number[] = [];
    for (const count of [0, 100, 1000]) {
      if (count === 100) {
        const work = path.join(tmpDir, ".trellis/work");
        fs.mkdirSync(work);
        fs.writeFileSync(path.join(work, "private-payment.md"), "# Unselected plan\n");
      }
      for (let i = 0; i < count; i++)
        fs.writeFileSync(
          path.join(dir, `topic-${i}.md`),
          "# Private topic body\n",
        );
      const text = hook("claude", `topics-${count}`).text;
      lengths.push(text.length);
      expect(text).not.toMatch(/Private topic body|private-payment|Unselected plan/);
      expect(text.length).toBeLessThan(1600);
    }
    expect(new Set(lengths).size).toBe(1);
  });

  it("python hook emits a bounded on-demand entry", () => {
    const hookDest = path.join(tmpDir, ".claude", "hooks");
    fs.mkdirSync(hookDest, { recursive: true });
    const hookPath = path.join(hookDest, "session-start.py");
    fs.copyFileSync(SHARED_HOOK, hookPath);

    const result = spawnSync("python3", [hookPath], {
      cwd: tmpDir,
      encoding: "utf-8",
      input: JSON.stringify({ cwd: tmpDir, source: "startup" }),
      env: {
        ...process.env,
        CLAUDE_PROJECT_DIR: tmpDir,
      },
    });
    expect(result.status).toBe(0);
    const parsed = JSON.parse(result.stdout) as {
      hookSpecificOutput?: { additionalContext?: string };
      additional_context?: string;
    };
    const text =
      parsed.hookSpecificOutput?.additionalContext ??
      parsed.additional_context ??
      "";
    expect(text.length).toBeGreaterThan(0);
    assertMemoryPayload(text);
  });

  it("runs Claude's installed hook with the linked worktree's knowledge and plan", () => {
    const git = (...args: string[]) => execFileSync("git", args, { cwd: tmpDir });
    git("init", "-q", "-b", "main");
    git("-c", "user.name=Test", "-c", "user.email=test@example.com",
      "commit", "-qm", "base", "--allow-empty", "--no-gpg-sign");
    const feature = path.join(tmpDir, ".claude/worktrees/feature one");
    git("worktree", "add", "-q", "-b", "feature", feature);
    const env = { CLAUDE_PROJECT_DIR: tmpDir };
    const catalog = (root: string, label: string) =>
      fs.writeFileSync(path.join(root, ".trellis/index.md"),
        `- .trellis/spec/guides/index.md — ${label}\n`);
    catalog(tmpDir, "Main guidance");
    expect(hook("claude", "linked", "startup", env, feature).text).toBe("");
    expect(fs.existsSync(path.join(feature, ".trellis"))).toBe(false);
    stampMemorySkeleton(feature);
    catalog(feature, "Feature guidance");
    fs.writeFileSync(path.join(feature, "plan.md"), "# Feature plan\n");
    execFileSync("python3", [
      ".trellis/scripts/task_record.py", "select", "--host", "claude", "--source", "plan.md",
    ], { cwd: feature, env: { ...process.env, CLAUDE_CODE_SESSION_ID: "linked" } });
    // Desktop loads trusted hook code from the main checkout.
    fs.writeFileSync(path.join(feature, ".trellis/scripts/common/__init__.py"),
      "raise RuntimeError('unexpected import from worktree')\n");
    const subdir = path.join(feature, "src");
    fs.mkdirSync(subdir);
    for (const event of ["startup", "resume", "compact", "clear"]) {
      const cwd = event === "startup" ? feature : subdir;
      const { text } = hook("claude", "linked", event, env, cwd);
      expect(text).toContain("Git: branch feature;");
      expect(text).toContain("Feature guidance");
      expect(text).not.toContain("Main guidance");
      expect(text.includes("Selected plan: plan.md")).toBe(event !== "clear");
    }
    const status = ".trellis/.runtime/hooks/claude-code.json";
    expect(fs.existsSync(path.join(feature, status))).toBe(true);
    expect(fs.existsSync(path.join(tmpDir, ".trellis/.runtime"))).toBe(false);
    expect(hook("claude", "linked", "startup", env).text).toContain("Main guidance");
  });

  it("does not borrow Claude context across an independent project boundary", () => {
    const other = path.join(tmpDir, "other");
    fs.mkdirSync(other);
    execFileSync("git", ["init", "-q"], { cwd: other });
    const env = { CLAUDE_PROJECT_DIR: tmpDir };
    expect(hook("claude", "outside", "startup", env, other).text).toBe("");
    stampMemorySkeleton(other);
    expect(hook("claude", "outside", "resume", env, other).text).toBe("");
    for (const root of [tmpDir, other]) {
      expect(fs.existsSync(path.join(root, ".trellis/.runtime"))).toBe(false);
    }
  });

  it.each(["ZCODE_PROJECT_DIR", "CODEX_PROJECT_DIR", "CLAUDE_PROJECT_DIR"])(
    "keeps Cursor's project state when %s is inherited",
    (outerProjectEnv) => {
      const other = path.join(tmpDir, "other");
      stampMemorySkeleton(other);
      fs.writeFileSync(
        path.join(other, ".trellis/.developer"),
        "name=other-project\n",
      );
      fs.writeFileSync(
        path.join(tmpDir, ".trellis/.developer"),
        "name=cursor-project\n",
      );
      const { text } = hook("cursor", "cursor-workspace", "startup", {
        CURSOR_PROJECT_DIR: tmpDir,
        [outerProjectEnv]: other,
      });
      expect(text).toContain("Developer: cursor-project");
      expect(
        fs.existsSync(path.join(tmpDir, ".trellis/.runtime/hooks/cursor.json")),
      ).toBe(true);
      expect(fs.existsSync(path.join(other, ".trellis/.runtime"))).toBe(false);
    },
  );

  it("uses Cursor's payload cwd when its project variable is absent", () => {
    const other = path.join(tmpDir, "other");
    stampMemorySkeleton(other);
    fs.writeFileSync(path.join(other, ".trellis/.developer"), "name=other-project\n");
    fs.writeFileSync(path.join(tmpDir, ".trellis/.developer"), "name=cursor-project\n");
    const { text } = hook("cursor", "cursor-workspace", "startup", {
      ZCODE_PROJECT_DIR: other,
      CODEX_PROJECT_DIR: other,
      CLAUDE_PROJECT_DIR: other,
    });
    expect(text).toContain("Developer: cursor-project");
    expect(fs.existsSync(path.join(other, ".trellis/.runtime"))).toBe(false);
  });

  it.each(["claude", "codex"])("keeps %s inside its checkout when launched from another host", (host) => {
    const outer = path.join(tmpDir, "outer");
    stampMemorySkeleton(outer);
    fs.writeFileSync(path.join(outer, ".trellis/.developer"), "name=outer\n");
    fs.writeFileSync(path.join(tmpDir, ".trellis/.developer"), "name=active\n");
    const shell = path.join(outer, "session.env");
    const inherited = {
      ZCODE_PROJECT_DIR: outer,
      CODEX_PROJECT_DIR: outer,
      CLAUDE_PROJECT_DIR: host === "claude" ? tmpDir : outer,
      TRELLIS_CONTEXT_ID: "parent",
      TRAE_PROJECT_DIR: outer,
      TRAE_ENV_FILE: shell,
      ...(host === "codex" ? { CLAUDE_ENV_FILE: shell } : {}),
    };
    for (const id of ["first", "second"]) {
      const answer = hook(host, id, "startup", inherited);
      expect(answer.text).toContain("Developer: active");
      expect(answer.text).not.toContain("Developer: outer");
    }
    expect(hook(host, "second", "startup", inherited).data).toEqual({});
    expect(fs.existsSync(shell)).toBe(false);
    expect(fs.existsSync(path.join(outer, ".trellis/.runtime"))).toBe(false);
    expect(fs.existsSync(path.join(tmpDir, ".trellis/.runtime/hooks",
      host === "claude" ? "claude-code.json" : "codex.json"))).toBe(true);
  });

  it.each(["cursor", "trae", "factory", "codebuddy", "kiro", "zcode"])(
    "keeps %s hook data and writes local even with a stale native project directory",
    (host) => {
      const other = path.join(tmpDir, "other");
      stampMemorySkeleton(other);
      fs.writeFileSync(path.join(tmpDir, ".trellis/.developer"), "name=inner\n");
      const shell = path.join(other, "shell.env");
      const env = { [host.toUpperCase() + "_PROJECT_DIR"]: other, TRAE_ENV_FILE: shell };
      expect(hook(host, "nested", "startup", env).text).toContain("Developer: inner");
      expect(hook(host, "foreign", "startup", env, other).text).toBe("");
      expect(fs.existsSync(shell)).toBe(false);
      expect(fs.existsSync(path.join(other, ".trellis/.runtime"))).toBe(false);
    },
  );

  it("honors global and native opt-outs without leaking a parent's non-interactive flag", () => {
    const parent = { CLAUDE_NON_INTERACTIVE: "1" };
    expect(hook("claude", "off", "startup", parent).text).toBe("");
    expect(hook("codex", "off", "startup", { TRELLIS_HOOKS: "0" }).text).toBe("");
    expect(hook("codex", "off", "startup", { TRELLIS_DISABLE_HOOKS: "1" }).text).toBe("");
    expect(fs.existsSync(path.join(tmpDir, ".trellis/.runtime"))).toBe(false);
    expect(hook("codex", "local", "startup", parent).text).toContain("Git:");
  });

  it("rejects a foreign Codex cwd and accepts a subdirectory within this checkout", () => {
    const other = path.join(tmpDir, "other");
    stampMemorySkeleton(other);
    const src = path.join(tmpDir, "src");
    fs.mkdirSync(src);
    expect(hook("codex", "foreign", "startup", {}, other).text).toBe("");
    expect(fs.existsSync(path.join(other, ".trellis/.runtime"))).toBe(false);
    expect(hook("codex", "child", "startup", {}, src).text).toContain("Git:");
  });

  it("uses Codex's nested output contract without a duplicate compatibility field", () => {
    // Use a neutral script path so the CODEX_PROJECT_DIR environment variable,
    // rather than the install directory name, proves platform detection.
    const hookPath = path.join(tmpDir, "session-start.py");
    fs.copyFileSync(SHARED_HOOK, hookPath);
    const result = spawnSync("python3", [hookPath], {
      cwd: tmpDir,
      encoding: "utf-8",
      input: JSON.stringify({
        cwd: tmpDir,
        source: "startup",
        session_id: "codex-contract",
      }),
      env: { ...process.env, CODEX_PROJECT_DIR: tmpDir },
    });
    // The copied template is the same shared hook used by the Codex asset.
    expect(result.status).toBe(0);
    const parsed = JSON.parse(result.stdout) as Record<string, unknown>;
    expect(parsed).toHaveProperty("hookSpecificOutput");
    expect(parsed).not.toHaveProperty("additional_context");
  });

  it("OpenCode session-utils matches the same listing contract", () => {
    const text = buildSessionContext({ directory: tmpDir });
    assertMemoryPayload(text);
    expect(text).toContain("/mini-trellis:remember");
    expect(text).not.toContain("$mini-trellis-remember");
  });

  it.each(["0", "1"])(
    "OpenCode deduplicates and restores ephemeral context in headless=%s without changing stored user text",
    (nonInteractive) => {
      const moduleUrl = pathToFileURL(
        path.join(CLI_ROOT, "src/templates/opencode/plugins/session-start.js"),
      ).href;
      const result = execFileSync(process.execPath, ["--input-type=module"], {
        cwd: tmpDir,
        encoding: "utf8",
        env: {
          ...process.env,
          TRELLIS_HOOKS: "1",
          TRELLIS_DISABLE_HOOKS: "0",
          OPENCODE_NON_INTERACTIVE: nonInteractive,
        },
        input: `
        import plugin from ${JSON.stringify(moduleUrl)};
        import { writeFileSync, readFileSync } from 'node:fs';
        const handlers = await plugin({ directory: process.cwd() });
        const transform = handlers['experimental.chat.messages.transform'];
        await transform({}, { messages: [] });
        const emptyRuntime = JSON.parse(readFileSync('.trellis/.runtime/hooks/opencode.json', 'utf8'));
        const original = { info: { role: 'user', sessionID: 'fixture', agent: 'build' }, parts: [{ type: 'text', text: 'User request' }] };
        const output = { messages: [original] };
        await transform({}, output);
        await transform({}, output);
        const compacted = { messages: [original] };
        await transform({}, compacted);
        const stale = { type: 'text', synthetic: true, text: '<session-context>\\nmini-trellis SessionStart context. stale' };
        const retained = { messages: [{ ...original, parts: [stale, ...output.messages[0].parts] }] };
        const storedParts = retained.messages[0].parts;
        await transform({}, retained);
        writeFileSync('.trellis/.developer', 'name=changed-entry\\n');
        await transform({}, output);
        process.stdout.write(JSON.stringify({ original, emptyRuntime, messages: output.messages, compacted: compacted.messages, retained: retained.messages, storedParts }));
      `,
      });
      const value = JSON.parse(result);
      expect(value.emptyRuntime.last_status).toBe("skipped");
      expect(value.emptyRuntime.last_output_chars).toBe(0);
      expect(value.original.parts).toEqual([
        { type: "text", text: "User request" },
      ]);
      expect(value.messages[0].parts).toHaveLength(2);
      expect(value.messages[0].parts[0].text).toContain(
        "Developer: changed-entry",
      );
      expect(value.compacted[0].parts).toHaveLength(2);
      expect(value.retained[0].parts).toHaveLength(2);
      expect(value.retained[0].parts[0].text).not.toContain("context. stale");
      expect(value.storedParts).toHaveLength(3);
      assertMemoryPayload(value.messages[0].parts[0].text);
    },
  );

  it("renders complete catalog lines within budget, counts missing targets and excludes navigation from the body", () => {
    const index = path.join(tmpDir, ".trellis/index.md");
    const first = "- .trellis/research/hot-topic.md — when changing the hot path";
    const entries = Array.from({ length: 15 }, (_, i) =>
      "- .trellis/spec/guides/index.md — " + "目录".repeat(70) + i);
    const missing = "- docs/vanished.md — old location";
    fs.writeFileSync(index, [first, ...entries, missing].join("\n"));
    const text = hook("codex", "catalog").text;
    const start = text.indexOf(first);
    const catalog = text.slice(start, text.indexOf("\n</current-state>", start));
    expect(start).toBeGreaterThan(0);
    expect([...catalog].length).toBeLessThanOrEqual(1200);
    expect(catalog).not.toContain("vanished.md");
    const shown = catalog.split("\n").slice(1, -2);
    expect(shown).toEqual(entries.slice(0, shown.length));
    expect(catalog).toContain("Skipped 1 invalid catalog entry.");
    expect(catalog).toContain(".trellis/index.md (lines 17)");
    expect(catalog).toContain("More entries: open .trellis/index.md");
    expect(hook("codex", "catalog").data).toEqual({});
    fs.writeFileSync(index, first);
    expect(hook("codex", "catalog").text).toContain(first);
  });

  it("keeps examples, comments and repeated rows out of the live catalog", () => {
    const example = "- .trellis/research/hot-topic.md — outdated guidance";
    const active = "- .trellis/spec/guides/index.md — receipt rules";
    fs.writeFileSync(path.join(tmpDir, ".trellis/index.md"), [
      "~~~~md", example, "~~~", example, "~~~~", "<!--", example, "-->",
      "    " + example, active, active, "* docs/gone.md — missing",
      "- .trellis/spec/guides/index.md — another relevant topic",
    ].join("\r\n"));
    const text = hook("codex", "sample").text;
    expect(text).not.toContain("outdated guidance");
    expect(text.split(active)).toHaveLength(2);
    expect(text).toContain("another relevant topic");
    expect(text).toContain("Skipped 1 invalid catalog entry. See .trellis/index.md (lines 12)");
  });

  it("supplements a partial catalog with missing module indexes and uses a project README on first use", () => {
    const module = ".trellis/spec/payments/index.md";
    fs.mkdirSync(path.join(tmpDir, ".trellis/spec/payments"), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, module), "# Rules\n");
    fs.writeFileSync(path.join(tmpDir, "README.md"), "# Project\nBody stays in the project");
    const initial = hook("codex", "first-use").text;
    expect(initial).toContain("- README.md");
    expect(initial).not.toContain("Body stays");
    const index = path.join(tmpDir, ".trellis/index.md");
    fs.writeFileSync(index, "- .trellis/research/hot-topic.md — investigation <!-- stale -->\n");
    for (const text of [hook("codex", "partial").text, buildSessionContext({ directory: tmpDir })]) {
      expect(text).toContain("— investigation\n- " + module);
      expect(text).not.toContain("stale");
      expect(text).not.toContain("README.md");
    }
    fs.appendFileSync(index, "- " + module + " — receipts\n");
    expect(hook("codex", "partial").text.split(module)).toHaveLength(2);
  });

  it("keeps a short project entry visible after an oversized catalog row on both renderers", () => {
    const entry = "- .trellis/research/hot-topic.md — check the retry policy";
    const oversized = "- .trellis/spec/guides/index.md — " + "x".repeat(1300);
    const module = path.join(tmpDir, ".trellis/spec/billing");
    fs.mkdirSync(module, { recursive: true });
    fs.writeFileSync(path.join(module, "index.md"), "# Billing\n");
    fs.writeFileSync(path.join(tmpDir, ".trellis/index.md"), [oversized, entry].join("\n"));
    for (const text of [
      hook("codex", "oversized-first").text,
      buildSessionContext({ directory: tmpDir }),
    ]) {
      expect(text).toContain(entry);
      expect(text).toContain("More entries: open .trellis/index.md or .trellis/spec/");
      expect(text).not.toContain("x".repeat(100));
    }
  });

  it("renders hand-written bullets and links to project or child project documentation", () => {
    for (const file of ["packages/core/package.json", "packages/core/README.md", "service/.git", "service/docs/start here.md"]) {
      const target = path.join(tmpDir, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, "");
    }
    fs.writeFileSync(path.join(tmpDir, ".trellis/index.md"), [
      "# Knowledge",
      "- .trellis/research/hot-topic.md — ordinary",
      "* `packages/core/README.md` - public API",
      "+ [start the service](<service/docs/start here.md>)",
    ].join("\n"));
    const { text } = hook("codex", "manual-catalog");
    expect(text).toContain("- .trellis/research/hot-topic.md — ordinary\n- packages/core/README.md — public API\n- service/docs/start here.md — start the service");
    expect(text).not.toContain("invalid catalog");
  });

  it("resolves encoded project links once without accepting escapes or line breaks", () => {
    fs.mkdirSync(path.join(tmpDir, "docs"), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, "docs/回调 规则.md"), "# 规则");
    fs.writeFileSync(path.join(tmpDir, ".trellis/index.md"), [
      "- [处理支付](docs/%E5%9B%9E%E8%B0%83%20%E8%A7%84%E5%88%99.md#apply)",
      "- [escape](docs/%2e%2e/docs/回调%20规则.md)",
      "- [double](docs/回调%2520规则.md)",
      "- [line](docs/回调%0A规则.md)",
    ].join("\n"));
    const text = hook("codex", "encoded").text;
    expect(text).toContain("- docs/回调 规则.md — 处理支付");
    expect(text).toContain("Skipped 3 invalid catalog entries");
  });

  it("reports bounded source line numbers and falls back to spec when no catalog entry survives", () => {
    const vendor = path.join(tmpDir, "node_modules/example");
    fs.mkdirSync(vendor, { recursive: true });
    fs.writeFileSync(path.join(vendor, "package.json"), "{}");
    fs.writeFileSync(path.join(vendor, "README.md"), "# vendor");
    fs.writeFileSync(path.join(tmpDir, "other.md"), "# Root document");
    const unsupported = process.platform === "win32" ? "other.md" : ".trellis/research/alias.md";
    if (process.platform !== "win32")
      fs.symlinkSync(path.join(tmpDir, "other.md"), path.join(tmpDir, unsupported));
    fs.writeFileSync(path.join(tmpDir, ".trellis/index.md"), [
      "# Knowledge", "", "* [gone](docs/moved.md)", "- bad separator", "",
      "- node_modules/example/README.md - vendor", `- [private](${unsupported}) — other`, "+",
    ].join("\n"));
    const { text } = hook("codex", "invalid-catalog");
    expect(text).toContain("- .trellis/spec/guides/index.md");
    expect(text).toContain("Skipped 5 invalid catalog entries. See .trellis/index.md (lines 3, 4, 6, …).");
    expect(text).not.toContain("alias.md");
  });

  it("keeps the entry when an inherited hook runs against older project scripts", () => {
    fs.unlinkSync(path.join(tmpDir, ".trellis/scripts/common/knowledge_catalog.py"));
    const { text } = hook("codex", "old-project");
    expect(text).toContain("Open .trellis/index.md if present");
    expect(text).toContain("$mini-trellis-remember");
  });

  it("keeps a complete navigation pointer when the entire hook exceeds its budget", () => {
    const backend = path.join(tmpDir, ".trellis/spec/backend");
    fs.mkdirSync(backend, { recursive: true });
    fs.writeFileSync(path.join(backend, "index.md"), "# Backend\n");
    const packages = Array.from({ length: 180 }, (_, i) =>
      `  long-workspace-package-${i}:\n    path: pkgs/p${i}`);
    fs.writeFileSync(path.join(tmpDir, ".trellis/config.yaml"), ["packages:", ...packages].join("\n"));
    for (const text of [hook("codex", "many-packages").text, buildSessionContext({ directory: tmpDir })]) {
      expect(text.length).toBeLessThanOrEqual(4000);
      expect(text).toContain("[mini-trellis context truncated; open .trellis/index.md or .trellis/spec/]");
      expect(text).not.toContain("Monorepo packages: long-workspace-package");
      expect(text).toContain("</migration-warning>");
      expect(text).toContain("mini-trellis mem recall");
      expect(text).toContain("</guidelines>");
      expect(text.trimEnd().endsWith("</guidelines>")).toBe(true);
    }
  });

  function runPiExtension(scenario: string): string {
    const source = fs.readFileSync(
      path.join(
        CLI_ROOT,
        "src/templates/pi/extensions/mini-trellis/index.ts.txt",
      ),
      "utf8",
    );
    const code = transpileModule(source, {
      compilerOptions: { module: ModuleKind.ESNext },
    }).outputText;
    return execFileSync(process.execPath, ["--input-type=module"], {
      cwd: tmpDir,
      encoding: "utf8",
      env: { ...process.env, TRELLIS_SUBAGENT_CHILD: "0" },
      input: `
        const { default: extension } = await import(${JSON.stringify(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`)});
        const handlers = {};
        extension({ on(name, handler) { handlers[name] = handler; } });
        ${scenario}
      `,
    });
  }

  it("Pi refreshes a corrected catalog on the next turn and reuses unchanged context", () => {
    const result = runPiExtension(`
        const fire = systemPrompt => handlers.before_agent_start({ systemPrompt }).systemPrompt;
        const first = fire('existing');
        const repeated = fire(first);
        const fs = await import('node:fs');
        fs.writeFileSync('.trellis/index.md', '- .trellis/spec/guides/mini-memory.md — new entry');
        const midSession = fire(first);
        handlers.session_compact();
        const compacted = fire('compacted');
        process.stdout.write(JSON.stringify({ first, repeated, midSession, compacted }));
    `);
    const value = JSON.parse(result);
    expect(value.repeated).toBe(value.first);
    expect(value.midSession).toContain("mini-memory.md — new entry");
    expect(value.midSession.match(/mini-trellis memory is available/g)).toHaveLength(1);
    expect(value.compacted.match(/mini-trellis memory is available/g)).toHaveLength(1);
    expect(value.compacted).toContain("mini-memory.md — new entry");
    assertMemoryPayload(value.compacted);
    expect(value.first).toContain("/mini-trellis-remember");
    expect(value.compacted).toContain("/mini-trellis-remember");
    expect(value.compacted).not.toContain("/mini-trellis:remember");
    expect(value.compacted.startsWith("compacted")).toBe(true);
  });

  it("preserves OMP prompt blocks and refreshes the mini block on session changes", () => {
    const result = runPiExtension(`
      const fs = await import('node:fs');
      const fire = systemPrompt =>
        handlers.before_agent_start({ systemPrompt: Object.freeze(systemPrompt) }).systemPrompt;
      const base = ['tool catalog', 'tool routes', '<session-context>other</session-context>'];
      const first = fire(base);
      const chained = [...first, 'later extension'];
      const repeated = fire(chained);
      let current = repeated;
      const changes = [];
      for (const name of ['session_switch', 'session_branch', 'session_clear']) {
        fs.writeFileSync('.trellis/index.md', '- .trellis/spec/guides/mini-memory.md — ' + name);
        const before = fire(current);
        handlers[name]({ type: name });
        const after = fire(before);
        changes.push({ name, before, after });
        current = after;
      }
      process.stdout.write(JSON.stringify({ first, repeated, changes }));
    `);
    const { first, repeated, changes } = JSON.parse(result);
    const base = ["tool catalog", "tool routes", "<session-context>other</session-context>"];
    expect(first).toEqual([...base, expect.stringContaining("<session-context>")]);
    assertMemoryPayload(first[3]);
    expect(repeated).toEqual([...first, "later extension"]);
    for (const { name, before, after } of changes) {
      expect(before[3]).toContain(name);
      expect(after).toEqual([...base, expect.stringContaining(name), "later extension"]);
    }
  });

  it("retries a failed startup catalog on the next turn and caches the recovered entry", () => {
    const result = runPiExtension(`
      const fs = await import('node:fs');
      const script = '.trellis/scripts/common/knowledge_catalog.py';
      const original = fs.readFileSync(script);
      const fire = () => {
        const sections = {};
        handlers.before_agent_start({ systemPromptOptions: { sections } });
        return sections.mini_trellis;
      };
      fs.writeFileSync('.trellis/index.md', '- .trellis/spec/guides/mini-memory.md — recovered');
      fs.writeFileSync(script, 'raise SystemExit(1)');
      const failed = fire();
      fs.writeFileSync(script, original);
      const recovered = fire();
      fs.writeFileSync(script, 'raise SystemExit(1)');
      const repeated = fire();
      fs.writeFileSync(script, original);
      fs.writeFileSync('.trellis/index.md', '');
      process.stdout.write(JSON.stringify({ failed, recovered, repeated, removed: fire() }));
    `);
    const { failed, recovered, repeated, removed } = JSON.parse(result);
    expect(failed).toContain("Open .trellis/index.md if present");
    expect(recovered).toContain("mini-memory.md — recovered");
    expect(repeated).toBe(recovered);
    expect(removed).not.toContain("recovered");
  });

  it("clears inherited Pi and OMP blocks at an independent checkout and handles deep project directories", () => {
    const result = runPiExtension(`
      const fs = await import('node:fs');
      const path = await import('node:path');
      const fire = (cwd, prompt) => handlers.before_agent_start({ systemPrompt: prompt }, { cwd }).systemPrompt;
      const first = fire(process.cwd(), 'user rules');
      const deep = path.resolve('src/' + 'layer/'.repeat(16));
      fs.mkdirSync(deep, { recursive: true });
      const nested = path.resolve('another');
      fs.mkdirSync(nested + '/.git', { recursive: true });
      const stale = fire(process.cwd(), ['tool catalog'])[1];
      const sections = { mini_trellis: 'old', other: 'keep' };
      handlers.before_agent_start({ systemPromptOptions: { sections } }, { cwd: nested });
      process.stdout.write(JSON.stringify({
        deep: fire(deep, 'user rules'), first, nested: fire(nested, first), sections,
        blocks: fire(nested, [stale, 'tool catalog', stale])
      }));
    `);
    const data = JSON.parse(result);
    expect(data.deep).toBe(data.first);
    expect(data.nested).toBe("user rules");
    expect(data.blocks).toEqual(["tool catalog"]);
    expect(data.sections).toEqual({ other: "keep" });
  });

  it("Pi writes structured systemPromptOptions.sections without forcing prompt replacement", () => {
    const result = runPiExtension(`
        const fireSections = (extraSections = {}) => {
          const systemPromptOptions = { sections: { ...extraSections } };
          let getterCalls = 0;
          const event = {
            systemPromptOptions,
            get systemPrompt() { getterCalls += 1; return 'rendered'; },
          };
          const ret = handlers.before_agent_start(event);
          return { ret, sections: systemPromptOptions.sections, getterCalls };
        };
        const first = fireSections({ other: 'keep-me' });
        const fs = await import('node:fs');
        fs.writeFileSync('.trellis/index.md', '- .trellis/spec/guides/mini-memory.md — after compact');
        const midSession = fireSections({ other: 'keep-me' });
        handlers.session_compact();
        const afterCompact = fireSections({ other: 'keep-me' });
        fs.writeFileSync('.trellis/index.md', '- .trellis/spec/guides/index.md — after start');
        handlers.session_start();
        const afterStart = fireSections();
        fs.writeFileSync('.trellis/index.md', '- .trellis/spec/guides/mini-memory.md — after tree');
        handlers.session_tree();
        const afterTree = fireSections();
        const forcedSections = { other: 'keep-me' };
        const forcedRet = handlers.before_agent_start({
          systemPrompt: 'already forced',
          systemPromptOptions: { sections: forcedSections, forceSystemPrompt: 'already forced' },
        });
        process.stdout.write(JSON.stringify({
          first,
          midSession,
          afterCompact,
          afterStart,
          afterTree,
          forcedRet,
          forcedSections,
        }));
    `);
    const value = JSON.parse(result);
    expect(value.first.ret).toBeUndefined();
    expect(value.first.getterCalls).toBe(0);
    expect(value.first.sections.other).toBe("keep-me");
    assertMemoryPayload(value.first.sections.mini_trellis);
    expect(value.first.sections.mini_trellis).not.toContain("<session-context>");
    expect(value.midSession.ret).toBeUndefined();
    expect(value.midSession.sections.mini_trellis).toBe(
      value.afterCompact.sections.mini_trellis,
    );
    expect(value.afterCompact.sections.mini_trellis).toContain(
      "mini-memory.md — after compact",
    );
    expect(value.afterStart.sections.mini_trellis).toContain(
      "guides/index.md — after start",
    );
    expect(value.afterTree.sections.mini_trellis).toContain(
      "mini-memory.md — after tree",
    );
    expect(value.forcedSections.mini_trellis).toBeUndefined();
    expect(value.forcedRet.systemPrompt).toContain("already forced");
    expect(value.forcedRet.systemPrompt).toContain("<session-context>");
    expect(value.forcedRet.systemPrompt).toContain("mini-memory.md — after tree");
  });

  it("keeps the startup entry bounded with a large research directory", () => {
    const research = path.join(tmpDir, ".trellis/research");
    for (let i = 0; i < 1000; i++) {
      fs.writeFileSync(path.join(research, `topic-${i}.md`), `# Topic ${i}\n`);
    }
    const hookPath = path.join(tmpDir, ".claude/hooks/session-start.py");
    fs.mkdirSync(path.dirname(hookPath), { recursive: true });
    fs.copyFileSync(SHARED_HOOK, hookPath);
    const result = spawnSync("python3", [hookPath], {
      cwd: tmpDir,
      encoding: "utf-8",
      input: JSON.stringify({
        cwd: tmpDir,
        source: "startup",
        session_id: "large",
      }),
      env: { ...process.env, CLAUDE_PROJECT_DIR: tmpDir },
    });
    const parsed = JSON.parse(result.stdout) as {
      hookSpecificOutput?: { additionalContext?: string };
    };
    const text = parsed.hookSpecificOutput?.additionalContext ?? "";
    expect(result.status).toBe(0);
    expect(text.length).toBeLessThan(4000);
    expect(text).not.toContain("topic-999.md");
  });

  it("restores only the selected host session and checkout, using the current plan text", () => {
    const helper = path.join(tmpDir, ".trellis/scripts/task_record.py");
    fs.writeFileSync(
      path.join(tmpDir, "first.md"),
      "# One\n## Next step\nOld scope",
    );
    fs.writeFileSync(
      path.join(tmpDir, "second.md"),
      "# Two\n## Next step\nOther scope",
    );
    const command = (
      host: string,
      id: string,
      args: string[],
      cwd = tmpDir,
    ) => {
      const result = spawnSync("python3", [helper, ...args, "--host", host], {
        cwd,
        encoding: "utf8",
        env: {
          ...process.env,
          CODEX_THREAD_ID: host === "codex" ? id : "",
          CLAUDE_CODE_SESSION_ID: host === "claude" ? id : "",
          TRELLIS_CONTEXT_ID: "unrelated-legacy-context",
        },
      });
      return JSON.parse(result.stdout) as { status: string; source?: string };
    };
    expect(
      command("codex", "", ["select", "--source", "first.md"]).status,
    ).toBe("unavailable");
    expect(command("codex", "a", ["selected"]).status).toBe("unbound");
    expect(
      fs.existsSync(path.join(tmpDir, ".trellis/.runtime/plan-sessions")),
    ).toBe(false);
    expect(
      command("codex", "a", ["select", "--source", "first.md"]).status,
    ).toBe("selected");
    expect(
      command("codex", "b", ["select", "--source", "second.md"]).status,
    ).toBe("selected");
    expect(command("claude", "a", ["selected"]).status).toBe("unbound");
    expect(
      command("claude", "c", ["select", "--source", "first.md"]).status,
    ).toBe("selected");
    fs.writeFileSync(
      path.join(tmpDir, "first.md"),
      "# One\n## Next step\nFresh receipt code 493",
    );
    const restored = hook("codex", "a", "compact").text;
    expect(restored).toContain("Fresh receipt code 493");
    expect(hook("claude", "c", "resume").text).toContain("Fresh receipt code 493");
    expect(hook("claude", "a", "resume").text).not.toContain("Selected plan:");
    expect(hook("claude", "c", "clear").text).not.toContain("Selected plan:");
    expect(restored).toContain("Journal entries are optional.");
    expect(hook("codex", "b", "resume").text).toContain("Other scope");
    expect(hook("codex", "new", "startup").text).not.toContain(
      "Selected plan:",
    );
    expect(hook("codex", "a", "clear").text).not.toContain("Selected plan:");
    const other = path.join(tmpDir, "other-checkout");
    fs.mkdirSync(other);
    fs.cpSync(path.join(tmpDir, ".trellis"), path.join(other, ".trellis"), {
      recursive: true,
    });
    expect(command("codex", "a", ["selected"], other).status).toBe("unbound");
    const directory = path.join(
      tmpDir,
      ".trellis/.runtime/plan-sessions/codex",
    );
    const bindings = fs
      .readdirSync(directory)
      .map(
        (f) =>
          JSON.parse(
            fs.readFileSync(path.join(directory, f), "utf8"),
          ) as unknown,
      );
    expect(bindings).toEqual(
      expect.arrayContaining([{ source: "first.md" }, { source: "second.md" }]),
    );
    expect(
      command("codex", "a", ["unselect", "--source", "second.md"]).status,
    ).toBe("unchanged");
    expect(command("codex", "a", ["selected"]).source).toBe("first.md");
    fs.unlinkSync(path.join(tmpDir, "first.md"));
    expect(command("codex", "a", ["selected"]).status).toBe("missing");
    command("codex", "a", ["unselect", "--source", "first.md"]);
    expect(command("codex", "a", ["selected"]).status).toBe("unbound");
  });

  it("keeps conditions with actions and distinguishes an unreadable selection from no selection", () => {
    const file = path.join(tmpDir, "order.md");
    fs.writeFileSync(file, "# 订单\n## 当前状态\n暂停，等数据复核。\n## 下一步\n提交报告。");
    const select = spawnSync("python3", [
      path.join(tmpDir, ".trellis/scripts/task_record.py"),
      "select", "--host", "codex", "--source", "order.md",
    ], { cwd: tmpDir, encoding: "utf8", env: { ...process.env, CODEX_THREAD_ID: "orders" } });
    expect(JSON.parse(select.stdout).status).toBe("selected");
    const resume = () => hook("codex", "orders", "resume").text;
    expect(resume()).toContain("暂停，等数据复核。\n## 下一步\n提交报告。");
    for (const condition of ["发布前提", "审批条件（法务）", "Release prerequisites", "Waiting / 签字"]) {
      const body = `# 订单\n## 当前状态\n提交报告。\n## ${condition}\n先等签字。`;
      fs.writeFileSync(file, body);
      expect(resume()).toContain(body);
      fs.writeFileSync(file, body + "\n## Appendix\n" + "long ".repeat(950));
      const long = resume();
      expect(long).not.toContain("提交报告。");
      expect(long).toContain("Plan preview omitted");
    }
    for (const body of [
      "## Current status\n" + "data ".repeat(950) + "Wait.\n## Next step\n提交报告。",
      "<!--\n## 下一步\n提交报告。\n-->",
      "## Current state\nWaiting <!--\n## Next step\n提交报告。\n-->",
      "## 说明\n<details>Hold</details>\n## 下一步\n提交报告。",
    ]) {
      fs.writeFileSync(file, "# 订单\n" + body);
      const text = resume();
      expect(text).not.toContain("提交报告。");
      expect(text).toContain("Plan preview omitted");
    }
    fs.writeFileSync(file, "# 订单\n## 旧进度\n已通过。\n## 采样\n" +
      "仅为旧协议的历史采样，不能作为新协议的验收依据。\n".repeat(200) +
      "## 最新条件\n签名规则已变。联调冻结。");
    const handoff = resume();
    expect(handoff).toContain("lines 1-3");
    expect(handoff).toContain("line 206");
    expect(handoff).toMatch(/unverified/i);
    expect(handoff).not.toContain("已通过。");
    expect(handoff.length).toBeLessThanOrEqual(4000);
    fs.writeFileSync(file, Buffer.from([0xff]));
    expect(resume()).toContain("selected plan is unreadable: order.md");
    expect(hook("codex", "orders", "clear").text).not.toContain("order.md");
    expect(hook("codex", "other", "resume").text).not.toContain("order.md");
    fs.unlinkSync(file);
    expect(resume()).toContain("selected plan is missing: order.md");
    fs.writeFileSync(file, "# Order\n## Current status and next step\nWait for approval before delivery.");
    expect(resume()).toContain("Wait for approval before delivery.");
  });

  it("preserves the selected locator through plan and hook budgets", () => {
    const source = "docs/plan.md";
    const dest = path.join(tmpDir, source);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, "# Plan\n## Current state\nEnglish is deferred.\n");
    const selected = spawnSync("python3", [
      path.join(tmpDir, ".trellis/scripts/task_record.py"),
      "select", "--host", "codex", "--source", source,
    ], { cwd: tmpDir, encoding: "utf8", env: { ...process.env, CODEX_THREAD_ID: "budget" } });
    expect(JSON.parse(selected.stdout).status).toBe("selected");
    fs.writeFileSync(dest, Buffer.alloc(1_000_001, "a"));
    const backend = path.join(tmpDir, ".trellis/spec/backend");
    fs.mkdirSync(backend, { recursive: true });
    fs.writeFileSync(path.join(backend, "index.md"), "# Backend\n");
    const packages = Array.from({ length: 180 }, (_, i) =>
      `  long-workspace-package-${i}:\n    path: pkgs/p${i}`);
    fs.writeFileSync(path.join(tmpDir, ".trellis/config.yaml"), ["packages:", ...packages].join("\n"));
    const text = hook("codex", "budget", "compact").text;
    expect(text).toContain("Selected plan: docs/plan.md");
    expect(text).toContain("Plan preview omitted");
    expect(text).toContain("context truncated");
    expect(text).toContain("mini-trellis mem context budget");
    expect(text).toContain("mini-trellis mem recall");
    expect(text).toContain("</migration-warning>");
    expect(text).toContain(".trellis/spec/guides/index.md");
    expect(text.length).toBeLessThanOrEqual(4000);
    expect(hook("codex", "unbound", "compact").text).not.toContain("Selected plan:");
  });

  it("offers the session lookup when an escaped path cannot fit the hook output", () => {
    const source = [...Array.from({ length: 5 }, () => "&".repeat(140)), "&".repeat(140) + ".md"].join("/");
    const dest = path.join(tmpDir, source);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, "# Plan\n## Next step\nCheck the receipt.\n");
    const selected = spawnSync("python3", [
      path.join(tmpDir, ".trellis/scripts/task_record.py"),
      "select", "--host", "codex", "--source", source,
    ], { cwd: tmpDir, encoding: "utf8", env: { ...process.env, CODEX_THREAD_ID: "long-path" } });
    expect(JSON.parse(selected.stdout).status).toBe("selected");
    const text = hook("codex", "long-path", "compact").text;
    expect(text).toContain("A plan is selected for this session.");
    expect(text).toContain("task_record.py selected --host codex");
    expect(text.length).toBeLessThanOrEqual(4000);
  });

  it.each([
    ["claude", 3], ["codex", 3],
    ["claude", 5], ["codex", 5],
  ] as const)("keeps %s plan errors and Git state when %i escaped path segments crowd the catalog", (host, depth) => {
    const source = ("&".repeat(140) + "/").repeat(depth) + "selected.md";
    const file = path.join(tmpDir, source);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "# Plan\n");
    fs.writeFileSync(path.join(tmpDir, "README.md"), "# Read me");
    fs.writeFileSync(path.join(tmpDir, ".trellis/index.md"), "- README.md — " + "a".repeat(1100));
    const session = "plan-errors";
    const key = host === "codex" ? "CODEX_THREAD_ID" : "CLAUDE_CODE_SESSION_ID";
    execFileSync("python3", [
      path.join(tmpDir, ".trellis/scripts/task_record.py"),
      "select", "--host", host, "--source", source,
    ], { cwd: tmpDir, env: { ...process.env, [key]: session } });
    for (const [data, expected] of [
      [Buffer.from([0xff]), "unreadable"],
      [null, "missing"],
    ] as const) {
      if (data) fs.writeFileSync(file, data);
      else fs.unlinkSync(file);
      const text = hook(host, session, "compact").text;
      expect(text).toContain(`Previously selected plan is ${expected}`);
      expect(text).toContain("Git: unavailable.");
      if (depth === 3) expect(text).toContain("selected.md");
      else expect(text).toContain(`task_record.py selected --host ${host}`);
      expect(text.length).toBeLessThanOrEqual(4000);
    }
  });

  it("keeps the last condition when the selected block ends exactly at the hook budget", () => {
    const last = "Only after approval.";
    const resume = (source: string) => {
      const file = path.join(tmpDir, source);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, "# Draft\n## Current state\nSend the report.\n" + last);
      execFileSync("python3", [
        path.join(tmpDir, ".trellis/scripts/task_record.py"),
        "select", "--host", "codex", "--source", source,
      ], { cwd: tmpDir, env: { ...process.env, CODEX_THREAD_ID: "boundary" } });
      return hook("codex", "boundary", "compact").text;
    };
    const short = resume("draft.md");
    // Keep a complete plan on an exact fit. On overflow, prefer the path to a partial quote.
    const extra = 4000 - short.length;
    const dirs = Math.floor(extra / 701);
    const rest = extra % 701;
    const prefix = ("&".repeat(140) + "/").repeat(dirs) + "&".repeat(Math.floor(rest / 5)) + "x".repeat(rest % 5);
    const text = resume(prefix + "draft.md");
    expect(text).toContain("Send the report.\n" + last);
    expect(text).toHaveLength(4000);
    expect(text).toContain("mini-trellis mem context boundary");
    const over = resume(prefix + "xdraft.md");
    expect(over).toContain("Selected plan:");
    expect(over).toContain("Plan preview omitted");
    expect(over).not.toContain("Send the report.");
    expect(over).toContain("mini-trellis mem context boundary");
  });

  it("allows an existing standalone progress plan to be selected while keeping a grouped task on its plan", () => {
    const folder = ".trellis/work/reconciliation";
    fs.mkdirSync(path.join(tmpDir, folder), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, folder, "progress.md"),
      "# Reconcile receipts",
    );
    const select = () =>
      spawnSync(
        "python3",
        [
          path.join(tmpDir, ".trellis/scripts/task_record.py"),
          "select",
          "--host",
          "claude",
          "--source",
          folder + "/progress.md",
        ],
        {
          cwd: tmpDir,
          encoding: "utf8",
          env: { ...process.env, CLAUDE_CODE_SESSION_ID: "legacy" },
        },
      );
    expect(JSON.parse(select().stdout)).toMatchObject({ status: "selected" });
    fs.writeFileSync(
      path.join(tmpDir, folder, "task_plan.md"),
      "# Grouped plan",
    );
    expect(JSON.parse(select().stdout)).toMatchObject({
      status: "invalid_source",
    });
  });

  it("keeps startup dedupe state separate for parallel host sessions", () => {
    const hookPath = path.join(tmpDir, ".claude/hooks/session-start.py");
    fs.mkdirSync(path.dirname(hookPath), { recursive: true });
    fs.copyFileSync(SHARED_HOOK, hookPath);
    for (const sessionId of ["session-a", "session-b"]) {
      const result = spawnSync("python3", [hookPath], {
        cwd: tmpDir,
        encoding: "utf-8",
        input: JSON.stringify({
          cwd: tmpDir,
          source: "startup",
          session_id: sessionId,
        }),
        env: { ...process.env, CLAUDE_PROJECT_DIR: tmpDir },
      });
      expect(result.status).toBe(0);
      expect(result.stdout).not.toBe("{}");
    }
    const files = fs.readdirSync(
      path.join(tmpDir, ".trellis/.runtime/context/claude"),
    );
    expect(files).toHaveLength(2);
  });

  it.each(["\n", "\r\n"])(
    "Pi reads the initialized developer record with %j line endings",
    (eol) => {
      fs.writeFileSync(
        path.join(tmpDir, ".trellis/.developer"),
        `name=tester${eol}initialized_at=2026-09-28${eol}`,
      );
      const workspace = path.join(tmpDir, ".trellis/workspace/tester");
      fs.mkdirSync(workspace, { recursive: true });
      fs.writeFileSync(
        path.join(workspace, "journal-1.md"),
        "# Older journal\n",
      );
      fs.writeFileSync(
        path.join(workspace, "journal-2.md"),
        "# Current journal\n",
      );
      const text = runPiExtension(`
        process.stdout.write(handlers.before_agent_start({ systemPrompt: "existing" }).systemPrompt);
      `);
      assertMemoryPayload(text);
      expect(text).toContain("Journal: .trellis/workspace/tester/journal-2.md");
      expect(text).not.toContain("initialized_at=");
    },
  );
});
