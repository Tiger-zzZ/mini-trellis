/**
 * Project document discovery for unified recall.
 *
 * Scope (plan §4B), applied without any user configuration:
 *   - `.trellis/spec|research|workspace` Markdown, read even when gitignored
 *   - root `README*.md`, `AGENTS.md`, `CLAUDE.md`
 *   - `docs/` and `doc/` Markdown and MDX, read as text
 *   - one bounded level of in-repo relative Markdown links
 *
 * Ordinary documents honor `.gitignore`; `.trellis` is always read but its
 * `.runtime` directory, scripts, and secret-looking files are not. A non-git
 * project uses the working directory plus a fixed set of excluded directories.
 * Running from a repository subdirectory resolves the same root.
 *
 * Every bound is a hard cap. Hitting one is reported as an incomplete search —
 * it is never silently presented as "no documents".
 */

import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import type { MemWarning } from "./types.js";

/** Internal caps. Large enough for the measured corpus; raised only with data. */
const MAX_FILES = 1000;
const MAX_LINK_EXPANSIONS = 200;
export const MAX_FILE_BYTES = 1_000_000;
const MAX_SCAN_DEPTH = 8;
const ROOT_README = /^README.*\.md$/i;
const KNOWLEDGE_PATH = /^\.trellis\/(spec|research|workspace)\//;
const MAX_ENTRIES = 10_000;
const MAX_SCAN_MS = 5000;

const MARKDOWN_EXT = new Set([".md", ".mdx"]);

/** Directories never descended into, git or not. */
const EXCLUDED_DIRS = new Set([
  "node_modules",
  "dist",
  "build",
  "coverage",
  "out",
  ".git",
  ".runtime",
  "__pycache__",
  ".venv",
  "venv",
]);

/** File names that look like secrets. Never read, even inside `.trellis`. */
const SECRET_NAMES = /(?:^|.*\.)(?:env|pem|key|crt|p12|pfx|keystore)$/i;

/** Optional routes for documents reached through a symlink or a Markdown link. */
export interface DocRoute {
  alias?: string;
  linkedFrom?: string;
}

export interface DiscoveredDoc extends DocRoute {
  /** Absolute path. */
  filePath: string;
  /** Path relative to the project root, posix separators. */
  relPath: string;
  /** Where the discovery came from. */
  origin: "trellis" | "root" | "docs" | "link";
  /** True when the file lives under a `research/archive` directory. */
  archived: boolean;
  /** Byte size, capped at what was actually read. */
  bytes: number;
}

export interface DocSources {
  root: string;
  find(rel: string, route?: DocRoute): DiscoveredDoc | undefined;
  /** Existing paths whose size or partial discovery prevented verification. */
  unverified?: ReadonlySet<string>;
}

export interface DocDiscovery {
  root: string;
  /** True when `root` is inside a git work tree. */
  git: boolean;
  docs: DiscoveredDoc[];
  warnings: MemWarning[];
}

/**
 * Resolve the project root for `start`.
 *
 * Use the nearest initialized `.trellis` project, stopping at an independent
 * Git root. Uninitialized repositories use their Git root; non-Git directories
 * without an initialized ancestor stay at `start`. Neighboring worktrees and
 * nested independent repositories never inherit parent project memory.
 */
