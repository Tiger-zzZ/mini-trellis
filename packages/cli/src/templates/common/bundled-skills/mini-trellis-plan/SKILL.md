---
name: mini-trellis-plan
description: Create a task with mini (使用 mini 创建任务、建任务), or design or revise an executable project plan. Ground it in project evidence and clarify decisions that affect scope or acceptance.
---

## Creating or redesigning a plan

Start from the user's goal. Look for an editable plan for this work. A roadmap, spec or ticket can supply constraints without becoming the execution plan. Use mini-trellis-task when the user wants to continue an agreed plan.

Use the project knowledge already in context. If background is missing, follow the relevant entries in `.trellis/index.md`. For a remaining gap, use the session-insight interface: `mini-trellis mem recall "<topic>"` searches project documents by default. Read a returned ref with `mini-trellis mem read "<ref>"` if the excerpt leaves a condition unclear. Choose `--source history` for original wording, rejected options or an undocumented decision, and `--source all` when both documents and dialogue matter. Stop when the evidence answers the question. Check the relevant implementation, tests or existing plan to see where the evidence applies. Link the governing source where it affects a choice, work segment or acceptance check.

Use the grill-me method here. Separate facts you can inspect from decisions the user owns. Identify which unanswered choices would change scope, user-visible behavior or acceptance. Before asking, remove questions answered by the current project rules or previously confirmed scope. Link to the governing rule and state how it constrains the work. Keep changeable values in their source. Leave “confirm the default” out of the question list. Reopen a rule only when the request or conflicting evidence changes its applicability. In each round ask only choices that require an answer now. Hold a conditional question until its prerequisite is decided. Group independent questions and give a recommendation with the consequence. Wait for answers before treating them as decisions. During discussion, distinguish the settled scope from open choices in any draft. Choose routine implementation details yourself. If the request already settles the boundaries, proceed directly. This method works in the installed skill without an external skill or service.

Use an existing editable plan in place. For new complex ongoing work, use the host's normal file tools to prepare the [planning materials](references/materials.md) in the user's language. A simple task can use a single editable plan. A request for advice can be answered in conversation.

Connect each work segment to a deliverable, prerequisites and a way to verify it. State current progress and the next action separately from open decisions. Give the user the original plan path. When the user creates a task or asks to track this plan, bind that path to the current session as described in the planning materials. Deliver a planning-only request at this point. Where implementation is already authorized, continue from this plan with mini-trellis-task.
