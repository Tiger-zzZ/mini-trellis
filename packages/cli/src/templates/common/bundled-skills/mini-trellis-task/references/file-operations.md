# Finding and selecting a plan

From the project root run `python3 .trellis/scripts/task_record.py list` to locate candidates, including without a host session identity. It scans up to 100 entries directly under `.trellis/work/`, checking single Markdown files and each directory's `task_plan.md`. It returns paths and a short first-line hint from each readable prefix. Read the originals for goals, acceptance and status. Explicit or selected originals elsewhere can be checked by path. Archives and arbitrary docs are outside the default scan.

The result includes the scan scope and any missing or unreadable paths. A missing work directory is reported as `not_found`. When `truncated` is true, further entries were not checked. For a project inventory report any remaining gaps. Listing does not read bindings or write files.

To find a named goal outside the first batch, use the host's file search under `.trellis/work/`, including ignored files. Look for a legacy Markdown file directly under that directory or a `task_plan.md` one directory below it. Try the user's identifier in the paths. If the names are inconclusive, search the titles and goal text of those originals for a distinctive term from the request. Skip symbolic links and nested projects. Open plausible matches and compare the deliverables before selecting or creating a plan. Report any unexamined scope that could still contain the requested goal.

## Session selection

Select a project-relative Markdown plan when the user chooses to track it. Run the installed helper from the project root. The host supplies the session identity. The association belongs to this checkout and contains only the original path.

```sh
python3 .trellis/scripts/task_record.py select --host codex --source docs/plans/payment.md
python3 .trellis/scripts/task_record.py selected --host codex
python3 .trellis/scripts/task_record.py unselect --host codex --source docs/plans/payment.md
```

Use `--host claude` in Claude Code. `selected` checks the current original and returns its path. A short preview includes complete, explicit current sections when they fit. `excerpt_omitted` means the preview is partial or unavailable, including for large or ambiguous plans. Large files are checked for a safe regular-file location without reading or validating their full contents. Open the original to recover current scope and conditions. Open the source with native tools for the full plan or supporting material. On `unbound` use the current request to identify the target. On `unavailable` use an explicit path. On `missing` locate the original before continuing. Match the selected path when clearing a binding. Read-only status checks do not create a selection.
