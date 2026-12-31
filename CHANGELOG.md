# Changelog

## v0.5.3 — 2026-12-31

- Use the active Git worktree’s branch, project knowledge and selected plan when Claude starts the hook from the main checkout. Skip startup context if the active worktree has no `.trellis/` of its own.

[Update the Claude hook](docs/releases/v0.5.3.md).

## v0.5.2 — 2026-12-30

- Search every eligible project document, including projects with more than 1,000 files. Page through matches and unread parts of long documents with `--continue`.
- Follow corrections across nested sections and open a declared replacement with `mem read --successor`. Incomplete coverage and stale continuations are reported separately.
- Locate the current section of long plans and keep longer journal and conversation records available for review.

[Search and reading examples](docs/releases/v0.5.2.md).

## v0.5.1 — 2026-12-29

- Retire recognized Trellis starter instructions and leftover host entries during migration. Preview and save local edits before replacing files, including custom skills in mixed installations.
- Keep project knowledge and repair unambiguous references to archived task files. Run `mini-trellis doctor` to find old instructions or broken task links after a previous migration.

[Migration and recovery steps](docs/releases/v0.5.1.md).

## v0.5.0 — 2026-12-25

- Plan brings the project’s existing decisions into the acceptance criteria. Task finds work by goal, reports progress without changing the selection, and carries scope changes and results back to the original Markdown plan.
- Continue a selected plan in Codex and Claude Code, or use its path in another agent. A plan inventory can continue beyond the first batch. Existing Trellis tasks can be picked up individually.
- Use the current source of a rule across sessions. Recall follows declared replacements and verifies links with encoded characters. Session Insight can check stale references and conflicting notes.
- Read compressed and archived Codex sessions. Existing references still work when the dialogue is unchanged.
- Task paths support Python 3.15. Refresh recognizes installed integrations, preserves unrelated settings and repairs older Python launchers. Doctor points to outdated scripts and missing managed files.
- Pressing Enter cancels interactive project removal.
- Existing MiniMax Code projects gain Plan and Task on refresh. Preserve handwritten rules when a project has damaged management markers and keep reading conditions on catalog links.

[Release notes and the upgrade from 0.4 or a 0.5 RC](docs/releases/v0.5.0.md).

## v0.5.0-rc.4 — 2026-12-25

- Read compressed and archived Codex sessions. Preserve references to unchanged conversations and distinguish unreadable files from gaps in partially readable history.

- Recognize a MiniMax Code startup script checked out with CRLF when it matches the template or the previous installation record. Keep blocking unrecognized scripts.
- Default interactive uninstall to cancellation. Pressing Enter keeps project knowledge and plans.
- Bring forward the 0.4.8 protection for handwritten `AGENTS.md` rules and reading conditions on catalog links.
- Support MiniMax Code with five project skills and an opt-in SessionStart hook. Doctor distinguishes a pre-task installation from missing managed files.

[Changes and upgrade checks](docs/releases/v0.5.0-rc.4.md).

## v0.5.0-rc.3 — 2026-12-17

- Task discovery and session handoffs work on Python 3.15. Windows path rules still apply on macOS and Linux.
- Plan and Task link project rules to work and acceptance checks. SessionStart shows a complete short plan or directs readers to the original. Large inventories continue by offset, including when long labels fill the page early.
- Recall distinguishes exact identifiers from similar codes, keeps meaningful short terms, and uses spare space for neighboring conditions. Long replacement notes point to their source with an explicit omission notice.
- Refresh and migration resolve the Python launcher used for project commands. Refresh repairs repeated launcher paths and arguments when given the same override.
- Adding an agent to an older project updates its unchanged managed task and knowledge catalog scripts. Refresh preserves locally edited or untracked files that share a retired task module's name.
- Shared settings alone no longer add unrelated agents during refresh. Claude Code keeps user hooks and Cursor keeps custom timeouts without adding a second startup command.
- Invalid developer directory names stop setup before project files change.
- Doctor reports stale task scripts and missing startup registrations. Invalid settings stop installation or refresh before project files change for Codex, Claude Code and Pi.
- Refresh detects legacy Trellis workflows before changing project instructions and avoids initializing an empty directory or the user's home.
- Includes the Pi and Oh My Pi prompt fixes from v0.4.7.

[Changes since RC.2 and upgrade checks](docs/releases/v0.5.0-rc.3.md).

## v0.4.8 — 2026-12-19