export function resolveProjectRoot(start: string): {
  root: string;
  git: boolean;
} {
  const abs = path.resolve(start);
  let realStart: string;
  try {
    realStart = fs.realpathSync(abs);
  } catch {
    return { root: abs, git: false };
  }
  let gitRoot: string | undefined;
  try {
    const out = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd: realStart,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 2000,
    }).trim();
    const real = fs.realpathSync(out);
    if (realStart === real || realStart.startsWith(real + path.sep))
      gitRoot = real;
  } catch {
    // Non-Git projects still share the nearest initialized memory directory.
  }
  let current = realStart;
  for (;;) {
    try {
      if (fs.lstatSync(path.join(current, ".trellis")).isDirectory()) {
        return { root: current, git: gitRoot !== undefined };
      }
    } catch {
      // No initialized project at this level.
    }
    if (current === gitRoot) return { root: current, git: true };
    const marker = path.join(current, ".git");
    if (fs.existsSync(marker)) {
      // An empty .git mount is a boundary, but contains no repository.
      const repo = fs.statSync(marker, { throwIfNoEntry: false });
      const root =
        repo?.isFile() || fs.existsSync(path.join(marker, "HEAD"))
          ? current
          : realStart;
      return { root, git: gitRoot !== undefined };
    }
    const parent = path.dirname(current);
    if (parent === current) return { root: realStart, git: false };
    current = parent;
  }
}

interface IgnoreChecker {
  (rel: string): boolean;
  prime(rels: string[]): void;
}

/** Batch directory entries through Git; failures skip ordinary sources. */
function gitIgnoreChecker(
  root: string,
  git: boolean,
  warnings: MemWarning[],
): IgnoreChecker {
  const cache = new Map<string, boolean>();
  const prime = (rels: string[]): void => {
    if (!git) return;
    const pending = [...new Set(rels)].filter(rel => !cache.has(rel));
    if (!pending.length) return;
    try {
      const res = spawnSync("git", ["check-ignore", "--stdin", "-z"], {
        cwd: root,
        input: pending.join("\0") + "\0",
        encoding: "utf8",
        maxBuffer: 4 * 1024 * 1024,
        timeout: 2000,
      });
      if (res.error || (res.status !== 0 && res.status !== 1)) {
        throw new Error("Git ignore check failed");
      }
      const ignored = new Set(res.stdout.split("\0"));
      for (const rel of pending) cache.set(rel, ignored.has(rel));
    } catch {
      if (!warnings.some(w => w.code === "doc-ignore-unavailable")) {
        warnings.push({
          code: "doc-ignore-unavailable",
          message: "Git ignore check failed; ordinary source skipped",
        });
      }
      for (const rel of pending) cache.set(rel, true);
    }
  };
  return Object.assign((rel: string): boolean => {
    prime([rel]);
    return cache.get(rel) ?? false;
  }, { prime });
}

function isSecret(name: string): boolean {
  return SECRET_NAMES.test(name) || name.endsWith(".secret");
}

function relPosix(root: string, abs: string): string {
  return path.relative(root, abs).split(path.sep).join("/");
}

/** One policy for walking, linked documents and later ref expansion. */
export function allowedDocPath(root: string, abs: string): string | undefined {
  let real: string;
  try {
    real = fs.realpathSync(abs);
  } catch {
    return undefined;
  }
  const rel = relPosix(root, real);
  if (rel === ".." || rel.startsWith("../") || path.isAbsolute(rel))
    return undefined;
  const parts = rel.split("/");
  const knowledge =
    parts[0] === ".trellis" &&
    ["spec", "research", "workspace"].includes(parts[1] ?? "");
  if (
    parts.some(
      (part, i) =>
        EXCLUDED_DIRS.has(part) ||
        (part.startsWith(".") && !(knowledge && i === 0)),
    )
  )
    return undefined;
  if (
    !MARKDOWN_EXT.has(path.extname(real).toLowerCase()) ||
    isSecret(path.basename(real))
  )
    return undefined;
  return real;
}

