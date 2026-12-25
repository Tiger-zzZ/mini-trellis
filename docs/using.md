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

## Save the conclusion

```text
Update the existing callback spec with the confirmed idempotency rule.
Add the rejected approach and its reason to the research note.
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

Give the new session the development request directly. Check the actual implementation: for the README example, idempotent transient failures allow 2 attempts, all other cases 1. If the agent misses the condition, inspect the source and retrieval before changing the rule.

Then confirm a correction to 4 total attempts for idempotent transient failures, keeping the other cases at 1. Update the same topic, retain the source of the earlier decision, and repeat the development request in a fresh session. Ordinary spelling fixes and unconfirmed ideas need no new knowledge entry.

<a id="follow-a-plan"></a>
## Plan and resume work across sessions

You can create a plan and resume it by its original path in [0.5.0-rc.4](releases/v0.5.0-rc.4.md).

In a project with Plan and Task installed, give the agent your goal and the scope of this request.

```text
Create a task with mini to plan payment callback acceptance for this project. Track it across sessions. For now, just plan.
```

`mini-trellis-plan` starts with the business operation and affected module. Reuse relevant evidence already in context. Follow `.trellis/index.md` or the module's spec index to the governing rule and check its version, exceptions, implementation and tests. Fill gaps with `mini-trellis mem recall` and expand references with `mem read`. Use `--source history` for original wording or undocumented decisions. Link the rule beside the work or acceptance check it affects. For example, receipts keyed by input and row IDs call for separate checks of same-input retries and reused row IDs in a different input. [Search and recall](recall.md)

You can discuss the project over several turns before invoking Plan. Plan reads its bundled grilling workflow, carries forward confirmed decisions, and checks whether the proposed outcome and acceptance really answer your goal. It asks about consequential gaps with a recommendation, then follows dependent choices in later rounds. It does not ask you to repeat settled decisions or look up available project facts. When no material choice remains, it briefly states the outcome and evidence it checked. No separate grill-me invocation or external skill installation is needed.

For example, project rules can establish which callbacks may be retried. Which teams to include in this batch is a business decision. Plan recommends a route and explains which project fact or settled choice supports it. Before handoff, answered questions become decisions with their constraints, sources and acceptance. The original plan distinguishes agreed outcomes from the implementation route the agent may adjust: running a test is an activity; showing that the callback is not applied twice is the result. The first deliverable, normal usage entry and acceptance check stay together. The example request authorizes planning only.

With the creation request above, mini looks for the same goal under `.trellis/work/`. If it finds no match, it creates a plan such as `.trellis/work/12-07-payment-callbacks/task_plan.md` and links any project documents it used. If you already work from `docs/plans/payment.md`, ask “Continue this plan” with that path. Task uses the same file in a fresh session. To change the plan itself, ask Plan to revise that file. For ambiguous names the agent shows the goals and paths before acting.

Lead with the goal, current stage and result, holds and next permitted action. Keep the project's language and headings. Keep all requirements and checks in the original plan. A simple task can use just that file. For complex work, plan stages around verifiable results. Use `findings.md` for reasoning and `progress.md` for attempts, failures and results that matter to a future handoff. Link existing reports.

After agreeing the plan, ask Task to carry it out. At stage boundaries or before a consequential decision, revisit the affected entries and linked rules if the scope or evidence could have changed. Task identifies the current deliverable, normal usage entry and acceptance from the plan, checking only prerequisites that could change the first action. It proceeds using applicable evidence; an unknown that changes the route calls for a targeted check first. Its first formal delivery answers each agreed acceptance condition with actual artifacts or results. A stage can finish while required outcomes remain unverified; Task keeps that distinction and continues feasible authorized work in the same execution request. A one-off evaluation can finish with a supported negative verdict. If work is blocked or the agreed budget is exhausted, it reports the concrete gap and resumption condition.

For example, when the user confirms “blue this batch, amber next month,” record that decision in the original plan. If blue covers two issues, keep their original names or IDs visible. A single retry change may address both. For B1, verify that replaying a callback applies it once. For B2, check that a new callback still goes through. Keep each result and any remaining work beside the corresponding issue. If they also ask to implement blue, the plan should already show the confirmed scope when the first code or test change lands. This decision only needs one entry. Add findings when new evidence changes the reasoning. Link existing rules, test reports and business receipts at their sources. Use progress for execution history worth handing off.

In a fresh session ask “Continue `.trellis/work/12-07-payment-callbacks/task_plan.md` using the current rule. Finish blue and leave amber until next month.” `mini-trellis-task` checks the actual artifacts and receipts, reuses valid results and revalidates the affected part. Status is read-only. Discussion follows the user's current question. A handoff includes verified state, remaining work and the original path. Completion requires the deliverable and its applicable checks. Unrelated small edits proceed directly.

Before repeating a saved check, compare the code, inputs and acceptance it covered with the current work. Reuse results that still apply; validate changed behavior and new entry points, and complete required project checks. Other notes can link to the current plan instead of copying its status.

In Claude Code and Codex, a reliable session ID lets the hook locate the selected plan. RC.4 includes the original text only when a short plan fits in full. Long plans, hidden material or code examples may produce just a path and [navigation hints](commands.md#finding-plans-with-the-installed-helper). Before acting, reopen the latest original and trace requests by name or ID across sections to their constraints, work and acceptance. Read clipped output in smaller ranges. If the file is missing or unreadable, resolve its path first. The selection stays in place. Use the original path across hosts or when a session ID is unavailable.

The Claude Code installation imports the shared project instructions when a project already has its own `CLAUDE.md`. For other agents, give the original plan path when resuming work.

### Finding and closing the callback task

For the retry limit, ask directly. For a task, try “Where is the payment callback plan?” or “Which tasks are still open across this project?” Task checks `.trellis/work/*/task_plan.md` and older `.trellis/work/*.md` files. An inventory [continues across batches](commands.md#skills) without a keyword. The agent reads the originals, reports gaps and leaves files and selections alone. Supply a path for a plan elsewhere, such as `docs/plans/payment.md`. Name the goal to resume work. A fresh session with only “continue” needs a target.

If the blue export passes and the retry test fails, keep the export receipt, fix the retry behavior and repeat the affected check. Waiting for user acceptance stays open. A checked phase with no receipt remains unclear. A different implementation or a change to one condition keeps the same plan. A cancellation or full replacement ends the old goal without counting it as accepted. Save and verify the reason and any replacement link before clearing this session's matching selection. A replacement needs its own authorization.

For the blue callback batch above, Task checks the actual receipt against the original request. It saves and verifies the outcome in that plan before clearing this session’s matching selection. Another session working from the same plan can see the result and reuse the receipt. This delivery applied an existing retry rule, so the receipt and plan update finish the task. If the retry condition changes, update the rule in its owning document as well.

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
