/**
 * mem.ts — CLI wrapper over `mini-trellis-core/mem`.
 *
 * The reusable retrieval / context-extraction logic lives in core; this file
 * owns only CLI concerns: argument parsing, terminal rendering, warning
 * presentation, and process exit behavior.
 *
 * Commands:
 *   list                          list sessions (default if no command)
 *   search <keyword>              find sessions whose contents match keyword
 *   context <session-id>          drill-down: top-N hit turns + surrounding context
 *   extract <session-id>          dump cleaned dialogue (use --grep KW to filter turns)
 *   projects                      list active project cwds (AI-routing entry point)
 *   recall <query>                project docs by default, optional local dialogue
 *   read <ref...>                 expand refs returned by recall
 *   related [path]                check references, plans and shared text
 *   journal                       browse dated entries in original volumes
 *
 * Run `mini-trellis mem help` for the full flag reference.
 */

import * as os from "node:os";
import * as path from "node:path";

import {
  extractMemDialogue,
  listJournal,
  listMemProjects,
  listMemSessions,
  MEM_SOURCE_KINDS,
  MemSessionNotFoundError,
  readMemContext,
  readMemRefs,
  recallMem,
  relatedDocuments,
  searchMemSessions,
} from "mini-trellis-core/mem";
import type {
  MemFilter,
  MemPhase,
  MemSessionInfo,
  MemSourceFilter,
  MemSourceKind,
  MemWarning,
  RecallReadResult,
  RecallResult,
  JournalResult,
  RelatedResult,
} from "mini-trellis-core/mem";

// ---------- argv ----------

export interface Argv {
  cmd: string;
  positional: string[];
  flags: Record<string, string | boolean>;
}

export function parseArgv(argv: readonly string[]): Argv {
  const cmd = argv[0] ?? "list";
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === undefined) continue;
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (
        key !== "successor" &&
        key !== "json" &&
        next !== undefined &&
        !next.startsWith("--")
      ) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(a);
    }
  }
  return { cmd, positional, flags };
}

const VALID_PLATFORMS: readonly string[] = [...MEM_SOURCE_KINDS, "all"];
const PLATFORM_HELP = VALID_PLATFORMS.join("|");

/** Translate parsed CLI flags into a core `MemFilter`. Validation failures
 * exit the process — core never sees raw CLI flags. */
export function buildFilter(flags: Argv["flags"]): MemFilter {
  const platformRaw =
    typeof flags.platform === "string" ? flags.platform : "all";
  if (!VALID_PLATFORMS.includes(platformRaw))
    die(`unknown platform: ${platformRaw}`);
  const platform = platformRaw as MemSourceFilter;

  const sinceRaw = flags.since;
  const since = typeof sinceRaw === "string" ? new Date(sinceRaw) : undefined;
  if (since && Number.isNaN(+since)) die(`bad --since: ${String(sinceRaw)}`);

  const untilRaw = flags.until;
  const until =
    typeof untilRaw === "string"
      ? new Date(`${untilRaw}T23:59:59.999Z`)
      : undefined;
  if (until && Number.isNaN(+until)) die(`bad --until: ${String(untilRaw)}`);

  const cwd = flags.global
    ? undefined
    : path.resolve(typeof flags.cwd === "string" ? flags.cwd : process.cwd());

  const limit = parseOptionalNumberFlag(flags.limit, "--limit", 50);

  return { platform, since, until, cwd, limit };
}

function parseOptionalNumberFlag(
  raw: string | boolean | undefined,
  name: string,
  fallback: number,
): number {
  if (raw === undefined || raw === false) return fallback;
  if (typeof raw !== "string") die(`${name} requires a number`);
  const value = Number(raw);
  if (!Number.isFinite(value)) die(`bad ${name}: ${raw}`);
  return value;
}

function die(msg: string): never {
  console.error(`error: ${msg}`);
  process.exit(2);
}

