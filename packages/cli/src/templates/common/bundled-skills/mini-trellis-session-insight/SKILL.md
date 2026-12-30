---
name: mini-trellis-session-insight
description: "Find project knowledge and earlier decisions. Check existing knowledge for conflicts, duplicates or broken sources on request (检查项目知识). Trace the sources and corrections needed to organize selected past sessions or supplied Markdown/text exports into reusable project knowledge (整理历史会话、从聊天整理项目文档)."
---

# Session Insight

Use `mini-trellis mem` to find the project documents or original discussion needed for the current question.

## What it is

Open the relevant entry in `.trellis/index.md` when the current context needs project knowledge. By default `mem recall` searches project Markdown locally. Use `--source history` for original wording, rejected alternatives or an undocumented discussion, and `--source all` when both documents and dialogue matter. It reads native conversation logs from Claude Code, Codex, OpenCode V1, Pi, Factory Droid, and Antigravity. For OpenCode V2, CodeBuddy, Cursor, DeepSeek Harness, MiniMax Code, ZCode, Kiro, and OMP, use `mini-trellis mem recall` to find saved project knowledge. To review a specific conversation from one of these hosts, read a Markdown or plain-text export supplied by the user.

```bash
mini-trellis mem recall "<topic or path>"
# Only when the excerpts leave a question unresolved:
mini-trellis mem read "<ref from recall>" "<another ref>"
```

Full flags: `mini-trellis mem help`.

## When

- The user asks whether a decision was already made
- A bug or topic feels familiar from an earlier session
- A task needs background missing from its plan. For status or continuation, use `mini-trellis-task` to find and reopen the plan first.
- The user explicitly asks to organize selected history or supplied text into project documents

## When not

- Current evidence already settles the question, including applicable corrections
- The user asked not to dig through history

## Choose the next step

Before applying a project document, even one opened directly, check corrections with `mini-trellis mem related <project-path>` or reuse a current check. Compare any internal differences with today's original. Apply only confirmed changes still in force within their scope. Ignore withdrawn or already incorporated differences. Report gaps if the original or its references cannot be verified.

Match the business object, version and conditions. Follow a module index to the owning rule. A strong match can be a proposal. `relatedTo` identifies a citation to check. Look for `supersededBy` to find a declared replacement.

- If results are absent or share only generic words, try one rewrite using a project term, identifier or path from the material.
- If the results are on topic but you need another source, repeat the same query with `--continue "<next>"` from recall.
- If a relevant excerpt leaves out a condition, use `mem read "<ref>"`. For unread passages, continue that single document with its own `--continue "<next>"`, or open the reported path and line.
- For a verified replacement, use `mem read "<ref>" --successor`. Continue with the new ref. If the results or a verified replacement changed, restart the query without `--continue`.

## Check existing knowledge on request

A request to check is read-only. Start with the named source, catalog or recall hit. Use `mini-trellis mem related <project-path>` to follow references in both directions, including the catalog and original plans. For unlinked material add `--query "project terms"`, or start with the query alone and check the relevant paths. Follow `--continue "<next>"` as needed.

Open the cited lines. Compare subject, version, conditions and decision status. Check for corrections that survive only in a journal. To browse original events use `mini-trellis mem journal` (select `--developer <name>` for multiple workspaces). Report the affected paths, conflicts, evidence and gaps in coverage. Age and matching text alone cannot settle a conflict.

For requested cleanup, consolidate only equivalent internal knowledge with matching conditions. Preserve unique evidence and historical links before changing what is visible. Project docs may be authoritative. Change them only for requested documentation work or project-authorized sync. Use remember for ordinary findings or update-spec for a durable contract, reusing the evidence already read. On resume verify current authorization, the owner, affected references and navigation. Finish only missing authorized changes. A check or cleanup that finds no new knowledge needs no extra note or journal.

## Organize selected history (only on request)

Read [Organize selected history](references/organize-history.md) for this request. Use the selected sessions or supplied Markdown/text. Save confirmed, applicable knowledge once in the appropriate internal topic under the writing guidance. Preserve sources and corrections. Ask together about material conflicts or missing decisions. No new knowledge means no note or journal entry. Ordinary lookup still requires no write-back.

## Evidence and limits

If a relevant entry leaves a gap, start with a few space-separated topic words or exact identifiers. Use the language of the titles or passages you have seen. If an excerpt already answers the question with its source and necessary conditions/negations, cite it and stop. `read` is not a mandatory verification step. Use it for missing context, especially a proposal, rejection or condition in neighboring turns. Preserve speakers and chronological order. Reuse refs exactly; they include a source fingerprint. If a source changed or moved, recall again rather than trusting old text. Do not repeat the same lookup or run the legacy dialogue-only `search/context` after sufficient evidence merely to confirm it again; those commands remain available for explicit dialogue-only work.

`weak` describes lexical overlap. When sources disagree, check both originals for differences in scope, version and conditions.

`incomplete` means part of the requested source scope could not be scanned. A `history-gap` warning identifies missing content in a readable transcript, including pre-compact replies and encrypted messages. Check these warnings even when the scan finished. `truncated` concerns the returned hits or excerpts. Absence of a hit leaves the historical question open.
