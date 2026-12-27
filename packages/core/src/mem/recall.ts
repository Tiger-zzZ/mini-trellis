import { sessionInProject } from "./filter.js";
/** Unified local recall: source-scoped discovery, lexical evidence, versioned refs. */
import { createHash } from "node:crypto";
import {
  locateDocRefs,
  scanDocuments,
  readDocText,
  resolveProjectRoot,
  type DocSources,
  type DocDiscovery,
  type DocRoute,
  type DiscoveredDoc,
} from "./docs.js";
import {
  anchorLine,
  documentAnchors,
  documentSections,
  documentWindow,
  EXCERPT_CHARS,
  nextJournalSummary,
  readRange,
  sectionAt,
  unreadRanges,
  type TextAnchor,
} from "./document-evidence.js";
import { JOURNAL, rankCandidates, score, type Candidate } from "./recall-ranking.js";
import { analyzeQuery, excerptAround, windowAt } from "./lexical.js";
import { frontMatterEnd, parseDocLineage, parseLineageMarks } from "./lineage.js";
import { MEM_PLATFORMS } from "./platforms.js";
import {
  listAll,
  prepareSqliteStores,
  resolveFilter,
  sessionFileUnreadable,
  WIDE_LIMIT,
} from "./sessions.js";
import { MEM_SOURCE_KINDS } from "./types.js";
import type {
  DialogueTurn,
  MemSessionInfo,
  MemSourceKind,
  MemWarning,
  ReadMemRefsOptions,
  LineageFault,
  RecallHit,
  RecallMemOptions,
  RecallRead,
  RecallReadResult,
  RecallResult,
} from "./types.js";

const DEFAULT_RECALL_CHARS = 3000;

interface EvidenceRef extends TextAnchor, DocRoute {
  kind: "doc" | "session";
  path?: string;
  platform?: MemSourceKind;
  id?: string;
  turn?: number;
  /** Optional in v1; older refs carry only the primary offsets. */
  secondary?: TextAnchor;
  hash: string;
}

function fingerprint(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 24);
}
function encodeRef(ref: EvidenceRef): string {
  return `${ref.kind}:v1:${Buffer.from(JSON.stringify(ref)).toString("base64url")}`;
}
function validAnchor(anchor: unknown): anchor is TextAnchor {
  if (typeof anchor !== "object" || anchor === null) return false;
  const { start, end } = anchor as TextAnchor;
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) &&
    start >= 0 && end >= start;
}

function decodeRef(ref: string): EvidenceRef | undefined {
  const match = /^(doc|session):v1:([A-Za-z0-9_-]+)$/.exec(ref);
  if (!match) return undefined;
  try {
    const x = JSON.parse(
      Buffer.from(match[2] ?? "", "base64url").toString("utf8"),
    ) as EvidenceRef;
    if (
      x?.kind !== match[1] ||
      !validAnchor(x) ||
      typeof x.hash !== "string" ||
      !/^[a-f0-9]{24}$/.test(x.hash)
    )
      return undefined;
    if (x.kind === "doc")
      return typeof x.path === "string" &&
        (x.alias === undefined || typeof x.alias === "string") &&
        (x.linkedFrom === undefined || typeof x.linkedFrom === "string") &&
        (x.secondary === undefined || validAnchor(x.secondary))
        ? x
        : undefined;
    return typeof x.id === "string" &&
      Number.isSafeInteger(x.turn) &&
      (x.turn ?? -1) >= 0 &&
      (MEM_SOURCE_KINDS as readonly string[]).includes(x.platform ?? "")
      ? x
      : undefined;
  } catch {
    return undefined;
  }
}
function positive(value: number | undefined, fallback: number): number {
  const n = value ?? fallback;
  if (!Number.isSafeInteger(n) || n < 0)
    throw new RangeError("memory limits must be non-negative integers");
  return n;
}

interface FollowedLineage {
  superseded: boolean;
  supersededBy?: string;
  fault?: LineageFault;
}

type ChainEnd = { current: string } | { fault: LineageFault };

/** Cache the end of a verified chain for this query only. For a cycle each
 * starting note still reports its own direct edge, never a current rule. */
