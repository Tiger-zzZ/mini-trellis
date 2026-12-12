# Finding and selecting a plan

{{FIND_PLANS}}

Listing works without a session identity. Check `issues` even on the last page. A missing work directory returns `not_found`. The default scope excludes arbitrary docs and archives.

## Session selection

Select a project-relative Markdown plan when the user chooses to track it. Run the installed helper from the project root. The host supplies the session identity. The association belongs to this checkout and contains only the original path.

```sh
python3 .trellis/scripts/task_record.py select --host codex --source docs/plans/payment.md
python3 .trellis/scripts/task_record.py selected --host codex
python3 .trellis/scripts/task_record.py unselect --host codex --source docs/plans/payment.md
```

Use `--host claude` in Claude Code. `selected` checks the current original and returns its path. A short preview includes complete, explicit current sections when they fit. `excerpt_omitted` means the preview is partial or unavailable, including for large or ambiguous plans. Large files are checked for a safe regular-file location without reading or validating their full contents. Open the original to recover current scope and conditions. Open the source with native tools for the full plan or supporting material. On `unbound` use the current request to identify the target. On `unavailable` use an explicit path. On `missing`, `invalid_source` or `read_failed`, report the selected path if available and resolve the original before continuing. Keep the binding. Match the selected path when clearing a binding. Read-only status checks do not create a selection.
