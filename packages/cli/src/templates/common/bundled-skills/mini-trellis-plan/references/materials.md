# Planning materials

For a new task, prefix a goal-based slug with the month and day of creation in the user's local date, for example `12-07-notice-verification` and `12-07-notice-rollout`. Keep the path for that task on later days, including a legacy directory or single file. When more than one managed plan plausibly matches, show its goal with its path and wait for selection before writing or running business commands. A repeated request for the same task reuses its directory. For an explicitly separate task, choose an unused path.

Use native file tools at the selected project root. Reserve a new directory without replacing an existing one. If creation collides or was interrupted, inspect the actual files and goal before proceeding. For the same task, create only missing files using create-only operations. If ownership is unclear, leave the directory intact and resolve the target. Preserve the established language and original work. Verify the actual files before reporting initialization or binding the plan. When an edit conflicts or its result is unclear, reread the affected passage.

## Working through dependent choices

If a project already allows testing on a copy of a dataset, use that decision. Suppose a successful repair might either produce a review report or change the live records. Explain the consequences and ask which outcome the user wants. If the user chooses the report, drop questions about write permissions and rollout timing. Record the agreed outcome and the evidence required in the plan. If the evidence already settles both scope and authority, plan the work directly.

## Keep acceptance distinct from activities

Make the outcome, acceptance and current next action easy to find near the start of the plan. Adapt headings to the project and keep old paths and valid material. Each required outcome needs a check or source of evidence and an honest current state. Work packages describe how to get there; finishing a package does not by itself pass the outcome's acceptance. Keep findings as reasons and progress as history, rather than duplicating this current state.

## Example: resume an interrupted import

**task_plan.md**

```markdown
# Resume an interrupted import

Preserve accepted rows when the operator resumes the same input. A different input starts independently. See [why receipts are scoped to input](findings.md).

## Outcome and acceptance

| Required result | Evidence/check | Current state |
| --- | --- | --- |
| Resuming the same input does not apply accepted rows again | Interrupt a two-row import after its first receipt, resume through the normal entry and inspect the applied rows | Unverified |
| Another input is handled independently | Run the same rows under another input ID and verify both are applied | Unverified |

## Current state and next action
The scope is agreed. Implementation and both checks are pending. Start at the receipt lookup in the import entry point. A successful first check leaves the second required result open.

## Work

Update receipt lookup, exercise interruption and resume, then verify input isolation. Fix failures within this scope and rerun the affected check. Finish when both results are evidenced. If a required environment is unavailable, record the specific gap and the condition needed to resume.
```

**findings.md**

```markdown
# Findings

The [receipt lookup](../../../src/importer.py) uses both input ID and row ID. A receipt for a different input cannot establish success.
```

**progress.md** can begin with just an execution-history heading. Add a handoff-relevant observation or link to an actual run when one exists. Preserve the conditions of past results. A current rule lives in its owning source and a receipt in its original report. Keep current task state in the plan.

For explicit tracking in Codex or Claude, run `python3 .trellis/scripts/task_record.py select --host codex --source PATH` from the project root (use `--host claude` in Claude Code). Give the user the original path if the host has no reliable session identity.
