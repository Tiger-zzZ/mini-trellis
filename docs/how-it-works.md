# How it works

mini-trellis keeps the reason for a decision beside the code and the evidence for a delivery beside its plan.

## From a project decision to a finished task

1. **Find the decision.** Read the publishing guide to see which translations ship together. Follow the generated page’s `source_path` to the original.
2. **Use Plan when the outcome needs defining.** Name the two source files. Agree to test the generated links and copy examples from code blocks. Already have a plan? Give Task its goal or the original path.
3. **Let Task follow the original plan.** Ask it to carry out the work. A fresh session can open the same file, reuse applicable results and run the remaining checks. At delivery, it compares the actual outcome with the original goal and records the evidence or the specific gap in the plan or report.
4. **Keep what another task will use.** A newly confirmed rule belongs in the guide or spec that owns it. If the work only verifies an existing rule, the acceptance record completes the job. There is no extra `remember` step for the user.

[Try a handoff](case-handoff.md) · [Use an existing plan](using.md#follow-a-plan)

## Knowledge lives in the project

| Content | Location | Example |
| --- | --- | --- |
| Catalog | `.trellis/index.md` | When to open a topic by path. |
| Conventions | `.trellis/spec/` | A callback requires an idempotency key. |
| Research | `.trellis/research/` | A recurring question, such as which upstream responses are safe to retry. |
| Task and acceptance | `.trellis/work/` or the original plan you specified | Goal, verified results, evidence links and remaining work. |
| Local state | `.trellis/.runtime/` | Session selection and recent hook or recorder results. |
| Journals | `.trellis/workspace/<name>/` | A dated milestone or handoff, with a link when relevant. |
| Existing documentation | Root README files, `docs/`, `doc/` | Current architecture and user guides. |
| Conversation evidence | The agent's local session store | The original discussion behind a decision. |

Existing project documents remain in place. A journal links to the current topic instead of copying the whole explanation. See [writing knowledge](writing-notes.md).

## The startup entry points to knowledge

Supported integrations show the active journal and selected entries from `.trellis/index.md`, with a 1,200-character budget for navigation. Each line gives a document path and when to open it. When the catalog is missing or has no usable entries, the hook lists existing spec indexes.

Claude Code uses SessionStart. OpenCode V2 rebuilds the short entry for each outgoing request. DeepSeek Harness and MiniMax Code use project instructions and skills. MiniMax Code can also send the short entry through SessionStart once you enable the project hook. See the [platform matrix](agents.md#capabilities) for details. Startup size depends on the integration and version.

## Open a relevant entry and search remaining gaps

```bash
mini-trellis mem recall "callback retries"
mini-trellis mem read "<ref-from-recall>"
```

`recall` searches project Markdown by default. Select `--source history` for supported local transcripts or `--source all` for both. It returns short excerpts with source references. `read` expands a reference. The search is local and lexical; it uses words and identifiers in the material. No embedding service is involved.

## Update the knowledge as the project changes

When a rule changes, update the existing document. Research can retain the previous reasoning and rejected approaches. For a whole document replacement, a `superseded_by` link records the relationship and helps recall identify the current note.

The agent can look up the original discussion with `session-insight` and update the owning document with `remember` or `update-spec`. A dated journal is useful for a requested record or a milestone or handoff worth finding by date. [Writing project knowledge](writing-notes.md) · [Commands and skills](commands.md#skills)

Project instructions help the agent choose an entry point. Hooks supply context for the current session. Skills explain how to check evidence, plan and verify delivery. The agent chooses how to investigate, implement and test.

## How a task resumes

Plan and Task use the same [read-only search](commands.md#skills) for existing plans. The helper returns paths, first-line hints and any gaps. The agent reads the originals and checks the requested outcome against the artifacts. A session selection stores only the path. On supported hosts the hook can quote a short state and next step together. The current request determines what the agent may do.

A plan can link findings, a receipt or a project rule. Updating the plan keeps the next session informed even when a journal entry would add nothing. [Follow one plan across sessions](using.md#follow-a-plan)

## Local storage and sharing

The CLI reads local files. Knowledge can be reviewed and shared through Git, while conversation history remains in each agent's local store. A coding agent may send the excerpts it reads to its configured model provider. See [configuration and sharing](configuration.md#sharing) for files to include or ignore.
