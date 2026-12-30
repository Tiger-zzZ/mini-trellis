/**
 * Deterministic lexical helpers for unified recall.
 *
 * English is lower-cased with Unicode normalization. Chinese uses
 * `Intl.Segmenter` where the runtime has it, and always adds CJK bigrams so a
 * query term still matches when the segmenter splits a word — or when the
 * runtime has no segmenter at all, which is the fallback below Node's full-ICU
 * builds. No synonym table and no model call lives here.
 */

const CJK = /\p{Script=Han}/u;
const CJK_RUN = /\p{Script=Han}+/gu;

/** `Intl.Segmenter` exists on Node ≥ 16, but word granularity needs ICU data
 * that minimal builds omit. Probe once and remember. */
const segmenter: Intl.Segmenter | null = (() => {
  try {
    if (typeof Intl.Segmenter !== "function") return null;
    return new Intl.Segmenter("zh", { granularity: "word" });
  } catch {
    return null;
  }
})();

/** True when the runtime can segment Chinese words. Exposed for diagnostics. */
export function segmenterAvailable(): boolean {
  return segmenter !== null;
}

export function normalize(text: string): string {
  return text.normalize("NFKC").toLowerCase();
}

/** Overlapping bigrams of a CJK run, so 幂等 matches inside 幂等性. */
function cjkBigrams(run: string): string[] {
  const grams: string[] = [];
  const chars = Array.from(run);
  for (let i = 1; i < chars.length; i++) grams.push(chars[i - 1] + chars[i]);
  return grams;
}

function chineseKeywords(run: string): string[] {
  const words: string[] = [];
  for (const span of run.split(/有什么|什么|怎么|如何|哪些|是否/u)) {
    if (!segmenter || span.length <= 3) {
      words.push(span);
      continue;
    }
    // ICU also returns adjacent single Han characters for technical terms.
    // Keep that span together; its overlapping bigrams are optional matches.
    let singles = "";
    for (const { segment } of segmenter.segment(span)) {
      if (segment.length === 1) singles += segment;
      else {
        words.push(singles, segment);
        singles = "";
      }
    }
    words.push(singles);
  }
  return words;
}

