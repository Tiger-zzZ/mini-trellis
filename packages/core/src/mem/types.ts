/**
 * Public input / output types for `@mindfoldhq/trellis-core/mem`.
 *
 * This model serves persisted AI-session retrieval and dialogue-context
 * extraction only. It is intentionally separate from the channel event schema:
 * channel keeps its own event log as the source of truth, and v1 mem never
 * reads channel events.
 */

export const MEM_SOURCE_KINDS = [
  "claude",
  "codex",
  "opencode",
  "pi",
  "droid",
  "antigravity",
] as const;
export type MemSourceKind = (typeof MEM_SOURCE_KINDS)[number];
export type MemSourceFilter = MemSourceKind | "all";
export type MemPhase = "brainstorm" | "implement" | "all";
export type DialogueRole = "user" | "assistant";

export interface DialogueTurn {
  role: DialogueRole;
  text: string;
  /**
   * `"marker"` annotates a compaction boundary rather than a spoken turn. It
   * stays in the pool so `extract` / `context` can show where the model's own
   * context was cut, and is skipped by search scoring — the platform's summary
   * restates turns that are now in the pool themselves, and counting both would
   * score the same topic twice.
   */
  kind?: "marker";
}

/**
 * Cross-cutting session selection filter. Every field is optional — `platform`
 * defaults to `"all"` and `limit` defaults to `50` when omitted. `cwd` scopes
 * to a project directory (and its descendants); leave it `undefined` for a
 * global search.
 */
export interface MemFilter {
  platform?: MemSourceFilter;
  since?: Date;
  until?: Date;
  cwd?: string;
  limit?: number;
}

/** Unified session metadata across platforms. JSON field names (`platform`,
 * `parent_id`, `filePath`) are kept stable for user-visible output. */
export interface MemSessionInfo {
  platform: MemSourceKind;
  id: string;
  title?: string;
  cwd?: string;
  /** All workspace paths when a session spans multiple workspaces. */
  cwds?: string[];
  created?: string;
  updated?: string;
  filePath: string;
  /** Parent session id for sub-agent chains (OpenCode, Droid, Antigravity). */
  parent_id?: string;
}

export interface SearchExcerpt {
  role: DialogueRole;
  snippet: string;
}

/** Per-session search hit: occurrence counts plus paragraph-aligned excerpts. */
export interface SearchHit {
  /** Total token occurrences across all matching turns. */
  count: number;
  /** Breakdown: user-turn occurrences. */
  userCount: number;
  /** Breakdown: assistant-turn occurrences. */
  asstCount: number;
  /** Size of the cleaned dialogue (denominator for relevance density). */
  totalTurns: number;
  excerpts: SearchExcerpt[];
}

/** Non-fatal warning surfaced from a core call — the caller decides how (and
 * whether) to render it. */
export interface MemWarning {
  code: string;
  message: string;
  /** A readable history store omitted content, for example during compact. */
  kind?: "history-gap";
}

export interface MemSearchMatch {
  session: MemSessionInfo;
  /** Weighted-density relevance score. */
  score: number;
  hit: SearchHit;
  /** Sub-agent descendants merged into this match (OpenCode `--include-children`). */
  descendantsMerged: number;
}

export interface MemSearchResult {
  /** Ranked matches, already capped to the filter's `limit`. */
  matches: MemSearchMatch[];
  /** Total matching sessions before the display cap. */
  totalMatches: number;
  warnings: MemWarning[];
}

export interface MemContextTurn {
  idx: number;
  role: DialogueRole;
  text: string;
  isHit: boolean;
}

/** Where a no-query context window was anchored. `query` means `--grep` ranked hits. */
export type MemContextAnchor = "opening" | "before-compaction" | "query";

export interface MemContextResult {
  session: MemSessionInfo;
  query?: string;
  totalTurns: number;
  totalHitTurns: number;
  mergedChildren: number;
  budgetUsed: number;
  maxChars: number;
  /**
   * `before-compaction` is the turns immediately before the latest compaction
   * boundary. `opening` is the start of a session that has no boundary.
   */
  anchor: MemContextAnchor;
  turns: MemContextTurn[];
  warnings: MemWarning[];
}

