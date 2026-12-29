import { excerptAround, matchTerms, textBoundary, windowAt } from "./lexical.js";
import { linkText, markdownProse } from "./markdown.js";
import { visibleProse, type DocumentLink } from "./docs.js";

export interface TextAnchor {
  start: number;
  end: number;
}

export const EXCERPT_CHARS = 400;

export interface DocumentSection {
  start: number;
  bodyStart: number;
  end: number;
  line: number;
  level: number;
  title?: string;
  parent?: DocumentSection;
}

/** Only direct path or URL queries search hidden link destinations. Keep the
 * matching representation aligned with original offsets for reference reads. */
export function searchText(text: string, terms: readonly string[]): string {
  return terms.every(t => t.includes("/") || /\.mdx?(?:#|$)/.test(t)) ? text : visibleProse(text);
}

/** A section's own text stops before its first child or next sibling. */
function* parseSections(text: string, uncertain?: (line: number) => void): Generator<DocumentSection> {
  let current: DocumentSection = {
    start: 0,
    bodyStart: 0,
    end: text.length,
    level: 0,
    line: 1,
  };
  yield current;
  const prose = markdownProse(text, uncertain);
  let line = 0;
  for (const match of prose.matchAll(/[^\n]*\n|[^\n]+$/g)) {
    line += 1;
    const source = match[0];
    const heading = /^ {0,3}(#{1,6})[ \t]+([^\r\n]+)/.exec(source);
    if (!heading) continue;
    const title = heading[2].replace(/[ \t]+#+[ \t]*$/, "").trim();
    if (!title) continue;
    const level = heading[1].length;
    current.end = match.index;
    let parent = current;
    while (parent.parent && parent.level >= level) parent = parent.parent;
    current = {
      start: match.index,
      bodyStart: match.index + source.length,
      end: text.length,
      line,
      level,
      title,
      parent,
    };
    yield current;
    if (!prose.includes("#", current.bodyStart)) return;
  }
}

export function documentSections(text: string, uncertain?: (line: number) => void): DocumentSection[] {
  return [...parseSections(text, uncertain)];
}

/** Keep the active heading path only. A parent supplies context for its
 * descendants, while a direct heading match retains its own specificity. */
function headingPath(
  section: DocumentSection, terms: readonly string[], levels: Set<string>[],
): { own: string[]; parent?: Set<string>; path: Set<string> } {
  const parent = section.parent && levels[section.parent.level];
  const own = matchTerms(visibleProse(section.title ?? ""), terms).map(h => h.term);
  const path = new Set(parent);
  for (const term of own) path.add(term);
  levels[section.level] = path;
  return { own, parent, path };
}

/** Only a full text match needs a section comparison. Reuse the Markdown
 * boundaries for excerpts, including fenced examples and wrapped paragraphs. */
export function documentTopic(text: string, completeTerms?: readonly string[]): {
  first?: DocumentSection;
  headingCoverage: number;
  sameSection: boolean;
} {
  let first: DocumentSection | undefined;
  let headingCoverage = 0;
  let sameSection = false;
  const levels: Set<string>[] = [];
  let start = 0;
  let missing = completeTerms ?? [];
  function complete(end: number): boolean {
    return !missing.length || matchTerms(visibleProse(text.slice(start, end)), missing).length === missing.length;
  }
  for (const section of parseSections(text)) {
    if (!section.title) continue;
    first ??= section;
    if (!completeTerms) break;
    const { own, path } = headingPath(section, completeTerms, levels);
    const covered = own.length / completeTerms.length;
    headingCoverage = Math.max(headingCoverage, covered);
    if (covered === 1) return { first, headingCoverage, sameSection: true };
    if (!sameSection) {
      sameSection = complete(section.start);
      missing = completeTerms.filter(term => !path.has(term));
    }
    start = section.bodyStart;
  }
  if (completeTerms && !sameSection) sameSection = complete(text.length);
  return { first, headingCoverage, sameSection };
}

/** A tie-breaker for repeated templates. Compare a complete matching
 * opening sentence literally, including numbers, punctuation and negation.
 * Nothing after the sentence is assumed equivalent or removed. */
export function openingEvidence(
  text: string, section: DocumentSection, terms: readonly string[],
): string | undefined {
  if (!section.title || !terms.length) return;
  const preview = text.slice(section.bodyStart, Math.min(section.end, section.bodyStart + EXCERPT_CHARS));
  const line = linkText(preview, "label").trimStart();
  const stop = /[。！？\n]|[.!?](?=\s|$)/u.exec(line);
  if (!stop) return;
  const sentence = line.slice(0, stop.index + 1);
  if (matchTerms(sentence, terms).length !== terms.length) return;
  return JSON.stringify([linkText(section.title, "label"), sentence]);
}

export function sectionAt(
  sections: readonly DocumentSection[],
  offset: number,
): DocumentSection {
  let index = sections.length - 1;
  while (index > 0 && sections[index].start > offset) index--;
  return sections[index];
}

export function anchorLine(
  text: string,
  section: Pick<DocumentSection, "line" | "start">,
  anchor: TextAnchor,
): number {
  let line = section.line;
  for (let at = section.start; at < anchor.start; ) {
    const end = text.indexOf("\n", at);
    if (end < 0 || end >= anchor.start) break;
    line++;
    at = end + 1;
  }
  return line;
}

/** Two consecutive journal events may discuss one section using different
 * words. Compare their written links only. This never opens the destination. */
export function nextJournalSummary(
  sections: readonly DocumentSection[], links: readonly DocumentLink[], primary: TextAnchor,
): TextAnchor | undefined {
  const events = sections.filter(s => s.level === 2 && /^Session \d+:/.test(s.title ?? ""));
  const i = events.findIndex(s => s.start > primary.start);
  if (i <= 0) return;
  const next = events[i];
  const end = events[i + 1]?.start ?? Infinity;
  const keys = new Set<string>();
  for (const link of links) {
    if (!link.fragment || link.start < events[i - 1].start) continue;
    if (link.start >= end) break;
    const key = JSON.stringify([link.file, link.fragment]);
    if (link.start < next.start) keys.add(key);
    else if (keys.has(key)) {
      const summary = sections.find(s => s.start > next.start && s.start < end &&
        s.level === 3 && s.title === "Summary" && s.end > s.bodyStart);
      if (summary) return { start: summary.bodyStart, end: summary.end };
      return { start: link.start, end: link.end };
    }
  }
  return;
}

interface SectionMatch {
  section: DocumentSection;
  idCount: number;
  terms: string[];
  bodyTerms: string[];
}

/** Use the same notion of a matching section for excerpts and incoming links. */
function rankedSections(
  text: string, sections: readonly DocumentSection[], terms: readonly string[],
): SectionMatch[] {
  const levels: Set<string>[] = [];
  return sections
    .map((section) => {
      const body = text.slice(section.bodyStart, section.end);
      const bodyTerms = matchTerms(searchText(body, terms), terms).map(({ term }) => term);
      const { own, parent } = headingPath(section, terms, levels);
      const local = new Set([...bodyTerms, ...own]);
      // Only promote a section that completes the query. A full title in
      // the parent does not make all its children relevant.
      if (parent?.size && parent.size < terms.length &&
          terms.every(t => parent.has(t) || local.has(t))) {
        for (const t of parent) local.add(t);
      }
      const matches = [...local];
      return {
        section,
        idCount: matches.filter(t => /\d/.test(t)).length,
        terms: matches,
        bodyTerms,
      };
    })
    .sort(
      (a, b) =>
        b.idCount - a.idCount ||
        b.terms.length - a.terms.length ||
        b.bodyTerms.length - a.bodyTerms.length,
    );
}

export function headingId(title: string): string {
  return linkText(title, "label").toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, "").replace(/ /g, "-");
}

/** A heading link covers its entire subtree, even though excerpts score
 * each section's own text. Unknown or ambiguous fragments stay file-level. */
export function matchingSections(text: string, terms: string[]): Map<string, boolean> {
  const ranked = rankedSections(text, documentSections(text), terms);
  const first = ranked[0];
  const relevant = new Set<DocumentSection>();
  for (const item of ranked) {
    if (item.idCount !== first.idCount || item.terms.length !== first.terms.length) break;
    for (let s: DocumentSection | undefined = item.section; s && !relevant.has(s); s = s.parent)
      relevant.add(s);
  }
  const matches = new Map<string, boolean>();
  const ambiguous = new Set<string>();
  for (const item of ranked) {
    if (!item.section.title) continue;
    const key = headingId(item.section.title);
    if (matches.has(key)) ambiguous.add(key);
    matches.set(key, relevant.has(item.section));
  }
  for (const key of ambiguous) matches.delete(key);
  return matches;
}

/** Keep one hit per document. A second relevant section preserves separate
 * evidence without guessing which heading names the applicable rule. */
export function documentAnchors(
  text: string,
  sections: readonly DocumentSection[],
  terms: readonly string[],
  budget: number,
): [TextAnchor, TextAnchor?] {
  if (!terms.length) return [{ start: 0, end: 0 }];
  if (text.length <= budget || sections.length === 1) {
    const window = excerptAround(searchText(text, terms), terms, budget);
    return [{ start: window.anchorStart, end: window.anchorEnd }];
  }
  const ranked = rankedSections(text, sections, terms);
  const first = ranked[0];
  const minimum = Math.max(
    1,
    Math.min(
      first.terms.length,
      Math.max(2, Math.ceil(first.terms.length / 2)),
    ),
  );
  // At similar coverage prefer a distinct passage over another exact copy.
  // Keep the original occurrences available through continued reading.
  const firstPassage = text.slice(first.section.start, first.section.end).trim();
  const opening = openingEvidence(text, first.section, first.terms);
  const second = ranked
    .slice(1)
    .filter(
      ({ terms, bodyTerms }) =>
        bodyTerms.length > 0 &&
        (terms.length >= minimum ||
          // A section may repeat a distinctive name while using different words for the rule.
          bodyTerms.some((term) => term.length >= 8 && /[a-z0-9]/.test(term))),
    )
    .map(item => ({
      ...item, repeat: text.slice(item.section.start, item.section.end).trim() === firstPassage ||
        (opening !== undefined && openingEvidence(text, item.section, first.terms) === opening),
    }))
    .sort(
      (a, b) =>
        b.terms.length - a.terms.length ||
        Number(a.repeat) - Number(b.repeat) ||
        Math.abs(b.section.start - first.section.start) -
          Math.abs(a.section.start - first.section.start),
    )[0];
  const anchor = ({ section, terms }: typeof first): TextAnchor => {
    const w = excerptAround(
      searchText(text.slice(section.start, section.end), terms),
      terms,
      budget,
    );
    return {
      start: section.start + w.anchorStart,
      end: section.start + w.anchorEnd,
    };
  };
  return second ? [anchor(first), anchor(second)] : [anchor(first)];
}

/** Short pieces leave their unused share to longer ones. */
function share(sizes: number[], budget: number): number[] {
  const ranked = sizes
    .map((size, index) => ({ size, index }))
    .sort((a, b) => a.size - b.size);
  const caps = sizes.map(() => 0);
  ranked.forEach(({ size, index }, position) => {
    const cap = Math.min(size, Math.floor(budget / (ranked.length - position)));
    caps[index] = cap;
    budget -= cap;
  });
  return caps;
}

/** Excerpts stay in source order. Keep ancestor headings and introductions
 * alongside the selected sections, with omission visible within the budget. */
export function documentWindow(
  text: string,
  sections: readonly DocumentSection[],
  primary: TextAnchor,
  secondary: TextAnchor | undefined,
  budget: number,
  covered: TextAnchor[] = [],
): { excerpt: string; truncated: boolean } {
  if (text.length <= budget) return { excerpt: text, truncated: false };
  if (sections.length === 1) {
    const w = windowAt(text, primary.start, primary.end, budget);
    covered.push({ start: w.start, end: w.end });
    return w;
  }

  const included = new Map<DocumentSection, TextAnchor | undefined>();
  for (const anchor of secondary ? [primary, secondary] : [primary]) {
    const section = sectionAt(sections, anchor.start);
    included.set(section, anchor);
    for (let parent = section.parent; parent; parent = parent.parent) {
      if (!included.has(parent) && text.slice(parent.start, parent.end).trim())
        included.set(parent, undefined);
    }
  }
  function midpoint(start: number, end: number): number {
    return textBoundary(text, Math.floor((start + end) / 2));
  }
  const entries = [...included]
    .sort(([a], [b]) => a.start - b.start)
    .map(([section, anchor], i, ordered) => {
      // A neighboring heading may contain the qualification for this section.
      // Let each match use the space around it, splitting gaps between matches.
      const previous = ordered[i - 1];
      const next = ordered[i + 1];
      const left = previous?.[0].end ?? 0;
      const right = next?.[0].start ?? text.length;
      const from = previous?.[1] ? midpoint(left, section.start) : left;
      const to = next?.[1] ? midpoint(section.end, right) : right;
      return {
        section, anchor, from, to,
        prefix: text
          .slice(section.start, anchor ? section.bodyStart : section.end)
          .trimEnd(),
        body: anchor ? text.slice(section.bodyStart, section.end).trimEnd() : "",
        start: (anchor?.start ?? section.bodyStart) - section.bodyStart,
        end: (anchor?.end ?? section.bodyStart) - section.bodyStart,
        headingStart: anchor ? anchor.start - section.start : 0,
        headingEnd: anchor ? anchor.end - section.start : 0,
        label:
          anchor && secondary
            ? `[line ${anchorLine(text, section, anchor)}]\n`
            : "",
      };
    });
  const separator = "\n…\n";
  const available =
    budget -
    (entries.length - 1) * separator.length -
    entries.reduce(
      (used, entry) =>
        used + entry.label.length + Number(!!entry.prefix && !!entry.body),
      0,
    );
  if (available < 1) return { excerpt: "", truncated: true };

  const prefixSizes = entries.map(({ prefix }) => prefix.length);
  const bodySizes = entries.map(({ body }) => body.length);
  const neighborSizes = entries.map(({ anchor, from, to, section }) =>
    anchor ? (section.start - from) + (to - section.end) : 0,
  );
  const total = (sizes: number[]): number => sizes.reduce((sum, size) => sum + size, 0);
  const bodyLength = total(bodySizes);
  const passageLength = bodyLength + total(neighborSizes);
  const prefixBudget = Math.min(
    total(prefixSizes),
    available - Math.min(passageLength, Math.ceil(available / 2)),
  );
  const prefixes = share(prefixSizes, prefixBudget);
  // Share space between matches first. Only their surplus can go to neighbors.
  const bodyBudget = available - prefixBudget;
  const bodies =
    bodyBudget <= bodyLength
      ? share(bodySizes, bodyBudget)
      : share(neighborSizes, bodyBudget - bodyLength).map(
          (extra, i) => bodySizes[i] + extra,
        );
  if (
    prefixes.some((cap, i) => cap === 0 && prefixSizes[i] > 0) ||
    bodies.some((cap, i) => cap === 0 && bodySizes[i] > 0)
  ) {
    return { excerpt: "", truncated: true };
  }
  const excerpts = entries.map(
    ({ section, anchor, from, to, prefix, body, start, end, headingStart, headingEnd, label }, i) => {
      const cap = prefixes[i] + bodies[i] + Number(!!prefix && !!body);
      if (anchor) {
        const fits = section.end - section.start + 2 <= cap;
        // Trailing whitespace or ellipses alone shouldn't displace the last
        // words of an otherwise complete section.
        if (!fits && prefix.length <= prefixes[i] && body.length <= bodies[i]) {
          covered.push({ start: section.start, end: section.end });
          return label + [prefix, body].filter(Boolean).join("\n");
        }
        const focus = fits ? section : anchor;
        const window = windowAt(text.slice(from, to), focus.start - from, focus.end - from, cap);
        const left = from + window.start;
        // Keep a preceding condition, but don't displace the match's own
        // text with just a clipped tail of the previous section.
        const includesPrevious =
          left < section.start && left <= sectionAt(sections, section.start - 1).start;
        if (fits || !prefix || left === section.start || includesPrevious) {
          covered.push({ start: left, end: from + window.end });
          return label + window.excerpt.trim();
        }
      }
      const headingIsMatch = start < 0;
      const context = windowAt(
        prefix,
        headingIsMatch ? headingStart : 0,
        headingIsMatch ? headingEnd : 0,
        prefixes[i],
      );
      covered.push({ start: section.start + context.start, end: section.start + context.end });
      // The heading is too far away to fit next to the match. Keep it
      // separately and let a match at the end reach the next condition.
      if (!anchor) return label + context.excerpt;
      const passage = windowAt(text.slice(section.bodyStart, to), start, end, bodies[i]);
      covered.push({ start: section.bodyStart + passage.start, end: section.bodyStart + passage.end });
      return label + [context.excerpt, passage.excerpt].filter(Boolean).join("\n");
    },
  );
  // Line labels and separators alone do not count as a readable excerpt.
  const visible = covered.some(r => r.end > r.start);
  return { excerpt: visible ? excerpts.join(separator) : "", truncated: true };
}

/** A synthesized preview may show two distant sections and their parents.
 * Continue at the first gap after the hit, then wrap to earlier omissions. */
export function unreadRanges(
  text: string, covered: TextAnchor[], primary: TextAnchor,
): TextAnchor[] {
  const gaps: TextAnchor[] = [];
  let from = 0;
  for (const { start, end } of covered.sort((a, b) => a.start - b.start)) {
    if (from < start && /\S/.test(text.slice(from, start))) gaps.push({ start: from, end: start });
    from = Math.max(from, end);
  }
  if (from < text.length && /\S/.test(text.slice(from))) gaps.push({ start: from, end: text.length });
  const after = gaps.findIndex(gap => gap.start >= primary.start);
  return after > 0 ? gaps.slice(after).concat(gaps.slice(0, after)) : gaps;
}

/** Prefer a complete line near the boundary. Even a very long line must
 * advance, without splitting the two code units of a surrogate pair. */
export function readRange(text: string, range: TextAnchor, budget: number): string {
  const { start, end } = range;
  if (end - start <= budget) return text.slice(start, end);
  let cut = start + budget;
  const newline = text.slice(start, cut).lastIndexOf("\n");
  if (newline >= budget / 2) cut = start + newline + 1;
  return text.slice(start, textBoundary(text, cut));
}
