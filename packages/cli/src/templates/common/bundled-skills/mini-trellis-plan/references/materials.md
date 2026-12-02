# Planning materials

Use the host's native search, read and edit tools. Inspect the chosen location first. Reuse an existing plan in its own format and language. For a new complex task, use `.trellis/work/<slug>/`. If part of the group already exists, inspect it and create only the missing files using a create-only operation when available. Preserve existing contents. Check what actually exists before reporting a partial or complete initialization. When an edit conflicts or its result is unclear, reread the affected passages before continuing.

## Example: resume an interrupted import

**task_plan.md**

```markdown
# Resume an interrupted import

Preserve accepted rows when the operator resumes the same input. A different input starts independently. See [why receipts are scoped to input](findings.md).

## Work and acceptance
1. Change the import entry point to reuse matching receipts. Interrupt a two-row import after the first receipt, resume and verify that only the remaining row is applied.
2. Run the same rows under another input ID and verify both are applied.

## Current state and next action
The scope is agreed. Implementation and both checks are pending. Start at the receipt lookup in the import entry point.
```

**findings.md**

```markdown
# Findings

The [receipt lookup](../../../src/importer.py) uses both input ID and row ID. A receipt for a different input cannot establish success.
```

**progress.md** can begin with just an execution-history heading. Add a handoff-relevant observation or link to an actual run when one exists. Preserve the conditions of past results. A current rule lives in its owning source and a receipt in its original report. Keep current task state in the plan.

For explicit tracking in Codex or Claude, run `python3 .trellis/scripts/task_record.py select --host codex --source PATH` from the project root (use `--host claude` in Claude Code). Give the user the original path if the host has no reliable session identity.