function followLineage(
  text: string,
  rel: string,
  discovery: DocSources,
  warnings: MemWarning[],
  onCurrent: (path: string, body: string) => void,
  endings?: Map<string, ChainEnd>,
): FollowedLineage {
  const start = parseDocLineage(text, discovery.root, rel);
  if (start.fault || !start.supersededBy) return start;

  const direct = start.supersededBy;
  const seen = new Set<string>([rel]);
  let next = direct;
  let end: ChainEnd;
  for (;;) {
    if (seen.has(next)) {
      end = { fault: "cycle" };
      break;
    }
    const cached = endings?.get(next);
    if (cached) {
      end = cached;
      break;
    }
    const doc = discovery.find(next);
    if (!doc) {
      const bounded = discovery.unverified?.has(next) === true;
      const fault = bounded ? "bounded" : "missing-target";
      if (next === direct) {
        return { superseded: bounded || parseLineageMarks(text).statusSuperseded, fault };
      }
      end = { fault };
      break;
    }
    seen.add(next);
    const body = readDocText(discovery.root, doc.filePath, warnings);
    if (body === undefined) {
      end = { fault: "bounded" };
      break;
    }
    const mark = parseDocLineage(body, discovery.root, next);
    if (mark.fault || (mark.superseded && !mark.supersededBy)) {
      end = { fault: mark.fault ?? "missing-target" };
      break;
    }
    if (!mark.supersededBy) {
      onCurrent(next, body);
      end = { current: next };
      break;
    }
    next = mark.supersededBy;
  }
  if (endings) for (const path of seen) endings.set(path, end);
  if ("current" in end) return { superseded: true, supersededBy: end.current };
  return {
    superseded: true, fault: end.fault,
    ...(end.fault === "cycle" ? { supersededBy: direct } : {}),
  };
}

function docEvidence(doc: DiscoveredDoc, hash: string): Omit<EvidenceRef, "start" | "end"> {
  return {
    kind: "doc", path: doc.relPath, hash,
    ...(doc.alias ? { alias: doc.alias } : {}),
    ...(doc.linkedFrom ? { linkedFrom: doc.linkedFrom } : {}),
  };
}

/** Recheck a finalist against the exact version that supplied the ranking. */
function candidateText(
  candidate: Candidate,
  root: string,
  warnings: MemWarning[],
): string | undefined {
  const { source } = candidate;
  if (source.kind === "session") return source.text;
  const text = readDocText(root, source.doc.filePath, warnings);
  if (text === undefined) return;
  if (fingerprint(text) === candidate.version) return text;
  warnings.push({
    code: "doc-changed", message: `${source.doc.relPath} changed during recall; recall again`,
  });
  return undefined;
}

/** Fit escaped text to the remaining serialized space, keeping progress
 * even when every input character needs more than one JSON character. */
function smallerWindow(text: string, cap: number, excess: number): number {
  const size = JSON.stringify(text).length - 2;
  if (size <= excess) return 0;
  return Math.min(cap - 1, Math.floor(text.length * (size - excess) / size));
}

function quote(
  candidate: Candidate,
  text: string,
  budget: number,
): RecallHit | undefined {
  const { source, version, textTerms } = candidate;
  const sections = source.kind === "doc" ? documentSections(text) : undefined;
  let anchor: TextAnchor;
  let secondary: TextAnchor | undefined;
  let ref: Omit<EvidenceRef, "start" | "end">;
  if (source.kind === "doc" && sections) {
    [anchor, secondary] = documentAnchors(text, sections, textTerms, EXCERPT_CHARS);
    if (candidate.link && candidate.hit.strength === "weak") {
      anchor = candidate.link;
      secondary = undefined;
    }
    if (text.length > EXCERPT_CHARS && JOURNAL.test(source.doc.relPath) && source.links.length) {
      secondary = nextJournalSummary(sections, source.links, anchor) ?? secondary;
    }
    ref = docEvidence(source.doc, version);
  } else if (source.kind === "session") {
    const w = excerptAround(text, textTerms, EXCERPT_CHARS);
    anchor = { start: w.anchorStart, end: w.anchorEnd };
    ref = { kind: "session", platform: source.platform, id: source.id, turn: source.turn, hash: version };
  } else return;
  const hit: RecallHit = {
    ...candidate.hit,
    ref: encodeRef({ ...ref, ...anchor, ...(secondary ? { secondary } : {}) }),
    excerpt: "",
  };
  if (sections) {
    const section = sectionAt(sections, anchor.start);
    hit.title = sections[1]?.title ?? hit.path;
    hit.line = anchorLine(text, section, anchor);
    hit.section = section.title;
  }
  if (hit.supersededBy && !hit.lineageFault) hit.successorExcerptOmitted = true;
  let cap = EXCERPT_CHARS;
  for (;;) {
    const w = sections ? documentWindow(text, sections, anchor, secondary, cap)
      : windowAt(text, anchor.start, anchor.end, cap);
    hit.excerpt = w.excerpt;
    if (w.truncated) hit.excerptTruncated = true;
    else delete hit.excerptTruncated;
    const excess = JSON.stringify(hit).length - budget;
    if (excess <= 0) return w.truncated && !hit.excerpt ? undefined : hit;
    // Retain the citation and evidence before optional display labels.
    if (sections && hit.title) delete hit.title;
    else if (sections && hit.section) delete hit.section;
    else {
      const smaller = smallerWindow(hit.excerpt, cap, excess);
      if (smaller > 0) cap = smaller;
      else if (hit.matchedTerms.length) {
        hit.omittedTerms = hit.matchedTerms.length;
        hit.matchedTerms = [];
        cap = EXCERPT_CHARS;
      } else return;
    }
  }
}

