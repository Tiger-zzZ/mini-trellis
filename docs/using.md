# Day-to-day use

Use mini-trellis when previous decisions matter, and record conclusions that will help a later change. The examples below follow one callback fix from lookup to reuse.

## Start with one useful rule

| Starting point | First useful knowledge |
| --- | --- |
| Empty project | Confirm one real convention in discussion, then save it. Generated tool guides are not project rules. |
| Existing code and docs | Update the README, guide or topic that already explains the behavior; check implementation claims against code. |
| Existing conversations | Select the sessions or text exports to [organize](history.md); preserve corrections and source links. |
| Trellis or another tool | Follow [migration](migration.md) where applicable; continue maintaining the original knowledge files. |

After saving, follow the link to the updated topic. Recording confirms that notes were saved; development and test outcomes still come from the work described in them. Existing documents keep their language; new notes follow the discussion or requested language.

## Look up the existing rule

```bash
mini-trellis mem recall "callback idempotency"
```

Read the source and its conditions. Expand a returned reference when the excerpt is missing context:

```bash
mini-trellis mem read "<ref-from-recall>"
```

If nothing matches, inspect the current code and relevant documentation. [Search guidance](recall.md) explains source coverage and warnings.

## Make and verify the change

Implement the fix with your usual tools. Keep the test result and any new conclusion that a future change should use. For example: repeated callbacks return the first result, and a regression test now covers duplicate delivery.

## When the change teaches the project something new

If the test confirms the rule already in the spec, record the result in the plan or report and finish. If the team has just settled the rule, a request like this will preserve it.

```text
Add the retry rule we just agreed on to the existing callback spec.
Only retry a transient failure if the upstream guarantees idempotency.
Allow one retry (2 attempts including the first). In all other cases, allow 1 attempt.
If the rejected approach will matter to another task, add its reason to the existing research topic.
Use mini-trellis-remember to save these conclusions and link the evidence.
```

Check the updated topic. Keep test runs in the plan or report. Write a journal if a milestone or handoff is worth finding by date. New installations leave Git commits to you.

## Keep the project description current

Use remember to update the project introduction in place. A retry limit in configuration establishes the declared value. Trace the callback handler to describe which requests actually use it. Cite a test result or receipt for the cases you call verified. Keep agreed future work separate. Preserve the document's language and update renamed paths or symbols.

A formatting change or rename can be handled as a normal documentation edit. Save reusable conclusions in their owning topic. See [writing and updating knowledge](writing-notes.md).

## Reuse it in the next session

```text
Implement attempt_limit(failure_kind, upstream_idempotent) in policy.py,
returning the total number of callback attempts. Add basic tests.
```

In the new session, send only the request above. Leave out the numbers. Check the code and tests. The function should return `2` only when `upstream_idempotent` is true and `failure_kind` is `transient`. Every other combination should return `1`. If the agent misses a condition, check the saved rule and what the agent read.

Then confirm a correction to 4 total attempts for idempotent transient failures, keeping the other cases at 1. Update the same topic, retain the source of the earlier decision, and repeat the development request in a fresh session. Ordinary spelling fixes and unconfirmed ideas need no new knowledge entry.

<a id="follow-a-plan"></a>
## Plan and resume work across sessions

Suppose the payment guide already says which callbacks may be retried. You still need to decide which customers to cover in this release. Bring that question to [Plan](case-plan.md).

```text
Use mini to plan the payment callback checks. Find the current retry policy and help me choose the scope. Give me the plan first and wait for approval before implementation.
```

Plan starts with decisions already made in the conversation. It checks relevant project documents, code and tests, following the index in `.trellis/index.md` and using [recall and read](recall.md) when needed. Supported local histories can supply the original discussion. Plan reuses an existing plan for the same goal or writes a new mini task to `.trellis/work/<date-goal>/task_plan.md`.