- Add MiniMax Code project skills and an opt-in SessionStart hook with `init --mcode` and `refresh --mcode`. The hook supplies a short project overview once enabled in MiniMax Code. Init and doctor warn when `CLAUDE.md` takes precedence over `AGENTS.md`.
- Keep catalog entries such as `[Title](path.md) — when to read it` visible at session start. Both the link title and its description appear in the overview.
- Protect handwritten rules in `AGENTS.md` when a managed block has missing, duplicate or reversed markers. Doctor reports the problem before another refresh can overwrite those rules.

[Release notes and repair steps](docs/releases/v0.4.8.md).

## v0.4.7 — 2026-12-14

- Pi adds the mini-trellis memory entry as a prompt section when available, preserving instructions added by other extensions.
- Oh My Pi (OMP) keeps its prompt blocks in order and updates only the mini-trellis block.
- Both hosts reuse the entry across turns, refresh it after compaction or session changes, and retry a failed catalog read on the next turn.

[Release notes and upgrade steps](docs/releases/v0.4.7.md).

## v0.5.0-rc.2 — 2026-12-12

- Plan and Task can find an existing task by goal and continue a read-only inventory beyond the first 100 directory entries. Scope changes and acceptance results stay in the original plan.
- Session previews keep pause conditions with the next action. Claude Code also restores the selected plan on ordinary resume after refreshing the hook.
- `doctor` identifies missing managed capability files and points to the refresh preview. Older installations without task support get a separate warning.
- Recall resolves known successors after discovery reaches its limit. Linked documents with encoded Chinese characters or spaces open through their verified source. Journal topics now include supported MDX pages.
- Remember and Update Spec share guidance for maintaining the current rule. Session Insight can check notes for conflicts, duplicate rules and broken links before editing.

[Changes since RC.1 and setup](docs/releases/v0.5.0-rc.2.md).

## v0.5.0-rc.1 — 2026-12-10

- Plan turns discussion and project knowledge into an executable plan. It asks about choices that affect the outcome and records the agreed scope and acceptance.
- Task implements or resumes the original plan, reuses applicable verification, and checks actual deliverables against the agreed results. Progress requests report the current state.
- Creating a mini task uses `.trellis/work/`. Revising or continuing a named Markdown plan uses its original path.
- Claude Code and Codex restore the selected plan path and a current excerpt when it fits. Other agents can resume from an explicit path.
- Initialization and refresh install the new skills and preserve custom hook settings. Uninstall checks include task materials.

[Try the release candidate](docs/releases/v0.5.0-rc.1.md).

## v0.4.6 — 2026-12-08

- Aligns legacy hook deletion, detection, and configuration cleanup during Trellis migration for Claude Code, Codex, and CodeBuddy.
- Repairs registrations whose scripts are already missing, recognizes ordinary script arguments, and preserves combined shell commands for manual review.
- Avoids legacy-hook false positives from environment values and commands that only mention a script path.

[Release notes and repair steps](docs/releases/v0.4.6.md).

## v0.4.5 — 2026-12-06

- Remember updates the owning topic. Journal entries are optional for explicit requests, milestones and handoffs.
- Repeated handoffs reuse their entry. Research updates the topic for the same question and keeps source evidence when a rule changes.

[Release notes and upgrade steps](docs/releases/v0.4.5.md).

## v0.4.4 — 2026-12-02

- Adds Trae IDE project skills and a startup SessionStart entry, with `--trae` for init and refresh. Doctor checks registration and observed execution; uninstall preserves user hooks and skills.
- Migrates unchanged Trellis Trae workflow files identified by the installation manifest and replaces legacy hook registrations. Keeps custom entries with the same prefix, edited templates, added skill attachments, project knowledge and user configuration.
- Keeps Trae startup identity and workspace independent of an outer agent and delivers one entry when Trae and imported Claude startup hooks overlap.
- Keeps Cursor startup context in its own project when the launch environment contains another agent's project path.

- Adds Antigravity local conversation search, read and context retrieval, including child sessions and multi-workspace conversations.
- Delivers one Antigravity handoff after each new compression checkpoint without waiting on journal recording; uses its native conversation ID when launched from another agent.
- Updates shared helpers when adding Antigravity to an older project and preserves legacy launcher configuration during refresh and uninstall.

See the [v0.4.4 release notes and upgrade steps](docs/releases/v0.4.4.md).

## v0.4.3