/** Bound the actual read as well as discovery's stat; fail visibly on races. */
export function readDocText(
  root: string,
  file: string,
  warnings: MemWarning[],
): string | undefined {
  const real = allowedDocPath(root, file);
  if (!real || real !== file) {
    warnings.push({
      code: "doc-unreadable",
      message: "document moved outside its allowed source; search again",
    });
    return undefined;
  }
  let fd: number | undefined;
  try {
    fd = fs.openSync(real, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_FILE_BYTES) {
      warnings.push({
        code: "doc-too-large",
        message: `${relPosix(root, real)} is not a bounded regular document`,
      });
      return undefined;
    }
    const bytes = Buffer.alloc(MAX_FILE_BYTES + 1);
    let used = 0;
    while (used < bytes.length) {
      const n = fs.readSync(fd, bytes, used, bytes.length - used, null);
      if (!n) break;
      used += n;
    }
    if (used > MAX_FILE_BYTES) {
      warnings.push({
        code: "doc-too-large",
        message: `${relPosix(root, real)} grew beyond the document limit`,
      });
      return undefined;
    }
    return bytes.subarray(0, used).toString("utf8");
  } catch {
    warnings.push({
      code: "doc-unreadable",
      message: `${relPosix(root, real)} could not be read`,
    });
    return undefined;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

interface ScanState {
  root: string;
  ignored: IgnoreChecker;
  docs: DiscoveredDoc[];
  seen: Set<string>;
  warnings: MemWarning[];
  truncated: boolean;
  depthLimited: boolean;
  entries: number;
  deadline: number;
  directories: Set<string>;
}

function inspectDoc(
  root: string,
  abs: string,
  origin: DiscoveredDoc["origin"],
  ignored: IgnoreChecker,
  warnings: MemWarning[],
  unverified?: Set<string>,
): DiscoveredDoc | undefined {
  const real = allowedDocPath(root, abs);
  if (!real) return;
  const rel = relPosix(root, real);
  if (!KNOWLEDGE_PATH.test(rel) && ignored(rel)) return;
  let bytes = 0;
  try {
    const stat = fs.statSync(real);
    if (!stat.isFile()) return;
    bytes = stat.size;
  } catch {
    return;
  }
  if (bytes > MAX_FILE_BYTES) {
    unverified?.add(relPosix(root, abs));
    const message = `${rel} exceeds ${MAX_FILE_BYTES} bytes and was skipped`;
    if (!unverified || !warnings.some(w => w.code === "doc-too-large" && w.message === message))
      warnings.push({ code: "doc-too-large", message });
    return;
  }

  return {
    ...(abs !== real ? { alias: relPosix(root, abs) } : {}),
    filePath: real,
    relPath: rel,
    origin,
    archived:
      rel.startsWith(".trellis/research/archive/") ||
      /^\.trellis\/research\/(?:[^/]+\/)+legacy\//.test(rel),
    bytes,
  };
}

function consider(
  state: ScanState,
  abs: string,
  origin: DiscoveredDoc["origin"],
  linkedFrom?: string,
): void {
  if (Date.now() > state.deadline || state.docs.length >= MAX_FILES) {
    state.truncated = true;
    return;
  }
  const doc = inspectDoc(state.root, abs, origin, state.ignored, state.warnings);
  if (!doc || state.seen.has(doc.filePath)) return;
  if (linkedFrom) doc.linkedFrom = linkedFrom;
  state.seen.add(doc.filePath);
  state.docs.push(doc);
}

function isScanEntry(entry: fs.Dirent): boolean {
  return entry.isDirectory() || entry.isSymbolicLink() ||
    (entry.isFile() && MARKDOWN_EXT.has(path.extname(entry.name).toLowerCase()));
}

function hasSkippedMarkdown(
  state: ScanState,
  dir: string,
  bypassIgnore: boolean,
  probed = new Set<string>(),
): boolean {
  let entries: fs.Dirent[];
  try {
    const real = fs.realpathSync(dir);
    const relative = relPosix(state.root, real);
    if (
      relative === ".." ||
      relative.startsWith("../") ||
      path.isAbsolute(relative)
    )
      return false;
    if (state.directories.has(real) || probed.has(real)) return false;
    // Probing a deep alias does not scan the documents at its shallow path.
    probed.add(real);
    entries = fs.readdirSync(dir, { withFileTypes: true }).filter(isScanEntry);
  } catch {
    return true;
  }
  for (const entry of entries) {
    if (++state.entries > MAX_ENTRIES || Date.now() > state.deadline) {
      state.truncated = true;
      return true;
    }
    const abs = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      try {
        const real = fs.realpathSync(abs);
        const rel = path.relative(state.root, real);
        if (rel.startsWith("..") || path.isAbsolute(rel)) continue;
      } catch {
        continue;
      }
    }
    if (entry.isDirectory() || entry.isSymbolicLink()) {
      let stat: fs.Stats;
      try {
        stat = fs.statSync(abs);
      } catch {
        continue;
      }
      if (stat.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name)) continue;
        if (entry.name.startsWith(".") && entry.name !== ".trellis") continue;
        const rel = relPosix(state.root, abs);
        if (!bypassIgnore && state.ignored(rel)) continue;
        if (hasSkippedMarkdown(state, abs, bypassIgnore, probed)) return true;
        continue;
      }
    }
    if (!entry.isFile() && !entry.isSymbolicLink()) continue;
    if (!MARKDOWN_EXT.has(path.extname(entry.name).toLowerCase())) continue;
    const rel = relPosix(state.root, abs);
    if (!bypassIgnore && state.ignored(rel)) continue;
    return true;
  }
  return false;
}