interface VerifiedReplacement {
  version: string;
  excerpt?: string;
}

/** A verified replacement can supply evidence even when it has no query
 * terms of its own. Bind the cursor to that version independently of layout. */
function pageVersion(
  root: string,
  options: RecallMemOptions,
  ordered: Candidate[],
  replacements: ReadonlyMap<string, VerifiedReplacement>,
): string {
  return fingerprint(JSON.stringify([
    root, options.source ?? "docs", options.platform ?? "all", options.query,
    ordered.map(({ hit, version }) =>
      [hit.path, hit.sourceKind, hit.sessionId, hit.turn, version, hit.relatedTo,
        hit.supersededBy, hit.lineageFault,
        hit.supersededBy && !hit.lineageFault ? replacements.get(hit.supersededBy)?.version : undefined]),
  ]));
}

function select(
  candidates: Candidate[],
  root: string,
  replacements: ReadonlyMap<string, VerifiedReplacement>,
  options: RecallMemOptions,
  warnings: MemWarning[],
): Pick<RecallResult, "hits" | "totalHits" | "truncated" | "next"> {
  const limit = positive(options.limit, 3);
  let maxChars = positive(options.maxChars, DEFAULT_RECALL_CHARS);
  const { ordered, preferred } = rankCandidates(candidates, c => candidateText(c, root, warnings));
  const totalHits = ordered.length;
  const hits: RecallHit[] = [];
  let version: string | undefined;
  function pageToken(index: number): string {
    version ??= pageVersion(root, options, ordered, replacements);
    return `${version}.${index}`;
  }
  let start = 0;
  if (options.continuation !== undefined) {
    start = Number(options.continuation.split(".")[1]);
    if (!Number.isSafeInteger(start) || start < 1 || start >= totalHits ||
        options.continuation !== pageToken(start)) {
      warnings.push({ code: "recall-page-invalid", message: "Search changed or continuation is invalid; recall again without --continue" });
      return { hits, totalHits, truncated: true };
    }
  }
  // An unrelated weak match remains reachable without diluting the first page.
  const end = start < preferred ? preferred : totalHits;
  if (options.includeStatus) {
    // Measure the envelope before splitting the budget. Allow for a next
    // token even if the byte budget, rather than the count, ends the page.
    const status: RecallResult = {
      source: options.source ?? "docs", hits, totalHits, warnings: [],
      incomplete: false, truncated: false,
      ...(totalHits - start > 1 ? { next: pageToken(totalHits) } : {}),
    };
    maxChars = Math.max(0, maxChars - JSON.stringify(status).length);
  }
  let used = 0;
  let index = start;
  const shown = new Set<string>();
  for (; index < end && hits.length < limit && used < maxChars; index++) {
    const candidate = ordered[index];
    const text = candidateText(candidate, root, warnings);
    if (text === undefined) continue;
    const comma = options.includeStatus && hits.length ? 1 : 0;
    const available = maxChars - used - comma;
    // Do not spend the whole first page on one long excerpt.
    const share = Math.floor(available / Math.min(limit - hits.length, end - index));
    const hit = (share > 0 ? quote(candidate, text, share) : undefined) ??
      (share < available ? quote(candidate, text, available) : undefined);
    if (!hit) break;
    if (hit.path && hit.excerpt === text) shown.add(hit.path);
    hits.push(hit);
    used += JSON.stringify(hit).length + comma;
  }
  // Never split an action from conditions in its declared replacement.
  for (const [index, hit] of hits.entries()) {
    if (!hit.successorExcerptOmitted || !hit.supersededBy) continue;
    const body = shown.has(hit.supersededBy) ? "" : replacements.get(hit.supersededBy)?.excerpt;
    if (body === undefined || body.length > maxChars) continue;
    const complete = { ...hit };
    delete complete.successorExcerptOmitted;
    if (body) complete.successorExcerpt = body;
    const growth = JSON.stringify(complete).length - JSON.stringify(hit).length;
    if (growth > maxChars - used) continue;
    used += growth;
    hits[index] = complete;
    shown.add(hit.supersededBy);
  }
  const more = index < totalHits;
  const next = more && hits.length ? pageToken(index) : undefined;
  return {
    hits, totalHits,
    ...(next ? { next } : {}),
    truncated: more || hits.some(h => h.excerptTruncated === true || !!h.omittedTerms || h.successorExcerptOmitted),
  };
}