// ---------- formatting ----------

const HOME = os.homedir();

export function shortDate(iso?: string): string {
  if (!iso) return "         ";
  return iso.slice(0, 16).replace("T", " ");
}

export function shortPath(p?: string): string {
  if (!p) return "(no cwd)";
  return p.replace(HOME, "~");
}

function printSessions(rows: readonly MemSessionInfo[]): void {
  if (rows.length === 0) {
    console.log("(no sessions)");
    return;
  }
  for (const s of rows) {
    const id = s.id.length > 12 ? s.id.slice(0, 12) : s.id.padEnd(12);
    const parentTag = s.parent_id
      ? `  ↳ child of ${s.parent_id.slice(0, 12)}`
      : "";
    console.log(
      `[${s.platform.padEnd(8)}] ${shortDate(s.updated ?? s.created)}  ${id}  ${shortPath(s.cwd)}` +
        (s.title ? `  — ${s.title}` : "") +
        parentTag,
    );
  }
}

// ---------- commands ----------

function printWarnings(
  warnings: readonly { message: string }[] | undefined,
): void {
  for (const warning of warnings ?? []) {
    console.error(`warning: ${warning.message}`);
  }
}

function cmdList(argv: Argv): void {
  const f = buildFilter(argv.flags);
  const warnings: { message: string }[] = [];
  const rows = listMemSessions({
    filter: f,
    onWarning: (warning) => warnings.push(warning),
  });
  printWarnings(warnings);
  if (argv.flags.json) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  console.log(
    `scope: ${f.cwd ? `project=${shortPath(f.cwd)}` : "global"}  platform=${f.platform}` +
      (f.since ? `  since=${f.since.toISOString().slice(0, 10)}` : "") +
      (f.until ? `  until=${f.until.toISOString().slice(0, 10)}` : ""),
  );
  printSessions(rows);
  console.log(`\n${rows.length} session(s)`);
}

function cmdSearch(argv: Argv): void {
  const kw = argv.positional[0];
  if (!kw) die("usage: search <keyword>");
  const f = buildFilter(argv.flags);
  const includeChildren = argv.flags["include-children"] === true;
  const result = searchMemSessions({
    keyword: kw,
    filter: f,
    includeChildren,
  });
  printWarnings(result.warnings);
  const top = result.matches;

  if (argv.flags.json) {
    console.log(
      JSON.stringify(
        top.map((m) => ({
          session: m.session,
          score: Number(m.score.toFixed(4)),
          hit_count: m.hit.count,
          user_count: m.hit.userCount,
          asst_count: m.hit.asstCount,
          total_turns: m.hit.totalTurns,
          descendants_merged: includeChildren ? m.descendantsMerged : 0,
          excerpts: m.hit.excerpts,
        })),
        null,
        2,
      ),
    );
    return;
  }
  console.log(
    `scope: ${f.cwd ? `project=${shortPath(f.cwd)}` : "global"}  keyword="${kw}"  platform=${f.platform}` +
      (includeChildren ? `  include-children=on` : ""),
  );
  if (top.length === 0) {
    console.log("(no matches)");
    return;
  }
  for (const m of top) {
    const s = m.session;
    const idShort = s.id.slice(0, 12);
    const score = m.score.toFixed(3);
    const childTag =
      includeChildren && m.descendantsMerged > 0
        ? `  +${m.descendantsMerged} child`
        : "";
    console.log(
      `\n[${s.platform.padEnd(8)}] ${shortDate(s.updated ?? s.created)}  ${idShort}  ${shortPath(s.cwd)}` +
        `  score=${score}  hits=${m.hit.count} (u=${m.hit.userCount},a=${m.hit.asstCount})  turns=${m.hit.totalTurns}${childTag}` +
        (s.title ? `  — ${s.title}` : ""),
    );
    for (const ex of m.hit.excerpts) {
      console.log(`    [${ex.role}] ${ex.snippet}`);
    }
  }
  console.log(
    `\n${top.length} session(s)${result.totalMatches > top.length ? ` (of ${result.totalMatches})` : ""}`,
  );
}

