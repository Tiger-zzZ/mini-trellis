# Remember

Save confirmed decisions and findings that will inform a future project decision. A user's correction or confirmation is enough to trigger this update unless they ask not to save. A rejected approach can also be worth preserving with the reason it was rejected. A question, ordinary edit or session ending alone requires no note.

For ordinary work status, update the existing plan or report and finish. For a journal-only request, go directly to the dated entry below. For selected sessions or supplied text exports, use `mini-trellis-session-insight` to identify sources and corrections.

{{WRITE_TOPIC}}

## Research and project descriptions

Start a research topic only when you can name the reader's future decision, cite the evidence and find no existing home. The first useful finding can qualify. Compare the subject and conditions with nearby topics. Put current conclusions first, then reasons, source links and open questions. Include the project's Chinese terms and English identifiers together when both are used. Keep one-off runs in the task materials. When promoting a contract into spec, follow `mini-trellis-update-spec` for its index and source links.

For a request to update the project description, cover the project's purpose, implemented capabilities, main modules and constraints in the existing description. If a requested check finds nothing new, leave the topic and journal as they are.

## Dated entries

A verified topic completes a normal remember request, including on installations whose older stock guide required a journal. Record a journal only on explicit request or for an event or handoff worth finding by date. For the same occurrence and outcome, link to the original entry as written. Record a distinct occurrence, a changed outcome worth dating or an explicitly requested separate entry, even under the same title. Edit an old entry only when asked to correct it.

Use the installed recorder with the verified topic path, or omit `--topic` for a standalone handoff:

```bash
python3 ./.trellis/scripts/add_session.py \
  --title "Short title" \
  --commit - \
  --summary "What happened, what was decided, what to reuse" \
  --topic .trellis/research/example.md
```

`--commit` defaults to `-` (no Git evidence). Use `--no-commit` if commits are forbidden and whenever organizing selected history, including with legacy auto-commit enabled. After recording, check the entry, any topic link and its index row. On failure keep the verified topic and retry only the missing recording step with the same arguments. When tidying older records, preserve any decision or correction for which a journal is the only source.
