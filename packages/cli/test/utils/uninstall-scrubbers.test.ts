import { describe, expect, it } from "vitest";
import {
  commandMatchesDeletedPath,
  extractInvokedScriptPath,
  hasMatchingHooksJson,
  matchHookInDir,
  scrubHooksJson,
} from "../../src/utils/uninstall-scrubbers.js";

describe("uninstall-scrubbers hook path matchers", () => {
  it("extracts direct and python-invoked script paths while rejecting non-invocations", () => {
    expect(
      extractInvokedScriptPath("python .claude/hooks/inject-spec-context.py"),
    ).toBe(".claude/hooks/inject-spec-context.py");
    expect(
      extractInvokedScriptPath(
        "python3 -X utf8 .claude/hooks/inject-spec-context.py",
      ),
    ).toBe(".claude/hooks/inject-spec-context.py");
    expect(
      extractInvokedScriptPath(
        'py -3 ".\\.claude\\hooks\\inject-spec-context.py"',
      ),
    ).toBe("./.claude/hooks/inject-spec-context.py");
    expect(
      extractInvokedScriptPath(
        'python3 "$CLAUDE_PROJECT_DIR/.claude/hooks/inject-spec-context.py"',
      ),
    ).toBe("$CLAUDE_PROJECT_DIR/.claude/hooks/inject-spec-context.py");
    expect(
      extractInvokedScriptPath(".claude/hooks/inject-spec-context.py"),
    ).toBe(".claude/hooks/inject-spec-context.py");

    expect(
      extractInvokedScriptPath("echo .claude/hooks/inject-spec-context.py"),
    ).toBeNull();
    expect(
      extractInvokedScriptPath(
        "python3 lint.py .claude/hooks/inject-spec-context.py",
      ),
    ).toBe("lint.py");
    expect(
      extractInvokedScriptPath(
        'python3 -c "print(\'.claude/hooks/inject-spec-context.py\')"',
      ),
    ).toBeNull();
    expect(
      extractInvokedScriptPath(
        "python3 .claude/hooks/inject-spec-context.py --extra",
      ),
    ).toBe(".claude/hooks/inject-spec-context.py");
    expect(extractInvokedScriptPath("   ")).toBeNull();
  });

  it("matches script arguments while preserving compound commands and non-invoked mentions", () => {
    const paths = [".claude/hooks/inject-spec-context.py"];
    expect(
      commandMatchesDeletedPath(
        "python3 -X utf8 .claude/hooks/inject-spec-context.py --mode read",
        paths,
      ),
    ).toBe(true);
    expect(
      commandMatchesDeletedPath(
        "./.claude/hooks/inject-spec-context.py --mode read",
        paths,
      ),
    ).toBe(true);
    for (const command of [
      "echo .claude/hooks/inject-spec-context.py --mode read",
      "python3 lint.py .claude/hooks/inject-spec-context.py",
      "python3 .claude/hooks/inject-spec-context.py && echo keep",
      "python3 .claude/hooks/inject-spec-context.py; echo keep",
      "python3 .claude/hooks/inject-spec-context.py\necho keep",
      "python3 .claude/hooks/inject-spec-context.py --mode $(echo keep)",
    ]) {
      expect(commandMatchesDeletedPath(command, paths), command).toBe(false);
    }
  });

  it("matches only direct children of the target hook directory", () => {
    const matcher = matchHookInDir(".claude/hooks", (name) =>
      /^(?:inject-.*|statusline)\.py$/.test(name),
    );

    expect(matcher(".claude/hooks/inject-spec-context.py")).toBe(true);
    expect(matcher("./.claude/hooks/inject-spec-context.py")).toBe(true);
    expect(matcher("/repo/.claude/hooks/inject-spec-context.py")).toBe(true);
    expect(
      matcher("$CLAUDE_PROJECT_DIR/.claude/hooks/inject-spec-context.py"),
    ).toBe(true);
    expect(matcher(".claude/hooks/statusline.py")).toBe(true);

    expect(matcher(".claude/hooks/sub/inject-spec-context.py")).toBe(false);
    expect(matcher("scripts/inject-spec-context.py")).toBe(false);
    expect(matcher("foo.claude/hooks/inject-spec-context.py")).toBe(false);
    expect(matcher(".claude/hooks/session-start.py")).toBe(false);
    expect(matcher(".claude/hooks/custom-check.py")).toBe(false);

    expect(
      commandMatchesDeletedPath(
        'python3 "C:\\repo\\.claude\\hooks\\inject-spec-context.py"',
        [matcher],
      ),
    ).toBe(true);
    expect(
      commandMatchesDeletedPath("echo .claude/hooks/inject-spec-context.py", [
        matcher,
      ]),
    ).toBe(false);
  });

  it("keeps hasMatchingHooksJson and scrubHooksJson aligned for nested, flat, and statusLine entries", () => {
    const claudeLegacy = matchHookInDir(".claude/hooks", (name) =>
      /^(?:inject-.*|statusline)\.py$/.test(name),
    );
    const nested = JSON.stringify({
      env: { NOTE: "inject-test" },
      hooks: {
        SessionStart: [
          {
            matcher: "clear",
            hooks: [
              {
                type: "command",
                command: "python .claude/hooks/inject-spec-context.py",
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
                command: "python .claude/hooks/inject-spec-context.py",
              },
              {
                type: "command",
                command: "echo .claude/hooks/inject-spec-context.py",
              },
            ],
          },
        ],
      },
      statusLine: {
        type: "command",
        command: "python3 .claude/hooks/statusline.py",
      },
    });

    expect(hasMatchingHooksJson(nested, [claudeLegacy], "nested")).toBe(true);
    const scrubbed = scrubHooksJson(nested, [claudeLegacy], "nested");
    expect(scrubbed.fullyEmpty).toBe(false);
    expect(hasMatchingHooksJson(scrubbed.content, [claudeLegacy], "nested")).toBe(
      false,
    );
    expect(JSON.parse(scrubbed.content)).toEqual({
      env: { NOTE: "inject-test" },
      hooks: {
        PostToolUse: [
          {
            matcher: "Read|Edit|Write|MultiEdit",
            hooks: [
              {
                type: "command",
                command: "echo .claude/hooks/inject-spec-context.py",
              },
            ],
          },
        ],
      },
    });

    const customStatusLine = JSON.stringify({
      statusLine: {
        type: "command",
        command: "python3 .claude/hooks/my-statusline.py",
      },
    });
    expect(
      hasMatchingHooksJson(customStatusLine, [claudeLegacy], "nested"),
    ).toBe(false);
    const echoStatusLine = JSON.stringify({
      statusLine: {
        type: "command",
        command: "echo .claude/hooks/statusline.py",
      },
    });
    expect(hasMatchingHooksJson(echoStatusLine, [claudeLegacy], "nested")).toBe(
      false,
    );

    const flat = JSON.stringify({
      hooks: {
        beforeSubmitPrompt: [
          { command: "python3 .cursor/hooks/inject-workflow-state.py" },
          { command: "echo keep" },
        ],
      },
    });
    expect(
      hasMatchingHooksJson(
        flat,
        [".cursor/hooks/inject-workflow-state.py"],
        "flat",
      ),
    ).toBe(true);
    expect(hasMatchingHooksJson("{not-json", [claudeLegacy], "nested")).toBe(
      false,
    );
    expect(
      scrubHooksJson("{not-json", [claudeLegacy], "nested").content,
    ).toBe("{not-json");
  });
});
