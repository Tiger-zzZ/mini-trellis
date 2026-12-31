# Commands and skills

Run setup commands such as `init` and `refresh` from the project root. The read-only `doctor` command also works from a subdirectory. It identifies the root it checks and stops at a separate Git repository or worktree. `mini-trellis --help`, `<command> --help`, and `mini-trellis mem help` show the installed CLI's reference.

## Project commands

| Command | Purpose | Options |
| --- | --- | --- |
| `init` | Create project knowledge directories and agent integration files | `-u, --user <name>`, agent flags, `-y`, `-f`, `-s` |
| `migrate` | Convert a Trellis installation | `--dry-run`, `-y`, `--opencode-version <version>` |
| `upgrade` | Update the global CLI and refresh the current initialized project | `--dry-run`, `--tag <tag-or-version>` |
| `refresh` | Update managed project files | `--dry-run`, `--json`, agent flags, `--opencode-version <version>` |
| `doctor` | Inspect configuration, files and the last observed hook run. It can also [locate missing managed entries and scripts](upgrade.md#check-capabilities) | `--json` |
| `platforms` | List configured agents | `--json` |
| `uninstall` | Remove the project's integration and all of `.trellis/` | `--dry-run`, `-y` |

Init and refresh accept `--claude`, `--codex`, `--cursor`, `--trae`, `--opencode`, `--pi`, `--omp`, `--kiro`, `--dsh`, `--mcode`, `--codebuddy`, `--zcode`, `--antigravity`, and `--droid`. OpenCode also accepts `--opencode-version 1|2`.

Use `init -u` to choose a personal journal name. In a new project, `init -y` defaults to Claude Code if you omit the agent flags. `-s` skips existing files, and `-f` overwrites existing files. Prefer ordinary init and review its prompts when adding an integration. Refresh applies normal managed updates directly; replacements requiring confirmation are listed in one `[y/N]` prompt. See [upgrade and refresh](upgrade.md).

**Uninstall deletes knowledge under `.trellis/`, including spec, research, and journals.** Back up the content first and inspect `uninstall --dry-run`. See [upgrade and removal](upgrade.md).

## Memory commands

| Command | Reads | Typical use |
| --- | --- | --- |
| `mem recall "query"` | Project documents by default | Find a decision or rule |
| `mem read "ref" ["ref" ...]` | Sources referenced by recall | Expand one or more excerpts |
| `mem list` | Local session metadata | Select a session |
| `mem search "keyword"` | Local conversation text | Find the discussion |
| `mem context <session-id>` | Selected conversation turns | Read a bounded excerpt |
| `mem extract <session-id>` | Cleaned conversation | Review or export a session |
| `mem projects` | Known local projects | Find the project path |

<a id="mem-options"></a>
## Memory options

| Option | Applies to | Meaning / default |
| --- | --- | --- |
| `--cwd <path>` | recall, read, list, search, context, extract | Choose the project; defaults to the working directory |
| `--source docs\|history\|all` | recall | Project documents (default), supported conversations, or both |
| `--platform <name>` | recall and session commands | `claude`, `codex`, `opencode`, `pi`, `droid`, `antigravity`, or `all`; defaults to all |
| `--global` | list, search, context, extract | Include all projects; recall rejects this option |
| `--since`, `--until` | Session selection | Inclusive date bounds (`YYYY-MM-DD`) |
| `--limit N` | recall, list, search, projects | Defaults: recall 3, list/search 50, projects 30 |
| `--grep "words"` | context, extract | Match turns; multiple words use AND |
| `--turns N` | context | Matching turns to return; default 3 |
| `--around N` | context | Neighboring turns per match; default 1 |
| `--max-chars N` | recall, read, context | Output budget; defaults 3000 / 4000 / 6000 |
| `--continue <next>` | recall, read | Next page of the same query or unread text for one document ref |
| `--successor` | read | Open the verified replacement of one document and return its ref |
| `--include-children` | search, context | Merge OpenCode V1, Droid, or Antigravity child sessions into parents |
| `--phase <name>` | extract | `brainstorm`, `implement`, or `all`; defaults to all |
| `--json` | All memory commands except help | Machine-readable output |

The platform filter applies to history in `--source history` and `--source all`. Dates filter session commands, not the unified recall results. Read accepts refs from the selected project. Extract is unbounded and does not use `--max-chars`.

```bash
mini-trellis mem recall "callback retries" --limit 5 --max-chars 5000
mini-trellis mem list --platform codex --json --limit 10
mini-trellis mem context <full-session-id> --platform codex --grep "retry" --turns 3
mini-trellis mem search "callback" --cwd /path/to/project
```

<a id="skills"></a>
## Agent skills

These are instructions used inside the coding agent, rather than additional `mini-trellis` CLI subcommands.

| Skill | Use it for |
| --- | --- |
| `mini-trellis-remember` | Save a confirmed correction, research finding or project description in its owning document. Add a dated journal only when useful or requested. |
| `mini-trellis-plan` | Ground a plan in the project, clarify decisions and define acceptance. |
| `mini-trellis-task` | Report progress, execute, verify or hand off the original plan. Find plans by goal and review open work without making changes. [Example](using.md#follow-a-plan) |
| `mini-trellis-update-spec` | Maintain a durable contract and its index. Keep an existing docs contract in place. |
| `mini-trellis-session-insight` | Find project evidence or local history. Organize selected records on request. Check for conflicts, duplicates and broken links without editing. |

### Finding plans with the installed helper

Ask your agent to find a plan by name or ID. `mem recall` searches documents and skips `.trellis/work/`. Empty document results can include a `scopeHint` when the output budget allows. A strong document match can still be a rejected proposal. Check the original for corrections and approval.

A new project may have no `.trellis/work/` directory yet. In that case `list` returns `not_found` without creating the directory. If you expect a plan, check the project root and where the plan was saved.

To narrow a search, run `python3 .trellis/scripts/task_record.py list --match "METER-Q7"`. It checks paths and text for a case-insensitive literal, including plans ignored by Git. A result can point to the matching line (`match_line`). The cursor retains the filter. Start from page one when changing the query. An empty page with `truncated: true` still has more entries to check.

Run `python3 .trellis/scripts/task_record.py list` at the project root. Each batch checks up to 100 directory entries, including skipped files. Large results can end a page sooner. When `truncated` is true, copy the returned `next_cursor` into `python3 .trellis/scripts/task_record.py list --cursor "<next_cursor>"`. If the JSON is cut off, repeat the same page with a smaller batch such as `--limit 10` (1–100).

A cursor checks for changes to the work directory. On `directory_changed`, discard the partial list and restart once. If changes continue, report the unchecked scope. Older helpers use `--offset N` with `next_offset`, which skips the change check between pages. Neither method freezes plan contents. Check `issues` even on the last page, combine results by original path and open the plans to verify current goals and conditions. The first nonempty line is a hint, clipped at 320 characters (`first_line_truncated`). Listing requires no session ID and leaves the selection untouched. [How Task reviews the results](using.md#follow-a-plan)

In Codex, `python3 .trellis/scripts/task_record.py selected --host codex` checks the selected original. Use `--host claude` for Claude Code. `whole_plan` indicates that the command returned the entire short plan. SessionStart reserves space for project knowledge and recovery instructions, then includes the plan only if it fits in full. With `excerpt_omitted`, open the original path. Selection and recovery validate UTF-8 throughout the plan. Recovery looks for section locations through the full file, even when the preview is omitted. `current_lines` can point to a conventional heading, or `opening_lines` to the opening of another layout. Both are optional and give inclusive line numbers starting at 1. `line_count` gives the total lines in the original. The optional `section_lines` points to as many as eight of the last level-one and level-two headings. These numbers are navigation aids. If tool output stops early, read the remaining sections for changes, holds and acceptance. Report any gaps. Refresh locations after edits.

### Recording by host

| Agent | Recording entry |
| --- | --- |
| Claude Code / OpenCode | `/mini-trellis:remember` |
| Codex / ZCode | `$mini-trellis-remember` or the named skill |
| Pi / OMP / Kiro / Antigravity / Droid / Trae / MiniMax Code | `/mini-trellis-remember` |
| Cursor / DeepSeek Harness | `mini-trellis-remember` skill |
| CodeBuddy | Named skill; CLI also supports `/mini-trellis:remember` |

Use the other skills by name in your request. See [Agent setup](agents.md) for integration-specific configuration.
