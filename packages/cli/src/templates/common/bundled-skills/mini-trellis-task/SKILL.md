---
name: mini-trellis-task
description: Select, resume, check progress or hand off a user-selected plan (跟进、继续、交接). Resolve ambiguous goals before acting. Maintain the original task materials across sessions.
---

Use the user's current intent. A status request is read-only. A discussion stays a discussion. Handle an unrelated edit directly. For new or substantially revised plans, use mini-trellis-plan. When the selected plan names a ready check, read its current passage, verify the immediate prerequisite and run that check. Broader investigation is useful when a concrete discrepancy changes the next action. The host agent chooses how to investigate, implement, test and review authorized work.

Use an explicit path or the plan already selected for this host session. In a fresh session, “continue” alone needs a target even if only one plan is open. For an explicit name, read each plausible candidate and pair its actual goal with its path. If different goals match, present the choices and wait before running business commands or writing task files. Preserve the user's deferred scope.

When the user selects or asks to track a plan, bind its original path with the installed helper in Claude Code or Codex. See [session selection](references/file-operations.md). The binding only locates the plan. Reopen the source at resume. With no reliable session identity or hook, use the explicit plan path. Across hosts select the same project file.

Read the current plan and the specific rule, artifact or receipt the next action depends on. Before repeating saved validation, compare its code, inputs and acceptance with the current work. Reuse results that still apply; a new session alone does not invalidate them. Run checks for affected behavior, uncovered entry points and any required project validation. Keep actual verification separate from predictions, attempted commands and missing acknowledgments.

For grouped materials, update the plan when current scope, acceptance, status or the next action changes. Findings need an update only for new reasoning or evidence. Progress needs an update only for useful execution or verification history beyond what the actual receipt already shows. Link rules, test output and receipts at their sources. When a supporting note needs the current task state, link to the plan instead of restating that state.

After a stage, compare its evidence with the outcome the user authorized. If the outcome is still open and there is a feasible next action within scope and budget, take that action during the current execution request. A stage report can be a progress update. If this request was to evaluate a route, a supported negative verdict can fulfill it. For an ongoing goal, retire the failed route and pursue an authorized alternative where one exists. Stop at the agreed deliverable, an explicit pause, or a real dependency, cost or permission boundary; record what would allow work to resume.

For a handoff give verified state, remaining scope, next action and original plan path. At completion compare the original request and agreed acceptance against actual deliverables. Report gaps as pending. A pause or explicit stop records intent and a recovery condition when appropriate. Leave existing work in place. For changed rules, old plans and completion see [resuming work](references/resuming.md).
