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

Before handing over the plan, fold answered questions into the decisions they resolve, retaining constraints, sources and acceptance. Distinguish agreed outcomes from the implementation route the agent may adjust within them. For each required result, state what evidence would establish it, how to obtain or reuse it, and what remains unverified. Use measurable values when justified; do not invent thresholds. Keep current acceptance and the next action outside historical work packages. For the first deliverable, identify its normal entry, which project evidence already covers it, and what still needs checking. Attach later prerequisites to the deliverable that needs them. For continuing work, identify what happens if a check falls short and what would justify stopping. Verify the saved plan, return its actual path and bind that path when tracking as described in the materials. Deliver planning-only requests here. If implementation is already authorized, continue with mini-trellis-task.
