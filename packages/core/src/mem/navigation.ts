import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import type { MemWarning } from "./types.js";

export function fingerprint(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 24);
}

export interface PageOptions {
  cwd?: string;
  limit?: number;
  /** Serialized row budget. The CLI also accounts for status and separators. */
  maxChars?: number;
  /** Charge page status too. Diagnostics are handled by the caller. */
  includeStatus?: boolean;
  continuation?: string;
}

export interface EvidencePage<T> {
  hits: T[];
  next?: string;
  truncated: boolean;
  incomplete: boolean;
  warnings: MemWarning[];
}

export interface PageItem<T> {
  hit: T;
  position: () => string;
}

/** Look ahead by one row. Final scope (such as volumes read) is known
 * only then. Fit the envelope from this page without rescanning sources. */
export function evidencePage<T, Header extends object>(
  rows: Iterable<PageItem<T>>,
  options: PageOptions,
  header: Header,
  warnings: MemWarning[],
): EvidencePage<T> & Header {
  const { limit = 10, maxChars = 3000 } = options;
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(maxChars) || maxChars < 0) {
    throw new RangeError("Use a positive page size and a non-negative character budget");
  }
  const items: PageItem<T>[] = [];
  let remaining = maxChars;
  let unseen: PageItem<T> | undefined;
  for (const row of rows) {
    const size = JSON.stringify(row.hit).length + (items.length ? 1 : 0);
    if (items.length === limit || size > remaining) {
      unseen = row;
      break;
    }
    items.push(row);
    remaining -= size;
  }
  const incomplete = warnings.length > 0;
  for (;;) {
    const status = {
      ...header,
      incomplete,
      truncated: !!unseen,
      ...(items.length && unseen ? { next: unseen.position() } : {}),
    };
    if (
      !options.includeStatus ||
      !items.length ||
      JSON.stringify({ ...status, hits: [], warnings: [] }).length <= remaining
    )
      return { ...status, hits: items.map((item) => item.hit), warnings };
    unseen = items[items.length - 1];
    items.pop();
    remaining += JSON.stringify(unseen.hit).length + (items.length ? 1 : 0);
  }
}

/** Plans, the catalog and volume navigation are separate from recall. Check
 * each component before even listing a directory or probing a missing file. */
export function projectEntry(
  root: string,
  relative: string,
): "file" | "directory" | "missing" | "unchecked" {
  let current = root;
  const parts = relative.split("/");
  if (
    parts.some(
      (part) =>
        !part || part === "." || part === ".." || part.toLowerCase() === ".git" || /[:\\\0]/.test(part),
    )
  )
    return "unchecked";
  try {
    for (const [i, part] of parts.entries()) {
      current = path.join(current, part);
      const info = fs.lstatSync(current);
      if (info.isDirectory()) {
        if (
          fs.lstatSync(path.join(current, ".git"), { throwIfNoEntry: false }) ||
          fs.lstatSync(path.join(current, ".trellis"), { throwIfNoEntry: false })
        )
          return "unchecked";
        continue;
      }
      if (i === parts.length - 1 && info.isFile()) return "file";
      return "unchecked";
    }
    return "directory";
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "ENOENT" ? "missing" : "unchecked";
  }
}
