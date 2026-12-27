# Remember

Save confirmed decisions and findings that will inform a future project decision. A project correction or confirmation authorizes saving it unless the user opts out. For explicit contract maintenance use `mini-trellis-update-spec` once. A rejected approach can also be worth preserving with the reason it was rejected. A question, ordinary edit or session ending alone requires no note.

For ordinary work status, update the existing plan or report and finish. For a journal-only request, go directly to the dated entry below. For selected sessions or supplied text exports, reuse the sources and corrections identified through `mini-trellis-session-insight`.

{{WRITE_TOPIC}}

## Research and project descriptions

Start a research topic only when you can name the reader's future decision, cite the evidence and find no existing home. The first useful finding can qualify. Compare the subject and conditions with nearby topics. Put current conclusions first, then reasons, source links and open questions. Keep one-off runs in the task materials. Keep the rationale here when a rule moves into spec.

When asked to tidy research, compare repeated passages with the owner and split a long section by the questions readers ask. Link the current rule and keep its historical rationale. Prefer retiring a catalog entry in place. Before a move, check references and keep old paths usable. A move alone does not supersede a decision.

For a request to update the project description, cover the project's purpose, implemented capabilities, main modules and constraints in the existing description. If a requested check finds nothing new, leave the topic and journal as they are.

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

`--commit` defaults to `-` (no Git evidence). Use `--no-commit` if commits are forbidden and whenever organizing selected history, including with legacy auto-commit enabled. After recording, check the entry, any topic link and its index row. If validation rejects a path, correct the input before recording. Never repeat an unsupported argument. If the journal was saved but its index failed, repair the reported issue and rerun the same valid request to finish the index. Keep the verified topic. When tidying older records, preserve any decision or correction for which a journal is the only source.
