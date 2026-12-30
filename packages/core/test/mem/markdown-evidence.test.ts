import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listJournal, readMemRefs, recallMem, relatedDocuments } from "../../src/mem/index.js";

let cwd: string;
const volume = ".trellis/workspace/lea/journal-1.md";
const rule = "docs/policy.md";
function put(file: string, body: string): void {
  const full = path.join(cwd, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, body);
}
beforeEach(() => {
  cwd = fs.mkdtempSync(path.join(os.tmpdir(), "markdown-evidence-"));
});
afterEach(() => fs.rmSync(cwd, { recursive: true, force: true }));

describe("Markdown evidence", () => {
  it("matches sections and excerpts on labels, keeping destinations available for explicit path lookups", () => {
    const source = (label: string) =>
      "# Cedar\n## Pricing\n[" + label + "](https://example.com/dispatch)\n" +
      "## Delivery\n### Limits\nCedar dispatch allows seven attempts.";
    put(rule, source("prices"));
    const price = "Taxes changed. [Reference](../../../docs/policy.md#pricing)";
    const change = "Only four attempts. [Reference](../../../docs/policy.md#delivery)";
    put(volume, price);
    put(volume.replace("1.md", "2.md"), "Other " + price);
    const correction = volume.replace("1.md", "3.md");
    put(correction, change);
    const query = "Cedar dispatch";
    expect(recallMem({ cwd, query }).hits.map(h => h.path)).toEqual([rule, correction]);
    expect(recallMem({ cwd, query: "https://example.com/dispatch" }).hits[0].path).toBe(rule);
    put(rule, source("dispatch prices"));
    expect(recallMem({ cwd, query }).totalHits).toBe(4);
    put(rule, "[Docs](https://example.com/dispatch)\n" + "More.\n".repeat(200) + "Real dispatch here.");
    const match = recallMem({ cwd, query: "dispatch" }).hits[0];
    expect(match).toMatchObject({ line: 202, excerpt: expect.stringContaining("Real dispatch") });
  });

  it("reads recorder labels, escaped brackets and balanced destinations at their original lines", () => {
    const owner = "docs/[v2] policy.md";
    put(owner, "# Checkout\n## [Signed](setup.md) orders\nCedar return window is 7 days.");
    put("docs/next(v2).md", "Other rules");
    put(volume, [
      "## Session 1: Review", "Changed to 4 days.",
      "Topics: [docs/[v2] policy.md](../../../docs/%5Bv2%5D%20policy.md#signed-orders)",
      "[docs/\\[v2\\] policy.md](<../../../docs/[v2] policy.md#signed-orders>)",
      '[Details](../../../docs/next(v2).md "Read this")',
    ].join("\r\n"));
    const outgoing = relatedDocuments({ cwd, path: volume }).hits.sort((a, b) => a.line - b.line);
    expect(outgoing.map(h => [h.line, h.target, h.targetLine])).toEqual([
      [3, owner, 2], [4, owner, 2], [5, "docs/next(v2).md", undefined],
    ]);
    expect(relatedDocuments({ cwd, path: owner }).hits.filter(h => h.path === volume)).toHaveLength(2);
    const hit = recallMem({ cwd, query: "Cedar return window" }).hits[1];
    expect(hit).toMatchObject({ path: volume, relatedTo: owner, line: 3 });
    expect(readMemRefs({ cwd, refs: [hit.ref] }).reads[0].text).toContain("Changed to 4 days.");
  });

  it("does not let comments, code or images create citations", () => {
    put(rule, "Cedar dispatch");
    const link = "[other](../../../docs/policy.md)";
    put(volume, ["Other evidence", "<!--", link, "-->", "`" + link + "`", "~~~md", link, "~~~", "!" + link].join("\n"));
    expect(recallMem({ cwd, query: "Cedar dispatch" }).hits.map(h => h.path)).toEqual([rule]);
    expect(relatedDocuments({ cwd, path: rule }).hits).toEqual([]);
    // Examples remain searchable by their own contents.
    put(volume, "~~~markdown\n[example](MapleIdentifier.md)\n~~~");
    expect(recallMem({ cwd, query: "MapleIdentifier" }).hits[0].path).toBe(volume);
  });
});

function recorded(number: number): string {
  return [
    "## Session " + number + ": Notes",
    "<!-- trellis-session: v=3 fp=0123456789abcde" + number + " -->", "",
    "**Date**: 2026-12-01", "**Task**: Notes", "", "### Summary", "",
  ].join("\n");
}

describe("journal record boundaries", () => {
  it.each(["```log", "~~~", "<!--"])("recovers a recorded entry after a broken %s", marker => {
    put(rule, "Maple shipping terms.");
    const before = recorded(1) + marker + "\n## Session 93: Sample\n";
    const after = recorded(2) + "Amended. [Rule](../../../docs/policy.md)\n```json\n{}\n```\n";
    put(volume, before + after);
    const line = before.split("\n").length;
    const events = listJournal({ cwd }).hits;
    expect(events.map(h => h.session)).toEqual([2, 1]);
    expect(events[0]).toMatchObject({ line, date: "2026-12-01" });
    expect(events[1].endLine).toBe(line - 1);
    expect(relatedDocuments({ cwd, path: rule }).hits[0]).toMatchObject({ path: volume, line: line + 7 });
    expect(recallMem({ cwd, query: "Maple shipping" }).hits[1]).toMatchObject({
      path: volume, relatedTo: rule, line: line + 7,
    });
  });

  it("does not certify an empty session lookup inside a broken example", () => {
    put(volume, "## Session 1: Notes\n~~~md\n## Session 2: Ambiguous\n");
    const found = listJournal({ cwd, session: 2 });
    expect(found.hits).toEqual([]);
    expect(found.incomplete).toBe(true);
    expect(found.warnings[0].message).toContain(volume + ":3");
    const review = relatedDocuments({ cwd, path: rule });
    expect(review.incomplete).toBe(true);
    expect(review.warnings[0].message).toContain(volume + ":3");
  });

  it("preserves legacy and handwritten events without treating notes or copied examples as events", () => {
    const before = "## Session 1: Legacy\n## Session notes\n<!--\n## Session 44: Example\n-->\n" +
      "```md\n" + recorded(9) + "```\n";
    put(volume, before + "## Session 2: Handwritten\n");
    const listed = listJournal({ cwd });
    expect(listed.hits.map(h => h.session)).toEqual([2, 1]);
    expect(listed.hits[1].endLine).toBe(before.split("\n").length - 1);
    expect(listed.warnings.some(w => w.message.includes(volume))).toBe(true);
  });
});
