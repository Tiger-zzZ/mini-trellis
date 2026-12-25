# How it works

In the [quickstart](install.md#new-project), a fresh session gets two orders. The input starts with an order ID, yet the warehouse expects a SKU in the first column. Where does the agent find that detail?

## From the first conversation to the next export

1. **Set up the project.** `init` installs project instructions, agent integrations and local tools. Ask the agent to read the code and existing docs. Check its findings together before you save them.
2. **Record a decision.** You confirm that the importer reads fields by position. The agent saves the column order and the reason in `docs/shipping.md`. A developer can now see why sorting rows by order ID is fine while moving the order ID column would break imports.
3. **Use it in a new session.** Ask for today's shipping file. Project instructions tell the agent where to look. It can read the guide, select the orders and arrange the fields. Open the cited file to check its reasoning.
4. **Hand off a feature.** If you decide to turn the export into a command, the plan can link the rule and include an input and expected output. The next session can check which samples passed and what is left to test.

A second warehouse may need another format. Agree on which format applies where and update the shipping guide. The check for today's batch belongs in the task.

[Change a requirement](scenarios.md#change-scope) · [Find the existing plan](using.md#follow-a-plan)

## Knowledge lives in the project

| Content | Location | Example |
| --- | --- | --- |
| Catalog | `.trellis/index.md` | When to open a topic by path. |
| Conventions | `.trellis/spec/` | Allowed changes between order states. |
| Research | `.trellis/research/` | Import formats supported by different warehouses and sample files. |
| Task and acceptance | `.trellis/work/` or the original plan you specified | Goal, verified results, evidence links and remaining work. |
| Local state | `.trellis/.runtime/` | Session selection and recent hook or recorder results. |
| Journals | `.trellis/workspace/<name>/` | A dated milestone or handoff, with a link when relevant. |
| Existing documentation | Root README files, `docs/`, `doc/` | Current architecture and user guides. |
| Conversation evidence | The agent's local session store | The original discussion behind a decision. |

Existing project documents remain in place. A journal links to the current topic instead of copying the whole explanation. See [writing knowledge](writing-notes.md).

## What the agent sees at startup

Supported integrations show the active journal and selected entries from `.trellis/index.md`, with a 1,200-character budget for navigation. Each line gives a document path and when to open it. When the catalog is missing or has no usable entries, the hook lists existing spec indexes.

Claude Code uses SessionStart. OpenCode V2 rebuilds the short entry for each outgoing request. DeepSeek Harness and MiniMax Code use project instructions and skills. MiniMax Code can also send the short entry through SessionStart once you enable the project hook. See the [platform matrix](agents.md#capabilities) for details. Startup size depends on the integration and version.

## Check what a search can find

```bash
mini-trellis mem recall "warehouse importer"
```

Look for a path and a `ref` in the result. To read the surrounding text, run `mini-trellis mem read "<ref-from-recall>"`, replacing the placeholder with the actual reference.

`recall` searches project Markdown by default. Select `--source history` for supported local transcripts or `--source all` for both. The search runs locally and matches words and identifiers in the material. No embedding service is involved.

## Update the knowledge as the project changes

When a rule changes, update the existing document. Research can retain the previous reasoning and rejected approaches. For a whole document replacement, a `superseded_by` link records the relationship and helps recall identify the current note.

The agent can look up the original discussion with `session-insight` and update the owning document with `remember` or `update-spec`. A dated journal is useful for a requested record or a milestone or handoff worth finding by date. [Writing project knowledge](writing-notes.md) · [Commands and skills](commands.md#skills)

Project instructions help the agent choose an entry point. Hooks supply context for the current session. Skills explain how to check evidence, plan and verify delivery. The agent chooses how to investigate, implement and test.

## How a task resumes

Plan and Task use the same [read-only search](commands.md#skills) for existing plans. The helper returns paths, first-line hints and any gaps. The agent reads the originals and checks the requested outcome against the artifacts. A session selection stores only the path. On supported hosts the hook can quote a short state and next step together. The current request determines what the agent may do.

A plan can link findings, a receipt or a project rule. Updating the plan keeps the next session informed even when a journal entry would add nothing. [Follow one plan across sessions](using.md#follow-a-plan)

## Local storage and sharing

The CLI reads local files. Knowledge can be reviewed and shared through Git, while conversation history remains in each agent's local store. A coding agent may send the excerpts it reads to its configured model provider. See [configuration and sharing](configuration.md#sharing) for files to include or ignore.
