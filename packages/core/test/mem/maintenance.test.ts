import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listJournal, recallMem, relatedDocuments } from "../../src/mem/index.js";

let cwd: string;
function put(file: string, body: string): void {
  const abs = path.join(cwd, file);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, body);
}
beforeEach(() => {
  cwd = fs.mkdtempSync(path.join(os.tmpdir(), "project-notes-"));
  execFileSync("git", ["init", "-q"], { cwd });
});
afterEach(() => fs.rmSync(cwd, { recursive: true, force: true }));

const rule = ".trellis/spec/payment.md";
const plan = ".trellis/work/rollout/task_plan.md";
const note = ".trellis/research/retry.md";
const catalog = ".trellis/index.md";

describe("related project sources", () => {
  it("keeps documentation about build outputs discoverable without admitting generated trees", () => {
    put(".gitignore", ".trellis/\ndocs/build/local.md\n");
    const files = [".trellis/spec/build/release.md", "docs/build/publish.mdx", "doc/coverage/report.md"];
    const excluded = ["docs/build/local.md", "dist/report.md", "docs/node_modules/p/README.md"];
    for (const file of files.concat(excluded)) put(file, "JuniperExport");
    put("README.md", "[Generated](dist/report.md)");
    const hits = recallMem({ cwd, query: "JuniperExport" }).hits;
    expect(hits.map(h => h.path).sort()).toEqual(files.sort());
    for (const file of files) expect(relatedDocuments({ cwd, path: file }).focus?.status).toBe("checked");
    for (const file of excluded) expect(relatedDocuments({ cwd, path: file }).focus?.status).toBe("unchecked");
  });

  it("keeps separate passages under their own headings and pages through later corrections", () => {
    const file = ".trellis/workspace/lee/journal-1.md";
    put(file, "## Session 1: Cedar\n\nBlue was 8.\n\n## Session 2: Cedar\n\nBlue is 4.\n");
    put(rule, "## Cedar\n\n### Published\n\n- Blue is 4\n- Red is 2\n");
    put(note, [
      "## Other", "", "- Cedar red", "- Amber blue", "",
      "| Cedar | red |", "| Amber | blue |", "",
      "Name | Color", "--- | ---", "Cedar | red", "Amber | blue", "",
      "[X](https://example.org/cedar/blue)",
    ].join("\n"));
    const query = { cwd, query: "Cedar blue", limit: 2 };
    const first = relatedDocuments(query);
    expect(first.hits.map(h => h.path).sort()).toEqual([file, rule].sort());
    expect(first.hits.find(h => h.path === file)?.line).toBe(7);
    expect(first.next).toBeTruthy();
    expect(relatedDocuments({ ...query, continuation: first.next }).hits).toEqual([
      expect.objectContaining({ path: file, line: 3 }),
    ]);
  });

  it("checks the final successor separately from a direct reference, even across ownership boundaries", () => {
    const middle = "docs/interim.md";
    put(rule, "superseded_by: " + middle + "\n[rollout](../work/rollout/task_plan.md)");
    put(middle, "superseded_by: " + note);
    put(plan, "Rollout");
    const opts = { cwd, path: rule, limit: 1 };
    expect(relatedDocuments(opts).hits[0]).toMatchObject({ target: middle, lineageFault: "missing-target" });
    put(note, "Last confirmed rule.");
    const first = relatedDocuments(opts);
    expect(first.hits[0]).toMatchObject({ target: middle, supersededBy: note });
    expect(first.next).toBeTruthy();
    put(note, "Corrected rule.");
    expect(relatedDocuments({ ...opts, continuation: first.next }).warnings[0]?.code).toBe("related-page-invalid");
    put(note, "status: superseded");
    expect(relatedDocuments(opts).hits[0].lineageFault).toBe("missing-target");
    put(note, "superseded_by: docs/private.md");
    put("docs/private.md", "Private handbook");
    put(".gitignore", "docs/private.md\n");
    expect(relatedDocuments(opts).hits[0]).toMatchObject({ issue: "unchecked", target: middle });
    expect(relatedDocuments(opts).hits[0].supersededBy).toBeUndefined();
  });

  it("keeps a source location and the following rows when a fragment outgrows the page", () => {
    put(rule, "[long](../research/retry.md#" + "x".repeat(3200) + ")\n[short](../research/retry.md)");
    put(note, "# Policy");
    const opts = { cwd, path: rule, limit: 1, includeStatus: true };
    const page = relatedDocuments(opts);
    expect(page.hits[0]).toMatchObject({ path: rule, line: 1, detailsOmitted: true });
    expect(page.next).toBeTruthy();
    expect(relatedDocuments({ ...opts, continuation: page.next }).hits[0].line).toBe(2);
  });

  it("compares a named original plan with research even though ordinary recall excludes plans", () => {
    const text = "Retain the last signed copy during the approval window.";
    put(note, text);
    put(plan, "# Delivery\n\n" + text);
    expect(relatedDocuments({ cwd, path: plan }).hits).toEqual([
      expect.objectContaining({ path: note, kind: "same-passage", targetLine: 3 }),
    ]);
  });

  it("locates both ends of a disputed rule and the original plan without indexing tasks for recall", () => {
    put(".gitignore", ".trellis/\ndocs/local.md\n");
    put(rule, "# Payment\n## Signed orders\n4 attempts.\n[Plan](../work/rollout/task_plan.md)");
    put(note, "# Payment review\n7 attempts.\n[Contract](../spec/payment.md#signed-orders)");
    put(catalog, "- " + rule + " — retries\n- [Research](" + note + ")");
    put(plan, "# Rollout\n\nCheck [payment](../../spec/payment.md).");
    put(".trellis/work/rollout/progress.md", "[Not a plan](../../spec/payment.md)");
    put(".trellis/work/empty.md", "See `" + rule + "` for details.");
    put("docs/local.md", "[Excluded](../" + rule + ")");
    const r = relatedDocuments({ cwd, path: rule });
    expect(r.scope).toEqual({ documents: 2, plans: 2, catalog: true });
    expect(r.incomplete).toBe(false);
    expect(r.hits).toHaveLength(5);
    expect(r.hits).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: catalog, line: 1, kind: "catalog", target: rule }),
        expect.objectContaining({ path: plan, line: 3, target: rule }),
        expect.objectContaining({ path: rule, line: 4, target: plan }),
        expect.objectContaining({ path: note, line: 3, target: rule, targetLine: 2 }),
        expect.objectContaining({ path: ".trellis/work/empty.md", kind: "mention", target: rule }),
      ]),
    );
    const paths = recallMem({ cwd, query: "payment", limit: 20 }).hits.map((h) => h.path);
    expect(paths).toContain(note);
    expect(paths).not.toContain(plan);
    expect(paths).not.toContain(catalog);
    expect(relatedDocuments({ cwd, path: note }).hits).toContainEqual(
      expect.objectContaining({ path: catalog, kind: "catalog", target: note }),
    );
  });

  it("finds references to a removed file and distinguishes missing, excluded and uncertain headings", () => {
    put(".gitignore", "docs/private.md\n");
    put("docs/private.md", "Private source");
    put("docs/reference.md", "# Reference\n## Other\nText here.");
    put(
      rule,
      [
        "# Payment",
        "[Gone](<../../docs/old%20rule.md>)",
        "[Private](../../docs/private.md)",
        "[Earlier heading](../../docs/reference.md#late)",
        "[External](https://example.com/something.md)",
        "```md",
        "[Example](example.md)",
        "```",
        "`[Example](example.md)`",
        "[Other](../../docs/reference.md#other)",
      ].join("\n"),
    );
    put("docs/unrelated.md", "[Other issue](unrelated-missing.md)");
    const r = relatedDocuments({ cwd, path: rule });
    expect(r.hits).toHaveLength(4);
    for (const [line, target, issue] of [
      [2, "docs/old rule.md", "missing"],
      [3, "docs/private.md", "unchecked"],
      [4, "docs/reference.md", "check-heading"],
    ])
      expect(r.hits).toContainEqual(expect.objectContaining({ line, target, issue }));
    const gone = relatedDocuments({ cwd, path: "docs/old rule.md" });
    expect(gone.hits).toEqual([expect.objectContaining({ path: rule, line: 2, issue: "missing" })]);
    expect(gone.focus?.status).toBe("missing");
    expect(relatedDocuments({ cwd, path: "docs/private.md" }).focus?.status).toBe("unchecked");
    expect(relatedDocuments({ cwd, path: "../private.md" }).incomplete).toBe(true);
  });

  it("reports replacement cycles and the exact lines of a reused paragraph without merging exceptions", () => {
    const shared = "每次核对付款日期。仅对签名订单生效。";
    put(rule, "superseded_by: " + note + "\n# Rule\n" + shared);
    put(
      note,
      "---\nsuperseded_by: " +
        rule +
        "\n---\n# Findings\n\n" +
        shared +
        "\n\n## Exceptions\n" +
        "Observed only.\n".repeat(300),
    );
    put(".trellis/research/other.md", shared.replace("仅", "不"));
    const r = relatedDocuments({ cwd, path: note });
    expect(r.focus?.largestSection).toMatchObject({ line: 8, endLine: 308 });
    expect(r.hits).toContainEqual(
      expect.objectContaining({ kind: "same-passage", path: rule, line: 3, targetLine: 6 }),
    );
    expect(r.hits).toContainEqual(
      expect.objectContaining({ kind: "superseded_by", path: note, line: 2, issue: "cycle" }),
    );
    expect(r.hits.some((h) => h.path.endsWith("other.md"))).toBe(false);
  });

  it("keeps unlinked terms together without treating substrings or examples as dependencies", () => {
    put("docs/memory.md", "Memory belongs in the README.");
    put("docs/unrelated.md", "Use mem to search.\n\nRead instructions in the guide.");
    put("docs/example.md", "```bash\nmem read example\n```");
    put("docs/windows.md", "Use mem here.\r\n  \r\nRead this first.");
    put(note, "Earlier investigation.\n\nReview mem\nread when updating the source.");
    const r = relatedDocuments({ cwd, query: "mem read" });
    expect(r.hits).toEqual([expect.objectContaining({ path: note, kind: "terms", line: 3 })]);
    put(note, "```sample```\n\nMemory in README. " + "old ".repeat(80) + "\nUse mem read now.");
    const excerpt = relatedDocuments({ cwd, query: "mem read" }).hits[0];
    expect(excerpt.line).toBe(4);
    expect(excerpt.excerpt).toContain("mem read now");
  });

  it("keeps distinct evidence visible when a reference is repeated throughout a long file", () => {
    put(rule, "# Payment\n## Signed orders\n4 attempts.\n[Past rationale](../research/retry.md)");
    put(note, "[Rule](../spec/payment.md#signed-orders)\n".repeat(30));
    put(plan, "See [rule](../../spec/payment.md).");
    put(catalog, "- " + rule + " — contract");
    put(".trellis/workspace/probe/journal-1.md", "[Correction](../../spec/payment.md#signed-orders)");
    const r = relatedDocuments({ cwd, path: rule });
    expect(new Set(r.hits.map((h) => h.path))).toEqual(
      new Set([rule, note, plan, catalog, ".trellis/workspace/probe/journal-1.md"]),
    );
    expect(r.next).toBeTruthy();
    expect(r.totalHits).toBe(34);
  });

  it("finds a separate correction in a source that already links to the rule", () => {
    put(rule, "# Orders\n## Original\n");
    put(
      note,
      "See [Cedar blue](../spec/payment.md#original).\n\n## Correction\n\nOnly Cedar blue qualifies.",
    );
    put(plan, "Review [Cedar blue](../../spec/payment.md) before sign-off.");
    const r = relatedDocuments({ cwd, path: rule, query: "Cedar blue" });
    expect(r.hits.map((h) => [h.path, h.line, h.kind])).toEqual([
      [note, 1, "link"],
      [plan, 1, "link"],
      [note, 5, "terms"],
    ]);
  });

  it("reports invalid plan text and cancelled checks without claiming full coverage", () => {
    put(rule, "# Cedar contract");
    put(plan, "Cedar plan");
    fs.appendFileSync(path.join(cwd, plan), Buffer.from([0xff]));
    const r = relatedDocuments({ cwd, query: "Cedar" });
    expect(r.incomplete).toBe(true);
    expect(r.hits.map((h) => h.path)).toEqual([rule]);
    expect(r.warnings[0].message).toContain(plan);
    const stopped = relatedDocuments({ cwd, query: "Cedar", cancelled: (file) => file === catalog });
    expect(stopped.incomplete).toBe(true);
    expect(stopped.warnings[0].code).toBe("review-incomplete");
    expect(stopped.hits.map((h) => h.path)).toEqual([rule]);
  });

  it("reviews an explicitly named package doc without admitting its neighbors to recall", () => {
    const file = "packages/cedar/README.md";
    put(".gitignore", "packages/cedar/local.md\n");
    put(file, "# Cedar\n\nCheckout memo.\n\n[Rule](../../" + rule + ") [Details](details.md)");
    put("packages/cedar/details.md", "Checkout memo.");
    put("packages/cedar/local.md", "Checkout memo.");
    put("packages/other/.git", "gitdir: /elsewhere");
    put("packages/other/README.md", "Checkout memo.");
    put(catalog, "- " + file + " — payment integration");
    put(rule, "# Orders");
    put(note, "Checkout memo.");
    const r = relatedDocuments({ cwd, path: file });
    expect(r.focus?.status).toBe("checked");
    expect(r.scope.documents).toBe(3);
    expect(r.hits).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: note, kind: "same-passage", targetLine: 3 }),
        expect.objectContaining({ path: file, target: rule }),
        expect.objectContaining({ path: file, target: "packages/cedar/details.md", issue: "unchecked" }),
      ]),
    );
    expect(recallMem({ cwd, query: "Checkout memo" }).hits.map((h) => h.path)).toEqual([note]);
    for (const target of ["packages/cedar/local.md", "packages/other/README.md"]) {
      const excluded = relatedDocuments({ cwd, path: target });
      expect(excluded.focus?.status).toBe("unchecked");
      expect(excluded.hits).toHaveLength(0);
    }
  });

  it("skips shared metadata and checks local anchors, missing plans and invalid replacements", () => {
    const meta = "---\nstatus: current\n---\n";
    put(note, meta + "# Review\n[Removed](#retention)\n[Valid](#review)");
    put(rule, meta + "# Payment\nA different rule.");
    put(".trellis/work/partial/progress.md", "Payment");
    put(".trellis/research/stale.md", "superseded_by: docs/../" + rule);
    put(plan, "Original plan");
    put(".trellis/spec/bad.md", "superseded_by: " + plan);
    const r = relatedDocuments({ cwd, path: note });
    expect(r.warnings).toContainEqual(expect.objectContaining({ code: "review-source-unreadable" }));
    expect(r.hits).toEqual([
      expect.objectContaining({ line: 5, issue: "check-heading" }),
      expect.objectContaining({ line: 6, targetLine: 4 }),
    ]);
    expect(relatedDocuments({ cwd, path: rule }).hits).toEqual([]);
    for (const file of [".trellis/research/stale.md", ".trellis/spec/bad.md"]) {
      expect(relatedDocuments({ cwd, path: file }).hits).toEqual([
        expect.objectContaining({ issue: "unchecked", kind: "superseded_by" }),
      ]);
    }
  });

  it("pages through topic matches including late plans, and rejects stale or mismatched positions", () => {
    put("docs/top.md", "K-1029 refund\n");
    put(note, "# Old source\nK-102 退款保留 7 天。");
    for (let i = 0; i < 111; i++) put(".trellis/work/p" + i + ".md", "K-102 退款项目 " + i);
    const opts = { cwd, query: "K-102 退款", limit: 9 };
    const first = relatedDocuments(opts);
    expect(first.hits).toHaveLength(9);
    const found = new Set(first.hits.map((h) => h.path));
    let next = first.next;
    while (next) {
      const page = relatedDocuments({ ...opts, continuation: next });
      for (const h of page.hits) {
        expect(found.has(h.path)).toBe(false);
        found.add(h.path);
      }
      next = page.next;
    }
    expect(found.size).toBe(112);
    expect(found.has(note)).toBe(true);
    put(note, "K-102 退款改为 2 天。");
    const stale = relatedDocuments({ ...opts, continuation: first.next });
    expect(stale.incomplete).toBe(true);
    expect(stale.hits).toEqual([]);
    expect(stale.warnings[0].code).toBe("related-page-invalid");
  });

  it("fits status and continuation without losing the row that overflowed the page", () => {
    const files = Array.from({ length: 13 }, (_, n) => "docs/order-" + n + ".md");
    for (const file of files) put(file, "K-445 payments " + "details ".repeat(22));
    const found: string[] = [];
    let continuation: string | undefined;
    do {
      const page = relatedDocuments({
        cwd,
        query: "K-445",
        maxChars: 680,
        includeStatus: true,
        continuation,
      });
      expect(JSON.stringify(page).length).toBeLessThanOrEqual(680);
      found.push(...page.hits.map((h) => h.path));
      continuation = page.next;
    } while (continuation && found.length <= files.length);
    expect(found.sort()).toEqual(files.sort());
  });
});

