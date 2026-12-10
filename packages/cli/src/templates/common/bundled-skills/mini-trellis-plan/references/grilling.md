# Grilling a project plan

Use this workflow when creating or redesigning a plan. Its purpose is a shared, executable outcome, not a quota of questions. It is bundled with Plan and does not require an external grill-me command.

## Start from the discussion

Read the relevant conversation, existing plan and project evidence. Separate the user's confirmed decisions from suggestions, assumptions and rejected approaches. Carry confirmed decisions forward. Reopen one only when a new fact or a conflict makes it untenable, and explain that evidence. Find available facts yourself; do not ask the user to investigate code or repeat information already supplied.

Form a recommended route from those decisions and the capabilities already present. Identify the project fact that changes the choice: an existing entry point, a constraint, a valid result or an unresolved technical assumption. Investigate an assumption before depending on it when the answer would change the route. Leave ordinary implementation choices to the implementing agent.

## Stress-test the outcome

Before choosing work packages, examine the decisions that affect the result:

- What change would make this task useful to the user? Does the proposed deliverable actually provide it?
- What evidence would distinguish success from a completed activity? Check the baseline, applicable inputs, required behavior and any tradeoff between goals.
- If every proposed acceptance check passed, could the user still reasonably reject the result because a stated need or constraint was missed? Resolve that gap from the discussion and project evidence; ask only when the remaining tradeoff belongs to the user.
- Which important assumptions are supported, and which need an experiment before the plan can rely on them?
- If the first approach fails, does this request end with an assessment or authorize further attempts towards an improvement? What scope, cost or external-action boundary limits those attempts?

These are prompts for your examination, not questions to repeat verbatim. A long discussion can settle all of them, or leave a consequential conflict hidden beneath agreement on the implementation.

## Ask in dependent rounds

Identify the unresolved choices whose prerequisites are known. Present those choices in terms of the different outcomes the user would receive, with your recommendation and its reason. Ask independent choices together when useful; defer questions that depend on an unanswered choice. After the reply, follow the chosen branch and ask only what still matters. Use the host's normal question mechanism and the user's language.

For example, a user wants a more accurate, simpler parser and has already said “validate before rollout.” Apply the offline boundary. Inspect the current parser, which samples were used for tuning, and any existing evaluation receipts before recommending the first comparison. Improved accuracy alone does not settle the simplicity goal: if the route adds supplier-specific rules, check the resulting maintenance work. When that tradeoff remains a user choice, explain what improves and what they would need to maintain, and recommend a route. Separately, if the discussion has not settled whether this task ends with an assessment or continues towards an improvement, clarify that scope; an already authorized improvement needs no repeated approval.

Do not silently narrow an improvement goal into a one-off report, treat a proposed metric as agreed, or move a required result into a future task to make the present plan look complete. Technical unknowns can become bounded investigation work. A decision only the user can make stays open in the draft and blocks only the work that depends on it.

## Close the planning gap

Converge the discussion in the managed plan: move each answered question into its corresponding decision, remove it from the open choices, and preserve its constraints, source and acceptance. Keep confirmed outcomes distinct from the recommended, adjustable route. Write the first deliverable, normal usage entry and evidence needed to accept it together; do not leave a transcript for Task to reinterpret. Briefly explain the route and the fact or decision that selected it. If no material choice remained, proceed without a ceremonial approval round. The existing project rules govern confirmation writes; this workflow adds no second decision record or separate interview log.
