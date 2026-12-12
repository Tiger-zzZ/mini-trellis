# Frequently asked questions

## How does this work with AGENTS.md or CLAUDE.md?

Those files remain project entry points. mini-trellis adds a managed block, topic documents, recording skills, and retrieval across documents and supported local conversations. Keep useful instructions already in the project; put detailed knowledge in the document that owns the topic. See [how it works](how-it-works.md).

## What happens automatically, and what do I ask the agent to do?

After setup and any required trust approval, supported integrations provide a short knowledge entry. When you confirm or correct a lasting rule, the agent updates the document that owns it. For a task, say whether you want a status check or want work to continue. [Quick start](install.md) shows a complete record-and-recall example.

## Do I need to record every session?

Deliver routine changes directly. For planned work, put the deliverable, evidence and remaining work in the original plan. When existing knowledge covers the result, the task can end there. Write a journal entry on request or for a milestone or handoff worth finding by date.

## Which skill should I use?

Use `session-insight` for evidence or a read-only knowledge check. For an authorized update, use `remember` for a project description or reusable finding, and `update-spec` for a durable contract. Keep the current rule in one place. Use `plan` to agree on an outcome and `task` to find the original, check progress or resume authorized work. [Commands and skills](commands.md#skills)

## What if I have lost the plan path?

Name the goal, or ask for an inventory of unfinished work. In the development version, Task can continue beyond the first batch and report unreadable or unchecked paths. A status check leaves selections untouched. If the selected original is missing or unreadable, resolve that path before switching. For a migrated task, start with the [retained requirements](migration.md#resume-legacy).

## Should I move existing documentation into .trellis?

Keep it where it is maintained. Root `README*.md` files and Markdown/MDX in `docs/` and `doc/` are discovered alongside `.trellis` knowledge. Ordinary documents respect `.gitignore`; [.trellis knowledge has its own discovery rules](recall.md#sources).

## Can I use more than one coding agent?

Yes. Combine init flags or add another integration later. The agents share project Markdown. Raw transcript readers and startup mechanisms differ, as shown in the [platform matrix](agents.md#capabilities).

## Does support for an agent include reading its chat history?

Native history readers cover Claude Code, Codex, OpenCode V1, Pi, Factory Droid and Antigravity. Other supported integrations use project knowledge, and can organize a supplied text export through [session-insight](history.md).

## Why does doctor pass but the agent miss a saved rule?

`doctor` checks configuration, installed files and observed hook runs. For missing files, [preview refresh and check again](upgrade.md#check-capabilities). A successful run alone cannot show which document the agent used. Next, open a new session and ask for `mem recall` using a distinctive phrase from the saved note. Verify the result and ask the agent to use it. This separates setup, search coverage, and use of the source. See [troubleshooting](troubleshooting.md).

## What if recall finds nothing?

Check the project path, query terms, source coverage, and warnings. A skipped or incomplete source is different from a complete search with no match. For native history, use `mem list --platform <name> --json` to check the session's project and full ID.

## How do I replace an old rule?

Edit the current topic in place. If a whole note is replaced, mark the old note `superseded` and link it with `superseded_by`. Keep historical reasoning in research or journals. See [changed decisions](writing-notes.md#changed-decisions).

## What can I recover after compact?

Saved Markdown is still available through recall. Claude Code and Codex also support a handoff to the current session's pre-compact history when the host supplies the ID. OpenCode V1 and Pi support manual session selection. See [compact recovery](recall.md#compact).

## Where does my data go?

The CLI reads local files. Markdown can be shared through your repository; raw transcripts stay in the agent's local storage. When the coding agent reads an excerpt, it can include it in requests to its model provider. See [data handling and sharing](configuration.md#sharing).

## Does recording create a Git commit?

New installations set `session_auto_commit: false`. Review this setting in older projects. The session-insight flow uses an optional journal with `--no-commit`. Details are in [configuration](configuration.md).

<a id="what-is-the-relationship-to-trellis"></a>
## Can I keep my knowledge when moving from Trellis?

Migration preserves project conventions, research, and development journals. The two integrations share `.trellis/`, so migration replaces the existing integration and archives old task material by default. Back up `.trellis/` and custom configuration, then preview the changes with `mini-trellis migrate --dry-run`. See the [migration guide](migration.md) for file handling.

## How should I interpret the benchmark numbers?

The published measurements compare specific versions, fixtures, and an agent/model configuration. Wall time, processed tokens, and injected characters are different measures. The [benchmark page](benchmarks.md) keeps their conditions and source records together.

## Will uninstall keep my notes?

**Project uninstall deletes `.trellis/`, including notes, journals and native task plans.** Back up the content you need, then inspect `mini-trellis uninstall --dry-run`. See [removal instructions](upgrade.md).
