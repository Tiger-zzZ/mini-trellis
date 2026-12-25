# Change the engine. Finish the order.

Two seconds after the old engine goes offline, a final payment confirmation arrives. In this fictional example, an incident report from three months ago supplies a check for the migration.

## Bring the review to an agent

These example prompts assume an existing order system. For a hands-on exercise in an empty repo, try [your first recall](first-run.md) or [the metering handoff](case-find-plan.md).

Start with the project's cutover review. If the order-engine guide already links to the rule, go straight to the plan. When the team first confirms the rule, this is a useful request.

> Use mini-trellis-remember to add the agreed rule to our order-engine guide and link to the incident review. Orders already in payment when the old engine goes offline must still accept their confirmations. The last one in the review arrived two seconds late.

## Set the acceptance check in Codex

> Use mini to create an order-engine migration task. Find the last cutover review. For test order #042, start payment, switch engines, then deliver a successful confirmation two seconds late. The final order state must be paid. Put the source link and the check in the plan. Give me its path.

The review supplies the two-second delay. Our test supplies the order ID. Plan settles the goal and the acceptance check. With that outcome fixed, the model can choose how to implement it. If the project already has a cutover plan with this check, give its original path directly to Task.

## Hand the plan to Claude Code, then verify in a fresh session

Give Claude Code the path to the `task_plan.md` that Codex returned. Use the same workspace, or share the plan, the review and the code under change.

> Use Task to continue the plan at the path I gave you. Implement the cutover. Record what changed, how to replay order #042 and which check is still open in the original plan.

In a fresh session, ask “What still needs testing for the engine cutover? Report only.” Task can look up mini plans by goal. If several match, identify the original before asking for execution.

> Open the original plan with Task and replay #042. Show me when the engine went offline, when the confirmation arrived and the final order state. If the result meets the original goal, close the check with the evidence. If anything is missing, record it in the same plan.

Read the three events in order. The engine goes offline, the successful confirmation arrives two seconds later, and the order becomes paid. The timestamps and final state are the evidence for this delivery. The original guide already covers the rule, so the task ends here. Only a newly confirmed, reusable lesson calls for a guide update. You can finish without a separate `remember` request. [Where the evidence belongs](writing-notes.md)

At the next cutover, ask “How did we test a late payment acknowledgement last time?” Open the original sample and results, then check whether the timing still applies. [Find the original plan](using.md#task-inventory).
