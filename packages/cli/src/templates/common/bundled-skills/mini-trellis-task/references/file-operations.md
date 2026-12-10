# Session selection

Select a project-relative Markdown plan when the user chooses to track it. Run the installed helper from the project root. The host supplies the session identity. The association belongs to this checkout and contains only the original path.

```sh
python3 .trellis/scripts/task_record.py select --host codex --source docs/plans/payment.md
python3 .trellis/scripts/task_record.py selected --host codex
python3 .trellis/scripts/task_record.py unselect --host codex --source docs/plans/payment.md
```

Use `--host claude` in Claude Code. `selected` checks the current original and returns its path. A short preview includes complete, explicit current sections when they fit. `excerpt_omitted` means the preview is partial or unavailable, including for large or ambiguous plans. Large files are checked for a safe regular-file location without reading or validating their full contents. Open the original to recover current scope and conditions. Open the source with native tools for the full plan or supporting material. On `unbound` use the current request to identify the target. On `unavailable` use an explicit path. On `missing` locate the original before continuing. Match the selected path when clearing a binding. Read-only status checks do not create a selection.