- Adds a project knowledge catalog at session entry and preserves complete entries within the host's context budget.
- Improves document discovery in attachment-heavy projects and keeps scanning accessible notes after a branch exceeds the depth limit.
- Aligns scoring for Chinese phrases and mixed Chinese/English queries. `mem recall` defaults to project documents and supports `--source history` and `--source all`.

See the [v0.4.3 release notes and upgrade steps](docs/releases/v0.4.3.md).

## v0.4.2

- Adds Factory Droid project skills, SessionStart integration and native conversation history. Trellis migration preserves custom handlers and JSONC comments in the active hook configuration. Droid forks remain separately searchable sessions.
- Cleans up known legacy Cursor hooks, including entries whose script is missing. Migration preserves custom hooks and existing mini-trellis settings and leaves one managed startup command. Startup and diagnostics use the host project and registered command.
- Stops journal recording before writing when the supplied content file cannot be read.
- Ranks Chinese queries typed without spaces against rule text as well as titles. A reference to a long Markdown source can show both the current rule and an earlier rejected proposal within the default read budget.

See the [v0.4.2 release notes](docs/releases/v0.4.2.md).

## v0.4.1

- Adds Google Antigravity project memory with shared skills, a SessionStart entry, and `--antigravity` for init and refresh.
- Resolves the startup workspace with or without the CLI's newer `cwd` field. Refresh and uninstall preserve unrelated project hook groups.
- Migrates hash-matched Trellis Antigravity workflows and skills while retaining local edits and project knowledge.

See the [v0.4.1 release notes](docs/releases/v0.4.1.md).

## v0.4.0 — 2026-11-16

- Keeps supplied test outcomes unchanged and removes inferred development completion or planning status from session notes.
- Serializes recording within a checkout; verifies managed index structure and the exact saved record, reports partial writes, and repairs missing rows on retry without duplicating the journal or rewinding later records.
- Includes topic content versions in new topic-linked retry identities while preserving legacy marker recovery. Detects merged duplicate journal numbers and retains the existing journal layout.
- Aligns recall, recording and the shared SessionStart hook on the nearest initialized project, bounded by independent Git roots. Keeps runtime diagnostics inside that project.
- Clarifies short linked recording replies and the first-use loop: save a real rule, use it in a new development session, correct the same topic and use the updated rule.
- Makes confirmed-rule recording a continuous topic/verification/journal flow, keeps one current rule body with its original conditions and language, and updates affected descriptions alongside implementation.

See the [v0.4.0 release notes](docs/releases/v0.4.0.md) for the recording workflow and upgrade instructions.

## v0.3.8

- Manual `refresh` and automatic refresh after `upgrade` share one Y/N confirmation for managed files with content conflicts. Y applies the replacements; N, empty input and EOF keep project files. JSON and non-interactive runs report files requiring confirmation; `--dry-run` previews the changes.
- Records rendered host templates in the init manifest, fixing clean Codex installations with a non-default Python command being reported as locally modified on refresh.
- Adds `init --omp` and `refresh --omp` for native Oh My Pi extension, prompt and skill discovery, reusing the Pi startup entry.
- Fixes Pi remember prompts dropping text supplied after `/mini-trellis-remember`; Pi and OMP templates now pass arguments explicitly. Adds bilingual setup and recording examples.
- Adds `init --kiro` and `refresh --kiro` for Kiro CLI V3 / IDE 1.x, with project skills and a standalone SessionStart hook. Includes migration, diagnostics and uninstall.
- Runs project refresh automatically after a successful `upgrade` in the current initialized project, using a new process from the newly installed global package. Other directories receive the CLI upgrade only.
- `upgrade --dry-run` previews the CLI upgrade and project refresh.

See the [v0.3.8 release notes](docs/releases/v0.3.8.md).

## v0.3.7 — 2026-11-09

- Adds `init --zcode` and `refresh --zcode` for Z.ai ZCode, with shared project skills and a SessionStart entry. ZCode and Codex use the same skills under `.agents/skills/`.
- Supports recording confirmed decisions, updating existing topics, organizing supplied Markdown/text and recalling project knowledge in ZCode. After compact, `AGENTS.md` guides on-demand reading of saved knowledge.
- Preserves user configuration, hooks and other skills during installation and refresh. Desktop users review the project hook in Settings → Hooks before starting a new session.
- Preserves Chinese and other multibyte UTF-8 characters across read boundaries in Claude Code, Codex and Pi JSONL histories.
- Reports malformed or truncated event records with the source file and affected line, retains valid records, and marks partial recall results as incomplete.

See the [v0.3.7 release notes](docs/releases/v0.3.7.md).

## v0.3.6

