# Search and recall

Use `recall` for a question about the project. Use `search`, `list`, and `context` when you need a particular conversation.

## Find a source and read it

```bash
mini-trellis mem recall "callback retries"
mini-trellis mem read "<ref-from-recall>"
```

Recall searches project documents by default. Use `--source history` for original remarks and rejected alternatives, or `--source all` to search documents and conversations together.

By default, `recall` shows up to three hits within 3,000 characters, including references and status. `read` shares 4,000 characters across the batch. `--limit` sets the page size for `recall`. `--max-chars` sets the output budget for either command. These options control presentation. Every eligible document can participate in the search.

Illustrative output:

```text
[doc] .trellis/spec/backend/callbacks.md:1  § Callback retries  strong
  ref: <ref-from-recall>
  Transient failures receive at most four total attempts, including the first.
```

Copy the actual `ref` from your output. One document hit can show two matching sections with source line numbers. `read` expands both from the same reference and reports a changed source. Excerpts from nested Markdown sections include the enclosing headings and as much of their introduction as the budget allows. Archive and supersession labels carry through to `read`. See [changed decisions](writing-notes.md#changed-decisions).

### Follow the evidence

| What is missing | Next command |
| --- | --- |
| More matches | `mini-trellis mem recall "callback retries" --continue "<next>"` |
| Omitted passages after a document read | `mini-trellis mem read "<ref>" --continue "<next>"` |
| The current rule linked by `superseded_by` | `mini-trellis mem read "<old-ref>" --successor` |

Text output shows the next option to use. In JSON, use the top-level `next` for the same query, project and source options. For an individual document, use `reads[i].next` with that entry’s `ref`. A continued read returns a verbatim range at `offset` (UTF-16 units). It starts with omitted text after the hit and wraps to earlier gaps. If `unreadFrom` is present, submit the remaining input refs starting at that zero-based index. Increase the output budget if even one citation cannot fit.

Repeating a request on unchanged sources gives the same page. Each query checks the current sources again. Restart without `--continue` if the matches, their order or a verified replacement change. This includes replacements that contain none of the query terms. Each read rechecks access and the cited version. For a document discovered through a Markdown link, `read` checks the linking document and that link as well. On `changed`, recall again. Older indirect refs can require discovery to verify their current route. `ref-scope-unverified` means this check was incomplete.

An ordinary read keeps the old source. `--successor` follows only a verified replacement chain and returns a new ref. Use that ref for any further reading. A partial scan can still verify a known replacement directly. `lineageFault: bounded` means verification was incomplete. `missing-target` indicates a missing or excluded target. Cycles never select a current rule.

Try an exact business identifier such as `P0-3`. Full-width forms and surrounding punctuation are supported. `P0-30` alone cannot establish a match for `P0-3`. Keep meaningful short terms, including numbers, in the query. At equal coverage, ranking considers a complete match in a heading, supporting text in a project guide or spec, and whether the terms occur in the same section. Use an explicit path to look up a specific record. Check the source and version before using a rule.

For example, a chapter titled `Partner receipts` can contain an `Automatic delivery` section. Recall can match the parent title and the section together. Sibling sections keep their own context. A Markdown link contributes its visible label to this comparison.

A linked note can surface even if it uses different wording. `relatedTo` names the cited document. A link to a parent heading covers its subsections. Notes citing the same section may appear together. Check the object and conditions on both sides before treating the note as a correction. An adjacent journal entry citing the same section may appear in the second excerpt. Neither link alone establishes supersession.

`excerptTruncated` marks a partial excerpt. Read its ref when a condition is missing. `successorExcerptOmitted` means the complete replacement body did not fit. Use `--successor` or open `supersededBy` directly. Titles and the list of matched terms may be shortened first. `omittedTerms` counts hidden terms.

<a id="sources"></a>
## Document sources

| Location | Discovery |
| --- | --- |
| `.trellis/spec/`, `research/`, `workspace/` | Markdown, including Git-ignored knowledge |
| Repository root | `README*.md`, `AGENTS.md`, `CLAUDE.md` |
| `docs/` and `doc/` | Markdown and MDX, read as text |
| Relative Markdown links | One bounded expansion level within the repository |

A link in the root README can use `notes/%E7%BB%93%E8%AE%BA.md`, `notes/结论%201.md` or `<notes/结论 1.md>`. Discovery and `read` interpret the destination the same way. Removing the only eligible link prevents an old ref from returning the target text. A navigation entry in `.trellis/index.md` alone does not add a package to the scan. [Journal links](writing-notes.md#journal-links) have a separate scope.

Ordinary documents respect `.gitignore`. Runtime files, scripts, secret-like filenames and dependency directories stay outside the search. Within `docs/`, `doc/` and the three knowledge directories above, `build`, `dist`, `out` and `coverage` can be documentation topics. A link to an output directory elsewhere in the project does not bring it into the search. Discovery checks directories and links in batches and generates excerpts for selected results. On an interrupted scan or an unreadable source, check the warnings and rerun the query after resolving the issue. Paging through known results leaves the coverage warning in place.

The local transcript readers cover Claude Code, Codex, OpenCode V1, Pi, Factory Droid, and Antigravity. Platform support is listed in [Agent setup](agents.md#capabilities).

Codex history includes `.jsonl` and Zstandard-compressed `.jsonl.zst` files in `~/.codex/sessions/` and `~/.codex/archived_sessions/`. Within the selected project, active sessions take priority over archived copies. A readable plain file takes priority over its compressed sibling. Existing refs still work after compression or archiving if the referenced dialogue is unchanged.

If a file is unreadable, `recall` reports `incomplete` and keeps other hits. If decoding fails after some records were read, it keeps those records and warns of a `history-gap`. When JSON output would exceed the character budget, `recall` and `read` group repeated warnings by cause before shortening the page. Full details remain available on stderr.

<a id="maintenance"></a>
## Review a change and its history

```bash
mini-trellis mem related docs/payments.md
mini-trellis mem related docs/payments.md --query "signed orders" --json
mini-trellis mem related --query "signed orders"
mini-trellis mem journal --developer alex
mini-trellis mem journal --developer alex --volume 2 --session 47
```

Start with a project-relative path, even a removed path. `related` shows incoming and outgoing inline Markdown links, catalog entries, exact paths in backticks and declared replacements. Use a code path to find the documents that cite it.

The review covers the document sources above, `.trellis/index.md`, `.trellis/work/*.md` and `.trellis/work/*/task_plan.md`. Naming a project Markdown file such as `packages/sdk/README.md` includes that file in this check. The review respects ordinary document exclusions and leaves plan selection and normal recall unchanged.

Use `--query` to find matching passages throughout a file. A paragraph can use its enclosing headings for context. Separate list items, table rows and journal events keep their own evidence. Searches use visible link labels. A word in a hidden URL alone cannot establish a topic match. For references, use the original project path.

When a project document is the authority, check its incoming links for corrections before applying the rule. A relative Markdown link from an internal note is enough. The project document needs no extra fields or backlink. Check the decision and its scope at the source. A draft can link to the same passage.

For a research note, the report locates its largest section and the longest repeated paragraph per matching file (`same-passage`). Compare versions, scope and approval at the cited lines.

| Result | What to check |
| --- | --- |
| `missing` | A local path could not be found. Check for moves. |
| `unchecked` | A target is outside the reviewed sources or could not be verified. |
| `check-heading` | Check the fragment against the original heading and renderer. |
| `cycle` | Follow the replacement declarations and resolve the loop. |

For `superseded_by`, `target` identifies the direct reference. `supersededBy` identifies the verified end of the chain. If a later step cannot be resolved, inspect `lineageFault` and the original declarations. A missing or unchecked successor does not establish a current rule.

`journal` reads the latest original volumes first. With one developer, omit `--developer`. The path and line range lead to the full entry. The command reads only as far as needed for the page and the next position. It works without the generated history table. Keep that table for recording and recovery.

Both commands are read-only. Use `--continue "<next>"` with the same scope for older entries or further references. New journal appends preserve the position of the first unread entry. If that position or a review result changes, restart without the token. Check warnings on `incomplete`. When a reference is too large, `related` keeps the source path and line, marks `detailsOmitted` and lets you continue. Open that line for the complete reference. If the status and source location alone cannot fit, increase `--max-chars`. For an ambiguous session boundary, inspect the reported line in the original volume.

## Choose a useful query

If the current context lacks project knowledge, open the relevant entry from `.trellis/index.md`. If the answer still lacks a condition or the hits conflict, expand a relevant ref or make one rewrite using the project's wording, including when there are nonzero hits. Stop once the evidence answers the question.

Use terms or identifiers present in the source, such as `callback retries`, an API name, or a filename. If a broad query is unhelpful, use a distinctive term from the module. For a Chinese query typed without spaces, a note with overlapping words in its body can rank ahead of an exact title match. Match strength describes lexical coverage. Use the excerpt's conditions and source status to decide whether a rule applies. Explicit paths and identifiers remain useful for finding older material.

## Locate a conversation

```bash
mini-trellis mem search "callback retries" --platform claude
mini-trellis mem list --platform claude --json --limit 10
mini-trellis mem context <full-session-id> --platform claude --grep "retry"
```

Session commands default to the current project. Use `--cwd /path/to/project` to select another project, or `--global` on session commands to broaden the scope. `recall` is always project-scoped and rejects `--global`. A platform filter narrows the conversations searched with `--source history` or `--source all`.

`mem projects` lists known project paths. Text output can shorten session IDs; copy the full ID from JSON for context lookup. Ambiguous IDs are reported so you can narrow the project and platform. `context --grep` uses the same width normalization and identifier boundaries as `recall`. Space-separated terms must appear in the same turn.

<a id="compact"></a>
## After compact

For Claude Code, Codex, Factory Droid, and Antigravity, the compact handoff can include the current session ID. Run the command it provides with the matching platform:

```bash
mini-trellis mem context <full-session-id> --platform codex
```

Without `--grep`, context selects a bounded set of turns before the latest compression boundary when available. Use `--grep "keyword"` for earlier conditions. Compression summaries are excluded from matching and surrounding excerpts. Codex delivers the compact hint at the next user message.

For OpenCode V1 and Pi, first select the session with `mem list`, then use its full ID with `context`. These integrations provide history lookup without an exact compact-boundary handoff. Other agents can continue using the saved project documents with `recall`.

## Interpret status

- `truncated` means some matches or text are omitted. Check `next` for more results and `excerptTruncated` for partial excerpts. Lower-ranked matches may start on a new page even when the first page has room.
- `incomplete` means the scan skipped part of the requested sources. `source` identifies the requested scope.
- A `history-gap` warning means a readable transcript omitted content, such as a pre-compact assistant reply, an encrypted payload, or a malformed record. Check warnings even when `incomplete` is false. An empty result only describes the available evidence.
- `session-history-missing` / `session-history-unreadable`: the selected history has not been found or cannot be read.
- `opencode-v2-history-unsupported`: V2 transcripts were skipped; project documents and V1 history are still searchable.

Next: [command options](commands.md#mem-options) or [troubleshooting](troubleshooting.md).