/** Walk a directory, honoring exclusions. `trellis` bypasses gitignore. */
function walk(
  state: ScanState,
  dir: string,
  origin: DiscoveredDoc["origin"],
  depth: number,
  bypassIgnore: boolean,
): void {
  if (state.truncated) return;
  if (depth > MAX_SCAN_DEPTH) {
    state.depthLimited ||= hasSkippedMarkdown(state, dir, bypassIgnore);
    return;
  }
  let entries: fs.Dirent[];
  try {
    const real = fs.realpathSync(dir);
    const relative = relPosix(state.root, real);
    if (
      relative === ".." ||
      relative.startsWith("../") ||
      path.isAbsolute(relative)
    )
      return;
    if (state.directories.has(real)) return;
    state.directories.add(real);
    entries = fs.readdirSync(dir, { withFileTypes: true }).filter(isScanEntry);
  } catch {
    state.warnings.push({
      code: "doc-unreadable",
      message: `${relPosix(state.root, dir)} could not be scanned`,
    });
    return;
  }
  if (!bypassIgnore) {
    state.ignored.prime(entries.slice(0, Math.max(0, MAX_ENTRIES - state.entries))
      .map(entry => relPosix(state.root, path.join(dir, entry.name))));
  }
  for (const entry of entries) {
    if (state.truncated) return;
    if (++state.entries > MAX_ENTRIES || Date.now() > state.deadline) {
      state.truncated = true;
      return;
    }
    const abs = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      // Only follow a symlink when its target stays inside the project.
      let real: string;
      try {
        real = fs.realpathSync(abs);
      } catch {
        continue;
      }
      const rel = path.relative(state.root, real);
      if (rel.startsWith("..") || path.isAbsolute(rel)) continue;
    }
    if (entry.isDirectory() || entry.isSymbolicLink()) {
      let stat: fs.Stats;
      try {
        stat = fs.statSync(abs);
      } catch {
        continue;
      }
      if (stat.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name)) continue;
        if (entry.name.startsWith(".") && entry.name !== ".trellis") continue;
        const rel = relPosix(state.root, abs);
        if (!bypassIgnore && state.ignored(rel)) continue;
        walk(state, abs, origin, depth + 1, bypassIgnore);
        continue;
      }
    }
    if (!entry.isFile() && !entry.isSymbolicLink()) continue;
    if (!MARKDOWN_EXT.has(path.extname(entry.name).toLowerCase())) continue;
    const rel = relPosix(state.root, abs);
    if (!bypassIgnore && state.ignored(rel)) continue;
    consider(state, abs, origin);
  }
}