- Extends the shared `mini-trellis-session-insight` skill to organize explicitly selected supported sessions or supplied Markdown/text exports into existing project documents. No new service, command, native history format or automatic scan.
- Preserves source attribution, user confirmations, corrections, negations and scope; distinguishes implemented behavior from agreed requirements and suggestions. Reports material conflicts and incomplete evidence instead of silently promoting them to current rules.
- Verifies actual topic, journal and index writes; keeps the original document language, skips unchanged repeat material, and uses `--no-commit` for historical organizing even with legacy auto-commit enabled.
- Ships the same on-demand reference through fresh install and refresh for every host, with updated discovery hints and bilingual usage examples.
- Fixes OpenCode V1 recall repeatedly scanning the shared SQLite message/part tables for each candidate session. Each recall now prepares the shared store once and releases it after traversal, including on extraction failure.

See the [0.3.6 release notes](docs/releases/v0.3.6.md).

## v0.3.5 — 2026-11-05

- Defaults new OpenCode projects to V2 context hooks while preserving existing V1 projects and explicit V1 compatibility. Init, refresh and migrate accept `--opencode-version 1|2`; ordinary refresh follows installed assets. Explicit switches preview file changes, reject edited or unowned entries, and preserve user plugins. OpenCode package configuration merges preserve host SDK pins and user dependencies; uninstall also preserves this shared package configuration.
- Adds one `--codebuddy` integration shared by CLI and IDE: project SessionStart, remember and shared skills. Settings merge preserves user hooks, environment and permissions; invalid configuration stops updates before writes. Migration removes known Trellis registrations and uninstall preserves unrelated settings.
- Distinguishes generated assets, observed hook execution and model delivery in diagnostics. OpenCode runs in headless mode and refreshes retained ephemeral entries without changing stored user messages.
- Reports unsupported OpenCode V2 conversation history explicitly while retaining V1 history and project-document recall. CodeBuddy conversation history is not parsed.
- Normalizes retained OpenCode V1 context to one current entry; rejects non-file host asset destinations before installation and avoids treating path mentions as CodeBuddy hook registrations.

Setup, protocol selection and history boundaries are in the [release notes](docs/releases/v0.3.5.md).

## v0.3.4 — 2026-11-04

- Migration and adding a host restore a missing `.trellis/.gitignore`, keeping developer identity and runtime state local without replacing existing user ignore rules.
- Cursor configuration checks reject invalid JSON shapes without replacing user hooks and report a missing mini-trellis `sessionStart` registration.
- Project descriptions keep renamed symbol and path references current without adding a journal entry for the rename alone. Confirmed decisions and unused configuration values stay separate from implemented capabilities.
- Cursor's local `sessionStart` entry is verified on Cursor 3.27.22. The session-insight skill also points to `AGENTS.md` and `mini-trellis mem recall`. Hook logs alone do not prove model delivery or use. Cursor-managed cloud agents do not run `sessionStart`; self-hosted machines remain unverified. Cursor conversation history is not parsed.
- `add_session.py --topic` accepts a root `README*.md` and Markdown under `docs/` or `doc/`, in addition to spec and research notes. An existing install gets that check after `mini-trellis refresh`.

Version changes and upgrade instructions are in the [release notes](docs/releases/v0.3.4.md).

## v0.3.2 — 2026-11-01

- A user question that only restates the query no longer crowds out a note that states the rule, including a question that repeats an id such as `TASK-4419`. A turn is treated as only a question when every word is a query term or a request word. A fact with no confirmation word, a `Confirmed:` line, a numeric correction, and a Chinese rejection stay eligible. Reordering document bodies does not move a session hit out of the place coverage gave it.
- A note whose body states the rule ranks ahead of archived tasks whose titles repeat the query, including migrated tasks that also discuss the topic in their own body. The heading is not counted as the body. An archived body still stays ahead of a current title that only says TODO. An archived path or unique id still returns that history. Declared successors are unchanged.

Version changes and upgrade instructions are in the [release notes](docs/releases/v0.3.2.md).

## v0.3.1 — 2026-10-20

- DeepSeek Harness installs short project skills under `.dsh/skills/`. There is no project SessionStart hook. The model calls `mem recall`, then `mem read` when the excerpt is not enough, and `mini-trellis-remember` after a confirmed decision. Compressed transcripts in `~/.dsh/sessions` are not read.
- Cursor installs the same short skills and reuses the local `sessionStart` hook. Cloud agents do not run `sessionStart`. Cursor conversation history is not parsed.
- OpenCode and Pi still do not name the current session after compact.