const folder = ".trellis/workspace/reviewer/";
function session(number: number, title = "Review"): string {
  return (
    "## Session " +
    number +
    ": " +
    title +
    "\n\n**Date**: 2026-11-02\n\n### Summary\n\nOriginal " +
    number +
    "\n\n"
  );
}

describe("journal navigation", () => {
  it("walks original volumes in numeric order, preserving a stable position when new events arrive", () => {
    put(folder + "index.md", "## Session 101: Stale index\n");
    put(folder + "journal-2.md", session(1) + session(2));
    put(folder + "journal-10.md", session(3) + session(4) + "```md\n## Session 88: Example\n```\n");
    const first = listJournal({ cwd, limit: 2 });
    expect(first.hits.map((h) => h.session)).toEqual([4, 3]);
    expect(first.hits[1]).toMatchObject({
      path: folder + "journal-10.md",
      line: 1,
      endLine: 8,
      date: "2026-11-02",
    });
    expect(first.next).toBeTruthy();
    fs.appendFileSync(path.join(cwd, folder, "journal-10.md"), session(5));
    put(folder + "journal-11.md", session(6));
    fs.unlinkSync(path.join(cwd, folder, "index.md"));
    const more = listJournal({ cwd, continuation: first.next });
    expect(more.hits.map((h) => h.session)).toEqual([2, 1]);
    expect(more.next).toBeUndefined();
    expect(more.scope.volumesRead).toBe(1);
    expect(listJournal({ cwd, session: 1 }).hits[0].path).toBe(folder + "journal-2.md");
    expect(listJournal({ cwd, volume: 10 }).hits.map((h) => h.session)).toEqual([5, 4, 3]);
    put(folder + "journal-2.md", session(1) + session(2, "Changed"));
    const invalid = listJournal({ cwd, continuation: first.next });
    expect(invalid.hits).toHaveLength(0);
    expect(invalid.warnings[0].code).toBe("journal-page-invalid");
  });

  it("uses only event metadata and reports unreadable history without hiding valid volumes", () => {
    put(folder + "journal-3.md", "## Session 3: No date\n\n### Example\n\n**Date**: 2026-12-24\n");
    put(folder + "journal-2.md", "# History\n## Session invalid: Repair");
    put(folder + "journal-01.md", session(1));
    const r = listJournal({ cwd });
    expect(r.incomplete).toBe(true);
    expect(r.hits.map((h) => h.session)).toEqual([3]);
    expect(r.hits[0].date).toBeUndefined();
    expect(r.warnings).toHaveLength(2);
  });

  it("bounds the page, skips untouched volumes and refuses to mix developers", () => {
    for (let n = 1; n <= 34; n++)
      put(folder + "journal-" + n + ".md", session(n * 2 - 1) + session(n * 2, "🧭".repeat(2000)));
    const recent = listJournal({ cwd, maxChars: 560 });
    expect(recent.hits[0]).toMatchObject({ session: 68, titleTruncated: true });
    expect(recent.scope.volumesRead).toBeLessThan(3);
    expect(recent.next).toBeTruthy();
    const limited = listJournal({ cwd, includeStatus: true, maxChars: 560 });
    expect(JSON.stringify(limited).length).toBeLessThanOrEqual(560);
    expect(limited.hits[0].session).toBe(68);
    expect(listJournal({ cwd, continuation: limited.next }).hits[0].session).toBe(67);
    put(".trellis/workspace/other/journal-1.md", session(99));
    expect(listJournal({ cwd }).warnings[0].code).toBe("journal-developer-required");
    expect(listJournal({ cwd, developer: "other", continuation: recent.next }).hits).toEqual([]);
    expect(listJournal({ cwd, developer: "reviewer", continuation: recent.next }).hits[0].session).toBe(
      68 - recent.hits.length,
    );
    expect(listJournal({ cwd, developer: "../work" }).incomplete).toBe(true);
  });

  it.skipIf(process.platform === "win32")(
    "reports unsupported paths without reading redirected plans or journals",
    () => {
      put("outside/source.md", session(42, "private") + "KITE-8");
      put(folder + "journal-1.md", session(1));
      put(rule, "# KITE-8\n");
      put(plan, "# Plan");
      const target = path.join(cwd, "outside/source.md");
      for (const file of [".trellis/index.md", ".trellis/work/copied.md"])
        fs.symlinkSync(target, path.join(cwd, file));
      put(".trellis/work/nested/.git", "gitdir: ../elsewhere");
      put(".trellis/work/nested/task_plan.md", "KITE-8");
      const r = relatedDocuments({ cwd, query: "KITE-8" });
      expect(r.hits.map((h) => h.path)).toEqual([rule]);
      expect(r.incomplete).toBe(true);
      // A link to another document within the project can be a recall
      // source, but the journal reader must only report the original volumes.
      fs.symlinkSync(target, path.join(cwd, folder, "journal-2.md"));
      const j = listJournal({ cwd });
      expect(j.incomplete).toBe(true);
      expect(j.hits.map((h) => h.session)).toEqual([1]);
    },
  );
});
