# Agent setup

This guide covers the integrations in 0.5.3. Codex, Claude Code and Antigravity are the primary maintenance focus. Work on the other integrations follows user feedback.

## Capabilities

<a id="task-continuity"></a>
### Picking up a plan

After initialization or refresh with this version, every integration below provides Plan, Task, remember, update-spec and session-insight through native skill, command or prompt entries. Give Task the original Markdown plan path on any host. Codex and Claude Code can also locate a plan you explicitly selected in the same checkout when the host supplies a reliable session ID. Your current request determines whether Task reports progress or continues work.

| Host | Five capabilities | Recovery of a selected plan |
| --- | --- | --- |
| Codex | All five | The project hook registers `startup`, `resume`, `clear` and `compact`. Once trusted, it can supply the selected plan on startup, resume and compact. |
| Claude Code | All five | The project hook can recover a selection on startup, ordinary resume and compact. [Check and refresh the integration](upgrade.md#check-capabilities) in older projects. |
| Antigravity | All five | SessionStart provides project knowledge and PreInvocation can deliver a post-compaction handoff. Task can find a plan by goal or use the supplied path. Antigravity has no `task_record` session binding. |
| Other listed integrations | All five | Give Task a goal or the original path to resume work. |

On Codex and Claude Code, `clear` skips the previously selected plan. A missing or unreadable original leaves the selection intact. A shared `.agents/skills/` directory alone cannot identify the configured hosts. When moving to a fresh session or another host, share the plan and its referenced files. Treat a preview as a hint. Reopen the original to check any hold and the scope of the current request before acting. [Try a handoff](case-handoff.md)

In any integration, Task can also [find plans by goal](case-find-plan.md) in the current project.

### Project knowledge and conversation history

| Agent | Init flag | Knowledge entry | Local history | Compact handoff |
| --- | --- | --- | --- | --- |
| Claude Code | `--claude` | SessionStart, including resume | Yes | Current session / boundary |
| Codex | `--codex` | Trusted project hook, including resume | Yes | Current session / boundary |
| Cursor | `--cursor` | Local sessionStart and skills | — | Saved project documents |
| Trae IDE | `--trae` | Startup SessionStart and skills | — | Saved project documents |
| OpenCode V1 | `--opencode --opencode-version 1` | Plugin | Yes | Select session manually |
| OpenCode V2 | `--opencode` | Each outgoing request | — | Saved project documents |
| Pi | `--pi` | Extension and command | Yes | Select session manually |
| Oh My Pi (OMP) | `--omp` | Native extension and command | — | Saved project documents |
| Kiro CLI V3 / IDE 1.x | `--kiro` | SessionStart and skills | — | Saved project documents |
| DeepSeek Harness | `--dsh` | Instructions and skills | — | Saved project documents |
| MiniMax Code | `--mcode` | Skills and opt-in SessionStart | — | Saved project documents |
| CodeBuddy CLI / IDE | `--codebuddy` | SessionStart and skills | — | Saved project documents |
| ZCode | `--zcode` | SessionStart, after trust | — | Saved project documents |
| Google Antigravity | `--antigravity` | SessionStart, PreInvocation and skills | Yes | Current session / boundary |
| Factory Droid | `--droid` | SessionStart and skills | Yes | Current session / boundary |

A dash means native transcripts are not parsed. You can supply Markdown/text exports to [session-insight](history.md). Combine init flags to use more than one agent in a repository.

<a id="claude"></a>
## Claude Code

```bash
mini-trellis init --claude
```

Start Claude Code at the project root in the active worktree. Review the project and hook prompts, then open a new session. Starting in a subdirectory can leave the root hook unloaded. Run `mini-trellis doctor` there to locate the project root. Record with `/mini-trellis:remember`. Local history is read from Claude's project store, and `mem context --platform claude` can use the compact handoff's full session ID.

In a [Claude Desktop worktree](https://code.claude.com/docs/en/worktrees#worktree-sessions-from-the-desktop-app), Claude may run the hook from the main checkout. Starting with 0.5.3, the hook reads the active worktree's branch, knowledge and selected plan. A worktree without its own `.trellis/` gets no startup context from mini-trellis. [Upgrade](upgrade.md) where the hook is installed, usually the main checkout. If you updated the CLI separately with npm, run `mini-trellis refresh --claude` there.

## Codex

```bash
mini-trellis init --codex
```

1. Start Codex at the project root and review the project trust prompt.
2. Review and approve the project hook in `/hooks`.
3. If your Codex version requires it, enable `hooks = true` under `[features]` in user configuration.
4. Start a new session, then run `mini-trellis doctor` and check the `codex-runtime` timestamp.

The installed command uses a relative path to `.codex/hooks/session-start.py`. Starting in a subdirectory can fail before the script runs. Check the root reported by `mini-trellis doctor` and reopen Codex there. If you need to keep working in the current session, ask it to read the relevant project files directly.

Use `$mini-trellis-remember`. Project trust and hook trust are checked separately. If `/hooks` shows a change after an update, review the hook again. With hooks off, you can still ask the agent to find and cite project files. For history lookup, use `--platform codex` and the full session ID from JSON or the compact hint.


## Cursor

```bash
mini-trellis init --cursor -y
```

Init writes the managed block in `AGENTS.md`, the project skills under `.cursor/skills/`, and a `.cursor/hooks.json` that registers only `sessionStart`. Record with the `mini-trellis-remember` skill. Recall with `mini-trellis mem recall`, then `mem read` when the excerpt is missing a condition.

Startup context comes from the current Cursor project, even when the launch environment contains another agent's project path.

The generated local `sessionStart` entry is verified on Cursor 3.27.22. To check the full setup, start a new chat and ask the agent to recall a saved rule. `AGENTS.md` plus `mem recall` also works when the short entry is unavailable. Cursor-managed cloud agents do not run `sessionStart`; self-hosted machines remain unverified. Cursor conversation history is not parsed.

First loop:

1. Run the init command above from the project root.
2. Open a new local agent chat. `mini-trellis doctor` should show `cursor` and `cursor-trigger` as ok. `cursor-runtime` stays unknown until a hook run is on disk.
3. Confirm one rule. Ask the agent to update the existing topic, or create a short spec if none exists, then use `mini-trellis-remember`. Check the saved topic and its catalog entry.
4. Open another chat and run `mem recall` for that rule. The excerpt should keep the condition and the source.

`init` and `refresh` keep unrelated hooks in `.cursor/hooks.json`. A user `version` value is left as-is. If that file is not valid JSON or has an invalid hooks structure, init prints `Skipped .cursor/hooks.json` and leaves it, and refresh stops with a conflict. `doctor` reports `cursor-config` for those errors and for a missing mini-trellis `sessionStart` registration.

| What you see | What to do |
| --- | --- |
| Hooks log never says a project `sessionStart` hook loaded | Open the project root that contains `.cursor/hooks.json`. |
| `cursor-runtime` is unknown | No successful hook record yet. Start one local agent chat, then read `.trellis/.runtime/hooks/cursor.json`. |
| The hook succeeded and the model still has no recall instruction | Follow the project entry in `AGENTS.md` and ask for `mini-trellis mem recall` in a new chat. |
| `cursor-config` warns | Follow the detail: fix invalid JSON or hooks structure first, or run `init --cursor` to restore a missing registration. User hooks are kept. |
| Cursor-managed cloud agent | `sessionStart` does not run. Notes in the repo are still there; call `mem recall`. |

<a id="trae"></a>
## Trae IDE

```bash
mini-trellis init --trae
mini-trellis doctor
```

Open the project in Trae, trust its directory, and enable the configured hooks under Settings → Hooks → Project. Review the SessionStart command, then start a new conversation and send its first message. Run `mini-trellis doctor` again to check the observed hook execution. Init writes five project skills under `.trae/skills/` and one SessionStart registration in `.trae/hooks.json`. Use `/mini-trellis-remember` to save confirmed knowledge; `mem recall` and `mem read` find the project documents in later sessions.

Trae currently documents SessionStart for new sessions (`source: startup`). Native conversation history and compression boundaries are not parsed; saved Markdown remains available across sessions. If Trae's built-in project memory conflicts with an updated document, check the document's latest confirmed rule and correction record.

Repeated init and refresh preserve user hooks and settings. Invalid hook JSON or structure stops the update before writing assets. Adding Trae to an older project updates its managed session and lock helpers; local helper edits require review with refresh. Uninstall removes mini-trellis registrations and skills while preserving user hooks and skills.

The integration follows the [Trae IDE hook contract](https://docs.trae.ai/ide/hook-configuration-reference?_lang=en) and [project skill discovery](https://docs.trae.ai/ide/skills?_lang=en).

<a id="opencode"></a>
## OpenCode V1 and V2

Starting in 0.3.5, new projects default to OpenCode V2, the primary development target. Existing projects keep their installed protocol. No local binary or protocol prompt is required for a fresh install:

```bash
mini-trellis init --opencode -y
```

For a V1 host, explicitly pass `--opencode-version 1`; V1 remains a legacy compatibility option. V1 uses `.opencode/plugins/session-start.js`; V2 uses `.opencode/plugins/mini-trellis/index.js`. The short memory entry and knowledge-writing rules are shared. V2 adds the entry to each outgoing model request; it does not persist the entry as a user message or preload all notes.

| Mechanism | V1 | V2 |
| --- | --- | --- |
| Plugin registration | Factory function returning hooks | `id` / `setup(ctx)` registering hooks |
| Short entry injection | `experimental.chat.messages.transform` edits message copies | `ctx.session.hook("context")` edits the request system context |
| Project location | Plugin instance `directory` | Actual session directory resolved from its ID |

Both adapters share entry generation and knowledge skills, and neither writes the entry into stored chat history. One protocol is active per project; teams using both V1 and V2 must explicitly select and switch, rather than activate both entries. See the [official migration guide](https://opencode.ai/v2/docs/build/plugins/migrate-v1/) for protocol differences.

Ordinary `refresh` follows the installed protocol, even after the local binary changes. To switch, review the exact file changes first:

```bash
mini-trellis refresh --opencode --opencode-version 2 --dry-run
mini-trellis refresh --opencode --opencode-version 2
```

Use `1` to switch back. Only an unchanged, manifest-owned old entry is removed. Modified or unowned plugin assets stop the switch before writes; unrelated plugins stay. The project package.json is merged, preserving the host SDK pin and user dependencies. Invalid package structure or an incompatible CommonJS type stops the update. Two active entries are a conflict. `doctor` reports a local binary/protocol mismatch and the last observed hook outcome; check a new conversation to verify that the entry is available to the agent.

Uninstall preserves the shared `.opencode/package.json`, including SDK dependencies used by the host or other plugins.

V1 1.18.29 and V2 2.2.0 are the protocol targets. The V1 SQLite reader does not parse V2's `session_v2`/`session_message` history. `opencode-v2-history-unsupported` means those conversations were skipped, even when there are no hits. Project Markdown and V1 history remain available. Do not treat this warning as evidence that the project has no memory.

<a id="codebuddy"></a>
## CodeBuddy CLI and IDE

Requires 0.3.5:

```bash
mini-trellis init --codebuddy -y
```

Both interfaces use the same `.codebuddy/settings.json` and `.codebuddy/skills/`. The shared `mini-trellis-remember` skill is the common recording entry. CLI also loads `.codebuddy/commands/mini-trellis/remember.md` as `/mini-trellis:remember`, generated from the same instructions. There is one installation and one set of writing rules. In CodeBuddy, log in if requested and review any project/hook trust prompt. Mini-trellis does not change your API, model or global trust. Restart the chat after changing hook settings.

Record a confirmed decision with the `mini-trellis-remember` skill (or `/mini-trellis:remember` in CLI); update an existing topic before creating another. `mem recall`/`mem read` search saved project knowledge. CodeBuddy transcripts are not parsed.

Repeated init and refresh preserve user hooks, environment and permissions. Invalid JSON, settings arrays/null, malformed hook groups or matchers stop the host update without replacing files. `doctor` reports missing registration and observed runtime errors; no runtime record stays unknown.

<a id="zcode"></a>
## ZCode (Z.ai)

Install the project skills under `.agents/skills/`, shared with Codex, and a SessionStart hook in `.zcode/config.json`:

```bash
mini-trellis init --zcode -y
```

In ZCode Desktop, open **Settings → Hooks**, select this project, review `.zcode/hooks/session-start.py`, and choose **Trust**. Start a new session to load the project knowledge entry.

For a separately installed ZCode CLI, use the workspace path shown by the host:

```bash
zcode skills list --cwd . --json
zcode hooks trust review --workspace . --json
```

Review the command and script, then grant the returned `hookDeclarationDigest` and check the result:

```bash
zcode hooks trust grant --workspace . --hook-digest <reviewed-hookDeclarationDigest>
zcode hooks trust status --workspace . --json
mini-trellis doctor
```

Use `$mini-trellis-remember` or the named skill to record confirmed decisions. Existing topics keep their language, and optional journal entries link to the updated files. Use `mini-trellis-session-insight` to find project knowledge with `mem recall`/`mem read`, or organize supplied Markdown/text into project documents.

After compact, `AGENTS.md` guides the agent to the same saved knowledge and skills. ZCode Desktop 3.17.2 / core 0.17.1 invokes the entry at session startup; compact continues with the project guidance already provided by the host.

Init and refresh preserve your configuration, hooks and other skills. Review changed hook declarations in ZCode after refreshing. If a same-name skill already exists under `.zcode/skills/`, move or rename it before installing the shared skill. `doctor` shows project registration and the latest observed execution; use ZCode's hook panel or `trust status` to check trust.

<a id="pi"></a>
<a id="pi-and-omp"></a>
## Pi / Oh My Pi (OMP)

Use mini-trellis 0.3.8 or later. Choose the host you run:

```bash
# Pi
mini-trellis init --pi -y
pi

# Oh My Pi (OMP)
mini-trellis init --omp -y
omp
```

Run these commands from the project root. Pi uses `.pi/extensions/` and `.pi/prompts/`, with shared skills under `.agents/skills/`. OMP uses its native `.omp/extensions/`, `.omp/prompts/` and `.omp/skills/`. Both load the same short memory entry through `before_agent_start`; OMP discovers the installed assets automatically. To use both in one project, initialize with `--pi --omp`.

Pi uses a dedicated prompt section when available. OMP keeps the memory entry in its own prompt block. Both reuse it in a session. They check `.trellis/index.md` for changes before the next prompt and reload after compaction or session changes. For an edit to a linked document, read the source directly.

For an existing mini-trellis project, update its host assets with the new CLI:

```bash
mini-trellis refresh --pi
# Add or update OMP in the same project:
mini-trellis refresh --omp
```

Review Pi's project trust prompt, then start a new host session after installing or refreshing. Keep your model configured in Pi or OMP as usual. In the chat, either record the discussion with `/mini-trellis-remember` or supply the confirmed conclusion directly:

```text
/mini-trellis-remember Only idempotent callbacks auto-retry, at most 3 times; the first delay is 427 ms. Non-idempotent callbacks require manual handling.
```

The agent updates the existing topic, reads it back, and returns its link. In a later session, ask the agent for the callback retry rule, or run `mini-trellis mem recall "callback retry"` in a terminal. `mini-trellis-session-insight` can organize a supplied Markdown/text export into the existing project documents; `mini-trellis-update-spec` maintains lasting contracts. Ask for either skill by name in the chat.

Pi local conversation history is searchable. OMP recall uses saved project Markdown; to organize an OMP conversation, supply a Markdown/text export. See the official [Pi prompt template](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/prompt-templates.md) and [OMP discovery](https://github.com/can1357/oh-my-pi/blob/v18.18.3/docs/extension-loading.md) documentation.

<a id="kiro"></a>
## Kiro CLI and IDE

Use Kiro CLI V3 or IDE 1.x with standalone project hooks:

```bash
mini-trellis init --kiro -y
kiro-cli chat --v3
```

Open the project and accept Kiro's workspace trust prompt. `.kiro/hooks/mini-trellis.json` registers SessionStart, and `.kiro/skills/` contains remember, session-insight, update-spec, plan and task. Start a new session to load the short project entry; use `/mini-trellis-remember` to save a confirmed decision and `mini-trellis mem recall <query>` to retrieve it later. After compact, use the saved project notes through `AGENTS.md` and recall.

`refresh --kiro` updates installed assets, and `doctor` checks registration and the latest execution. Existing Trellis projects use `mini-trellis migrate` to replace their Trellis skills, agents and workflow hook with this project entry. Kiro uses the [current standalone hook format](https://kiro.dev/docs/hooks/) and [Agent Skills](https://kiro.dev/docs/skills/).

<a id="antigravity"></a>
## Google Antigravity

Install from the project root and open the same project in the Antigravity App, CLI (`agy`), or standalone IDE.

```bash
mini-trellis init --antigravity -y
mini-trellis doctor
```

The integration shares remember, session-insight, update-spec, plan, and task with Codex and ZCode under `.agents/skills/`. Use `/mini-trellis-remember` to save a decision and `mini-trellis mem recall <query>` to find the project rule in a later session.

The project `.agents/hooks.json` registers `SessionStart` and `PreInvocation` in the `mini-trellis-session-start` group. Check the group in `/hooks` in the CLI or in the desktop Customizations panel, then open a new session. `doctor` reports the installed registration and the last observed execution.

Current builds use `.agents/` and support `SessionStart`. CLI 1.5.4 and later include `cwd`. For earlier payloads, the mounted workspace paths must resolve to the same initialized project. On older builds that only discover `.agent/skills` or lack `SessionStart`, open the project root and ask the agent to use `AGENTS.md` or read the shared skill by path. See the [Antigravity skills](https://antigravity.google/docs/skills) and [hooks](https://antigravity.google/docs/hooks) references.

After a transcript checkpoint, `PreInvocation` delivers a one-time handoff. This requires `hookEventName` in the hook input, provided by CLI 1.5.4 and later. Run `mini-trellis mem context <conversationId> --platform antigravity` to read the turns before compaction. The history reader checks `ANTIGRAVITY_APP_DATA_DIR`, then the `antigravity-cli`, `antigravity`, and `antigravity-ide` directories under `~/.gemini/`. A conversation is visible from each of its workspaces. Use `--include-children` with search or context to include subagent sessions.

Upgrade a SessionStart-only installation with `mini-trellis refresh --antigravity`. Add `--dry-run` to preview. Refresh keeps existing hook groups and their enablement choices. If a legacy customization directory already contains a skill under the same name, move or rename that copy before enabling the shared skill.

<a id="droid"></a>
## Factory Droid

```bash
mini-trellis init --droid -y
droid
```

Run both commands from the project root. Init installs remember, session-insight, update-spec, plan and task under `.factory/skills/`, the hook script `.factory/hooks/session-start.py`, and a SessionStart registration (`startup|resume|clear|compact`) in the project’s active hook configuration. New projects use `.factory/hooks.json`. When `SessionStart` already comes from `.factory/settings.json` or the legacy `.factory/hooks/hooks.json`, mini-trellis updates it there. The hook command uses a project-relative path, so start `droid` from the project root. Check the entry in `/hooks`, then open a new session.

Record with `/mini-trellis-remember`. Local history is read from `~/.factory/sessions/`. Subagent sessions list their parent session, and injected reminders, skill bodies and UI notices are left out of the dialogue. The compact handoff includes the session ID; use it with `mini-trellis mem context <full-session-id> --platform droid`.

Init and refresh preserve other handlers, explicit empty event lists, and `hooksDisabled`. Project settings support JSONC comments and a UTF-8 BOM. Invalid JSON or an invalid `SessionStart` array stops the write. `doctor` checks that the registration covers all four session sources and reports the last observed hook run under `droid-runtime`.

<a id="minimax"></a>
## MiniMax Code

```bash
mini-trellis init --mcode
mini-trellis doctor
mcode
```

Run these commands from the project root. To add MiniMax Code to an existing project, use `mini-trellis init --mcode`.

By default, `refresh` detects MiniMax Code through mini-trellis skills or installation records. A project's own `.minimax/hooks/session-start.py` does not trigger setup. If that script conflicts with the integration, `init --mcode` and `refresh --mcode` stop and preserve the file.

Git may check the script out with CRLF line endings. Starting with RC.4, if the rest of the script matches the template or the recorded installation, it can go through normal refresh. Run `mini-trellis refresh --dry-run` first. If prompted to overwrite, review each listed file before confirming.

mini-trellis maintains project instructions in `AGENTS.md` and installs five skills in [MiniMax Code's project skill directory](https://github.com/MiniMax-AI/minimax-code/blob/main/docs/tui-capabilities.md#skill-directory-links) at `.minimax/skills/`. Start a new session and check `/skills`. Save decisions with `/mini-trellis-remember`, maintain contracts with `/mini-trellis-update-spec`, and use `/mini-trellis-session-insight` to find project knowledge or organize Markdown from `/export`. Create a plan with `/mini-trellis-plan`. To continue in another session, give `/mini-trellis-task` the original plan path.

For automatic context, review `.minimax/hooks/session-start.py` and its entry in `.minimax/hooks.json`. In a client with project hook settings, enable the project and `mini-trellis-session-start`, then start a fresh `mcode` session from the project root. [MiniMax Code controls both switches](https://github.com/MiniMax-AI/minimax-code/blob/83d6ef829e74471eef2ab0adfac9fad361c71967/packages/local-runtime-v2/src/service/hook-config/turn-hook-source.ts#L174-L202). If your client has no such controls, project instructions and all five skills still work. mini-trellis leaves user settings unchanged.

SessionStart sends a short project overview and catalog. When you resume a session, the hook skips an unchanged overview. After compaction or a clear, it sends the overview again. `mini-trellis doctor` checks registration and reports the last observed execution. The host still controls whether the hook can run in the next session.

Link skill directories only to a dedicated location inside the project. Keep them separate from other agents' configuration directories, and use a regular file for each `SKILL.md`. History review uses exported conversations and leaves MiniMax Code's private conversation store untouched.

When the same directory has a non-empty `CLAUDE.md`, [mcode reads it first](https://github.com/MiniMax-AI/minimax-code/blob/v0.8.5/packages/local-runtime-v2/src/service/turn-system/agent-host/preparation/static-prompt-reader.ts#L183-L192). Make sure it tells the agent to read the mini-trellis instructions in `AGENTS.md`. Init and `doctor` flag this case and leave `CLAUDE.md` untouched.

mcode 0.8.x [limits each project instruction file to 32 KiB](https://github.com/MiniMax-AI/minimax-code/blob/v0.8.5/packages/local-runtime-v2/src/service/turn-system/agent-host/preparation/static-prompt-reader.ts#L240-L264). If `doctor` warns about the size of `AGENTS.md`, keep the entire managed block near the top.

Running `mini-trellis mem recall` or recording a journal with `add_session.py` may require shell approval. If a non-interactive `mcode exec` run reports `PERMISSION_CONFIRMATION_UNAVAILABLE`, that command did not run. Check which topic edits already landed, then approve the remaining command in the interactive TUI or an ACP client that supports approvals.

<a id="dsh"></a>
## DeepSeek Harness

```bash
mini-trellis init --dsh
```

The integration installs `.dsh/skills/` and project instructions. Use the `mini-trellis-remember` skill, and call `mem recall` when project knowledge is relevant. There is no project-level SessionStart integration, and the compressed DSH transcript format is not parsed.
