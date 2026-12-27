/**
 * Public surface for `mini-trellis-core/mem` — reusable retrieval and
 * dialogue-context extraction over persisted Claude Code / Codex / OpenCode /
 * Pi sessions.
 *
 *   import { searchMemSessions } from "mini-trellis-core/mem";
 *
 * Recall can page through ranked matches and expand versioned document
 * refs. Dialogue search and context extraction operate on persisted sessions.
 */

export {
  listMemSessions,
  searchMemSessions,
  extractMemDialogue,
  MemSessionNotFoundError,
} from "./sessions.js";

export { readMemContext } from "./context.js";

export { queryTerms, matchTerms, excerptAround } from "./lexical.js";

export { discoverDocs, resolveProjectRoot } from "./docs.js";

export { recallMem, readMemRefs } from "./recall.js";

export { relatedDocuments, type RelatedOptions, type RelatedHit, type RelatedResult } from "./related.js";
export { listJournal, type JournalOptions, type JournalEntry, type JournalResult } from "./journal.js";

export { parseDocLineage, resolveSupersededBy } from "./lineage.js";

export { listMemProjects } from "./projects.js";

export { MEM_SOURCE_KINDS } from "./types.js";

export type {
  MemSourceKind,
  MemSourceFilter,
  MemPhase,
  DialogueRole,
  DialogueTurn,
  MemFilter,
  MemSessionInfo,
  SearchExcerpt,
  SearchHit,
  MemWarning,
  MemSearchMatch,
  MemSearchResult,
  MemContextTurn,
  MemContextAnchor,
  MemContextResult,
  BrainstormWindow,
  MemDialogueGroup,
  MemExtractResult,
  MemProjectSummary,
  ListMemSessionsOptions,
  SearchMemSessionsOptions,
  ReadMemContextOptions,
  ExtractMemDialogueOptions,
  ListMemProjectsOptions,
  RecallSourceKind,
  DocumentScanOptions,
  RecallScope,
  RecallStrength,
  RecallHit,
  RecallResult,
  RecallMemOptions,
  RecallRead,
  RecallReadResult,
  ReadMemRefsOptions,
  LineageFault,
} from "./types.js";

export type { DocLineage } from "./lineage.js";
