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

Use `--host claude` in Claude Code. Read the complete JSON from `selected`. It checks the original and returns its path. When present, `current_lines` gives the first and last line of the explicit current section, counting from 1. Open that range with native tools, then follow the affected work and checks elsewhere in the original. Refresh the location if the file changed.

`excerpt_omitted` means some or all of the preview is unavailable. If there is no range, locate the relevant headings, requests and conditions in the original. Very large files get a location check without full content or encoding validation.

On `unbound` use the current request to identify the target. On `unavailable` use an explicit path. On `missing`, `invalid_source` or `read_failed`, report the selected path if available and resolve the original before continuing. Keep the binding. Match the selected path when clearing a binding. Read-only checks do not create a selection.
