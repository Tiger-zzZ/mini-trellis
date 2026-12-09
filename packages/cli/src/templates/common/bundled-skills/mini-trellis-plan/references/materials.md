# Planning materials

For a new task, prefix a goal-based slug with the month and day of creation in the user's local date, for example `12-07-notice-verification` and `12-07-notice-rollout`. Keep the path for that task on later days, including a legacy directory or single file. When more than one managed plan plausibly matches, show its goal with its path and wait for selection before writing or running business commands. A repeated request for the same task reuses its directory. For an explicitly separate task, choose an unused path.

Use native file tools at the selected project root. Reserve a new directory without replacing an existing one. If creation collides or was interrupted, inspect the actual files and goal before proceeding. For the same task, create only missing files using create-only operations. If ownership is unclear, leave the directory intact and resolve the target. Preserve the established language and original work. Verify the actual files before reporting initialization or binding the plan. When an edit conflicts or its result is unclear, reread the affected passage.

## Working through dependent choices

If a project already allows testing on a copy of a dataset, use that decision. Suppose a successful repair might either produce a review report or change the live records. Explain the consequences and ask which outcome the user wants. If the user chooses the report, drop questions about write permissions and rollout timing. Record the agreed outcome and the evidence required in the plan. If the evidence already settles both scope and authority, plan the work directly.

## Keep acceptance distinct from activities

Make the agreed outcome, acceptance and current next action easy to find near the start of the plan. Fold resolved questions into the relevant decisions, preserving constraints and sources. Distinguish these decisions from the implementation route, which the agent may adjust within the agreed scope. Each required outcome needs a check or source of evidence and an honest current state. Work packages describe how to get there; finishing a package does not by itself pass the outcome's acceptance. Keep findings as reasons and progress as history, rather than duplicating this current state. Adapt headings to the project and keep old paths and valid material.

## Example: resume an interrupted import

**task_plan.md**

```markdown
# Resume an interrupted import

## Agreed outcome and boundaries

Preserve accepted rows when the operator resumes the same input. A different input starts independently. Keep the existing command and receipt format. These decisions resolve the earlier choice between a new resume command and fixing the existing entry; see [receipt identity and the current retry path](findings.md).

## Outcome and acceptance

| Required result | Evidence/check | Current state |
| --- | --- | --- |
| Resuming the same input does not apply accepted rows again | Interrupt a two-row import after its first receipt, resume through the normal entry and inspect the applied rows | Unverified |
| Another input is handled independently | Run the same rows under another input ID and verify both are applied | Unverified |

## Current state and next action
The scope is agreed. Implementation and both checks are pending. The first deliverable is a working same-input resume through `python -m importer fixtures/two-rows.csv --input-id sample-1`. Check that the fixture and receipt store match the evidence below, then fix the existing retry path. Interrupt after the first accepted row, rerun that same command and inspect the applied rows. Reuse the first receipt; do not apply that row again. The different-input check remains required before final delivery.

## Recommended route and work

The receipt store already distinguishes inputs; the retry path misses that lookup. Reuse the store in the existing entry rather than add a second command or format. The implementation sequence can change within the agreed outcome. Exercise same-input resume, then run the fixture with another input ID and verify both rows apply independently. Fix failures within this scope and rerun the affected check. Finish when both results are evidenced. If a required environment is unavailable, record the specific gap and the condition needed to resume.
```

**findings.md**

```markdown
# Findings

The [receipt lookup](../../../src/importer.py) uses both input ID and row ID, but the retry path does not consult it before applying a row. This makes reuse of the existing store the recommended route. A receipt for a different input cannot establish success.
```

**progress.md** can begin with just an execution-history heading. Add a handoff-relevant observation or link to an actual run when one exists. Preserve the conditions of past results. A current rule lives in its owning source and a receipt in its original report. Keep current task state in the plan.

For explicit tracking in Codex or Claude, run `python3 .trellis/scripts/task_record.py select --host codex --source PATH` from the project root (use `--host claude` in Claude Code). Give the user the original path if the host has no reliable session identity.
