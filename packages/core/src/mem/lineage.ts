/**
 * Local knowledge-lineage marks for Markdown notes.
 *
 * Strict, bounded parsing only — no YAML library and no network. Recognizes
 * `status: superseded` and `superseded_by: <repo-relative path>` in YAML
 * front matter or as ATX-heading / bare lines in a short preamble.
 *
 * An invalid, missing, escaping, or self `superseded_by` target is not
 * followed. `status: superseded` alone still marks the note. One file parse
 * does not walk a successor chain.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { allowedDocPath, readDocText, type DocSources } from "./docs.js";
import type { LineageFault, MemWarning } from "./types.js";

export interface DocLineage {
  /** True when the note is marked superseded by a recognized convention. */
  superseded: boolean;
  /**
   * Repo-relative posix path of the successor when `superseded_by` resolves
   * to a different allowed in-project Markdown file. Omitted otherwise.
   */
  supersededBy?: string;
  /** Why a declared target was not followed. Omitted when the mark is usable. */
  fault?: LineageFault;
}

interface RawMark {
  statusSuperseded: boolean;
  supersededByRaw?: string;
  supersededByLine?: number;
}

function relPosix(root: string, abs: string): string {
  return path.relative(root, abs).split(path.sep).join("/");
}

function sourcePosix(sourceRel: string | undefined): string | undefined {
  if (!sourceRel) return undefined;
  const normalized = sourceRel.split(/[/\\]/).join("/");
  return normalized || undefined;
}

/** Unquoted or simply-quoted scalar; reject anything nested or multi-line. */
function scalar(raw: string): string | undefined {
  const t = raw.trim();
  if (!t) return undefined;
  if (
    (t.startsWith('"') && t.endsWith('"')) ||
    (t.startsWith("'") && t.endsWith("'"))
  ) {
    const inner = t.slice(1, -1);
    if (!inner || /[\r\n]/.test(inner)) return undefined;
    return inner;
  }
  if (/[#:{}[\],]|^\s|\s$/.test(t) || /\s{2,}/.test(t)) return undefined;
  return t;
}

const STATUS_RE = /^(#{1,6}\s+)?status:\s*(.+)$/i;
const SUPERSEDED_BY_RE = /^(#{1,6}\s+)?superseded_by:\s*(.+)$/i;

function applyLine(mark: RawMark, line: string, number: number): void {
  // Nested keys stay inside their parent. They do not retarget the whole note.
  if (/^\s/.test(line)) return;
  const trimmed = line.trim();
  if (!trimmed) return;
  const status = STATUS_RE.exec(trimmed);
  if (status) {
    const value = scalar(status[2] ?? "");
    if (value?.toLowerCase() === "superseded") mark.statusSuperseded = true;
    return;
  }
  const by = SUPERSEDED_BY_RE.exec(trimmed);
  if (by) {
    const value = scalar(by[2] ?? "");
    if (value) {
      mark.supersededByRaw = value;
      mark.supersededByLine = number;
    }
  }
}

/** Only a delimited header is metadata. A horizontal rule alone must not
 * turn later body examples into lineage declarations. */
export function frontMatterEnd(text: string): number {
  const start = /^\uFEFF?---[ \t]*\r?\n/.exec(text);
  if (!start) return 0;
  const close = /^---[ \t]*\r?$/gm;
  close.lastIndex = start[0].length;
  return close.test(text) ? close.lastIndex : 0;
}

/** Scan complete lines in the preamble. Stop at the
 * first ordinary body line, including after a front-matter block. */
export function parseLineageMarks(text: string): RawMark {
  const mark: RawMark = { statusSuperseded: false };
  const source = text.replace(/^\uFEFF/, "");
  const end = frontMatterEnd(source);
  let number = 0;
  for (const match of source.matchAll(/[^\n]*\n|[^\n]+$/g)) {
    number++;
    const line = match[0].trimEnd();
    if (match.index < end) {
      applyLine(mark, line, number);
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (STATUS_RE.test(trimmed) || SUPERSEDED_BY_RE.test(trimmed)) {
      applyLine(mark, line, number);
      continue;
    }
    if (/^#{1,6}\s+superseded\s*$/i.test(trimmed)) continue;
    break;
  }
  return mark;
}

export function escapesProject(raw: string): boolean {
  return (
    /:\/\//.test(raw) ||
    raw.startsWith("/") ||
    raw.startsWith("~") ||
    path.isAbsolute(raw) ||
    raw.split(/[/\\]/).includes("..")
  );
}

/**
 * Resolve `superseded_by` to an allowed in-project Markdown path, or ignore it.
 * Does not check self-reference; callers compare the result with the source.
 */
export function resolveSupersededBy(
  root: string,
  raw: string,
): string | undefined {
  if (!raw || escapesProject(raw))
    return undefined;
  const normalized = raw.split(/[/\\]/).join("/");
  if (!normalized || normalized === ".") return undefined;
  const abs = path.resolve(root, normalized);
  const real = allowedDocPath(root, abs);
  if (!real) return undefined;
  try {
    if (!fs.statSync(real).isFile()) return undefined;
  } catch {
    return undefined;
  }
  return relPosix(root, real);
}

/** Parse lineage for one document. Does not read the successor. */
export function parseDocLineage(
  text: string,
  root: string,
  sourceRel?: string,
): DocLineage {
  return resolveMark(parseLineageMarks(text), root, sourceRel);
}

function resolveMark(mark: RawMark, root: string, sourceRel?: string): DocLineage {
  if (!mark.supersededByRaw) {
    return mark.statusSuperseded
      ? { superseded: true }
      : { superseded: false };
  }
  if (escapesProject(mark.supersededByRaw)) {
    return {
      superseded: mark.statusSuperseded,
      fault: "escapes-project",
    };
  }
  const successor = resolveSupersededBy(root, mark.supersededByRaw);
  if (!successor) {
    return {
      superseded: mark.statusSuperseded,
      fault: "missing-target",
    };
  }
  if (successor === sourcePosix(sourceRel)) {
    return {
      superseded: mark.statusSuperseded,
      fault: "self",
    };
  }
  return { superseded: true, supersededBy: successor };
}

export type ChainEnd = { current: string } | { fault: LineageFault };

/** Cache the end of a verified chain for this query only. For a cycle each
 * starting note still reports its own direct edge, never a current rule. */
export function followLineage(
  declaration: RawMark,
  rel: string,
  discovery: DocSources,
  warnings: MemWarning[],
  onCurrent: (path: string, body: string) => void,
  endings?: Map<string, ChainEnd>,
): DocLineage {
  const start = resolveMark(declaration, discovery.root, rel);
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
        return { superseded: bounded || declaration.statusSuperseded, fault };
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