export function recallMem(options: RecallMemOptions): RecallResult {
  const source = options.source ?? "docs";
  const warnings: MemWarning[] = [];
  const query = analyzeQuery(options.query);
  if (!query.terms.length) return { source, hits: [], totalHits: 0, incomplete: false, truncated: false, warnings };
  const cwd = options.cwd ?? process.cwd();
  const candidates: Candidate[] = [];
  const discovery: DocDiscovery = source === "history"
    ? { ...resolveProjectRoot(cwd), docs: [], warnings: [] }
    : scanDocuments(cwd, options, (doc, text, links) => {
      const candidate = score(text, { kind: "doc", doc, links }, {
        sourceKind: "doc", title: doc.relPath, path: doc.relPath,
        ...(doc.archived ? { status: "archived" } : {}),
      }, query, () => fingerprint(text));
      if (candidate) candidates.push(candidate);
    });
  warnings.push(...discovery.warnings);
  // Never retain all full-size replacements just to show a short preview.
  const replacements = new Map<string, VerifiedReplacement>();
  function rememberReplacement(path: string, text: string): void {
    const body = text.slice(frontMatterEnd(text)).trim();
    replacements.set(path, {
      version: fingerprint(text),
      excerpt: body.length <= (options.maxChars ?? DEFAULT_RECALL_CHARS) ? body : undefined,
    });
  }
  const endings = new Map<string, ChainEnd>();
  const locations = locateDocRefs(discovery.root, discovery.git, warnings, discovery);
  const byPath = new Map(discovery.docs.map(doc => [doc.relPath, doc]));
  const sources: DocSources = {
    ...locations,
    find: rel => byPath.get(rel) ?? locations.find(rel),
  };
  for (const candidate of candidates) {
    const { hit } = candidate;
    if (!candidate.marked || !hit.path) continue;
    const text = candidateText(candidate, discovery.root, warnings);
    if (text === undefined) continue;
    const lineage = followLineage(text, hit.path, sources, warnings, rememberReplacement, endings);
    if (lineage.superseded) hit.status = "superseded";
    if (lineage.supersededBy) hit.supersededBy = lineage.supersededBy;
    if (lineage.fault) hit.lineageFault = lineage.fault;
  }
  const filter = resolveFilter({
    cwd: discovery.root,
    platform: options.platform,
    limit: WIDE_LIMIT,
  });
  const sessions = source === "docs" ? [] : listAll(filter, warnings);
  // OpenCode sessions share one database; prepare it once per recall, as search does.
  const releases = prepareSqliteStores(sessions, warnings);
  try {
    for (const session of sessions) {
      const adapter = MEM_PLATFORMS[session.platform];
      const turns = adapter.extract(session, warnings);
      turns.forEach((turn, idx) => {
        if (turn.kind === "marker") return;
        const candidate = score(
          turn.text,
          { kind: "session", platform: session.platform, id: session.id, turn: idx, text: turn.text },
          {
            sourceKind: session.platform, title: session.id, section: turn.role,
            sessionId: session.id, turn: idx,
            ...(session.created ? { sourceTime: session.created } : {}),
          },
          query,
          () => fingerprint(JSON.stringify(turns.slice(Math.max(0, idx - 1), idx + 2))),
        );
        if (candidate) candidates.push(candidate);
      });
    }
  } finally {
    for (const release of releases) release();
  }
  const selected = select(candidates, discovery.root, replacements, options, warnings);
  return {
    source,
    ...selected,
    incomplete: warnings.some(w => w.kind !== "history-gap" && w.code !== "recall-page-invalid"),
    warnings,
  };
}

