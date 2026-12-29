# Remember

Save confirmed decisions and findings that will inform a future project decision. Respect read-only and docs-only requests. For explicit contract maintenance use `mini-trellis-update-spec` once. A rejected approach can also be worth preserving with the reason it was rejected. A question, ordinary edit or session ending alone requires no note.

For ordinary work status, update the existing plan or report and finish. For a journal-only request, go directly to the dated entry below. For selected sessions or supplied text exports, reuse the sources and corrections identified through `mini-trellis-session-insight`.

{{WRITE_TOPIC}}

## Research and project descriptions

Start a research topic only when you can name the reader's future decision, cite the evidence and find no existing home. The first useful finding can qualify. Compare the subject and conditions with nearby topics. Put current conclusions first, then reasons, source links and open questions. Keep one-off runs in the task materials. Keep the rationale here when a rule moves into spec.

When asked to tidy research, merge only equivalent conclusions with matching conditions. Split independent questions. Preserve unique corrections, exceptions, failed alternatives and rationale. Verify old queries and links before retiring an entry from active navigation. Prefer keeping the original path. Before moving, check incoming links, old anchors and any unfinished recorder writes. Stay in place if coverage or retry is uncertain. Verify both paths afterwards. Archive and location changes do not supersede decisions.

For requested project descriptions, cover purpose, implemented capabilities, main modules and constraints in the authorized original. If a requested check finds nothing new, leave the topic and journal as they are.

## Dated entries

To find an earlier event use `mini-trellis mem journal` with `--developer <name>` when needed. Follow `--continue "<next>"` or select `--session N`. Check the source lines before reusing an entry.

A verified topic completes a normal remember request, including on installations whose older stock guide required a journal. Record a journal only on explicit request or for an event or handoff worth finding by date. For the same occurrence and outcome, link to the original entry as written. Record a distinct occurrence, a changed outcome worth dating or an explicitly requested separate entry, even under the same title. Edit an old entry only when asked to correct it.

Use the installed recorder with a verified `--topic` path. It accepts project-root README*.md, spec or research .md, and .md or .mdx under root docs/ or doc/. For a standalone handoff omit `--topic`. Package READMEs and task plans are outside this set. If a text reference is enough, put its actual path in `--summary` instead. Report a required structured link as pending when unsupported.

```bash
python3 ./.trellis/scripts/add_session.py \
  --title "Short title" \
  --commit - \
  --summary "What happened, what was decided, what to reuse" \
  --topic .trellis/research/example.md
```

`--commit` defaults to `-` (no Git evidence). Use `--no-commit` if commits are forbidden and whenever organizing selected history, including with legacy auto-commit enabled. After recording, check the entry, any topic link and its index row. If validation rejects a path, correct the input before recording. Never repeat an unsupported argument. For a saved event with a missing row, verify the event and retry the same valid command after the cause is resolved. If the topic has moved or records conflict, report partial completion. Do not recreate an external file, drop `--topic` on retry or append a second event. When tidying older records, preserve any decision or correction for which a journal is the only source.
