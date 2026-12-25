import { describe, expect, it } from "vitest";
import {
  mergeJsonValues,
  mergeManagedBlock,
} from "../../src/utils/managed-merge.js";

describe("managed merge helpers", () => {
  const start = "<!-- TRELLIS:START -->";
  const end = "<!-- TRELLIS:END -->";
  const block = `${start}\nmini\n${end}`;

  it.each([
    ["missing end", start],
    ["missing start", end],
    ["reversed", `${end}\n${start}`],
    ["nested start", `${start}\nKeep this.\n${block}`],
    ["extra start", `${block}\n${start}`],
    ["extra end", `${block}\n${end}`],
    ["leading end", `${end}\n${block}`],
    ["two blocks", `${block}\nKeep this.\n${block}`],
  ])("rejects %s in the file or template", (_, malformed) => {
    expect(() => mergeManagedBlock(malformed, block, start, end)).toThrow(
      /marker/i,
    );
    expect(() => mergeManagedBlock(block, malformed, start, end)).toThrow(
      /marker/i,
    );
  });

  it("replaces only the managed block, including on repeated refresh", () => {
    const before = "# My rules  \r\n\r\n";
    const after = "\r\n\r\n    Keep this.\r\n";
    const existing = before + start + "\nold\n" + end + after;
    const merged = mergeManagedBlock(existing, block, start, end);
    expect(merged).toBe(before + block + after);
    expect(mergeManagedBlock(merged, block, start, end)).toBe(merged);
  });

  it.each([
    ["", ""],
    ["# My rules  ", "\n\n"],
    ["# My rules\n", "\n"],
    ["# My rules\r\n\r\n", ""],
  ])(
    "appends a single block without changing existing instructions (%#)",
    (existing, gap) => {
      const merged = mergeManagedBlock(existing, block, start, end);
      expect(merged).toBe(existing + gap + block + "\n");
      expect(mergeManagedBlock(merged, block, start, end)).toBe(merged);
    },
  );

  it("preserves user JSON values and adds missing arrays", () => {
    expect(
      mergeJsonValues(
        { permissions: { allow: ["Read"] }, hooks: [] },
        { permissions: { deny: ["Bash"] }, hooks: [{ event: "SessionStart" }] },
      ),
    ).toEqual({
      permissions: { allow: ["Read"], deny: ["Bash"] },
      hooks: [{ event: "SessionStart" }],
    });
  });
});