const LINK_RE = /\[[^\]\n]*\]\([ \t]*(?:<([^<>\r\n]+)>|([^<>\s)]+))(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'))?[ \t]*\)/g;

/** A linked label in a directory is useful for discovery, but is not itself
 * evidence that the directory contains the rule. */
export function indexProse(text: string): string {
  return text.replace(LINK_RE, " ");
}

/** Extract the same project-local Markdown edges for discovery and ref validation. */
function* linkedPaths(root: string, file: string, text: string): Generator<string> {
  for (const match of text.matchAll(LINK_RE)) {
    // Split before decoding so a literal %23 in a filename survives.
    const raw = (match[1] ?? match[2]).split(/[?#]/, 1)[0];
    if (!raw) continue;
    let target: string;
    try {
      target = decodeURIComponent(raw);
    } catch {
      continue; // A malformed escape invalidates only this destination.
    }
    if (/^(?:[a-z][a-z\d+.-]*:|[/\\])/i.test(target) || target.includes("\0")) continue;
    if (!MARKDOWN_EXT.has(path.extname(target).toLowerCase())) continue;
    const resolved = path.resolve(path.dirname(file), target);
    const rel = path.relative(root, resolved);
    if (!rel.startsWith("..") && !path.isAbsolute(rel)) yield resolved;
  }
}

/** One bounded level of in-repo relative Markdown links. */
function expandLinks(state: ScanState): void {
  let expansions = 0;
  const seeds = [...state.docs];
  for (const doc of seeds) {
    if (
      expansions >= MAX_LINK_EXPANSIONS ||
      Date.now() > state.deadline ||
      state.truncated
    ) {
      state.truncated = true;
      break;
    }
    const text = readDocText(state.root, doc.filePath, state.warnings);
    if (text === undefined) continue;
    for (const resolved of linkedPaths(state.root, doc.filePath, text)) {
      if (expansions >= MAX_LINK_EXPANSIONS || Date.now() > state.deadline) {
        state.truncated = true;
        break;
      }
      if (state.seen.has(resolved)) continue;
      if (!fs.existsSync(resolved)) continue;
      expansions += 1;
      consider(state, resolved, "link", doc.alias ?? doc.relPath);
    }
  }
}

/** Check the route the ordinary walker could take, without listing its siblings. */
function directSource(root: string, rel: string, ignored: IgnoreChecker): DiscoveredDoc["origin"] | undefined {
  if (relPosix(root, path.resolve(root, rel)) !== rel) return;
  const parts = rel.split("/");
  if (parts.length === 1) {
    if (ROOT_README.test(rel) || rel === "AGENTS.md" || rel === "CLAUDE.md") return "root";
    return;
  }
  if (!MARKDOWN_EXT.has(path.extname(rel).toLowerCase())) return;
  const knowledge = KNOWLEDGE_PATH.test(rel);
  if (!knowledge && parts[0] !== "doc" && parts[0] !== "docs") return;
  const base = knowledge ? 2 : 1;
  if (parts.length - base > MAX_SCAN_DEPTH) return;

  // walk checks each traversed directory, including the scan root's real path.
  // An alias must not leave the project and later re-enter through another link.
  for (let i = base; i < parts.length; i++) {
    const dir = parts.slice(0, i).join("/");
    const name = path.basename(dir);
    if (EXCLUDED_DIRS.has(name) || (name.startsWith(".") && name !== ".trellis")) return;
    try {
      const relative = relPosix(root, fs.realpathSync(path.join(root, dir)));
      if (relative === ".." || relative.startsWith("../") || path.isAbsolute(relative)) return;
    } catch {
      return;
    }
    if (!knowledge && i > base && ignored(dir)) return;
  }
  if (!knowledge && ignored(rel)) return;
  return knowledge ? "trellis" : "docs";
}

/** Validate a recorded location against today's sources. Older indirect refs
 * without a usable route can use an existing scan or bounded discovery. */
export function locateDocRefs(
  root: string, git: boolean, warnings: MemWarning[], discovery?: DocDiscovery,
): DocSources {
  const ignored = gitIgnoreChecker(root, git, warnings);
  const unverified = new Set<string>();
  let legacy = discovery;
  function seedLinksTo(seed: string, abs: string): boolean {
    const origin = directSource(root, seed, ignored);
    if (!origin) return false;
    const from = inspectDoc(root, path.join(root, seed), origin, ignored, warnings);
    if (!from) return false;
    const text = readDocText(root, from.filePath, warnings);
    if (text === undefined) return false;
    for (const linked of linkedPaths(root, from.filePath, text)) {
      if (linked === abs) return true;
    }
    return false;
  }
  function find(rel: string, route: DocRoute = {}): DiscoveredDoc | undefined {
    const target = path.resolve(root, rel);
    if (relPosix(root, target) !== rel || rel.startsWith("../") || path.isAbsolute(rel)) return;
    const doc = inspectDoc(root, target, "link", ignored, warnings, unverified);
    if (!doc) return;
    const direct = directSource(root, rel, ignored) ??
      (doc.alias ? directSource(root, doc.relPath, ignored) : undefined);
    if (direct) return { ...doc, origin: direct };

    // Discovery emits canonical paths. Keep the lexical spelling when it was
    // a symlink so a previously valid route can be checked without a scan.
    const source = route.alias ?? rel;
    const abs = path.resolve(root, source);
    if (relPosix(root, abs) === source && !source.startsWith("../") &&
        (abs === target || allowedDocPath(root, abs) === doc.filePath)) {
      const aliasOrigin = route.alias && directSource(root, source, ignored);
      if (aliasOrigin) return { ...doc, origin: aliasOrigin };
      if (route.linkedFrom && seedLinksTo(route.linkedFrom, abs)) return doc;
    }
    // A legacy ref has no recorded edge. A different current seed may also
    // admit the same document after its original edge moves.
    if (!legacy) {
      legacy = discoverDocs(root);
      warnings.push(...legacy.warnings);
    }
    const found = legacy.docs.find(item => item.filePath === doc.filePath);
    if (!found && legacy.warnings.some(w => w.code === "doc-search-incomplete")) {
      unverified.add(rel);
    }
    return found;
  }
  return { root, find, unverified };
}

/** Discover the documents recall can search, starting from `start`. */
export function discoverDocs(start: string): DocDiscovery {
  const { root, git } = resolveProjectRoot(start);
  const warnings: MemWarning[] = [];
  const state: ScanState = {
    root,
    ignored: gitIgnoreChecker(root, git, warnings),
    docs: [],
    seen: new Set(),
    warnings,
    truncated: false,
    depthLimited: false,
    entries: 0,
    deadline: Date.now() + MAX_SCAN_MS,
    directories: new Set(),
  };

  const trellis = path.join(root, ".trellis");
  for (const sub of ["spec", "research", "workspace"]) {
    const dir = path.join(trellis, sub);
    if (fs.existsSync(dir)) walk(state, dir, "trellis", 1, true);
  }

  for (const name of fs.existsSync(root) ? fs.readdirSync(root) : []) {
    if (!ROOT_README.test(name)) continue;
    if (++state.entries > MAX_ENTRIES || Date.now() > state.deadline) {
      state.truncated = true;
      break;
    }
    consider(state, path.join(root, name), "root");
  }
  for (const name of ["AGENTS.md", "CLAUDE.md"]) {
    const abs = path.join(root, name);
    if (fs.existsSync(abs)) consider(state, abs, "root");
  }

  for (const sub of ["docs", "doc"]) {
    const dir = path.join(root, sub);
    if (fs.existsSync(dir)) walk(state, dir, "docs", 1, false);
  }

  expandLinks(state);

  if (state.truncated || state.depthLimited) {
    state.warnings.push({
      code: "doc-search-incomplete",
      message: `document discovery reached a scan limit under ${root}; results are partial`,
    });
  }

  return { root, git, docs: state.docs, warnings: state.warnings };
}