function cmdProjects(argv: Argv): void {
  // Distinct cwds across all platforms with last-active timestamp + per-platform
  // session counts. AI calls this first to learn which project paths have
  // recent activity, then picks one for `--cwd` in a follow-up `search`.
  const f = buildFilter({ ...argv.flags, global: true });
  const warnings: { message: string }[] = [];
  const rows = listMemProjects({
    filter: f,
    onWarning: (warning) => warnings.push(warning),
  });
  printWarnings(warnings);
  const limit = parseOptionalNumberFlag(argv.flags.limit, "--limit", 30);
  const top = rows.slice(0, limit);

  if (argv.flags.json) {
    console.log(JSON.stringify(top, null, 2));
    return;
  }
  console.log(
    `active projects` +
      (f.since ? `  since=${f.since.toISOString().slice(0, 10)}` : "") +
      (f.until ? `  until=${f.until.toISOString().slice(0, 10)}` : ""),
  );
  if (top.length === 0) {
    console.log("(none)");
    return;
  }
  for (const r of top) {
    const parts = (Object.entries(r.by_platform) as [MemSourceKind, number][])
      .filter(([, n]) => n > 0)
      .map(([p, n]) => `${p}:${n}`)
      .join(" ");
    console.log(
      `${shortDate(r.last_active)}  sessions=${r.sessions.toString().padStart(3)} (${parts})  ${shortPath(r.cwd)}`,
    );
  }
  console.log(
    `\n${top.length} project(s)${rows.length > top.length ? ` (of ${rows.length})` : ""}`,
  );
}

/** Keep full diagnostics on stderr. Preserve each distinct cause in JSON
 * when many failures would otherwise displace all usable evidence. */
function summarizeWarnings(warnings: MemWarning[]): MemWarning[] {
  const result: MemWarning[] = [];
  const groups = new Map<string, { warning: MemWarning; count: number }>();
  for (const warning of warnings) {
    const key = `${warning.code}:${warning.kind ?? ""}`;
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { warning, count: 1 });
  }
  for (const { warning, count } of groups.values()) {
    if (count === 1) result.push(warning);
    else {
      const reason =
        warning.kind === "history-gap"
          ? "gaps in session history"
          : warning.code === "session-history-unreadable"
            ? "unreadable session history files"
            : `${warning.code} warnings`;
      result.push({
        ...warning,
        message: `${count} ${reason}. See stderr for details.`,
      });
    }
  }
  return result;
}

/** A shorter page must have a cursor for the last *delivered* record.
 * If status or diagnostics overflow the envelope, ask core to lay out a
 * smaller page instead of removing already-counted hits. */
function printMemoryResult<
  T extends RecallResult | RecallReadResult | RelatedResult | JournalResult,
>(
  maxChars: number,
  load: (budget: number) => T,
  render: (value: T) => string,
): void {
  let budget = Math.max(0, maxChars - 1);
  for (;;) {
    const result = load(budget);
    const warnings = result.warnings;
    let output = render(result);
    if (output.length + 1 > maxChars && warnings.length > 1) {
      output = render({ ...result, warnings: summarizeWarnings(warnings) });
    }
    const excess = output.length + 1 - maxChars;
    if (excess <= 0) {
      printWarnings(warnings);
      console.log(output);
      return;
    }
    const records = "hits" in result ? result.hits : result.reads;
    if (!budget || !records.length) {
      printWarnings(warnings);
      die("output budget cannot fit status; increase --max-chars");
    }
    budget = Math.max(0, budget - excess);
  }
}

function continuationFlag(argv: Argv): string | undefined {
  const token = argv.flags.continue;
  if (token === undefined) return;
  if (typeof token !== "string" || !token)
    die("--continue expects the next token");
  return token;
}