export interface BrainstormWindow {
  label: string;
  /** inclusive */
  startTurn: number;
  /** exclusive */
  endTurn: number;
}

export interface MemDialogueGroup {
  label: string | null;
  turns: DialogueTurn[];
}

export interface MemExtractResult {
  session: MemSessionInfo;
  phase: MemPhase;
  windows: BrainstormWindow[];
  /** Total turns in the underlying cleaned dialogue, before any `grep` filter. */
  totalTurns: number;
  /** Per-window labeled groups (single unlabeled group for `phase: "all"`). */
  groups: MemDialogueGroup[];
  /** Flat concatenation of all groups' turns. */
  turns: DialogueTurn[];
  warnings: MemWarning[];
}

export interface MemProjectSummary {
  cwd: string;
  last_active: string;
  sessions: number;
  by_platform: Record<MemSourceKind, number>;
}

/** Parsed `task.py create|start` invocation recovered from a raw shell call. */
export type ParsedTaskPyCommand =
  | { action: "create"; slug?: string; titleArg?: string }
  | { action: "start"; taskDir?: string };

export interface TaskPyEvent {
  action: "create" | "start";
  timestamp: string;
  /** Index into the cleaned `DialogueTurn[]` at the time the shell call ran. */
  turnIndex: number;
  slug?: string;
  taskDir?: string;
}

// ---------- public API option bags ----------

export interface ListMemSessionsOptions {
  filter?: MemFilter;
  /** Optional sink for non-fatal source warnings while preserving the
   * historical array return type. */
  onWarning?: (warning: MemWarning) => void;
}

export interface SearchMemSessionsOptions {
  keyword: string;
  filter?: MemFilter;
  /** Merge OpenCode, Droid, or Antigravity sub-agent descendants into their parent before searching. */
  includeChildren?: boolean;
}

export interface ReadMemContextOptions {
  sessionId: string;
  filter?: MemFilter;
  /** Multi-token AND keyword used to rank and anchor hit turns. */
  grep?: string;
  /** Number of hit turns to surface (default 3). */
  turns?: number;
  /** Turns of surrounding context on either side of each hit (default 1). */
  around?: number;
  /** Total character budget (default 6000). */
  maxChars?: number;
  includeChildren?: boolean;
}

export interface ExtractMemDialogueOptions {
  sessionId: string;
  filter?: MemFilter;
  /** Phase slice (default `"all"`). */
  phase?: MemPhase;
  /** Multi-token AND substring filter applied after phase slicing. */
  grep?: string;
}

export interface ListMemProjectsOptions {
  filter?: MemFilter;
  onWarning?: (warning: MemWarning) => void;
}

// ---------- unified recall (v0.2.1) ----------

/** Where a recall hit came from. Dialogue platforms stay separate so a result
 * names the host that recorded it. */
export type RecallSourceKind = MemSourceKind | "doc";

export type RecallScope = "docs" | "history" | "all";

/** How strong the lexical match was. `weak` marks partial coverage or a query echo. */
export type RecallStrength = "strong" | "weak";

/** Why a declared `superseded_by` target was not treated as the current note. */
export type LineageFault =
  | "missing-target"
  | "escapes-project"
  | "self"
  | "cycle"
  | "bounded";

/**
 * One recall hit. The same shape covers a document section and a dialogue
 * window, so a caller renders either without knowing which store it came from.
 * Unknown fields are omitted rather than invented.
 */