The built-in grilling step brings consequential choices to you with a recommendation and tradeoffs. Suppose you choose blue first. Keep the decision and its scope in the original plan.

> Check only blue this time. Keep amber paused until I confirm. Replaying the same event twice must add just one entry to the event log. Update the plan and start implementation.

If you have a plan, go straight to **Task**. When you change scope and authorize work together, Task records the new scope before or alongside the first affected edit. The model chooses the implementation, verifies the event log through the normal entry point and records results, evidence and remaining work in the plan or its report.

In a new session, ask “What is left on payment callbacks? Report progress only.” To continue, say “Find the callback plan, finish the checks for blue and keep amber paused.” You can also give a path directly, including an existing `docs/plans/payment.md`. Ask for routine edits directly.

With a reliable session ID, Codex and Claude Code can locate a selected plan in the same checkout. The hook only includes a short plan when the full text is suitable for display. For long plans it may give just the path and [line hints](commands.md#finding-plans-with-the-installed-helper). Reopen the original before acting. Follow each issue by name or ID to its constraints, work and acceptance checks, reading in sections if needed. If the file is missing or unreadable, keep the selection and check that path first. [Compare hosts](agents.md#task-continuity) · [Try a handoff](case-handoff.md)

Verify each agreed outcome at delivery. Reuse evidence that still covers the code, inputs and scope. Verify affected behavior again and record what would unblock any remaining work. Update the relevant guide or spec when a new lasting rule is confirmed. No separate `remember` request is needed at completion. [Where knowledge belongs](writing-notes.md)

<a id="task-inventory"></a>
### Find a plan and decide when the work is complete

Ask “Which payment checks are still open? Report only.” You can also ask for all open work without giving a keyword. Task [checks successive batches](commands.md#skills) of `.trellis/work/*/task_plan.md` and legacy `.trellis/work/*.md` in this project. It reads the originals and reports any gaps without editing plans or changing selections. For a plan such as `docs/plans/payment.md`, give the path directly.

Suppose blue passed replay and amber is deferred until next month. If the agreed delivery covers only blue, the receipt can establish completion. If both batches are required, amber remains open. If acceptance needs your sign-off, the plan records who needs to confirm. Canceled or fully replaced goals leave the open list with their reasons preserved. They do not count as accepted work.

Keep the current section brief, with detailed evidence and history below it. Keep the conditions and the permitted action together so the next person can check both in the original.

```markdown
## Current state and next action
Blue passed replay. Amber is on hold until the user confirms it can proceed.
```

An item marked done without evidence still needs review. For a partial change, keep the plan, reuse valid receipts and recheck affected outcomes. Verify the result and evidence at delivery, or the reason and any replacement link on cancellation or supersession. After checking the saved text, clear only this session’s selection of that path. Follow the current authorization for any new goal.

## More guides

<a id="opencode-v1-and-v2"></a>
[OpenCode V1 and V2 setup](agents.md#opencode)

<a id="codebuddy-cli-and-ide"></a>
[CodeBuddy CLI and IDE setup](agents.md#codebuddy)

<a id="pi-and-omp"></a>
[Pi / OMP setup](agents.md#pi-and-omp)

<a id="kiro"></a>
[Kiro setup](agents.md#kiro)

[Antigravity setup](agents.md#antigravity)

[Factory Droid setup](agents.md#droid)

[MiniMax Code setup](agents.md#minimax)

<a id="upgrade-and-refresh"></a>
[Upgrade and refresh](upgrade.md)

<a id="zcode-zai"></a>
[ZCode setup](agents.md#zcode)

<a id="cursor"></a>
[Cursor setup](agents.md#cursor)

<a id="organize-selected-history-into-project-knowledge"></a>
<a id="turn-selected-chats-into-project-knowledge"></a>
[Organize selected history](history.md)

<a id="after-compact"></a>
[After compact](recall.md#compact)

<a id="when-something-looks-wrong"></a>
[Troubleshooting](troubleshooting.md)
