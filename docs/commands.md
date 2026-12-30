# Commands and skills

Run project commands from the repository root. `mini-trellis --help`, `<command> --help`, and `mini-trellis mem help` show the installed CLI's reference.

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

For init, `-y` accepts defaults, `-s` skips existing files, and `-f` overwrites existing files. Prefer ordinary init and review its prompts when adding an integration. Refresh applies normal managed updates directly; replacements requiring confirmation are listed in one `[y/N]` prompt. See [upgrade and refresh](upgrade.md).

**Uninstall deletes knowledge under `.trellis/`, including spec, research, and journals.** Back up the content first and inspect `uninstall --dry-run`. See [upgrade and removal](upgrade.md).

## Memory commands

| Command | Reads | Typical use |
| --- | --- | --- |
| `mem recall "query"` | Project documents by default | Find a decision or rule |
| `mem read "ref" ["ref" ...]` | Sources referenced by recall | Expand one or more excerpts |
| `mem related [path]` | Documents, knowledge catalog and original plans | [Trace references and find related passages](recall.md#maintenance) |
| `mem journal` | Journal volumes for one developer | [Browse events and open the original lines](recall.md#maintenance) |
| `mem list` | Local session metadata | Select a session |
| `mem search "keyword"` | Local conversation text | Find the discussion |
| `mem context <session-id>` | Selected conversation turns | Read a bounded excerpt |
| `mem extract <session-id>` | Cleaned conversation | Review or export a session |
| `mem projects` | Known local projects | Find the project path |

<a id="mem-options"></a>
## Memory options

| Option | Applies to | Meaning / default |
| --- | --- | --- |
| `--cwd <path>` | recall, read, related, journal, list, search, context, extract | Choose the project directory |
| `--query "terms"` | related | Find paragraphs containing all terms. Supply a project-relative path, a query or both |
| `--developer <name>` | journal | Select a workspace when several exist |
| `--volume N`, `--session N` | journal | Find a volume, a numbered entry or both |
| `--source docs\|history\|all` | recall | Project documents (default), supported conversations, or both |
| `--platform <name>` | recall and session commands | `claude`, `codex`, `opencode`, `pi`, `droid`, `antigravity`, or `all`; defaults to all |
| `--global` | list, search, context, extract | Include all projects; recall rejects this option |
| `--since`, `--until` | Session selection | Inclusive date bounds (`YYYY-MM-DD`) |
| `--limit N` | recall, related, journal, list, search, projects | Defaults to 3 for recall, 10 for related/journal, 50 for list/search and 30 for projects |
| `--grep "words"` | context, extract | Match turns; multiple words use AND |
| `--turns N` | context | Matching turns to return; default 3 |
| `--around N` | context | Neighboring turns per match; default 1 |
| `--max-chars N` | recall, related, journal, read, context | Output budget. Defaults to 3000 for recall/related/journal, 4000 for read and 6000 for context |
| `--continue <next>` | recall, related, journal, read | Next page with the same scope or unread text for one document ref |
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
| `mini-trellis-remember` | Save confirmed corrections and research findings or update a requested project description. Add a dated journal only when useful or requested. |
| `mini-trellis-plan` | Ground a plan in the project, clarify decisions and define acceptance. |
| `mini-trellis-task` | Report progress, execute, verify or hand off the original plan. Find plans by goal and review open work without making changes. [Example](using.md#follow-a-plan) |
| `mini-trellis-update-spec` | Maintain a durable contract and its internal navigation. |
| `mini-trellis-session-insight` | Find project evidence or local history. Organize selected records on request. Check for conflicts, duplicates and broken links without editing. |

Checks are read-only. Remembering or organizing knowledge leaves project docs intact. Edit them for requested documentation work or project-authorized sync. See [working with project documents](writing-notes.md#working-with-project-documents).

### Finding plans with the installed helper

A new project may have no `.trellis/work/` directory yet. In that case `list` returns `not_found` without creating the directory. If you expect a plan, check the project root and where the plan was saved.

Run `python3 .trellis/scripts/task_record.py list` from the project root. It checks up to 100 directory entries per batch. A page can end sooner for large results. When `truncated` is true, pass the returned `next_offset` to `python3 .trellis/scripts/task_record.py list --offset 100`, replacing 100 with that value. The offset includes skipped files. Combine the original paths across batches and restart if the directory changes. Review `issues` for unreadable or missing originals. Listing works without a session ID and leaves selections unchanged. [How Task reviews the results](using.md#follow-a-plan)

If the host cuts off the JSON, retry the **same offset** with a smaller batch, such as `python3 .trellis/scripts/task_record.py list --offset 0 --limit 10`. Use the returned `next_offset` for the next call. The limit counts 1–100 directory entries, including skipped files. The list skips blank lines and shows up to 320 characters of the first nonempty line. `first_line_truncated` flags a clipped title, including on the final page. Search the originals for the requested issue or goal.

In Codex, `python3 .trellis/scripts/task_record.py selected --host codex` checks the selected original. Use `--host claude` for Claude Code. `whole_plan` indicates that the command returned the entire short plan. SessionStart reserves space for project knowledge and recovery instructions, then includes the plan only if it fits in full. With `excerpt_omitted`, open the original path. Selection and recovery validate UTF-8 throughout the plan. Recovery looks for section locations through the full file, even when the preview is omitted. `current_lines` can point to a conventional heading, or `opening_lines` to the opening of another layout. Both are optional and give inclusive line numbers starting at 1. Conditions and acceptance can be elsewhere. Refresh locations after edits.

### Recording by host

| Agent | Recording entry |
| --- | --- |
| Claude Code / OpenCode | `/mini-trellis:remember` |
| Codex / ZCode | `$mini-trellis-remember` or the named skill |
| Pi / OMP / Kiro / Antigravity / Droid / Trae / MiniMax Code | `/mini-trellis-remember` |
| Cursor / DeepSeek Harness | `mini-trellis-remember` skill |
| CodeBuddy | Named skill; CLI also supports `/mini-trellis:remember` |

Use the other skills by name in your request. See [Agent setup](agents.md) for integration-specific configuration.