/** Raw tokens retain exact matches; coverage uses keywords, not optional bigrams. */
export function analyzeQuery(query: string): {
  tokens: string[];
  required: string[];
  terms: string[];
} {
  // Keep punctuation inside project identifiers and paths. A surrounding
  // quote or sentence terminator shouldn't change an exact lookup.
  const parts = normalize(query).split(/\s+/u).flatMap(part => {
    const bare = part.replace(/^[`"'“‘「【(<[]+|[`"'”’」】)>\].:,;!?。、]+$/gu, "");
    if (/\.mdx?$/.test(bare)) return [bare];
    return part.split(/[,;!?。、`"'“”‘’「」【】()[\]{}<>]+/u)
      .map(token => token.replace(/[.:]+$/u, ""));
  });
  const tokens = [...new Set(parts.filter(Boolean))];
  const terms = new Set<string>();
  const keywords = new Set<string>();
  for (const token of tokens) {
    terms.add(token);
    if (!CJK.test(token) || Array.from(token).length === 1) {
      keywords.add(token);
      continue;
    }
    const words: string[] = [];
    for (const part of token.split(/(\p{Script=Han}+)/u)) {
      if (CJK.test(part)) words.push(...chineseKeywords(part));
      // Keep embedded identifiers such as TASK-4419 and foo_bar intact.
      else words.push(...(part.match(/[\p{L}\p{N}_]+(?:[-./:#@][\p{L}\p{N}_]+)*/gu) ?? []));
    }
    const pathQuery = /\.mdx?$/.test(token);
    if (pathQuery) keywords.add(token);
    const meaningful = words.filter(Boolean);
    for (const [i, word] of meaningful.entries()) {
      // Keep single qualifiers in 税A and 税5. A single character between
      // words in a longer phrase can be a connective (Transco的Timeline).
      if (i > 0 && i + 1 < meaningful.length &&
          /^\p{Script=Han}$/u.test(word) && !/\d/u.test(token)) continue;
      terms.add(word);
      if (!pathQuery) keywords.add(word);
    }
    for (const run of token.match(CJK_RUN) ?? [])
      for (const gram of cjkBigrams(run)) terms.add(gram);
  }
  return { tokens, terms: [...terms], required: keywords.size ? [...keywords] : tokens };
}

export function queryTerms(query: string): string[] {
  return analyzeQuery(query).terms;
}

/** Look for an identifier as a unit, including when embedded in Chinese.
 * Use the same boundaries for candidate scoring and source offsets. */
export function termIndexOf(hay: string, term: string, from = 0): number {
  let at = hay.indexOf(term, from);
  if (at < 0 || !(/\d/u.test(term) || /^[a-z]$/u.test(term))) return at;
  while (at >= 0) {
    const end = at + term.length;
    if (
      !/[a-z0-9_]/.test(hay.charAt(at - 1)) &&
      !/[a-z0-9_]/.test(hay.charAt(end)) &&
      !/(?:[a-z0-9]-|\d\.)$/.test(hay.slice(Math.max(0, at - 2), at)) &&
      !/^(?:-[a-z0-9]|\.\d)/.test(hay.slice(end, end + 2))
    ) return at;
    at = hay.indexOf(term, at + 1);
  }
  return -1;
}

export interface TermHit {
  term: string;
  /** Lower index is a stronger match: full token before bigram. */
  strength: number;
}

/**
 * Terms from `terms` that occur in `text`, each with the strength of its
 * strongest occurrence. `text` is normalized the same way as the query.
 */
export function matchTerms(text: string, terms: readonly string[]): TermHit[] {
  const hay = normalize(text);
  const hits: TermHit[] = [];
  terms.forEach((term, strength) => {
    if (termIndexOf(hay, term) >= 0) hits.push({ term, strength });
  });
  return hits;
}

/** Keep a body match when distinct bigrams cover at least half of a Chinese
 * query token. A single shared word cannot displace an exact title. */
export function hasCjkBigramCoverage(
  required: readonly string[],
  bodyTerms: ReadonlySet<string>,
): boolean {
  return required.some((term) => {
    if (/[^\p{Script=Han}\p{P}\p{S}]/u.test(term)) return false;
    const matched = new Set<string>();
    let length = 0;
    let covered = 0;
    for (const run of term.match(CJK_RUN) ?? []) {
      length += Array.from(run).length;
      let last = -2;
      for (const [index, gram] of cjkBigrams(run).entries()) {
        if (!bodyTerms.has(gram)) continue;
        matched.add(gram);
        covered += index === last + 1 ? 1 : 2;
        last = index;
      }
    }
    return matched.size >= 2 && covered * 2 >= length;
  });
}

export interface TextWindow {
  excerpt: string;
  truncated: boolean;
  /** Original UTF-16 offsets, never normalized-text positions. */
  start: number;
  end: number;
  anchorStart: number;
  anchorEnd: number;
}

const graphemes = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : undefined;

/** Keep both halves of a cut on the same grapheme boundary. The ASCII fast
 * path also avoids segmenting an entire large source to cut an ordinary line. */
export function textBoundary(text: string, at: number, forward = false): number {
  if (at <= 0 || at >= text.length) return at;
  if (text.charCodeAt(at) < 128 && text.charCodeAt(at - 1) < 128 &&
      !(text[at - 1] === "\r" && text[at] === "\n")) return at;
  const cluster = graphemes?.segment(text).containing(at);
  if (cluster) {
    if (cluster.index === at) return at;
    return forward ? cluster.index + cluster.segment.length : cluster.index;
  }
  if (/[\uDC00-\uDFFF]/.test(text[at])) return forward ? at + 1 : at - 1;
  return at;
}

/** Map normalized graphemes back to the original source for citations. */
function mappedText(text: string): {
  hay: string;
  starts: number[];
  ends: number[];
} {
  const hay = normalize(text);
  if (hay.length === text.length && hay === text.toLowerCase())
    return { hay, starts: [], ends: [] };
  const starts: number[] = [];
  const ends: number[] = [];
  const normalized: string[] = [];
  const append = (segment: string, index: number): void => {
    const value = normalize(segment);
    normalized.push(value);
    // The map is indexed by UTF-16 code units, including both halves of a pair.
    for (let units = value.length; units > 0; units--) {
      starts.push(index);
      ends.push(index + segment.length);
    }
  };
  if (graphemes) {
    for (const chunk of graphemes.segment(text)) append(chunk.segment, chunk.index);
  } else {
    for (const match of text.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) append(match[0], match.index);
  }
  return { hay: normalized.join(""), starts, ends };
}

/** Expand an original-source anchor, counting ellipses in the hard budget. */
export function windowAt(
  text: string,
  anchorStart: number,
  anchorEnd: number,
  maxChars: number,
): TextWindow {
  const budget = Math.max(0, Math.floor(maxChars));
  const a = Math.max(0, Math.min(text.length, anchorStart));
  const b = Math.max(a, Math.min(text.length, anchorEnd));
  if (text.length <= budget) {
    return {
      excerpt: text,
      truncated: false,
      start: 0,
      end: text.length,
      anchorStart: a,
      anchorEnd: b,
    };
  }
  const body = Math.max(0, budget - 2);
  const span = Math.min(body, b - a);
  let start = Math.min(
    Math.max(0, a - Math.floor((body - span) / 2)),
    Math.max(0, text.length - body),
  );
  let end = start + body;
  start = textBoundary(text, start, true);
  end = Math.max(start, textBoundary(text, end));
  const excerpt = start === end ? "" : (
    (start > 0 ? "…" : "") +
    text.slice(start, end) +
    (end < text.length ? "…" : "")
  ).slice(0, budget);
  return { excerpt, truncated: true, start, end, anchorStart: a, anchorEnd: b };
}

/** Choose the densest distinct-term cluster, with all offsets in source text. */
export function excerptAround(
  text: string,
  terms: readonly string[],
  maxChars: number,
  find = termIndexOf,
): TextWindow {
  const { hay, starts, ends } = mappedText(text);
  // A single-term query already has maximum coverage on its first hit.
  if (terms.length === 1 && terms[0]) {
    const at = find(hay, terms[0]);
    if (at < 0) return windowAt(text, 0, 0, maxChars);
    const end = at + terms[0].length;
    return windowAt(text, starts[at] ?? at, ends[end - 1] ?? end, maxChars);
  }
  const positions: { start: number; end: number; term: string }[] = [];
  for (const term of terms) {
    if (!term) continue;
    let from = 0;
    for (;;) {
      const at = find(hay, term, from);
      if (at < 0) break;
      positions.push({
        start: starts[at] ?? at,
        end: ends[at + term.length - 1] ?? at + term.length,
        term,
      });
      from = at + Math.max(1, term.length);
    }
  }
  positions.sort((a, b) => a.start - b.start || a.end - b.end);
  const counts = new Map<string, number>();
  let left = 0;
  let ids = 0;
  let bestIds = 0;
  let bestCount = -1;
  let anchorStart = positions[0]?.start ?? 0;
  let anchorEnd = positions[0]?.end ?? 0;
  for (let right = 0; right < positions.length; right++) {
    const here = positions[right];
    if (!here) continue;
    if (!counts.has(here.term) && /\d/.test(here.term)) ids++;
    counts.set(here.term, (counts.get(here.term) ?? 0) + 1);
    while (
      left < right &&
      here.end - (positions[left]?.start ?? here.start) >
        Math.max(1, maxChars - 2)
    ) {
      const gone = positions[left++];
      if (!gone) break;
      const n = (counts.get(gone.term) ?? 1) - 1;
      if (n) counts.set(gone.term, n);
      else {
        counts.delete(gone.term);
        if (/\d/.test(gone.term)) ids--;
      }
    }
    if (ids > bestIds || (ids === bestIds && counts.size > bestCount)) {
      bestIds = ids;
      bestCount = counts.size;
      anchorStart = positions[left]?.start ?? here.start;
      anchorEnd = here.end;
    }
  }
  return windowAt(text, anchorStart, anchorEnd, maxChars);
}
