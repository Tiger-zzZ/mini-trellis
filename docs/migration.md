# Migrate from Trellis

<a id="migrating-from-trellis"></a>

Trellis and mini share `.trellis/`. Use `migrate` for this repository and skip the new-project `init` step. You can keep using your specs and pick up unfinished work one task at a time.

Already running an earlier version of mini? See [Upgrade and refresh](upgrade.md).

## 1. Back up and preview

Back up `.trellis/`, `AGENTS.md` and your agent configuration directories, including Git-ignored files. Migration does not create a backup. If needed, [install the CLI](install.md#setup) and return here.

<a id="preview"></a>
In a terminal at the repository root, preview the changes. This step is read-only.

```bash
mini-trellis migrate --dry-run
```

Check three things in the preview.

- **Agents.** Look for the agent you use. Mini replaces recognized Trellis instructions, hooks and skills and removes old workflow files such as `workflow.md` and `task.py`.
- **Local edits.** The first migration replaces `.trellis/config.yaml` and reinstalls bundled scripts. Note any changes you want to reapply.
- **Project files.** Existing specs, research and workspace notes stay in place. Old tasks under `.trellis/tasks/` move into research. Resolve any destination conflicts and preview again before proceeding.

## 2. Confirm the migration

Once you have reviewed the preview, run the following command.

```bash
mini-trellis migrate
```

The first prompt defaults to cancelling. Enter `y` to proceed. If asked what to do with old task files, keep the default **Archive** to retain requirements and previous checks. **Delete permanently** discards those files.

Review the Git changes and agent settings, then run the installation check.

```bash
mini-trellis doctor
```

Check the `instructions` line. If it says `AGENTS.md is missing the managed mini-trellis block`, the project still needs instructions for your agent. **After migration**, run the setup command for that agent. For Codex, run `mini-trellis init -u Alex --codex` with your name, then repeat `mini-trellis doctor`. Skip this step if the instructions check passed.

Review the new hooks for [your agent](agents.md) and open a fresh session in the same project. For example, in Codex review and approve the project hook in `/hooks`.

## 3. Find a familiar rule

Replace “report exports” with a feature you know. Ask in the new chat.

```text
I want to add a format to report exports. What rules apply here?
Show me the existing specs and the relevant implementation, with file paths.
Keep this read-only.
```

Open a spec you maintained before migration. Check that the answer includes the conditions you remember. Your original `.trellis/spec/` files are available for [everyday work](using.md).

<a id="resume-legacy"></a>
## 4. Pick up one unfinished task

If you chose Archive, a requirement such as `.trellis/tasks/12-03-report-export/prd.md` now lives at `.trellis/research/12-03-report-export/legacy/prd.md`. Substitute your task name below.

```text
Find the original requirements and checks for “Report exports” from before the migration.
For each requirement, show what passed, what is missing and where the evidence is.
Just check progress for now.
```

Suppose CSV already passed and JSON is waiting on a sample. Once it arrives, attach it and send this follow-up.

```text
Continue “Report exports”. Use mini to find and reuse the plan for this goal.
If only the old requirements exist, create a plan for this task and link the requirements
and previous results. Check JSON against the attached sample. Keep the CSV result if
it still applies and record the outcome in the plan.
```

The [plan](using.md#follow-a-plan) tracks active work. Historical material stays in the archive. Give the next session the plan path. If you chose deletion, recover any required material from your backup first.

## Where task material goes

Task material moves from `.trellis/tasks/` into research topics:

- Each task directory becomes one research topic: `.trellis/tasks/<name>/` → `.trellis/research/<name>/`, and archived ones go to `.trellis/research/archive/YYYY-MM/<name>/`. Date prefixes and directory names are kept, preserving relative links within the retained task content. Links to files moved into `legacy/` or deleted, such as `../prd.md`, are not repaired.
- Each topic retains its `research/` subtree and `design.md` structure. Other task-root material — `task.json`, `prd.md`, `implement*`, `check.jsonl`, `drafts/`, and unrecognised files — is archived to `.trellis/research/<topic>/legacy/` or deleted according to the choice made at the start of migration. Archive is the default, including with `--yes`.
- Repo-relative `.trellis/tasks/…` mentions inside the notes that stay are repointed by their full source paths. Stale pre-archive paths are repaired only when the task name is unique. Ambiguous or unsupported references are left unchanged and counted; references to other repositories are not rewritten.
- The `current_task` pointer in `.trellis/.runtime/sessions/*.json` is cleared, and `.trellis/tasks/` is removed once it is empty.

If a topic destination already exists under `.trellis/research/`, or a task root already contains `legacy`, migrate stops before touching anything and lists the collisions. Move or rename those entries before retrying. Migration directories must be real directories, not symlinks. Unprocessed entries, including dangling symlinks, keep `tasks/` from being removed and are reported. Note symlinks are never followed for rewriting.

## Integration and configuration updates

Host configuration is merged by field:

- Trae migration removes individual workflow files under `.trae/` only when their contents match Trellis's installation manifest: commands, skill files, agents and the two injector scripts. Custom entries with a `trellis-` prefix, edited templates and added skill attachments stay in place. Missing or invalid manifests leave these files untouched; the preview explains that retained workflow instructions need manual review. Migration replaces known legacy registrations in `.trae/hooks.json` with one mini-trellis SessionStart entry, preserving unrelated user handlers and settings. Invalid hook configuration stops migration before any writes.
- `.claude/settings.json` and `.codex/hooks.json` lose Trellis hooks that point at `inject-*.py`, `statusline.py`, or an old `session-start.py`, then receive mini-trellis's SessionStart entry. User hooks, `env`, and other fields stay.
- Cursor migration removes Trellis's known commands, skills, agents and injector scripts under `.cursor/`. In `.cursor/hooks.json`, it removes the retired injector registrations and replaces the entries for `.cursor/hooks/session-start.py` with one mini-trellis `sessionStart`. Other hooks and settings stay. An invalid hook configuration stops migration before any files change.
- `.codebuddy/settings.json` is merged the same way in 0.3.5. Known Trellis stage hooks are removed even if their scripts are already missing; user hooks in the same event remain. Invalid settings stop migration before file changes.
- Kiro migration replaces Trellis skills, the four shipped Trellis agents, and its workflow-state hook with project skills and a standalone SessionStart hook for CLI V3 / IDE 1.x. Other agent and hook files are kept. Start with `kiro-cli chat --v3` and use a built-in agent if your previous default was a Trellis agent.
- Antigravity migration uses Trellis's template hashes to identify unchanged `.agent/` workflows and skills, then installs shared skills under `.agents/` and registers both `SessionStart` and `PreInvocation` in `.agents/hooks.json`. The latter delivers the compact handoff. Edited workflows and other user customizations stay in place. Use the dry run to review the list. If Trellis has no identifying template hashes, use `mini-trellis init --antigravity -y` after migrating to add the integration.
- Droid migration removes the commands, skills, droids and three injection scripts shipped by Trellis. It removes their hook registrations from project settings and the active standalone hook file, even if the scripts were already deleted. It registers one mini-trellis SessionStart alongside your handlers in the file Droid uses for that event. Custom scripts such as `.factory/hooks/inject-company-context.py` stay in place.
- `.zcode/config.json` removes known Trellis hook invocations from `hooks.events`, including process/args entries and registrations with missing scripts. Other hooks, skills and settings stay; invalid configuration stops before changes. Review the resulting project declarations with `zcode hooks trust review --workspace . --json` and grant accepted digests yourself. Migration does not change user-level configuration or trust.
- `.pi/settings.json` loses `./extensions/trellis/index.ts` and `npm:pi-subagents`. Other extensions and packages stay.
- `.codex/config.toml` loses the Trellis notes and `[agents] max_depth = 1`, then receives the mini-trellis project config. User-owned keys are appended after it.

If an earlier migration left known `inject-*.py` registrations, preview the repair with `mini-trellis migrate --dry-run`, then run `mini-trellis migrate` again. The repair works even if the retired scripts are already gone and also consolidates duplicate Cursor startup entries.

v0.4.6 aligns hook deletion and configuration cleanup for Claude Code, Codex, and CodeBuddy. Direct Python script calls and Python interpreter calls with ordinary script arguments are recognized. Combined shell commands are preserved for manual review. Text-only mentions in environment values or `echo` commands no longer trigger a legacy-hook error.

## Files and settings after migration

- `.trellis/spec/`, `research/`, and `workspace/` are left alone. Your spec content survives, including any `backend/`/`frontend/` docs Trellis wrote; these remain searchable. SessionStart supplies a short entry, and articles are retrieved on demand.
- The first migration replaces `.trellis/config.yaml` with mini-trellis defaults. When the mini-trellis manifest is present, a repair keeps the existing config. Both install the bundled `.trellis/scripts/`. Re-apply any local script edits.
- A missing `.trellis/.gitignore` is added to keep local identity and runtime state out of Git. Existing user ignore rules are kept. This does not untrack files already in Git.
- Migrated task directories are topics under `.trellis/research/` now; `mem recall` searches active and archived notes without listing all topics at startup. `.trellis/tasks/` is removed only if no unprocessed entries remain.
- `.trellis/.version` is removed and mini-trellis never writes one, so the Trellis CLI stays quiet in that project.

## OpenCode protocol on migration

In 0.3.5, new OpenCode projects default to V2; migration preserves an existing V1 entry for compatibility. Use `migrate --opencode-version 1|2 --dry-run` to choose when migration needs a protocol. Switching an existing unowned Trellis entry directly is blocked: migrate it in place first, then review `refresh --opencode --opencode-version 2 --dry-run`. A protocol switch removes only an unchanged manifest-owned entry and preserves other plugins. Neither migration nor refresh changes the host binary, API, model or global trust.

## Existing history after migration

Migration preserves project knowledge; it does not turn every old chat into a spec. With 0.3.6 or later installed, refresh the project skills and explicitly ask `mini-trellis-session-insight` to organize selected supported sessions or supplied Markdown/text exports. It updates existing documents and retains sources; unresolved conflicts stay open. The organizing flow passes `--no-commit`, including when legacy configuration enables auto-commit. See the [history guide](history.md).
