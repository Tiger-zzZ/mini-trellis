# Lookup and session tracking

`list` scans at most 100 directory entries per page, including skipped files. A missing work directory (`not_found`) is normal for a new goal. It excludes plans elsewhere, such as `docs/`. Open those by path. A filtered match can include `match_line`, `section_lines` (up to eight closing top-level headings) and `line_count`. Line numbers start at 1. Read the actual source before deciding scope. If output is clipped, rerun that page with `--limit 10`. A cursor keeps its filter. On `directory_changed` discard partial results and restart once. Older helpers use `--offset <next_offset>`. Report unresolved gaps.

When the user selects a plan for tracking, use the host's own session identity in this checkout. From the root, choose the relevant operation. In Claude Code use `--host claude`.

```sh
python3 .trellis/scripts/task_record.py select --host codex --source docs/plans/payment.md
python3 .trellis/scripts/task_record.py selected --host codex
python3 .trellis/scripts/task_record.py unselect --host codex --source docs/plans/payment.md
```

Only a complete short plan can be previewed. For `excerpt_omitted`, follow the optional `current_lines` or `opening_lines` range and check other sections. Locations can change after edits.

On `unbound` or `unavailable`, use the original path. For `missing`, `invalid_source` or `read_failed`, report the selected path if available, resolve the source and keep the binding. A status check never binds or clears a plan.
