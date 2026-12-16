---
name: mini-trellis-plan
description: Create a task with mini (使用 mini 创建任务、建任务), or design or revise an executable project plan. Ground it in project evidence and clarify decisions that affect scope or acceptance.
---

## Creating or redesigning a plan

Revise a specific plan at its original path, including a plan under `docs/`. For a new mini task, check for an existing plan first. Use mini-trellis-task to track or execute a selected plan. Keep advice-only requests in the conversation.

{{FIND_PLANS}}

For a new goal, create `.trellis/work/<MM-DD-goal-slug>/task_plan.md` using the user's local creation date. Link the sources that informed it.

Use the project knowledge already in context. If background is missing, follow the relevant entries in `.trellis/index.md`. For a remaining gap, use the session-insight interface: `mini-trellis mem recall "<topic>"` searches project documents by default. Read a returned ref with `mini-trellis mem read "<ref>"` if the excerpt leaves a condition unclear. Choose `--source history` for original wording, rejected options or an undocumented decision, and `--source all` when both documents and dialogue matter. Stop when the evidence answers the question. Check the relevant implementation, tests or existing plan to see where the evidence applies. Link the governing source where it affects a choice, work segment or acceptance check.

When importing a proposal, distinguish the user's recorded decisions from the previous author's suggested sequence. Planning permission answers whether to execute today; it does not settle how far the new plan should extend. If the source proposes a consequential transition (for example, adopting a prototype or retiring an existing path), find the decision that puts that transition inside this task. If its scope is open, ask before scheduling it. When drafting is authorized, record the agreed goal, open choice and work common to both outcomes in the chosen plan.

Before settling the outcome or work packages, read and apply the bundled [grilling workflow](references/grilling.md). This is part of Plan, including after a long discussion; the user need not invoke another skill. Use settled decisions and project evidence to recommend a route, explaining which fact makes it appropriate. Resolve consequential gaps with a recommendation; investigate available facts yourself. When no user choice remains, state the outcome and acceptance you checked and proceed.

Use native file tools and the [planning materials](references/materials.md). A simple new mini task can use just task_plan.md. Add findings and progress for complex work. Write in the user's language.

Fold answered questions into the decisions they resolve, retaining constraints, sources and acceptance. Distinguish agreed outcomes from the route the agent may adjust. For each required result, state what would prove it, how to obtain or reuse that evidence and what remains unverified. Use measurable values when justified. Do not invent thresholds. Keep current acceptance and the next action outside historical work packages. Give the first deliverable's normal entry, existing evidence and remaining checks. Attach later prerequisites to the work they affect. For continuing work, explain how to respond to a failed check and when to stop.

Verify the saved plan from the next reader's perspective. Start with each new or changed request in the user's words or by ID. Follow it to the specific work, current status, conditions and acceptance check, even when several requests share a work package. Repair gaps and conflicting instructions. Return the actual path and bind it when tracking as described in the materials. Stop here for planning only. If implementation is authorized, continue with mini-trellis-task.
