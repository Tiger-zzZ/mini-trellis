# Planning materials

For a new task, prefix a goal-based slug with the month and day of creation in the user's local date, for example `12-07-notice-verification` and `12-07-notice-rollout`. Keep the path for that task on later days, including a legacy directory or single file. When more than one managed plan plausibly matches, show its goal with its path and wait for selection before writing or running business commands. A repeated request for the same task reuses its directory. For an explicitly separate task, choose an unused path.

Use native file tools at the selected project root. Reserve a new directory without replacing an existing one. If creation collides or was interrupted, inspect the actual files and goal before proceeding. For the same task, create only missing files using create-only operations. If ownership is unclear, leave the directory intact and resolve the target. Preserve the established language and original work. Verify the actual files before reporting initialization or binding the plan. When an edit conflicts or its result is unclear, reread the affected passage.

## Working through dependent choices

If a project already allows testing on a copy of a dataset, use that decision. Suppose a successful repair might either produce a review report or change the live records. Explain the consequences and ask which outcome the user wants. If the user chooses the report, drop questions about write permissions and rollout timing. Record the agreed outcome and the evidence required in the plan. If the evidence already settles both scope and authority, plan the work directly.

## Keep acceptance distinct from activities

Keep the verdict, any hold or approval condition and the next permitted action together near the top, for example under `## Current state and next action`. Start detailed work under another `##` heading. A nested `###` still belongs to the current section. The preview has a size limit. Keep all necessary conditions and acceptance details in the original, even when they cannot fit in a preview.

For independently checked requests, keep the user's names or IDs beside the work, current status and check, or link directly to them. Group shared work once and show which results it covers. If scope changes, revise the affected entries and any stale summary. A single sentence can cover a simple change. Keep findings as reasons and progress as history. Preserve existing paths and valid material.

## Example: resume an interrupted import

**task_plan.md**

```markdown
# Resume an interrupted import

## Current state and next action

Both checks are pending. Wait for the operator's sample before testing. Once received, verify same-input resume through the import command below.

## Agreed outcome and boundaries

Operators resume an interrupted input with the usual import command. Already accepted rows are applied once. A different input starts independently. The project already records which rows each input accepted. See [receipt identity and the current retry path](findings.md).

## Outcome and acceptance

| Request | Work and acceptance | Current state |
| --- | --- | --- |
| R1 · Duplicate rows on resume | Check receipt lookup. Interrupt the import below after one row, resume with the same ID and verify each row is applied once. | Waiting for sample |
| R2 · Rows skipped on a new input | Check that receipt lookup uses the input ID. Import the same rows under another ID and verify both are applied. | Waiting for sample |

## Recommended route and work

Use `python -m importer fixtures/two-rows.csv --input-id sample-1` for R1 and change the ID to `sample-2` for R2. If a check fails, inspect the corresponding key in the existing receipt lookup, correct the retry path and repeat the affected check.
```

If the user later defers R2, update its row, the scope and the current action. Keep the shared lookup work needed for R1. After R1 passes, link its receipt there and leave R2 deferred.

**findings.md**

```markdown
# Findings

The [receipt lookup](../../../src/importer.py) uses both input ID and row ID, but the retry path does not consult it before applying a row. This makes reuse of the existing store the recommended route. A receipt for a different input cannot establish success.
```

**progress.md** can begin with just an execution-history heading. Add a handoff-relevant observation or link to an actual run when one exists. Preserve the conditions of past results. A current rule lives in its owning source and a receipt in its original report. Keep current task state in the plan.

For explicit tracking in Codex or Claude, run `python3 .trellis/scripts/task_record.py select --host codex --source PATH` from the project root (use `--host claude` in Claude Code). Give the user the original path if the host has no reliable session identity.