function reviewText(result: RelatedResult): string[] {
  const { focus, scope } = result;
  const lines = [
    `Checked ${scope.documents} documents, ${scope.plans} plans, catalog ${scope.catalog ? "included" : "not read"}.`,
  ];
  if (focus) {
    const section = focus.largestSection;
    lines.push(
      `${focus.path} (${focus.status}${focus.lines === undefined ? "" : ", " + focus.lines + " lines"})`,
    );
    if (section)
      lines.push(
        `Largest section at lines ${section.line}-${section.endLine} (${section.characters} characters).`,
      );
  }
  for (const hit of result.hits) {
    const reason = [
      hit.kind,
      hit.issue,
      hit.lineageFault !== hit.issue && hit.lineageFault,
    ]
      .filter(Boolean)
      .join(", ");
    const target = hit.target
      ? " → " +
        hit.target +
        (hit.fragment ? "#" + hit.fragment : "") +
        (hit.targetLine ? ":" + hit.targetLine : "")
      : "";
    const end =
      hit.supersededBy && hit.supersededBy !== hit.target
        ? " → " + hit.supersededBy
        : "";
    const more = hit.detailsOmitted ? " (open this line for details)" : "";
    lines.push(`[${reason}] ${hit.path}:${hit.line}${target}${end}${more}`);
    if (hit.excerpt) lines.push("  " + hit.excerpt);
  }
  return lines;
}

function journalText(result: JournalResult): string[] {
  const { developer, volumesRead, volumes } = result.scope;
  const lines = [
    `Journal ${developer ?? ""} (${volumesRead}/${volumes} volumes read)`,
  ];
  for (const hit of result.hits) {
    const date = hit.date ? hit.date + "  " : "";
    lines.push(
      `${date}#${hit.session} ${hit.title}  ${hit.path}:${hit.line}-${hit.endLine}`,
    );
  }
  return lines;
}

function cmdBrowse({ cmd, flags, positional }: Argv): void {
  const related = cmd === "related";
  const specific = related ? ["query"] : ["developer", "session", "volume"];
  const allowed = [
    ...specific,
    "cwd",
    "continue",
    "limit",
    "max-chars",
    "json",
  ];
  for (const key of Object.keys(flags)) {
    if (!allowed.includes(key)) die(`mem ${cmd} does not accept --${key}`);
  }
  function value(key: string): string | undefined {
    const raw = flags[key];
    if (raw === undefined) return;
    if (typeof raw !== "string" || !raw.trim())
      die(`--${key} requires a value`);
    return raw;
  }
  function count(key: string): number | undefined {
    const text = value(key);
    if (!text) return;
    const number = Number(text);
    if (!Number.isSafeInteger(number) || number < 1)
      die(`--${key} requires a positive integer`);
    return number;
  }
  const maxChars = count("max-chars") ?? 3000;
  const options = {
    cwd: value("cwd"),
    continuation: value("continue"),
    limit: count("limit"),
    includeStatus: true,
  };
  const query = value("query");
  if (related && (positional.length > 1 || (!positional[0] && !query)))
    die('usage: mem related [project-relative-path] [--query "project terms"]');
  if (!related && positional.length)
    die("usage: mem journal [--developer name] [--volume N] [--session N]");
  printMemoryResult<RelatedResult | JournalResult>(
    maxChars,
    (budget) =>
      related
        ? relatedDocuments({
            ...options,
            maxChars: budget,
            path: positional[0],
            query,
          })
        : listJournal({
            ...options,
            maxChars: budget,
            developer: value("developer"),
            session: count("session"),
            volume: count("volume"),
          }),
    (result) => {
      if (flags.json) return JSON.stringify(result);
      const lines =
        "totalHits" in result ? reviewText(result) : journalText(result);
      if (result.incomplete) lines.push("Check incomplete. See warnings.");
      if (result.next) lines.push("Continue with --continue " + result.next);
      else if (result.truncated)
        lines.push("Increase --max-chars to fit an entry.");
      else if (!result.hits.length && !result.incomplete)
        lines.push("(no matching entries)");
      return lines.join("\n");
    },
  );
}