/** Preserve the hit first, then spend the remaining budget on neighboring turns. */
function dialogueWindow(
  turns: readonly DialogueTurn[],
  idx: number,
  start: number,
  end: number,
  budget: number,
): { text: string; truncated: boolean } {
  const selected = new Map<number, string>();
  const hit = turns[idx];
  if (!hit) return { text: "", truncated: false };
  const prefix = `${hit.role}: `;
  if (budget < prefix.length + 1) return { text: "", truncated: true };
  const neighbors = [idx - 1, idx + 1]
    .filter((i) => turns[i] && turns[i]?.kind !== "marker")
    .sort(
      (a, b) => (turns[a]?.text.length ?? 0) - (turns[b]?.text.length ?? 0),
    );
  const hitBudget = neighbors.length
    ? Math.max(1, Math.floor((budget - prefix.length) / 2))
    : budget - prefix.length;
  const window = windowAt(hit.text, start, end, hitBudget);
  selected.set(idx, prefix + window.excerpt);
  let used = prefix.length + window.excerpt.length;
  let truncated = window.truncated;
  for (const neighbor of neighbors) {
    const turn = turns[neighbor];
    if (!turn || turn.kind === "marker") continue;
    const label = `${turn.role}: `;
    const available = budget - used - label.length - 2;
    if (available < 1) {
      truncated = true;
      continue;
    }
    const anchor = neighbor < idx ? turn.text.length : 0;
    const w = windowAt(turn.text, anchor, anchor, available);
    selected.set(neighbor, label + w.excerpt);
    used += label.length + w.excerpt.length + 2;
    truncated ||= w.truncated;
  }
  return {
    text: [...selected]
      .sort(([a], [b]) => a - b)
      .map(([, t]) => t)
      .join("\n\n"),
    truncated,
  };
}

type RenderRead = (cap: number) => RecallRead;

/** The token carries only remaining offsets. Bind them to this project,
 * citation and version, and recheck scope and the live file on every read. */
function rangeToken(root: string, ref: string, ranges: TextAnchor[]): string {
  const positions = ranges.map(r => `${r.start}-${r.end}`).join(",");
  return `${fingerprint(JSON.stringify([root, ref, positions]))}.${positions}`;
}

function parseRanges(
  token: string, root: string, ref: string, length: number,
): TextAnchor[] | undefined {
  const positions = token.slice(token.indexOf(".") + 1);
  const ranges = positions.split(",").map(pair => {
    const [start, end] = pair.split("-").map(Number);
    return { start, end };
  });
  if (ranges.some(r => !validAnchor(r) || r.start >= r.end || r.end > length) ||
      token !== rangeToken(root, ref, ranges)) return;
  return ranges;
}

