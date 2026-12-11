<!-- TRELLIS:START -->
# mini-trellis

Use relevant project knowledge before proposing a design, changing behavior or explaining how the project works. When the current context leaves a gap, open the relevant entry in `.trellis/index.md` or use `mini-trellis-session-insight` for project documents and earlier decisions. Check the source's conditions against the current task. Handle ordinary requests directly.

When the user confirms or corrects a project rule, use `mini-trellis-remember` (the `/mini-trellis:remember` command in Claude Code and OpenCode) in the same turn unless asked not to save. Keep the conditions, source and implementation status in the document that owns the rule. Use `mini-trellis-update-spec` for a durable contract. Update affected descriptions when implementation changes. Keep task-only progress in the original plan. A journal entry is optional, even with an older guide: record one on request or for a milestone or handoff worth finding by date. Work with no new knowledge needs no research or journal entry.

Use `mini-trellis-plan` to create a mini task (使用 mini 创建任务) or design a plan. Revise an existing plan at its original path. Use `mini-trellis-task` to find a plan, check its status, or carry out authorized work. A request to find or check a task is read-only.

When the user confirms a choice or changes an existing plan's scope, update the affected passage in that plan with the decision and its authorization limits. If implementation is also requested, save the decision before or with the first implementation edit and continue within the agreed scope.

Managed by mini-trellis. Edits outside this block are preserved.
<!-- TRELLIS:END -->

## Repository maintenance

For review, acceptance, PR merges, version tags and website updates, follow [the maintenance workflow](docs/maintenance-workflow.md). npm publishing is performed manually by the maintainer.
