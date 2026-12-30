import * as path from "node:path";
import { anchorLine, documentSections, headingId } from "./document-evidence.js";
import { JOURNAL, indexProse, readRegularFile, resolveProjectRoot, scanDocuments } from "./docs.js";
import { linkText } from "./markdown.js";
import { analyzeQuery, excerptAround, normalize, termIndexOf, windowAt } from "./lexical.js";
import { escapesProject, followLineage, parseLineageMarks, type ChainEnd } from "./lineage.js";
import {
  evidencePage,
  fingerprint,
  projectEntry,
  type EvidencePage,
  type PageItem,
  type PageOptions,
} from "./navigation.js";
import { CATALOG, citations, reviewSources, reviewText, type Citation } from "./review-sources.js";
import type { DocumentScanOptions, LineageFault, MemWarning } from "./types.js";

export interface RelatedOptions extends PageOptions, DocumentScanOptions {
  /** Project-relative path. A removed file can still have incoming references. */
  path?: string;
  /** Additional project terms, or a topic search without a known owner. */
  query?: string;
}

export interface RelatedHit {
  kind: Citation["kind"] | "terms" | "same-passage";
  path: string;
  line: number;
  target?: string;
  fragment?: string;
  targetLine?: number;
  /** The direct citation remains in target, even if a later hop fails. */
  supersededBy?: string;
  lineageFault?: LineageFault;
  /** Inspect the original at path:line for fields that could not fit. */
  detailsOmitted?: boolean;
  /** Review an unresolved heading manually. It may use a custom renderer. */
  issue?: "missing" | "unchecked" | "check-heading" | "cycle";
  excerpt?: string;
  excerptTruncated?: boolean;
}

interface Focus {
  path: string;
  status: "checked" | "missing" | "unchecked";
  lines?: number;
  largestSection?: { line: number; endLine: number; characters: number };
}

export interface RelatedResult extends EvidencePage<RelatedHit> {
  focus?: Focus;
  scope: { documents: number; plans: number; catalog: boolean };
  totalHits: number;
}

const RESEARCH = ".trellis/research/";
const PREVIEW = 180;

function projectPath(file: string): string | undefined {
  if (!file || /[:\0\r\n]/.test(file) || escapesProject(file)) return;
  const rel = path.posix.normalize(file.replaceAll("\\", "/"));
  if (rel === "." || rel === ".." || rel.startsWith("../") || rel.startsWith("/")) return;
  return rel;
}

function describeFocus(file: string, text: string): Focus {
  const lines = text.split("\n").length - Number(text.endsWith("\n"));
  const info: Focus = { path: file, status: "checked", lines };
  if (file.startsWith(RESEARCH)) {
    const sections = documentSections(text);
    for (const [i, section] of sections.entries()) {
      const characters = section.end - section.start;
      if (characters > (info.largestSection?.characters ?? 0))
        info.largestSection = {
          line: section.line,
          endLine: (sections[i + 1]?.line ?? lines + 1) - 1,
          characters,
        };
    }
  }
  return info;
}

/** Compare whole paragraphs, preserving numbers, case, negation and punctuation.
 * Headings, link lists and fenced examples alone do not establish shared prose. */