function prepareDoc(
  ref: string,
  evidence: EvidenceRef,
  discovery: DocSources,
  options: ReadMemRefsOptions,
  warnings: MemWarning[],
): RenderRead | undefined {
  const relative = evidence.path ?? "";
  const doc = discovery.find(relative, evidence);
  if (!doc) {
    warnings.push(discovery.unverified?.has(relative)
      ? { code: "ref-scope-unverified", message: "source discovery was partial; document ref could not be verified" }
      : { code: "ref-outside-project", message: "document ref is missing or outside the allowed project sources; recall again" });
    return;
  }
  const source = readDocText(discovery.root, doc.filePath, warnings);
  if (source === undefined) return;
  let replacement: string | undefined;
  const lineage = followLineage(source, relative, discovery, warnings, (_, body) => {
    if (options.successor) replacement = body;
  });
  const status: Pick<RecallRead, "status" | "supersededBy" | "lineageFault"> = {};
  if (doc.archived) status.status = "archived";
  if (lineage.superseded) status.status = "superseded";
  if (lineage.supersededBy) status.supersededBy = lineage.supersededBy;
  if (lineage.fault) status.lineageFault = lineage.fault;
  if (fingerprint(source) !== evidence.hash) {
    warnings.push({
      code: "ref-changed",
      message: "document changed since recall; recall again before using it",
    });
    return () => ({ ref, sourceKind: "doc", path: relative, text: "", changed: true, ...status });
  }
  if (evidence.end > source.length || (evidence.secondary && evidence.secondary.end > source.length)) {
    warnings.push({ code: "ref-invalid", message: "document anchor is out of bounds" });
    return;
  }
  let target = doc;
  let text = source;
  if (options.successor) {
    const path = !lineage.fault && lineage.supersededBy;
    const successor = path ? discovery.find(path) : undefined;
    if (!successor || replacement === undefined) {
      warnings.push({
        code: "ref-no-successor",
        message: `No verified replacement for ${relative} (${lineage.fault ?? "no current target"}); recall again`,
      });
      return;
    }
    target = successor;
    text = replacement;
    evidence = { ...docEvidence(target, fingerprint(text)), start: 0, end: 0 };
    ref = encodeRef(evidence);
  }
  const base: RecallRead = {
    ref, sourceKind: "doc", path: target.relPath, title: target.relPath,
    changed: false, text: "",
  };
  if (!options.successor) Object.assign(base, status);
  else if (target.archived) base.status = "archived";
  if (options.continuation !== undefined) {
    const ranges = parseRanges(options.continuation, discovery.root, ref, text.length);
    if (!ranges) {
      warnings.push({ code: "ref-page-invalid", message: "Invalid continuation for this ref; read it again without --continue" });
      return;
    }
    const [range, ...rest] = ranges;
    const line = anchorLine(text, { line: 1, start: 0 }, range);
    return cap => {
      const part = readRange(text, range, cap);
      const start = range.start + part.length;
      const pending = start < range.end ? [{ start, end: range.end }, ...rest] : rest;
      return {
        ...base, offset: range.start, line, text: part, truncated: pending.length > 0,
        ...(pending.length ? { next: rangeToken(discovery.root, ref, pending) } : {}),
      };
    };
  }
  const sections = documentSections(text);
  const line = anchorLine(text, sectionAt(sections, evidence.start), evidence);
  return cap => {
    const covered: TextAnchor[] = [];
    const w = documentWindow(text, sections, evidence, evidence.secondary, cap, covered);
    const pending = w.truncated ? unreadRanges(text, covered, evidence) : [];
    return {
      ...base, text: w.excerpt, truncated: pending.length > 0,
      ...(pending.length ? { line, next: rangeToken(discovery.root, ref, pending) } : {}),
    };
  };
}

interface HistoryListing {
  sessions: MemSessionInfo[];
  warnings: MemWarning[];
}

function prepareSession(
  ref: string,
  evidence: EvidenceRef,
  root: string,
  warnings: MemWarning[],
  listings: Map<MemSourceKind, HistoryListing>,
): RenderRead | undefined {
  const platform = evidence.platform;
  if (!platform || evidence.id === undefined || evidence.turn === undefined)
    return undefined;
  let listing = listings.get(platform);
  if (!listing) {
    const diagnostics: MemWarning[] = [];
    const sessions = listAll(
      resolveFilter({ cwd: root, platform, limit: WIDE_LIMIT }),
      diagnostics,
    );
    listing = { sessions, warnings: diagnostics };
    listings.set(platform, listing);
    for (const warning of diagnostics) warnings.push(warning);
  }
  const session = listing.sessions.find(
    (s) => s.id === evidence.id && sessionInProject(s, root),
  );
  if (!session) {
    if (sessionFileUnreadable(listing.warnings, evidence.id)) return undefined;
    warnings.push({
      code: "ref-missing",
      message: "session ref no longer resolves in this project",
    });
    return undefined;
  }
  const turns = MEM_PLATFORMS[platform].extract(session, warnings);
  const idx = evidence.turn;
  const turn = turns[idx];
  if (
    !turn ||
    fingerprint(JSON.stringify(turns.slice(Math.max(0, idx - 1), idx + 2))) !==
      evidence.hash
  ) {
    warnings.push({
      code: "ref-changed",
      message: "dialogue window changed since recall; recall again",
    });
    return () => ({
      ref,
      sourceKind: platform,
      sessionId: session.id,
      text: "",
      changed: true,
    });
  }
  if (evidence.end > turn.text.length) {
    warnings.push({
      code: "ref-invalid",
      message: "dialogue anchor is out of bounds",
    });
    return undefined;
  }
  return cap => ({
    ref, sourceKind: platform, title: session.id, sessionId: session.id,
    ...dialogueWindow(turns, idx, evidence.start, evidence.end, cap),
    changed: false,
  });
}

