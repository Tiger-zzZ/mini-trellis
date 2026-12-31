# Migrate from Trellis

<a id="migrating-from-trellis"></a>

Trellis and mini share `.trellis/`. To switch from Trellis 0.5.19, 0.6.17 or 0.7 beta, use `migrate` and skip the new-project `init` step. Keep using your own specs, journals and research. Mini archives old tasks by default.

These migration steps apply to mini 0.5.1 through 0.5.3. Already migrated but your agent still suggests Trellis commands? [Update the CLI](upgrade.md) and [check for old instructions](#repair).

## 1. Back up and preview

Copy `.trellis/`, `AGENTS.md` and the agent configuration directories outside the project. Include Git-ignored files and the shared `.agents/` directory. For Antigravity, back up both `.agent/` and `.agents/`. If needed, [install the CLI](install.md).

<a id="preview"></a>
In a terminal at the repository root, preview the changes. This step is read-only.

```bash
mini-trellis migrate --dry-run
```

Check that the preview lists the agents you use. Look for your own files among the skills, hooks and scripts marked for removal. The first migration replaces `.trellis/config.yaml` and bundled scripts. Note any package settings or local changes you want to carry over. Resolve any path conflicts and preview again.

### Optional review before migrating

If your specs already cover your project requirements, [confirm the migration](#confirm). If you customized workflows or skills, you can share the preview with your current agent and ask for a review.

```text
I'm moving from Trellis to mini. Check the files marked for removal or replacement
in this preview, including attachments in skill directories. Keep this read-only.
Which business rules exist only there? Show the source, when each rule applies
and which project spec should hold it. For unfinished tasks, find the original
requirements, checks that already passed and the next step.
```

For example, put “Refunds after month-end close need finance approval” in the refund spec. Keep an exception for a single release with the task. Preview again after making changes.

**If you used 0.7 beta**, check `.trellis/workflows/` and specs with a `paths` field. Mini does not run Trellis workflows or schedule agents. Your agent reads specs on demand, so editing a matching file no longer loads them automatically. Keep the business rules in your specs and add a line to `.trellis/index.md` saying when to read each one. Adapt this example to your project.

```markdown
- .trellis/spec/backend/refund.md — Read when changing refunds or reconciliation under src/refund/
```

<a id="confirm"></a>
## 2. Confirm the migration

Once you have reviewed the preview, run the following command.

```bash
mini-trellis migrate
```

The first prompt defaults to cancelling. Enter `y` to proceed. If asked what to do with old task files, keep the default **Archive** to retain requirements and previous checks. **Delete permanently** discards those files.

When the preview lists `Local or unverified files`, mini saves those files under `.trellis/.backup-migrate-<suffix>/` using their original relative paths. Open the copies at the printed location and bring any rules you still need into your project specs. Review workflows marked `kept in place` at their original paths for outdated instructions.

Review the Git changes and agent settings, then run the installation check.

```bash
mini-trellis doctor
```

Check the `instructions` line. If it says `AGENTS.md is missing the managed mini-trellis block`, the project still needs instructions for your agent. **After migration**, run the setup command for that agent. For Codex, run `mini-trellis init -u Alex --codex` with your name, then repeat `mini-trellis doctor`. Skip this step if the instructions check passed.

Review the new hooks for [your agent](agents.md) and open a fresh session in the same project. For example, in Codex review and approve the project hook in `/hooks`.

<a id="resume-check"></a>
## 3. Find a familiar rule

Replace “report exports” with a feature you know. Ask in the new chat.

```text
I want to add a format to report exports. What rules apply here?
Show me the existing specs and the relevant implementation, with file paths.
Keep this read-only.
```

Open the cited file. Check that your agent found the spec you maintained and included the conditions you remember. You can now use it for [everyday work](using.md).

<a id="resume-legacy"></a>
## 4. Pick up one unfinished task

Mini does not automatically turn every old task into a plan. If you chose Archive, a requirement such as `.trellis/tasks/12-03-report-export/prd.md` now lives at `.trellis/research/12-03-report-export/legacy/prd.md`. Substitute your task name below.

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

<a id="repair"></a>
## Check for old instructions after a previous migration

Run `mini-trellis doctor` in the project root. If it detects Trellis files or registrations, review `mini-trellis migrate --dry-run`. Back up your work, then run `mini-trellis migrate` and `mini-trellis doctor` again. Open a new session and [look up a familiar rule](#resume-check).

For tasks moved by a previous migration, the CLI checks active research topics for `legacy/prd.md` or `legacy/task.json`. It repairs broken links when the target is clear and leaves working relative links alone. If the originals are missing, [check your backup](#task-files).

If your agent still suggests an old command, ask which file it came from. A spec you edited may contain both project requirements and retired steps. Compare it with your backup, remove the steps that no longer apply and check the links in any custom indexes.

<a id="task-files"></a>
## Where task material goes

Each `.trellis/tasks/<name>/` moves to `.trellis/research/<name>/`. Previously archived tasks keep the `archive/YYYY-MM/<name>/` hierarchy. Paths below are relative to each task directory.

| Original files | After choosing Archive |
| --- | --- |
| `design.md`, `research/` | Keep their layout |
| `prd.md`, `task.json`, `implement*`, `check.jsonl`, `drafts/` and other files | Move into `legacy/` |

`--yes` uses the default **Archive** option. **Delete permanently** removes the files in the second row.

For example, with Archive a Markdown link in `design.md` pointing to `./prd.md` now points to `./legacy/prd.md`. Mini also updates `.trellis/tasks/…` paths in `.trellis/index.md`, specs, existing research and incoming notes when it can identify the migrated target. Ambiguous links stay unchanged. Check references in journals, existing archives and other repositories separately.

Migration clears `current_task` in `.trellis/.runtime/sessions/*.json` and removes `.trellis/tasks/` only once it is empty.

If a topic destination already exists under `.trellis/research/`, or a task root already contains `legacy`, migrate stops before touching anything and lists the collisions. Move or rename those entries before retrying. Migration directories must be real directories, not symlinks. Unprocessed entries, including dangling symlinks, keep `tasks/` from being removed and are reported. Note symlinks are never followed for rewriting.

## Integration and configuration updates

Mini merges agent settings. Check these files in the preview.

- Trae migration removes individual workflow files under `.trae/` only when their contents match Trellis's installation manifest. This applies to commands, skill files, agents and the two injector scripts. Custom entries with a `trellis-` prefix, edited templates and added skill attachments stay in place. Missing or invalid manifests leave these files untouched. Review any remaining workflow instructions manually. Migration replaces known legacy registrations in `.trae/hooks.json` with one mini-trellis SessionStart entry, preserving unrelated user handlers and settings. Invalid hook configuration stops migration before any writes.
- `.claude/settings.json` and `.codex/hooks.json` lose Trellis hooks that point at `inject-*.py` or an old `session-start.py`. Claude Code also handles `statusline.py`. Mini then registers its SessionStart hook. Unrelated hooks, `env` and other settings stay. Save local scripts with matching names separately before you migrate.
- Cursor migration removes known Trellis commands, skills, agents and injector scripts under `.cursor/`, including the old `trellis-spec-bootstarp` skill in 0.5.19. In `.cursor/hooks.json`, it removes the retired injector registrations and replaces the entries for `.cursor/hooks/session-start.py` with one mini-trellis `sessionStart`. Other hooks and settings stay. An invalid hook configuration stops migration before any files change.
- `.codebuddy/settings.json` is merged the same way. Known Trellis stage hooks are removed even if their scripts are already missing. User hooks in the same event remain. Invalid settings stop migration before file changes.
- Kiro migration replaces Trellis skills, the four shipped Trellis agents, and its workflow-state hook with project skills and a standalone SessionStart hook for CLI V3 / IDE 1.x. Other agent and hook files are kept. Start with `kiro-cli chat --v3` and use a built-in agent if your previous default was a Trellis agent.
- Antigravity migration removes verified stock workflows and skills under `.agent/`, including the old `workflows/continue.md`. Mini installs shared skills under `.agents/` and registers `SessionStart` and `PreInvocation` in `.agents/hooks.json`. If Antigravity is missing from the preview, use `mini-trellis init --antigravity -y` after migration to add it.
- Droid migration removes the commands, skills, droids and three injection scripts shipped by Trellis. It removes their hook registrations from project settings and the active standalone hook file, even if the scripts were already deleted. It registers one mini-trellis SessionStart alongside your handlers in the file Droid uses for that event. Custom scripts such as `.factory/hooks/inject-company-context.py` stay in place.
- `.zcode/config.json` removes known Trellis hook invocations from `hooks.events`, including process/args entries and registrations with missing scripts. Other hooks, skills and settings stay. Invalid configuration stops before changes. Review the resulting project declarations with `zcode hooks trust review --workspace . --json` and grant accepted digests yourself. Migration does not change user-level configuration or trust.
- `.pi/settings.json` loses `./extensions/trellis/index.ts` and `npm:pi-subagents`. Other extensions and packages stay.
- `.codex/config.toml` loses the Trellis notes and `[agents] max_depth = 1`, then receives the mini-trellis project config. User-owned keys are appended after it.

Mini can remove known hook registrations even after the scripts are gone. For Claude Code, Codex and CodeBuddy it recognizes direct Python script calls and interpreter calls with ordinary arguments. Review combined shell commands manually.

## Files and settings after migration

- Mini removes verified stock Trellis spec templates, keeps your own specs and adds a link to `mini-memory.md` in `.trellis/spec/guides/index.md`.
- Your developer journals stay in `.trellis/workspace/`. You can still search your existing notes under `.trellis/research/`.
- The first migration replaces `.trellis/config.yaml`. A repair keeps the existing configuration when the mini manifest is present. Check your package settings and any edits you made to bundled scripts.
- A missing `.trellis/.gitignore` is added to keep local identity and runtime state out of Git. Existing user ignore rules are kept. This does not untrack files already in Git.
- Use `mem recall` to find migrated research and archived notes. Your agent can read the originals as needed.
- `.trellis/.version` is removed and mini-trellis never writes one, so the Trellis CLI stays quiet in that project.

## OpenCode protocol on migration

New mini installations for OpenCode default to V2. Migration preserves an existing V1 entry. If the CLI asks for a protocol, preview V1 with `mini-trellis migrate --opencode-version 1 --dry-run` or use `2` to preview V2.

To upgrade a Trellis V1 entry to V2, migrate it in place first, then review `mini-trellis refresh --opencode --opencode-version 2 --dry-run`. A protocol switch removes only an unchanged entry owned by the installation manifest and preserves other plugins. The host binary, API, model and global trust settings stay the same.

## Existing history after migration

If old conversations contain decisions worth keeping, ask `mini-trellis-session-insight` to organize selected sessions or supplied Markdown or text exports. It updates existing documents, retains sources and leaves unresolved conflicts open. The organizing flow uses `--no-commit` even when legacy configuration enables auto-commit. See the [history guide](history.md).