function cmdRecall(argv: Argv): void {
  const query = argv.positional.join(" ");
  if (!query) die("usage: recall <query>");
  const cwd =
    typeof argv.flags.cwd === "string" ? argv.flags.cwd : process.cwd();
  const limit = parseOptionalNumberFlag(argv.flags.limit, "--limit", 3);
  const maxChars = parseOptionalNumberFlag(
    argv.flags["max-chars"],
    "--max-chars",
    3000,
  );
  const platform = buildFilter(argv.flags).platform;
  const source = argv.flags.source ?? "docs";
  if (source !== "docs" && source !== "history" && source !== "all")
    die("--source expects docs, history, or all");
  if (argv.flags.global)
    die("recall is project-scoped; use --cwd to select a project");
  if (argv.flags.successor)
    die("--successor is for read with one document ref");
  const continuation = continuationFlag(argv);
  printMemoryResult(
    maxChars,
    (budget) =>
      recallMem({
        query,
        source,
        cwd,
        limit,
        maxChars: budget,
        includeStatus: true,
        platform,
        continuation,
      }),
    (value) => {
      if (argv.flags.json) return JSON.stringify(value);
      const lines: string[] = [];
      if (value.incomplete)
        lines.push(`(${value.source} scan incomplete — see warnings)`);
      if (value.warnings.some((w) => w.kind === "history-gap"))
        lines.push("(history has missing content — see warnings)");
      if (value.next)
        lines.push(`Continue this query with --continue ${value.next}`);
      if (value.warnings.some((w) => w.code === "recall-page-invalid"))
        lines.push(
          "(search changed or token invalid. Recall again without --continue)",
        );
      else if (!value.hits.length)
        lines.push(
          value.totalHits
            ? "(increase --limit or --max-chars to fit a citation)"
            : value.incomplete
              ? "(no matches in the scanned sources)"
              : "(no matches)",
        );
      for (const hit of value.hits) {
        const where = hit.path
          ? `${hit.path}${hit.line ? `:${hit.line}` : ""}`
          : `${hit.sourceKind}:${hit.sessionId}`;
        const lineage =
          hit.status === "superseded"
            ? hit.supersededBy
              ? `  superseded → ${hit.supersededBy}`
              : "  superseded"
            : hit.status
              ? `  ${hit.status}`
              : "";
        const fault = hit.lineageFault ? `  lineage ${hit.lineageFault}` : "";
        lines.push(
          `\n[${hit.sourceKind}] ${where}${hit.section ? `  § ${hit.section}` : ""}  ${hit.strength}${lineage}${fault}`,
        );
        if (hit.relatedTo) lines.push(`  links to ${hit.relatedTo}`);
        if (hit.omittedTerms)
          lines.push(`  ${hit.omittedTerms} matched term(s) omitted.`);
        if (hit.excerptTruncated)
          lines.push("  Partial excerpt. Use mem read with this ref.");
        if (hit.successorExcerpt)
          lines.push(`  successor: ${hit.successorExcerpt}`);
        if (hit.successorExcerptOmitted)
          lines.push(
            "  Open the replacement file with mem read <ref> --successor.",
          );
        lines.push(`  ref: ${hit.ref}`, `  ${hit.excerpt}`);
      }
      lines.push(
        `\n${value.hits.length} hit(s)${value.totalHits > value.hits.length ? ` of ${value.totalHits}` : ""}`,
      );
      const output = lines.join("\n");
      const hint =
        "\nTry a project term, identifier, or wording used in the source.";
      return !value.totalHits && output.length + hint.length + 1 <= maxChars
        ? output + hint
        : output;
    },
  );
}

