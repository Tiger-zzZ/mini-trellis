/** Order lightweight evidence before generating any document excerpts. */
import { JOURNAL, indexProse, visibleProse, type DiscoveredDoc, type DocumentLink } from "./docs.js";
import { documentTopic, matchingSections, openingEvidence, searchText, type TextAnchor } from "./document-evidence.js";
import { analyzeQuery, hasCjkBigramCoverage, matchTerms } from "./lexical.js";
import { parseLineageMarks } from "./lineage.js";
import type { MemSourceKind, RecallHit } from "./types.js";

/** Function and request words. A user turn is a question only when every token
 * is one of these or a query term. Any other word keeps the turn eligible. */
const QUERY_ECHO_WORDS = new Set([
  "a", "an", "about", "and", "any", "are", "can", "case", "could", "describe",
  "did", "do", "does", "explain", "excluded", "for", "from", "how", "in",
  "include", "is", "limits", "look", "me", "my", "need", "note", "notes",
  "numeric", "of", "on", "our", "path", "please", "quote", "should", "tell",
  "that", "the", "there", "this", "to", "up", "was", "were", "what", "when",
  "where", "which", "who", "why", "will", "would",
]);

type Query = ReturnType<typeof analyzeQuery>;
type Source =
  | { kind: "doc"; doc: DiscoveredDoc; links: readonly DocumentLink[] }
  | { kind: "session"; platform: MemSourceKind; id: string; turn: number; text: string };

export interface Candidate {
  hit: Omit<RecallHit, "ref" | "excerpt">;
  source: Source;
  version: string;
  marked: boolean;
  textTerms: string[];
  link?: TextAnchor;
  sectionLink?: string;
  opening?: string;
  stemMatch: boolean;
  coverage: number;
  bodyEvidence: boolean;
  cjkBodyEvidence: boolean;
  idCoverage: number;
  derivedCoverage: number;
  headingCoverage: number;
  sameSection: boolean;
  titleCoverage: number;
  pathCoverage: number;
  explicitPathMatch: boolean;
}

/** Effective notes outrank archived / superseded ones at equal coverage. */
function inactiveRank(hit: Pick<RecallHit, "status">): number {
  return hit.status === "archived" || hit.status === "superseded" ? 1 : 0;
}

function hasBodyEvidence(bodyCoverage: number, requiredCount: number): boolean {
  if (bodyCoverage < 1) return false;
  // A one-term query is a whole question, so a body mention is all the body
  // evidence there can be. Longer queries need two terms and half of them.
  return (
    bodyCoverage >= Math.min(2, requiredCount) &&
    bodyCoverage * 2 >= requiredCount
  );
}

/** A directory entry or journal can point to the answer. At equal coverage
 * surface the actual topic before repeated navigation or handoff records. */
function isReference(candidate: Candidate): boolean {
  const path = candidate.hit.path ?? "";
  return JOURNAL.test(path) ||
    (!candidate.bodyEvidence && /\/index\.mdx?$/i.test(path));
}

/** Keep body evidence ahead of competing titles where the coverage rules
 * below allow it. Session positions and exact ID priority stay intact. */
function orderDocBodies(docs: Candidate[]): Candidate[] {
  // Record each possible displacement once. Repeated snapshots and journal
  // pages must not require scanning or shifting every earlier hit.
  const reference = new Map<number, number>();
  let inactive = docs.length;
  let label = docs.length;
  let title = docs.length;
  const before = new Map<number, Candidate[]>();
  const moved = new Set<Candidate>();
  docs.forEach((doc, index) => {
    if (doc.explicitPathMatch) return;
    const current = !inactiveRank(doc.hit);
    const ref = isReference(doc);
    if (doc.bodyEvidence) {
      const at = current
        ? Math.min(inactive, ref ? index : reference.get(doc.coverage) ?? index, doc.cjkBodyEvidence ? title : index)
        : label;
      if (at < index) {
        const group = before.get(at) ?? [];
        group.push(doc);
        before.set(at, group);
        moved.add(doc);
      }
    }
    if (!current) inactive = Math.min(inactive, index);
    if (current && !doc.bodyEvidence) label = Math.min(label, index);
    // An exact topic title with sources can lead to the current rule even
    // after copied rules have been removed from the body.
    const citedTopic = doc.titleCoverage === 1 && !ref &&
      doc.source.kind === "doc" && doc.source.links.length > 0;
    if (!doc.bodyEvidence && doc.titleCoverage && !citedTopic) title = Math.min(title, index);
    if (ref && !reference.has(doc.coverage)) reference.set(doc.coverage, index);
  });
  if (!moved.size) return docs;
  const out: Candidate[] = [];
  docs.forEach((doc, index) => {
    const group = before.get(index);
    if (group) for (const item of group) out.push(item);
    if (!moved.has(doc)) out.push(doc);
  });
  return out;
}

