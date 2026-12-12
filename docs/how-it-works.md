# How it works

mini-trellis connects project documents, agent skills, and local conversation history. Markdown files hold the knowledge; the CLI finds relevant passages; your coding agent uses and updates them during development.

## Knowledge lives in the project

| Content | Location | Example |
| --- | --- | --- |
| Conventions | `.trellis/spec/` | A callback requires an idempotency key. |
| Research | `.trellis/research/` | Why a retry policy was chosen, with sources and alternatives. |
| Journals | `.trellis/workspace/<name>/` | A dated milestone or handoff, with a link when relevant. |
| Existing documentation | Root README files, `docs/`, `doc/` | Current architecture and user guides. |
| Task plan | `.trellis/work/` or the explicitly selected plan | Scope, remaining work and the receipt for callback verification. |
| Catalog | `.trellis/index.md` | When to open a topic by path. |
| Local state | `.trellis/.runtime/` | Session selection and recent hook or recorder results. |
| Conversation evidence | The agent's local session store | The original discussion behind a decision. |

Existing project documents remain in place. A journal links to the current topic instead of copying the whole explanation. See [writing knowledge](writing-notes.md).

## The startup entry points to knowledge

Supported integrations show the active journal and selected entries from `.trellis/index.md`, with a 1,200-character budget for navigation. Each line gives a document path and when to open it. When the catalog is missing or has no usable entries, the hook lists existing spec indexes.

Injection timing depends on the agent. Claude Code uses SessionStart; OpenCode V2 rebuilds the short entry for each outgoing model request; DeepSeek Harness uses project instructions and skills. The [platform matrix](agents.md#capabilities) describes the differences. Startup size is therefore a measured property of a particular integration and version, rather than a universal constant.

## Open a relevant entry and search remaining gaps

```bash
mini-trellis mem recall "callback retries"
mini-trellis mem read "<ref-from-recall>"
```

`recall` searches project Markdown by default. Select `--source history` for supported local transcripts or `--source all` for both. It returns short excerpts with source references. `read` expands a reference. The search is local and lexical; it uses words and identifiers in the material. No embedding service is involved.

## Update the knowledge as the project changes

When a rule changes, update the existing document. Research can retain the previous reasoning and rejected approaches. For a whole document replacement, a `superseded_by` link records the relationship and helps recall identify the current note.

Project instructions tell the agent when to consult knowledge, save a correction or open a plan. Hooks provide the project entry and, on supported events, the plan selected for that session. Skills guide planning, task follow-up, evidence lookup and writing. The agent chooses how to investigate, implement and test. [Commands and skills](commands.md#skills)

## How a task resumes

Plan and Task use the same [read-only search](commands.md#skills) for existing plans. The helper returns paths, first-line hints and any gaps. The agent reads the originals and checks the requested outcome against the artifacts. A session selection stores only the path. On supported hosts the hook can quote a short state and next step together. The current request determines what the agent may do.

A plan can link findings, a receipt or a project rule. Updating the plan keeps the next session informed even when a journal entry would add nothing. [Follow one plan across sessions](using.md#follow-a-plan)

## Local storage and sharing

The CLI reads local files. Knowledge can be reviewed and shared through Git, while conversation history remains in each agent's local store. A coding agent may send the excerpts it reads to its configured model provider. See [configuration and sharing](configuration.md#sharing) for files to include or ignore.