/** Fit the actual serialized record, including escaped text and continuation.
 * Retrying the layout must never rediscover the project or reread a source. */
function fitRead(render: RenderRead, allowance: number): RecallRead | undefined {
  let cap = allowance;
  while (cap > 0) {
    const read = render(cap);
    if (read.truncated && !read.text) return;
    let excess = JSON.stringify(read).length - allowance;
    if (excess > 0 && read.title === read.path) {
      delete read.title;
      excess = JSON.stringify(read).length - allowance;
    }
    if (excess <= 0) return read;
    cap = smallerWindow(read.text, cap, excess);
  }
  return;
}

/** Expand only versioned refs emitted by recall, with one total batch budget. */
export function readMemRefs(options: ReadMemRefsOptions): RecallReadResult {
  const cwd = options.cwd ?? process.cwd();
  const listings = new Map<MemSourceKind, HistoryListing>();
  let sources: DocSources | undefined;
  let project: ReturnType<typeof resolveProjectRoot> | undefined;
  const warnings: MemWarning[] = [];
  let budget = positive(options.maxChars, 4000);
  const reads: RecallRead[] = [];
  let used = 0;
  let truncated = false;
  let unreadFrom: number | undefined;
  const focused = options.continuation !== undefined || options.successor;
  if (focused && (options.refs.length !== 1 || (options.successor && options.continuation !== undefined))) {
    warnings.push({ code: "ref-invalid", message: "Use --continue or --successor with one document ref" });
    return { reads, warnings, truncated };
  }
  if (options.includeStatus) {
    const status: RecallReadResult = { reads, truncated: false, warnings: [] };
    if (options.refs.length > 1) status.unreadFrom = options.refs.length;
    budget = Math.max(0, budget - JSON.stringify(status).length);
  }
  const positions = new Map<string, number>();
  options.refs.forEach((ref, i) => {
    if (!positions.has(ref)) positions.set(ref, i);
  });
  let remaining = positions.size;
  for (const [ref, index] of positions) {
    const count = remaining--;
    const evidence = decodeRef(ref);
    if (!evidence || (focused && evidence.kind !== "doc")) {
      warnings.push({
        code: "ref-invalid",
        message: focused ? "Use a document ref for --continue or --successor"
          : "invalid or unversioned ref; run recall to obtain a current ref",
      });
      continue;
    }
    const comma = options.includeStatus && reads.length ? 1 : 0;
    const available = budget - used - comma;
    if (available <= ref.length && !options.successor) {
      unreadFrom = index;
      break;
    }
    project ??= resolveProjectRoot(cwd);
    let render: RenderRead | undefined;
    if (evidence.kind === "session") {
      render = prepareSession(ref, evidence, project.root, warnings, listings);
    } else {
      sources ??= locateDocRefs(project.root, project.git, warnings, undefined, options);
      render = prepareDoc(ref, evidence, sources, options, warnings);
    }
    if (!render) continue;
    const share = Math.floor(available / count);
    const read = fitRead(render, share) ?? (available > share ? fitRead(render, available) : undefined);
    if (!read) {
      unreadFrom = index;
      break;
    }
    reads.push(read);
    used += JSON.stringify(read).length + comma;
    truncated ||= read.truncated === true;
  }
  // Different refs can read the same damaged file.
  // Keep per-ref errors independent, but report each file diagnostic once.
  const reported = new Set<string>();
  const uniqueWarnings = warnings.filter((warning) => {
    if (
      warning.kind !== "history-gap" &&
      warning.code !== "session-history-unreadable"
    )
      return true;
    const key = JSON.stringify([warning.code, warning.kind, warning.message]);
    if (reported.has(key)) return false;
    reported.add(key);
    return true;
  });
  return {
    reads, warnings: uniqueWarnings, truncated: truncated || unreadFrom !== undefined,
    ...(unreadFrom !== undefined ? { unreadFrom } : {}),
  };
}