function* passages(body: string): Generator<[string, number]> {
  let first = 1;
  const lines = body.split("\n");
  for (let i = 0; i <= lines.length; i++) {
    if (i < lines.length && lines[i].trim() && !/^ {0,3}(?:#{1,6}\s|\|)/.test(lines[i])) continue;
    if (i >= first) {
      const text = lines
        .slice(first - 1, i)
        .join("\n")
        .trim();
      if (/[\p{L}\p{N}]/u.test(indexProse(text))) yield [text, first];
    }
    first = i + 2;
  }
}

function sharedPassage(
  file: string,
  body: string,
  focus: string,
  source: Map<string, number>,
): RelatedHit | undefined {
  let longest = "";
  let line = 0;
  for (const [paragraph, at] of passages(body)) {
    const original = source.get(paragraph);
    if (
      original !== undefined &&
      (file !== focus || original !== at) &&
      paragraph.length > longest.length
    ) {
      longest = paragraph;
      line = at;
    }
  }
  if (!longest) return;
  const preview = windowAt(longest, 0, 0, PREVIEW);
  return {
    kind: "same-passage",
    path: file,
    line,
    target: focus,
    targetLine: source.get(longest),
    excerpt: preview.excerpt,
    excerptTruncated: preview.truncated,
  };
}

// Unlinked evidence is deliberately narrower than recall. In particular,
// "mem read" should not join "memory" and an unrelated README.
function reviewTermIndex(text: string, term: string, from = 0): number {
  for (let at = termIndexOf(text, term, from); at >= 0; at = termIndexOf(text, term, at + 1)) {
    if (/^[a-z0-9_]/.test(term) && /[a-z0-9_]/.test(text.charAt(at - 1))) continue;
    if (/[a-z0-9_]$/.test(term) && /[a-z0-9_]/.test(text.charAt(at + term.length))) continue;
    return at;
  }
  return -1;
}

// A paragraph may wrap across lines. A new list item or table row starts
// independent evidence, even when the author omitted blank lines.
function* blocks(text: string, first: number): Generator<[string, number]> {
  const lines = text.split("\n");
  let start = 0;
  for (let i = 0; i <= lines.length; i++) {
    const blank = !lines[i]?.trim();
    const row = lines[i]?.includes("|") && (lines[i - 1]?.includes("|") || lines[i + 1]?.includes("|"));
    if (!blank && !row && !/^\s*(?:\||(?:[-*+]|\d+[.)])\s)/.test(lines[i])) continue;
    if (i > start) yield [lines.slice(start, i).join("\n"), first + start];
    start = blank ? i + 1 : i;
  }
}

function* termMatches(
  file: string,
  body: string,
  terms: string[],
  cited: Set<number>,
): Generator<RelatedHit> {
  const prose = linkText(body, "label");
  const normalized = normalize(prose);
  if (!terms.every((term) => reviewTermIndex(normalized, term) >= 0)) return;
  for (const section of documentSections(prose)) {
    const titles: string[] = [];
    for (let parent = section.parent; parent; parent = parent.parent) {
      if (parent.title) titles.push(parent.title);
    }
    const context = normalize([section.title, ...titles].join(" "));
    const needed = terms.filter(term => reviewTermIndex(context, term) < 0);
    if (section.title && !needed.length && !cited.has(section.line) &&
        terms.some(term => reviewTermIndex(normalize(section.title ?? ""), term) >= 0)) {
      const preview = excerptAround(section.title, terms, PREVIEW, reviewTermIndex);
      yield { kind: "terms", path: file, line: section.line, excerpt: preview.excerpt,
        excerptTruncated: preview.truncated };
    }
    const text = prose.slice(section.bodyStart, section.end);
    for (const [block, first] of blocks(text, section.line + Number(!!section.title))) {
      const query = needed.length ? needed : terms;
      const hay = normalize(block);
      if (!query.every(term => reviewTermIndex(hay, term) >= 0)) continue;
      const preview = excerptAround(block, query, PREVIEW, reviewTermIndex);
      const line = first + block.slice(0, preview.anchorStart).split("\n").length - 1;
      if (cited.has(line)) continue;
      yield { kind: "terms", path: file, line, excerpt: preview.excerpt, excerptTruncated: preview.truncated };
    }
  }
}

/** Give each source a place before repeating the same document's evidence.
 * An additional reference still has its own line on a subsequent page. */
function orderEvidence(rows: RelatedHit[], focus?: string): RelatedHit[] {
  function priority(row: RelatedHit): number {
    if (row.lineageFault || (row.issue && row.issue !== "unchecked")) return 0;
    if (row.kind === "terms") return 5;
    if (row.kind === "same-passage") return 3;
    if (row.path.startsWith(".trellis/workspace/")) return 4;
    return row.path === focus ? 2 : 1;
  }
  const volumes = new Intl.Collator("en", { numeric: true });
  rows.sort((a, b) => {
    const score = priority(a) - priority(b);
    if (score) return score;
    if (JOURNAL.test(a.path) && JOURNAL.test(b.path))
      return volumes.compare(b.path, a.path) || b.line - a.line;
    return a.path.localeCompare(b.path) || a.line - b.line;
  });
  const seen = new Set<string>();
  const first: RelatedHit[] = [];
  const rest: RelatedHit[] = [];
  for (const row of rows) {
    (seen.has(row.path) ? rest : first).push(row);
    seen.add(row.path);
  }
  return first.concat(rest);
}

function anchors(text: string): Map<string, number | undefined> {
  const lines = new Map<string, number | undefined>();
  for (const section of documentSections(text)) {
    if (!section.title) continue;
    const id = headingId(section.title);
    lines.set(id, lines.has(id) ? undefined : section.line);
  }
  for (const match of text.matchAll(/<a\s+(?:id|name)=["']([^"']+)["']/gi)) {
    const line = anchorLine(text, { start: 0, line: 1 }, { start: match.index, end: match.index });
    lines.set(match[1].toLowerCase(), line);
  }
  return lines;
}

/** A scoped, read-only evidence list. It does not pick a winning rule or
 * infer that a plan is active, that a proposal shipped, or that two sources agree. */
export function relatedDocuments(options: RelatedOptions): RelatedResult {
  const cwd = options.cwd ?? process.cwd();
  const { root } = resolveProjectRoot(cwd);
  const warnings: MemWarning[] = [];
  const scope = { documents: 0, plans: 0, catalog: false };
  const focus = options.path === undefined ? undefined : projectPath(options.path);
  const terms = analyzeQuery(options.query ?? "").tokens;
  let info: Focus | undefined;
  function invalid(code: string, message: string): RelatedResult {
    warnings.push({ code, message });
    return { focus: info, scope, hits: [], totalHits: 0, incomplete: true, truncated: false, warnings };
  }
  if (!focus && (options.path !== undefined || !terms.length))
    return invalid("invalid-review-source", "Provide a project-relative path or project terms.");

  const checked = new Map<string, "document" | "navigation">();
  const links: Citation[] = [];
  const matches: RelatedHit[] = [];
  const declarations = new Map<string, ReturnType<typeof parseLineageMarks>>();
  const paragraphs = new Map<string, number>();
  const versions = new Map<string, string>();

  function visit(file: string, text: string, kind: "document" | "navigation"): void {
    checked.set(file, kind);
    const body = reviewText(text, JOURNAL.test(file) ? line => {
      warnings.push({ code: "journal-invalid-session", message: "Check the session boundary at " + file + ":" + line });
    } : undefined);
    const start = links.length;
    if (file === focus) {
      info = describeFocus(file, text);
      for (const [paragraph, line] of passages(body)) {
        if (!paragraphs.has(paragraph)) paragraphs.set(paragraph, line);
      }
    }
    if (focus) {
      const mark = kind === "document" && parseLineageMarks(text);
      if (mark && mark.supersededByRaw && mark.supersededByLine) {
        const target = projectPath(mark.supersededByRaw);
        if (file === focus || focus === target) {
          if (target) declarations.set(file, mark);
          links.push({
            kind: "superseded_by",
            path: file,
            line: mark.supersededByLine,
            target: target ?? mark.supersededByRaw,
          });
        }
      }
      if (file === focus || file === CATALOG || body.includes("](") || body.includes(focus)) {
        for (const link of citations(root, file, body, focus)) {
          if (file === focus || link.target === focus) links.push(link);
        }
      }
    }
    const shared =
      focus && paragraphs.size && (file.startsWith(RESEARCH) || focus.startsWith(RESEARCH))
        ? sharedPassage(file, body, focus, paragraphs)
        : undefined;
    const before = matches.length;
    if (shared) matches.push(shared);
    if (file !== focus && terms.length) {
      const cited = new Set(links.slice(start).map((link) => link.line));
      if (shared) cited.add(shared.line);
      for (const match of termMatches(file, body, terms, cited)) matches.push(match);
    }
    if (file === focus || links.length !== start || matches.length !== before)
      versions.set(file, fingerprint(text));
  }

  function navigation(): void {
    reviewSources(
      root,
      warnings,
      (file, text) => {
        if (file === CATALOG) scope.catalog = true;
        else scope.plans++;
        visit(file, text, "navigation");
      },
      (relative) => {
        if (!options.cancelled?.(relative)) return false;
        warnings.push({
          code: "review-incomplete",
          message: "Review cancelled at " + relative + ". Repeat the check.",
        });
        return true;
      },
    );
  }
  // Shared prose is compared against the focus as each source arrives.
  const planFirst = focus?.startsWith(".trellis/work/");
  if (planFirst) navigation();
  const scan = scanDocuments(
    cwd,
    options,
    (doc, text) => {
      scope.documents++;
      visit(doc.relPath, text, "document");
    },
    focus,
  );
  for (const warning of scan.warnings) warnings.push(warning);
  if (!planFirst && !warnings.some(w => w.code === "doc-search-incomplete")) navigation();

  const documents = new Map(scan.docs.map(doc => [doc.relPath, doc]));
  const endings = new Map<string, ChainEnd>();
  const unavailable = (target: string): "missing" | "unchecked" =>
    projectEntry(root, target) === "missing" ? "missing" : "unchecked";
  if (focus && !info) info = { path: focus, status: unavailable(focus) };
  // A resolved file outside the scan (for example an ignored second hop)
  // is unverified. Its absence from this review does not prove it is gone.
  const unverified = new Set<string>();
  const sources = {
    root, unverified,
    find(file: string) {
      const doc = documents.get(file);
      if (!doc) unverified.add(file);
      return doc;
    },
  };
  const headings = new Map<string, ReturnType<typeof anchors>>();
  function verify(link: Citation): RelatedHit {
    if (link.kind === "superseded_by") {
      const declaration = declarations.get(link.path);
      if (!declaration || checked.get(link.target) === "navigation") return { ...link, issue: "unchecked" };
      if (!checked.has(link.target)) return { ...link, issue: unavailable(link.target) };
      const lineage = followLineage(
        declaration, link.path, sources, warnings,
        (file, body) => versions.set(file, fingerprint(body)), endings,
      );
      if (lineage.fault) {
        const issue = lineage.fault === "cycle" ? "cycle" : lineage.fault === "bounded" ? "unchecked" : undefined;
        return { ...link, issue, lineageFault: lineage.fault };
      }
      return { ...link, supersededBy: lineage.supersededBy };
    }
    if (!checked.has(link.target)) return { ...link, issue: unavailable(link.target) };
    if (!link.fragment) return link;
    if (!headings.has(link.target)) {
      const target = link.target;
      const text =
        projectEntry(root, target) === "file"
          ? readRegularFile(path.join(root, target), target, warnings)
          : undefined;
      if (text === undefined) return { ...link, issue: "unchecked" };
      headings.set(target, anchors(reviewText(text)));
    }
    const line = headings.get(link.target)?.get(link.fragment.toLowerCase());
    return line ? { ...link, targetLine: line } : { ...link, issue: "check-heading" };
  }
  const rows = orderEvidence(links.map(verify).concat(matches), focus);
  let version: string | undefined;
  function token(index: number): string {
    version ??= fingerprint(JSON.stringify([root, focus, terms, rows, [...versions]]));
    return version + "." + index;
  }
  let start = 0;
  if (options.continuation !== undefined) {
    start = Number(options.continuation.split(".")[1]);
    if (
      !Number.isSafeInteger(start) ||
      start <= 0 ||
      start >= rows.length ||
      token(start) !== options.continuation
    )
      return invalid(
        "related-page-invalid",
        "Review changed or continuation is invalid. Repeat without --continue.",
      );
  }
  function* remaining(first = rows[start]): Generator<PageItem<RelatedHit>> {
    for (let i = start; i < rows.length; i++)
      yield { hit: i === start ? first : rows[i], position: () => token(i) };
  }
  const header = { focus: info, scope, totalHits: rows.length };
  const page = evidencePage(remaining(), options, header, warnings);
  if (!page.truncated || page.hits.length) return page;
  // A long fragment or preview should not hide later citations. Keep an
  // exact source location and bind the cursor to the full, unabridged row.
  const { path: file, line, kind, issue, lineageFault } = rows[start];
  return evidencePage(remaining({ path: file, line, kind, issue, lineageFault, detailsOmitted: true }),
    options, header, warnings);
}
