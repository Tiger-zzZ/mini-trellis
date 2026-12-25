# Frequently asked questions

## I just installed mini. How do I introduce my project to the agent?

If you have only installed the CLI, [connect your agent](install.md#setup). If the project uses Trellis, follow the [migration guide](migration.md). Once connected, run `mini-trellis doctor` at the repository root.

Start a new session. Ask the agent to read the README, find the startup commands and walk you through one common feature. Try the commands, then have the agent update the existing guide with what you verified. Ask how to run that feature in the next session and check the files and commands it cites.

[First conversation in an existing project](install.md#existing-project) · [Start with an empty repository](install.md#new-project) · [Resume a task from Trellis](migration.md#resume-legacy)

## What should I give a new session?

Give Task the original plan path, such as `.trellis/work/12-09-release-guides/task_plan.md` or an existing `docs/plans/payment.md`. Say whether you want a status check or further work. On another machine, share the plan, its references and the files under change. [Try a handoff](case-handoff.md) · [Plan recovery by host](agents.md#task-continuity)

## What if I forgot the plan path?

Ask “Find the payment callback plan and just report progress” or “Which tasks are still open?” Task checks this project’s `.trellis/work/` in batches, reports unreadable or unchecked paths and keeps your existing selection. Distinguish matching names by goal. Supply the path for a plan stored elsewhere. If the selected file is missing or unreadable, check its path first. [Try finding a plan](case-find-plan.md) · [Inventory and completion](using.md#task-inventory) · [Resume migrated work](migration.md#resume-legacy)

## How much detail belongs in a plan?

Use Plan when the goal, scope or acceptance needs defining. Name the deliverable and a concrete check, such as running the retrieval command from both language editions of a guide. Give an existing plan directly to Task. A small routine edit can proceed on its own. [Turn a rule into acceptance](case-plan.md)

## How does this work with AGENTS.md or CLAUDE.md?

Those files remain project entry points. mini-trellis adds a managed block, topic documents, recording skills, and retrieval across documents and supported local conversations. Keep useful instructions already in the project; put detailed knowledge in the document that owns the topic. See [how it works](how-it-works.md).

## What happens automatically, and what do I ask the agent to do?

After setup and any required trust approval, supported integrations provide a short knowledge entry. When you confirm or correct a lasting rule, the project instructions direct the agent to update the owning document. Ask Task to check progress or continue the work according to what you need. [Try saving and finding a decision](install.md)

## Do I need to record every session?

At delivery, Task checks the original goal and records progress, test results and outstanding items in the original plan or report. Verifying an existing rule can finish there, without a separate `remember` request. A newly confirmed rule belongs in its owning document. Cross-task research belongs in a stable topic. Write a journal only when requested or when an event or handoff is worth finding by date. [Where to keep each kind of evidence](writing-notes.md)

## Which skill should I use?

Use `session-insight` for evidence or a read-only knowledge check. For an authorized update, use `remember` for a project description or reusable finding, and `update-spec` for a durable contract. Keep the current rule in one place. Use `plan` to agree on an outcome and `task` to find the original, check progress or resume authorized work. [Commands and skills](commands.md#skills)

## Should I move existing documentation into .trellis?

Keep it where it is maintained. Root `README*.md` files and Markdown/MDX in `docs/` and `doc/` are discovered alongside `.trellis` knowledge. Ordinary documents respect `.gitignore`; [.trellis knowledge has its own discovery rules](recall.md#sources).

## Can I use more than one coding agent?

Yes. Combine init flags or add another integration later. The agents share project Markdown. Raw transcript readers and startup mechanisms differ, as shown in the [platform matrix](agents.md#capabilities).

## Does support for an agent include reading its chat history?

Native history search covers Claude Code, Codex, OpenCode V1, Pi, Factory Droid and Antigravity. All supported integrations can use project Markdown. For other histories, supply a text export to [session-insight](history.md).

## Why does doctor pass but the agent miss a saved rule?

`doctor` checks configuration, installed files and observed hook runs. For missing files, [preview refresh and check again](upgrade.md#check-capabilities). A successful run alone cannot show which document the agent used. Next, open a new session and ask for `mem recall` using a distinctive phrase from the saved note. Verify the result and ask the agent to use it. This separates setup, search coverage, and use of the source. See [troubleshooting](troubleshooting.md).

## What if recall finds nothing?

Check the project path, query terms, source coverage, and warnings. A skipped or incomplete source is different from a complete search with no match. For native history, use `mem list --platform <name> --json` to check the session's project and full ID.

## How do I replace an old rule?

Edit the current topic in place. If a whole note is replaced, mark the old note `superseded` and link it with `superseded_by`. Keep historical reasoning in research or journals. See [changed decisions](writing-notes.md#changed-decisions).

## What can I recover after compact?

Saved Markdown remains available through recall. Claude Code, Codex, Antigravity and Factory Droid can provide a lead back to the current session’s pre-compaction history when the host supplies the necessary session information. OpenCode V1 and Pi support manual history selection. To continue a task, give Task the original plan path. [Pre-compaction history](recall.md#compact) · [Selected-plan recovery](agents.md#task-continuity)

## Where does my data go?

The CLI reads local files. Markdown can be shared through your repository; raw transcripts stay in the agent's local storage. When the coding agent reads an excerpt, it can include it in requests to its model provider. See [data handling and sharing](configuration.md#sharing).

## Does recording create a Git commit?

New installations set `session_auto_commit: false`. Review this setting in older projects. The session-insight flow uses an optional journal with `--no-commit`. Details are in [configuration](configuration.md).

<a id="what-is-the-relationship-to-trellis"></a>
<a id="can-i-keep-my-knowledge-when-moving-from-trellis"></a>
## Which project files survive migration?

Migration preserves project conventions, research, and development journals. The two integrations share `.trellis/`, so migration replaces the existing integration and archives old task material by default. Back up `.trellis/` and custom configuration, then preview the changes with `mini-trellis migrate --dry-run`. See the [migration guide](migration.md) for file handling.

## How should I interpret the benchmark numbers?

The published measurements compare specific versions, fixtures, and an agent/model configuration. Wall time, processed tokens, and injected characters are different measures. The [experiment log](benchmarks.md) keeps their conditions and source records together.

## Will uninstall keep my notes?

**Project uninstall deletes `.trellis/`, including notes, journals and native task plans.** Back up the content you need, then inspect `mini-trellis uninstall --dry-run`. See [removal instructions](upgrade.md).