- Adds a [task comparison summary and detailed per-run breakdown](docs/releases/benchmark-detail.md): 38.4% less elapsed time and 40.1% fewer processed tokens across the recorded Claude Code batch.

Version changes and upgrade instructions are in the [release notes](docs/releases/v0.3.1.md).

## v0.3.0 — 2026-10-18

- A note can mark a whole-document replacement with `status: superseded` and `superseded_by`. Recall prefers the current note, including when `--limit 1` would otherwise keep only the older match. `mem read` shows the same successor path and does not paste the successor body.
- A missing, out-of-scope, self, cyclic, or unfinished chain is reported. A newer file time, a section edit, or nested metadata does not mark the whole note historical.
- After compact, Claude Code and Codex name the host session id. `mini-trellis mem context <id> --platform claude|codex` reads the turns before the latest compaction boundary. Keyword search and neighboring excerpts skip the compaction summary.
- OpenCode and Pi still do not name the current session after compact.

Version changes and upgrade instructions are in the [release notes](docs/releases/v0.3.0.md).

## v0.2.2 — 2026-10-14

- Migration now removes Trellis hook commands, the legacy Pi extension, and the Codex `max_depth = 1` pin before writing mini-trellis host config. User hooks and custom settings stay. A second run can repair config left behind after the scripts were already deleted.
- Session start no longer carries the topic-writing procedure. Recall guidance stays in the short entry; write steps stay in the remember command. A compact restart points back at local session history.
- Recording guidance can keep a rejected approach that a later session should not retry, labeled as rejected rather than as a current rule.
- Removes unused Trellis task-engine modules from the installed script templates. `migrate` and `refresh` delete leftover copies in an existing project. `get_context.py` remains because OpenCode still uses it to resolve monorepo spec scope.
- Document discovery in `mem recall` no longer triggers false `doc-search-incomplete` warnings on large migrated repositories with >200 internal links or deep non-Markdown evidence directories, and ranks active research notes ahead of migrated `legacy/` task files.
- `mini-trellis doctor` renders `unknown` checks with `?` instead of `✗`.

Version changes and upgrade instructions are in the [release notes](docs/releases/v0.2.2.md).

## v0.2.1 — 2026-10-13

- Adds automatic project Markdown discovery and unified `mem recall` / `mem read` alongside local conversation history, with bounded scans and source verification.
- Uses a short startup entry and on-demand excerpts; preserves conditions, negations, original document language and existing topics.
- Links recorded journal sessions to actual spec/research files, reports the actual journal/index paths, and distinguishes those writes from topic updates.
- Defaults new installations to file-only recording; preserves existing configuration. Adds recent hook and recording diagnostics, keeping unobserved delivery `unknown`.
- Batches Git ignore checks for large documentation directories without dropping scope, symlink or incomplete-scan safeguards.
- Pins the banner dependency to a Node 18 compatible release so fresh production installs respect the advertised minimum runtime.
- Validates recording, recall and interactive compact recovery in Claude Code and Codex.

Version changes, host validation and upgrade instructions are in the [release notes](docs/releases/v0.2.1.md).

## v0.2.0 — 2026-10-04

v0.2 makes the memory layer safer to install into an existing project and easier to verify:

- Adds `mini-trellis doctor` with JSON output and an explicit unknown state for host delivery that needs a real session check.
- Adds `mini-trellis refresh` and `refresh --dry-run`; claimed, unchanged assets can be refreshed while local edits and invalid configuration are preserved.
- Merges the mini-trellis AGENTS block and Claude/Codex/Pi JSON entries without overwriting user settings.
- Records a small managed asset manifest during init so later refreshes can distinguish templates from local edits.
- Limits automatic context to 4,000 characters, skips duplicate OpenCode injection, and states when the model should record knowledge.
- Keeps new installs journal-only by default and removes the project-level Codex recursion setting from the new template.

Version changes are in the [release notes](docs/releases/v0.2.0.md).

## v0.1.1 — 2026-10-04

`v0.1.1` is the maintenance baseline immediately before the v0.2 line.

- Keeps the product focused on spec, research, journal, and cross-session memory.
- Supports Claude Code, Codex, OpenCode, and Pi Agent memory hooks.
- Adds the migration path from Trellis tasks into research topics.
- Keeps first install journal-only by default; explicit `remember` can still commit when configured.
- Refreshes the bilingual quick start and documents the memory boundaries.
