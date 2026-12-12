# Mini-Trellis Memory Layer

> SessionStart orients from journal, spec indexes, and research. It does not create or drive tasks.

## Layers

| Layer | Path | Role |
|-------|------|------|
| Plan | `.trellis/work/<goal>/task_plan.md` or the selected original | Scope, evidence and next action. Find it with Task |
| Journal | `.trellis/workspace/<dev>/journal-*.md` | Per-developer session notes |
| Research | `.trellis/research/<topic>.md` | Topic inbox. `README.md` is not a topic |
| Spec | `.trellis/spec/**/index.md`, then linked files | Durable contracts. Short markdown |
| Recall | `mini-trellis mem recall "<query>"` | Project Markdown by default, `--source history` for original turns |

## SessionStart contract

- Deliver the active journal path and selected `.trellis/index.md` entries, or existing spec index paths when the catalog is absent. The catalog uses `- repo/relative/path.md — when to read it`. Open the relevant document before a design, behavior change or project-specific answer when the current context is insufficient.
- Fill remaining gaps in relevant rules and research with `mini-trellis mem recall "<query>"`. Use `mini-trellis mem read "<ref>"` only when excerpts lack necessary context or conditions.
- Archived research remains searchable and is marked archived. A catalog entry supplies navigation. Open a known file directly. A package README can appear in the catalog without joining recall. Recall follows one level of eligible local Markdown links, including percent-encoded names and angle-bracket destinations with spaces.
- A note can declare successor lineage with front matter or a short preamble mark (`status: superseded` and/or `superseded_by: <repo-relative.md>`). A short chain is followed to the last current note inside the same document sources; recall can include one short excerpt of that note, and `mem read` shows the same path without its body. A missing, escaping, self, cyclic, or too-long target is reported and not treated as the current rule. Nested metadata, one edited section, a newer mtime, or a nearby source edit does not mark the whole note historical.
- After compact, restore the short entry and remember any confirmed conclusions that have not been saved.

## Knowledge and task records

The installed remember command or skill explains how to save a confirmed decision in the document that owns it. Use `mini-trellis-update-spec` to maintain durable contracts and `mini-trellis-session-insight` for a requested knowledge check. Keep task progress and verification in the original plan. Write a journal only on explicit request or for a milestone or handoff worth finding by date.

For journal links, `--topic` accepts root README*.md, .md under spec or research, and .md or .mdx under project-root docs/ or doc/. Use an exact package or plan path in the summary if a text reference suffices. Report a required structured link as pending. Correct rejected arguments before retrying.

The journal recorder serializes writes in one checkout. If an index update fails after the journal was saved, repair the reported structure and retry the same command. Separate worktrees and direct topic edits still need conflict review.

Cold research can move into `.trellis/research/archive/`. When a whole note is replaced, preserve its path and point to the successor:

```markdown
---
status: superseded
superseded_by: .trellis/research/new-topic.md
---
```