export interface RecallHit {
  sourceKind: RecallSourceKind;
  /** Passed back to `readMemRefs` to expand this hit. */
  ref: string;
  title?: string;
  /** Document heading or dialogue speaker of the matched text. */
  section?: string;
  excerpt: string;
  /** More of this source is available via readMemRefs. */
  excerptTruncated?: true;
  /** A local link to a matching document, not a declaration of supersession. */
  relatedTo?: string;
  /** Document location. Absent for dialogue hits. */
  path?: string;
  line?: number;
  /** Dialogue location. Absent for document hits. */
  sessionId?: string;
  turn?: number;
  /** The query terms that matched, strongest first. */
  matchedTerms: string[];
  /** Number of matching terms hidden to keep the citation and excerpt. */
  omittedTerms?: number;
  strength: RecallStrength;
  /**
   * `archived` for research archive / migrated legacy hits;
   * `superseded` when a local lineage mark says so. Otherwise omitted.
   */
  status?: "archived" | "superseded";
  /**
   * Repo-relative successor when `superseded_by` resolves to a different
   * allowed in-project Markdown file. The successor body is not copied here.
   */
  supersededBy?: string;
  /** Complete body of the replacement when it fits and is not already shown. */
  successorExcerpt?: string;
  /** The remaining budget could not accommodate the full replacement. */
  successorExcerptOmitted?: boolean;
  /** Set when the declared target cannot be followed. */
  lineageFault?: LineageFault;
  /** Source time when one is known. A file mtime is never used here. */
  sourceTime?: string;
}

export interface RecallResult {
  source: RecallScope;
  /** Ranked hits, capped at the requested limit. */
  hits: RecallHit[];
  /** Hits found before the cap. */
  totalHits: number;
  /** Continue the same ranked results. This does not resume a cancelled scan. */
  next?: string;
  /** Requested sources could not be fully scanned. Content gaps have their own warnings. */
  incomplete: boolean;
  /** Results or excerpts exceeded the display cap. */
  truncated: boolean;
  warnings: MemWarning[];
}

/** An embedding host may cancel synchronous discovery between sources. */
export interface DocumentScanOptions {
  cancelled?: (projectRelativePath: string) => boolean;
}

export interface RecallMemOptions extends DocumentScanOptions {
  query: string;
  /** The previous result's next token, valid only for the same search. */
  continuation?: string;
  /** Search project documents by default. Platform filters apply to history. */
  source?: RecallScope;
  /** Project directory. Defaults to the working directory. */
  cwd?: string;
  /** Max hits to return (default 3). */
  limit?: number;
  /** Total compact-JSON evidence-record character budget across all hits (default 3000). */
  maxChars?: number;
  /** Charge page status and separators too. Diagnostics are handled by the caller. */
  includeStatus?: boolean;
  platform?: MemSourceFilter;
}

/** One expanded source, returned by `readMemRefs`. */
export interface RecallRead {
  ref: string;
  sourceKind: RecallSourceKind;
  title?: string;
  text: string;
  /** Continue unread ranges of this version with this ref and token. */
  next?: string;
  /** Start of a continued, verbatim range in UTF-16 code units. */
  offset?: number;
  path?: string;
  /** One-based anchor for continuing a partial document read. */
  line?: number;
  sessionId?: string;
  /** Set when the source moved or changed since the ref was built. */
  changed?: boolean;
  truncated?: boolean;
  /** Document archive or supersession status, when known. */
  status?: "archived" | "superseded";
  /** Successor path only. Omitted when the target cannot be followed. */
  supersededBy?: string;
  lineageFault?: LineageFault;
}

export interface RecallReadResult {
  reads: RecallRead[];
  /** First unprocessed position in the supplied batch. */
  unreadFrom?: number;
  truncated: boolean;
  warnings: MemWarning[];
}

export interface ReadMemRefsOptions extends DocumentScanOptions {
  refs: readonly string[];
  /** Continue a single document read, leaving the original ref unchanged. */
  continuation?: string;
  /** Open the verified current replacement of a single document ref. */
  successor?: boolean;
  cwd?: string;
  /** Total compact-JSON evidence-record budget for the batch (default 4000). */
  maxChars?: number;
  /** Charge batch status and separators too. Diagnostics are handled by the caller. */
  includeStatus?: boolean;
}