function cmdRead(argv: Argv): void {
  const refs = argv.positional;
  if (!refs.length) die("usage: read <ref...>");
  const cwd =
    typeof argv.flags.cwd === "string" ? argv.flags.cwd : process.cwd();
  const maxChars = parseOptionalNumberFlag(
    argv.flags["max-chars"],
    "--max-chars",
    4000,
  );
  const continuation = continuationFlag(argv);
  const successor = argv.flags.successor === true;
  if (
    (successor && continuation) ||
    ((successor || continuation) && refs.length !== 1)
  )
    die("use --continue or --successor with one document ref");
  printMemoryResult(
    maxChars,
    (budget) =>
      readMemRefs({
        refs,
        cwd,
        maxChars: budget,
        includeStatus: true,
        continuation,
        successor,
      }),
    (value) => {
      if (argv.flags.json) return JSON.stringify(value);
      const lines = value.truncated
        ? ["(read output truncated by budget)"]
        : [];
      if (value.unreadFrom !== undefined) {
        lines.push(
          value.unreadFrom === 0
            ? "Increase --max-chars to fit the first unread ref."
            : `Read the remaining refs starting at argument ${value.unreadFrom + 1}.`,
        );
      }
      for (const read of value.reads) {
        const hint =
          read.status === "superseded"
            ? read.supersededBy
              ? `superseded by: ${read.supersededBy}`
              : "superseded"
            : read.status;
        const fault = read.lineageFault
          ? `lineage ${read.lineageFault}`
          : undefined;
        lines.push(
          `\n--- ${read.ref}${read.changed ? " (changed)" : ""}`,
          ...(hint ? [hint] : []),
          ...(fault ? [fault] : []),
          ...(read.line
            ? [
                read.offset === undefined
                  ? `Partial source. Continue at ${read.path}:${read.line}`
                  : `${read.path}:${read.line} (offset ${read.offset})`,
              ]
            : read.path
              ? [read.path]
              : []),
          ...(read.next
            ? [`Read this ref again with --continue ${read.next}`]
            : []),
          read.text,
        );
      }
      return lines.join("\n");
    },
  );
}

function cmdContext(argv: Argv): void {
  // Drill-down step 2 in the search workflow: `search <kw>` picks a session,
  // then `context <id> --grep <kw>` returns top-N hit turns with surrounding
  // context, token-budgeted for AI consumption. Without --grep: turns just
  // before the latest compaction boundary, or the session opening if none.
  const id = argv.positional[0];
  if (!id)
    die("usage: context <session-id> [--grep KW] [--turns N] [--around M]");
  const f = buildFilter(argv.flags);

  const grepRaw = argv.flags.grep;
  const grep = typeof grepRaw === "string" ? grepRaw : undefined;
  if (grep?.split(/\s+/).filter(Boolean).length === 0)
    die("--grep requires non-empty value");
  const nTurns = parseOptionalNumberFlag(argv.flags.turns, "--turns", 3);
  const around = parseOptionalNumberFlag(argv.flags.around, "--around", 1);
  const maxChars = parseOptionalNumberFlag(
    argv.flags["max-chars"],
    "--max-chars",
    6000,
  );
  const includeChildren = argv.flags["include-children"] === true;

  let result;
  try {
    result = readMemContext({
      sessionId: id,
      filter: f,
      grep,
      turns: nTurns,
      around,
      maxChars,
      includeChildren,
    });
  } catch (error) {
    if (error instanceof MemSessionNotFoundError) {
      printWarnings(error.warnings);
      die(error.message);
    }
    throw error;
  }
  printWarnings(result.warnings);
  const s = result.session;

  if (argv.flags.json) {
    console.log(
      JSON.stringify(
        {
          session: s,
          query: result.query,
          total_turns: result.totalTurns,
          total_hit_turns: result.totalHitTurns,
          merged_children: result.mergedChildren,
          anchor: result.anchor,
          turns: result.turns.map((t) => ({
            idx: t.idx,
            role: t.role,
            text: t.text,
            is_hit: t.isHit,
          })),
        },
        null,
        2,
      ),
    );
    return;
  }

  // `hitIndices.length` from the legacy implementation — recomputed here for
  // the human-readable header only.
  const shown = grep
    ? Math.min(result.totalHitTurns, nTurns)
    : Math.min(nTurns, result.totalTurns);

  console.log(`# context: [${s.platform}] ${s.id}`);
  if (s.title) console.log(`# title: ${s.title}`);
  if (s.cwd) console.log(`# cwd:   ${shortPath(s.cwd)}`);
  if (grep)
    console.log(
      `# query: "${grep}"  hit_turns=${result.totalHitTurns}  showing top ${shown}`,
    );
  else if (result.anchor === "before-compaction")
    console.log(
      `# no grep — showing turns before the latest compaction boundary (${result.turns.length} of ${result.totalTurns})`,
    );
  else
    console.log(
      `# no grep — showing first ${shown} turns of ${result.totalTurns}`,
    );
  if (result.mergedChildren > 0)
    console.log(`# merged_children: ${result.mergedChildren}`);
  console.log(
    `# turns shown: ${result.turns.length}  budget_used: ${result.budgetUsed}/${result.maxChars} chars`,
  );
  console.log("");

  for (const t of result.turns) {
    const marker = t.isHit ? "  ← hit" : "";
    console.log(`## turn ${t.idx} (${t.role})${marker}\n`);
    console.log(t.text);
    console.log("\n---\n");
  }
}

