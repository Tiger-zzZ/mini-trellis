import * as fs from "node:fs";
import * as path from "node:path";

import { linkedPaths, readRegularFile } from "./docs.js";
import { fencedLines } from "./document-evidence.js";
import { frontMatterEnd } from "./lineage.js";
import { projectEntry } from "./navigation.js";
import type { MemWarning } from "./types.js";

export const CATALOG = ".trellis/index.md";
const WORK = ".trellis/work";

/** Mirror the original paths listed by task_record.py. Never execute a
 * project's scripts or admit plans, sidecars or the catalog to normal recall. */
export function reviewSources(
  root: string,
  warnings: MemWarning[],
  visit: (relative: string, text: string) => void,
  cancelled?: (relative: string) => boolean,
): void {
  function skipped(file: string): void {
    warnings.push({
      code: "review-source-unreadable",
      message: "Could not check " + file + ". Inspect the original.",
    });
  }
  function read(file: string): void {
    const kind = projectEntry(root, file);
    if (kind === "missing" && file === CATALOG) return;
    if (kind !== "file") return skipped(file);
    const text = readRegularFile(path.join(root, file), file, warnings, "strict");
    if (text !== undefined) visit(file, text);
  }
  if (cancelled?.(CATALOG)) return;
  read(CATALOG);
  const kind = projectEntry(root, WORK);
  if (kind === "missing") return;
  if (kind !== "directory") return skipped(WORK);
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(path.join(root, WORK), { withFileTypes: true });
  } catch {
    return skipped(WORK);
  }
  for (const entry of entries) {
    const file = WORK + "/" + entry.name;
    if (cancelled?.(file)) return;
    if (entry.isSymbolicLink()) {
      skipped(file);
    } else if (entry.isDirectory()) {
      read(file + "/task_plan.md");
    } else if (/\.md$/i.test(entry.name)) {
      read(file);
    }
  }
}

export interface Citation {
  kind: "link" | "catalog" | "mention" | "superseded_by";
  path: string;
  line: number;
  target: string;
  fragment?: string;
}

/** Fenced examples can show either a fictitious link or a complete old rule.
 * Preserve newlines so the evidence always points into the original. */
export function reviewText(text: string): string {
  const end = frontMatterEnd(text);
  if (end) text = text.slice(0, end).replace(/[^\n]/g, "") + text.slice(end);
  if (!text.includes("```") && !text.includes("~~~") && !text.includes("<!--")) return text;
  const fenced = fencedLines();
  return text
    .replace(/[^\r\n]+/g, (line) => (fenced(line) ? "" : line))
    .replace(/<!--[\s\S]*?-->/g, (block) => block.replace(/[^\n]/g, " "));
}

export function* citations(root: string, file: string, body: string, focus: string): Generator<Citation> {
  const catalog = file === CATALOG;
  const base = path.join(root, catalog ? "index.md" : file);
  let line = 0;
  for (const raw of body.split("\n")) {
    line++;
    const text = raw.trim();
    if (catalog) {
      const item = /^[-*+]\s+`?(.+?\.mdx?)`?\s+[—-]\s+.+$/i.exec(text);
      if (item && !item[1].startsWith("[")) {
        const target = path.posix.normalize(item[1]);
        if (target !== ".." && !target.startsWith("../") && !path.posix.isAbsolute(target))
          yield { kind: "catalog", path: file, line, target };
        continue;
      }
    }
    if (text.includes("](")) {
      const prose = text.replace(/(`+)[^`\n]*?\1/g, " ");
      for (const link of linkedPaths(root, base, prose, "review")) {
        const target = path.relative(root, link.file).split(path.sep).join("/");
        if (target !== focus && (file !== focus || !/\.mdx?$/i.test(target))) continue;
        if (link.start > 0 && prose[link.start - 1] === "!") continue;
        yield { kind: catalog ? "catalog" : "link", path: file, line, target, fragment: link.fragment };
      }
    }
    if (file !== focus && text.includes("`" + focus + "`"))
      yield { kind: "mention", path: file, line, target: focus };
  }
}
