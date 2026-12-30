import * as fs from "node:fs";
import * as path from "node:path";
import { documentSections } from "./document-evidence.js";
import { readDocText, resolveProjectRoot } from "./docs.js";
import { windowAt } from "./lexical.js";
import {
  evidencePage,
  fingerprint,
  projectEntry,
  type EvidencePage,
  type PageItem,
  type PageOptions,
} from "./navigation.js";
import type { MemWarning } from "./types.js";

const WORKSPACE = ".trellis/workspace";

export interface JournalOptions extends PageOptions {
  /** Workspace directory name. Optional when there is only one workspace. */
  developer?: string;
  volume?: number;
  session?: number;
}

export interface JournalEntry {
  session: number;
  title: string;
  titleTruncated?: boolean;
  date?: string;
  path: string;
  line: number;
  endLine: number;
}

export interface JournalResult extends EvidencePage<JournalEntry> {
  scope: { developer?: string; volumes: number; volumesRead: number };
}

function entries(root: string, dir: string, warnings: MemWarning[]): fs.Dirent[] {
  const kind = projectEntry(root, dir);
  if (kind === "missing") return [];
  if (kind === "directory") {
    try {
      return fs.readdirSync(path.join(root, dir), { withFileTypes: true });
    } catch {
      // The directory became unreadable between inspection and enumeration.
    }
  }
  warnings.push({ code: "journal-unreadable", message: "Could not list " + dir });
  return [];
}

/** Derive events directly from the append-only volumes. The recorder's
 * full index also serves recovery, so browsing never reads or rewrites it. */
export function listJournal(options: JournalOptions = {}): JournalResult {
  const { root } = resolveProjectRoot(options.cwd ?? process.cwd());
  const scope: JournalResult["scope"] = { volumes: 0, volumesRead: 0 };
  const warnings: MemWarning[] = [];
  function empty(code?: string, message?: string): JournalResult {
    if (code && message) warnings.push({ code, message });
    return { scope, hits: [], truncated: false, incomplete: warnings.length > 0, warnings };
  }

  for (const n of [options.session, options.volume]) {
    if (n !== undefined && (!Number.isSafeInteger(n) || n <= 0))
      return empty("journal-invalid-selector", "Choose a positive session or volume number.");
  }
  const folders = entries(root, WORKSPACE, warnings).filter((e) => {
    if (e.name.startsWith(".")) return false;
    if (e.isSymbolicLink() && !options.developer)
      warnings.push({
        code: "journal-unreadable",
        message: "Skipped symbolic link " + WORKSPACE + "/" + e.name,
      });
    return e.isDirectory();
  });
  let developer = options.developer;
  if (developer === undefined) {
    if (folders.length > 1)
      return empty("journal-developer-required", "Choose --developer <name> from " + WORKSPACE);
    developer = folders[0]?.name;
  }
  if (!developer && !options.continuation && options.developer === undefined) return empty();
  if (!developer || !folders.some((e) => e.name === developer))
    return empty("journal-developer-unavailable", "Choose an existing directory in " + WORKSPACE);
  scope.developer = developer;
  const dir = WORKSPACE + "/" + developer;
  const volumes: number[] = [];
  for (const entry of entries(root, dir, warnings)) {
    const match = /^journal-([1-9]\d*)\.md$/.exec(entry.name);
    if (!entry.name.startsWith("journal-") || !entry.name.endsWith(".md")) continue;
    if (!match || !entry.isFile() || !Number.isSafeInteger(Number(match[1]))) {
      warnings.push({
        code: "journal-unreadable",
        message: "Skipped unsupported volume " + dir + "/" + entry.name,
      });
      continue;
    }
    volumes.push(Number(match[1]));
  }
  volumes.sort((a, b) => b - a);
  scope.volumes = volumes.length;

  // Point at the first unseen original, not its ordinal in a changing list.
  // A new append or rotation should not shift the rest of a reader's page.
  const anchor = options.continuation?.split(".");
  let resume = anchor !== undefined;
  function* events(): Generator<PageItem<JournalEntry>> {
    for (const volume of volumes) {
      if (options.volume !== undefined && options.volume !== volume) continue;
      if (resume && Number(anchor?.[0]) !== volume) continue;
      const file = dir + "/journal-" + volume + ".md";
      scope.volumesRead++;
      const text = readDocText(root, path.join(root, file), warnings);
      if (text === undefined) continue;
      function uncertain(line: number): void {
        warnings.push({
          code: "journal-invalid-session",
          message: "Check the session boundary at " + file + ":" + line,
        });
      }
      const headings = documentSections(text, uncertain).flatMap(section => {
        if (section.level !== 2 || !/^Session\b.*:/.test(section.title ?? "")) return [];
        const match = /^Session (\d+):\s*(.*)$/.exec(section.title ?? "");
        if (!match || !Number.isSafeInteger(Number(match[1])) || !Number(match[1])) {
          uncertain(section.line);
          return [];
        }
        return [{ section, session: Number(match[1]), name: match[2] }];
      });
      const lines = text.split("\n").length - Number(text.endsWith("\n"));
      for (let i = headings.length - 1; i >= 0; i--) {
        const { section, session, name } = headings[i];
        if (options.session !== undefined && options.session !== session) continue;
        if (resume && section.line !== Number(anchor?.[1])) continue;
        const end = headings[i + 1]?.section;
        const position = (): string =>
          volume +
          "." +
          section.line +
          "." +
          fingerprint(
            JSON.stringify([
              root,
              file,
              options.volume,
              options.session,
              section.line,
              text.slice(section.start, end?.start).trimEnd(),
            ]),
          );
        if (resume && position() !== options.continuation) return;
        resume = false;
        const header = text.slice(section.bodyStart, section.end);
        const date = /^\*\*Date\*\*:[ \t]*(\d{4}-\d\d-\d\d)[ \t]*\r?$/m.exec(header)?.[1];
        const title = windowAt(name, 0, 0, 180);
        const hit: JournalEntry = {
          path: file,
          session,
          line: section.line,
          endLine: end ? end.line - 1 : lines,
          ...(date ? { date } : {}),
          title: title.excerpt,
          ...(title.truncated ? { titleTruncated: true } : {}),
        };
        yield { hit, position };
      }
    }
  }
  const result = evidencePage(events(), options, { scope }, warnings);
  if (resume)
    return empty(
      "journal-page-invalid",
      "The journal position changed or is invalid. Repeat without --continue.",
    );
  return result;
}