function parsePhaseFlag(raw: unknown): MemPhase {
  if (raw === undefined || raw === false) return "all";
  if (raw === "brainstorm" || raw === "implement" || raw === "all") return raw;
  die(`unknown --phase: ${String(raw)} (expected brainstorm|implement|all)`);
}

function cmdExtract(argv: Argv): void {
  const id = argv.positional[0];
  if (!id) die("usage: extract <session-id>");
  const f = buildFilter(argv.flags);

  const phase = parsePhaseFlag(argv.flags.phase);
  const grepRaw = argv.flags.grep;
  const grep = typeof grepRaw === "string" ? grepRaw.toLowerCase() : undefined;

  let result;
  try {
    result = extractMemDialogue({ sessionId: id, filter: f, phase, grep });
  } catch (error) {
    if (error instanceof MemSessionNotFoundError) {
      printWarnings(error.warnings);
      die(error.message);
    }
    throw error;
  }

  printWarnings(result.warnings);

  const s = result.session;
  if (argv.flags.json) {
    console.log(
      JSON.stringify(
        {
          session: s,
          phase: result.phase,
          windows: result.windows,
          total_turns: result.totalTurns,
          groups: result.groups,
          turns: result.turns,
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(`# session: [${s.platform}] ${s.id}`);
  if (s.title) console.log(`# title: ${s.title}`);
  if (s.cwd) console.log(`# cwd:   ${shortPath(s.cwd)}`);
  if (s.created) console.log(`# date:  ${shortDate(s.created)}`);
  console.log(
    `# phase: ${result.phase}  turns: ${result.turns.length}/${result.totalTurns}` +
      (grep ? ` (filtered by /${grep}/)` : "") +
      (result.windows.length > 0 ? `  windows: ${result.windows.length}` : ""),
  );
  console.log("");
  for (const g of result.groups) {
    if (g.label !== null) console.log(`--- task: ${g.label} ---\n`);
    for (const t of g.turns) {
      console.log(`## ${t.role === "user" ? "Human" : "Assistant"}\n`);
      console.log(t.text);
      console.log("\n---\n");
    }
  }
}

function cmdHelp(): void {
  console.log(`mini-trellis mem — list/search Claude/Codex/OpenCode/Pi/Droid/Antigravity sessions

commands:
  recall <query>                find project documents (default 3 hits)
  read <ref...>                 expand refs copied from recall (one batch budget)
  related [path]                inspect references, plans and matching passages
  journal                       browse the original journal volumes, newest first
  list                          list sessions (default if no command)
  search <keyword>              find sessions whose contents match keyword
  context <session-id>          drill-down: top-N hit turns + surrounding context
                                (paired with search; use --grep KW to anchor)
  extract <session-id>          dump cleaned dialogue (use --grep KW to filter turns)
  projects                      list active projects (cwds) with session counts —
                                use this to discover which --cwd to pass to search

flags:
  --source docs|history|all              recall: documents (default), dialogue, or both
  --continue <next>                     next results with the same options / read: same doc ref, unread text
  --query "terms"                       related: include passages containing these project terms
  --developer <name>                    journal: choose a workspace when there are several
  --volume N / --session N              journal: select a volume or a session number
  --successor                           read: open the verified replacement of one document
  --platform ${PLATFORM_HELP}   default all
  --since YYYY-MM-DD                     inclusive lower bound
  --until YYYY-MM-DD                     inclusive upper bound
  --global                               include all projects (default: cwd-scoped)
  --cwd <path>                           override the project cwd
  --limit N                              page size (recall 3, related/journal 10, list/search 50)
  --grep KW                              extract / context: filter turns by keyword (multi-token AND)
  --turns N                              context: number of hit turns to return (default 3)
  --around N                             context: turns of surrounding context per hit (default 1)
  --max-chars N                          stdout: recall/related/journal 3000, read 4000; context text 6000
                                         (includes refs, titles, status; diagnostics on stderr)
  --include-children                     search / context: merge OpenCode / Droid / Antigravity sub-agent sessions into parent
  --json                                 emit JSON
  --help, -h                             show this help

examples:
  mini-trellis mem list
  mini-trellis mem list --global --platform claude --since 2026-04-01
  mini-trellis mem search "session insight" --global
  mini-trellis mem extract 5842592d --grep memory
  mini-trellis mem recall "release cadence"
  mini-trellis mem recall "release cadence" --source history --platform claude
  mini-trellis mem recall "release cadence" --continue "<next>"
  mini-trellis mem read "<ref copied from recall>"
  mini-trellis mem read "<document ref>" --continue "<next>"
  mini-trellis mem read "<old document ref>" --successor
  mini-trellis mem related docs/payments.md --query "signed orders"
  mini-trellis mem journal --session 12

organize selected history:
  Ask the mini-trellis-session-insight skill to organize selected sessions or
  supplied Markdown/text exports into existing project documents.
  context is an excerpt; extract is unbounded (redirect large sessions to a
  temporary file and read bounded pages). No automatic history scan or commit.
  Native history: Claude, Codex, OpenCode V1, Pi, Droid, Antigravity.
  OpenCode V2, CodeBuddy, Cursor and DeepSeek Harness raw history is not parsed.
  For MiniMax Code, use /export and give the Markdown file to the skill.
`);
}

// ---------- entry ----------

export function runMem(args: readonly string[]): void {
  const argv = parseArgv(args);
  if (
    argv.flags.help ||
    argv.flags.h ||
    argv.cmd === "help" ||
    argv.cmd === "--help"
  ) {
    return cmdHelp();
  }
  switch (argv.cmd) {
    case "list":
      return cmdList(argv);
    case "search":
      return cmdSearch(argv);
    case "extract":
      return cmdExtract(argv);
    case "context":
      return cmdContext(argv);
    case "projects":
      return cmdProjects(argv);
    case "recall":
      return cmdRecall(argv);
    case "read":
      return cmdRead(argv);
    case "related":
    case "journal":
      return cmdBrowse(argv);
    default:
      die(`unknown command: ${argv.cmd} (try 'help')`);
  }
}