function preferBodyEvidence(ranked: Candidate[], mixed: boolean): Candidate[] {
  if (!mixed) return orderDocBodies(ranked);
  const slots: number[] = [];
  const docs: Candidate[] = [];
  ranked.forEach((candidate, index) => {
    if (candidate.hit.sourceKind !== "doc") return;
    slots.push(index);
    docs.push(candidate);
  });
  // A dialogue answer has no Markdown heading. Keep its position when
  // comparing the sections of the documents occupying the other slots.
  const ordered = orderDocBodies(docs.sort(compareLexical));
  const out = ranked.slice();
  slots.forEach((index, i) => {
    const doc = ordered[i];
    if (doc) out[index] = doc;
  });
  return out;
}

function rawTokens(text: string): string[] {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** One-letter words are noise in an echo, but they matter for "I confirm". */
function echoTokens(text: string): string[] {
  return rawTokens(text).filter(
    (token) => token.length >= 2 || /^\d+$/.test(token),
  );
}

/** Every part of every required term, so a restated question repeats
 * `TASK-4419` as `task` plus `4419` too. */
function requiredTokens(required: readonly string[]): Set<string> {
  const known = new Set<string>();
  for (const term of required)
    for (const token of echoTokens(term)) known.add(token);
  return known;
}

/** A user turn that only asks the query. Any token outside the request list
 * keeps the turn, including a fact that names no confirmation word. */
function isQueryEcho(text: string, required: readonly string[]): boolean {
  if (!required.length) return false;
  const tokens = echoTokens(text);
  const known = requiredTokens(required);
  if (
    !required.every((term) =>
      echoTokens(term).every((token) => tokens.includes(token)),
    )
  )
    return false;
  return tokens.every((token) => known.has(token) || QUERY_ECHO_WORDS.has(token));
}

export function score(
  text: string,
  source: Source,
  hit: Omit<Candidate["hit"], "strength" | "matchedTerms">,
  query: Query,
  version: () => string,
): Candidate | undefined {
  const { terms, required, tokens } = query;
  const search = source.kind === "doc" ? searchText(text, terms) : text;
  const textTerms = matchTerms(search, terms).map(h => h.term);
  const pathTerms = hit.path ? matchTerms(hit.path, terms).map(h => h.term) : [];
  // A citation can be the only shared vocabulary between two documents.
  // Pure navigation entries are not independent evidence.
  if (!textTerms.length && !pathTerms.length &&
      !(source.kind === "doc" && source.links.length && !/\/index\.mdx?$/i.test(source.doc.relPath) &&
        indexProse(text).trim())) return;
  const matched = new Set([...textTerms, ...pathTerms]);
  const matchedTerms = [...matched];
  const coverage = required.filter(t => matched.has(t)).length;
  const topic = source.kind === "doc" && textTerms.length
    ? documentTopic(text, required.every(t => textTerms.includes(t)) ? required : undefined)
    : undefined;
  const heading = topic?.first;
  const title = source.kind === "doc" ? heading?.title ?? hit.title ?? "" : "";
  const directory = hit.path && /\/index\.mdx?$/i.test(hit.path);
  const full = directory ? text : search;
  const body = heading ? full.slice(0, heading.start) + full.slice(heading.bodyStart) : full;
  const prose = directory ? indexProse(body) : body;
  const bodyTerms = new Set(source.kind === "doc" && textTerms.length
    ? (prose === search ? textTerms : matchTerms(prose, terms).map(h => h.term)) : []);
  const bodyCoverage = required.filter(term => bodyTerms.has(term)).length;
  const cjkBodyEvidence = bodyTerms.size > 0 && hasCjkBigramCoverage(tokens, bodyTerms);
  const echo = source.kind === "session" && hit.section === "user" && isQueryEcho(text, tokens);
  const mark = source.kind === "doc" ? parseLineageMarks(text) : undefined;
  const titleCoverage = matchTerms(visibleProse(title), terms).length / terms.length;
  return {
    hit: { ...hit, matchedTerms, strength: !echo && coverage === required.length ? "strong" : "weak" },
    source, version: version(), textTerms,
    marked: mark?.statusSuperseded === true || !!mark?.supersededByRaw,
    coverage: echo ? 0 : coverage,
    bodyEvidence: cjkBodyEvidence || hasBodyEvidence(bodyCoverage, required.length),
    cjkBodyEvidence,
    idCoverage: required.filter(t => /\d/.test(t) && matched.has(t)).length,
    derivedCoverage: matchedTerms.length / terms.length,
    headingCoverage: topic?.headingCoverage ?? 0,
    sameSection: topic?.sameSection ?? false,
    titleCoverage,
    opening: heading && titleCoverage === 1 && bodyCoverage === required.length
      ? openingEvidence(text, heading, required) : undefined,
    pathCoverage: pathTerms.length / terms.length,
    stemMatch: !!hit.path && pathTerms.includes(hit.path.split("/").pop()?.toLowerCase().replace(/\.mdx?$/, "") ?? ""),
    explicitPathMatch: pathTerms.some(t => /\.mdx?$/.test(t)),
  };
}

type LoadSource = (candidate: Candidate) => string | undefined;

/** Join references before taking the first page. Only materialize section
 * scores for a matched target of an actual fragment link, once per target. */
function connect(candidates: Candidate[], load: LoadSource): void {
  const topics = new Map<string, Candidate>();
  const sections = new Map<Candidate, Map<string, boolean>>();
  for (const c of candidates) {
    if (c.source.kind === "doc" && c.hit.strength === "strong" && !isReference(c) &&
        !c.hit.status && (c.bodyEvidence || c.sameSection)) {
      topics.set(c.source.doc.filePath, c);
    }
  }
  for (const c of candidates) {
    if (c.source.kind !== "doc" || c.hit.status || c.explicitPathMatch) continue;
    const journal = JOURNAL.test(c.source.doc.relPath);
    if (!journal && (c.hit.strength === "strong" || isReference(c))) continue;
    let best: Candidate | undefined;
    for (const edge of c.source.links) {
      const target = topics.get(edge.file);
      if (!target || target === c) continue;
      let section: boolean | undefined;
      if (edge.fragment) {
        let scores = sections.get(target);
        if (!scores) {
          const body = load(target);
          scores = body === undefined ? new Map() : matchingSections(body, target.textTerms);
          sections.set(target, scores);
        }
        section = scores.get(edge.fragment.toLowerCase());
      }
      if (section === false) continue;
      if (best && (Number(!!c.sectionLink) > Number(!!section) ||
          (!!c.sectionLink === !!section && compareLexical(best, target) <= 0))) continue;
      c.hit.relatedTo = target.hit.path;
      c.link = { start: edge.start, end: edge.end };
      c.sectionLink = section ? edge.fragment?.toLowerCase() : undefined;
      best = target;
    }
  }
}

/** Give project guidance with actual body evidence a tie-break over a
 * passing title mention. Any source can still own the exact subtopic. */
function hasGuideEvidence(c: Candidate): boolean {
  if (c.source.kind !== "doc" || !c.bodyEvidence || c.hit.status) return false;
  const { origin, relPath } = c.source.doc;
  return origin === "docs" || origin === "root" || relPath.startsWith(".trellis/spec/");
}

function compareTopics(a: Candidate, b: Candidate): number {
  return Number(b.headingCoverage === 1) - Number(a.headingCoverage === 1) ||
    Number(hasGuideEvidence(b)) - Number(hasGuideEvidence(a)) ||
    Number(b.sameSection) - Number(a.sameSection) ||
    b.headingCoverage - a.headingCoverage;
}

function compareLexical(a: Candidate, b: Candidate, topics = true): number {
  return Number(b.explicitPathMatch) - Number(a.explicitPathMatch) ||
    b.idCoverage - a.idCoverage ||
    b.coverage - a.coverage ||
    (topics ? compareTopics(a, b) : 0) ||
    b.titleCoverage - a.titleCoverage ||
    b.pathCoverage - a.pathCoverage ||
    Number(b.stemMatch) - Number(a.stemMatch) ||
    b.derivedCoverage - a.derivedCoverage;
}

function rank(candidates: Candidate[]): Candidate[] {
  // Among lexical ties, show distinct matching statements before copies
  // with different footers. All individual paths remain reachable.
  const openings = new Set<string>();
  const repeats = new Set<Candidate>();
  for (const c of candidates) {
    if (!c.opening || c.hit.status || c.hit.relatedTo || c.explicitPathMatch) continue;
    if (openings.has(c.opening)) repeats.add(c);
    openings.add(c.opening);
  }
  const mixed = candidates.some(c => c.source.kind === "session");
  const sorted = [...candidates].sort((a, b) =>
    compareLexical(a, b, !mixed) ||
    inactiveRank(a.hit) - inactiveRank(b.hit) ||
    Number(repeats.has(a)) - Number(repeats.has(b)) ||
    Number(!!b.opening) - Number(!!a.opening) ||
    (b.hit.sourceTime ?? "").localeCompare(a.hit.sourceTime ?? ""),
  );
  // An identifier match such as TASK-4419 outranks generic wording, so the
  // body-evidence pass only reorders candidates at the same identifier level.
  const ranked: Candidate[] = [];
  let block: Candidate[] = [];
  for (const candidate of sorted) {
    const previous = block[block.length - 1];
    if (previous && previous.idCoverage !== candidate.idCoverage) {
      for (const doc of preferBodyEvidence(block, mixed)) ranked.push(doc);
      block = [];
    }
    block.push(candidate);
  }
  if (block.length) for (const doc of preferBodyEvidence(block, mixed)) ranked.push(doc);
  return ranked;
}

/** Keep a topic beside its citations. A matching section is more specific
 * than a file-level link, even when a draft repeats the query as its title. */
function groupEvidence(items: Candidate[]): Candidate[] {
  const top = items[0];
  if (!top?.hit.path || top.explicitPathMatch || top.hit.status) return items;
  const byPath = new Map(items.map(c => [c.hit.path, c]));
  let note: Candidate | undefined;
  let event: Candidate | undefined;
  for (const c of items) {
    if (!c.hit.relatedTo) continue;
    const target = byPath.get(c.hit.relatedTo);
    if (target?.idCoverage !== top.idCoverage || target.coverage < top.coverage) continue;
    // A journal event or a citation of project guidance may supply a
    // qualification. Cross-references alone should not outrank a closer topic.
    const journal = JOURNAL.test(c.hit.path ?? "");
    const citesPassage = c.sectionLink && target.sameSection && (journal || hasGuideEvidence(target));
    if (!citesPassage && compareLexical(target, top) > 0) continue;
    if (note && event) {
      const order = compareLexical(target, note) ||
        Number(!!event.sectionLink) - Number(!!c.sectionLink) ||
        Number(JOURNAL.test(event.hit.path ?? "")) - Number(journal);
      if (order >= 0) continue;
    }
    note = target;
    event = c;
  }
  if (!note) {
    const journalFirst = JOURNAL.test(top.hit.path);
    const other = items.find(c => c.hit.path && !c.hit.status &&
      c.idCoverage === top.idCoverage && c.bodyEvidence &&
      (journalFirst ? !isReference(c) : JOURNAL.test(c.hit.path) &&
        c.hit.strength === "strong" && (top.titleCoverage === 1 || compareLexical(c, top) <= 0)));
    if (other) [note, event] = journalFirst && other.coverage === top.coverage
      ? [other, top] : [top, other];
  }
  if (!note || !event || event === note) return items;
  // Several notes can cite the same passage for different reasons. Preserve
  // the competing accounts without treating any citation as supersession.
  const section = event.hit.relatedTo === note.hit.path ? event.sectionLink : undefined;
  const group = [note, event];
  const rest: Candidate[] = [];
  for (const item of items) {
    if (item === note || item === event) continue;
    if (section && item.sectionLink === section && item.hit.relatedTo === note.hit.path) group.push(item);
    else rest.push(item);
  }
  return group.concat(rest);
}

export function rankCandidates(candidates: Candidate[], load: LoadSource): { ordered: Candidate[]; preferred: number } {
  connect(candidates, load);
  const strong = candidates.filter(c => c.hit.strength === "strong");
  const restrict = strong.some(c => c.hit.section !== "user" || inactiveRank(c.hit) > 0);
  const successors = new Set(strong.filter(c => !c.hit.lineageFault).map(c => c.hit.supersededBy).filter(Boolean));
  const primary: Candidate[] = [];
  const weak: Candidate[] = [];
  for (const c of candidates) {
    if (!c.hit.matchedTerms.length && !c.hit.relatedTo) continue;
    if (!restrict || c.hit.strength === "strong" || successors.has(c.hit.path) ||
        c.bodyEvidence || c.hit.relatedTo) primary.push(c);
    else if (c.source.kind === "doc") weak.push(c);
  }
  const ranked = groupEvidence(rank(primary));
  const byPath = new Map(ranked.map(c => [c.hit.path, c]));
  const ordered: Candidate[] = [];
  const seen = new Set<Candidate>();
  // Group exact copies behind other evidence without dropping their citations.
  const versions = new Set<string>();
  const copies: Candidate[] = [];
  const sessions = new Set<string>();
  function emit(c: Candidate): void {
    if (seen.has(c)) return;
    seen.add(c);
    if (c.source.kind === "session") {
      const key = JSON.stringify([c.hit.sourceKind, c.hit.sessionId, c.hit.section, c.version]);
      if (sessions.has(key)) return;
      sessions.add(key);
    } else if (!c.explicitPathMatch && !c.marked) {
      // Equal relative links in different directories can cite different topics.
      const key = `${c.idCoverage}/${c.hit.status ?? ""}/${c.version}/${c.hit.relatedTo ?? ""}`;
      if (versions.has(key)) {
        copies.push(c);
        return;
      }
      versions.add(key);
    }
    ordered.push(c);
  }
  for (const c of ranked) {
    const current = c.hit.supersededBy && !c.hit.lineageFault && byPath.get(c.hit.supersededBy);
    if (current) emit(current);
    emit(c);
  }
  const preferred = ordered.length + copies.length;
  return { ordered: ordered.concat(copies, rank(weak)), preferred };
}
