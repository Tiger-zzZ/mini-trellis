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

Update the relevant section of the existing README, docs page, or spec. Check implemented behavior against current code or tests. Put agreed future work in a clearly identified section. Keep the file's original language, and update paths or symbol names affected by a rename.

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

You can create a plan and resume it by its original path in [0.5.0-rc.1](releases/v0.5.0-rc.1.md).

In a project with Plan and Task installed, give the agent your goal and the scope of this request.

```text
Create a task with mini to plan payment callback acceptance for this project. Track it across sessions. For now, just plan.
```

`mini-trellis-plan` starts with the current context. When it needs background, it follows relevant entries in `.trellis/index.md`. If a gap remains, `mini-trellis mem recall` searches project documents. Use `mem read` when an excerpt omits a condition, or `--source history` to look up original wording or an undocumented decision. The agent checks the relevant implementation and tests and links the governing source to the work or acceptance check it affects. [Search and recall](recall.md)

You can discuss the project over several turns before invoking Plan. Plan reads its bundled grilling workflow, carries forward confirmed decisions, and checks whether the proposed outcome and acceptance really answer your goal. It asks about consequential gaps with a recommendation, then follows dependent choices in later rounds. It does not ask you to repeat settled decisions or look up available project facts. When no material choice remains, it briefly states the outcome and evidence it checked. No separate grill-me invocation or external skill installation is needed.

For example, project rules can establish which callbacks may be retried. Which teams to include in this batch is a business decision. Plan recommends a route and explains which project fact or settled choice supports it. Before handoff, answered questions become decisions with their constraints, sources and acceptance. The original plan distinguishes agreed outcomes from the implementation route the agent may adjust: running a test is an activity; showing that the callback is not applied twice is the result. The first deliverable, normal usage entry and acceptance check stay together. The example request authorizes planning only.

With the creation request above, mini looks for the same goal under `.trellis/work/`. If it finds no match, it creates a plan such as `.trellis/work/12-07-payment-callbacks/task_plan.md` and links any project documents it used. If you already work from `docs/plans/payment.md`, ask “Continue this plan” with that path. Task uses the same file in a fresh session. To change the plan itself, ask Plan to revise that file. For ambiguous names the agent shows the goals and paths before acting.

Keep the current decision and next action near the top of the plan. Detailed results can live in their original report. For complex work, use `findings.md` for new reasoning and `progress.md` for execution history that adds something to the report.

After agreeing the plan, ask Task to carry it out. Task identifies the current deliverable, normal usage entry and acceptance from the plan, checking only prerequisites that could change the first action. It proceeds using applicable evidence; an unknown that changes the route calls for a targeted check first. Its first formal delivery answers each agreed acceptance condition with actual artifacts or results. A stage can finish while required outcomes remain unverified; Task keeps that distinction and continues feasible authorized work in the same execution request. A one-off evaluation can finish with a supported negative verdict. If work is blocked or the agreed budget is exhausted, it reports the concrete gap and resumption condition.

For example, when the user confirms “blue this batch, amber next month,” record that decision in the original plan. If they also ask to implement blue, the plan should already show the confirmed scope when the first code or test change lands. This decision only needs one entry. Add findings when new evidence changes the reasoning. Link existing rules, test reports and business receipts at their sources. Use progress for execution history worth handing off.

In a fresh session ask “Continue `.trellis/work/12-07-payment-callbacks/task_plan.md` using the current rule. Finish blue and leave amber until next month.” `mini-trellis-task` checks the actual artifacts and receipts, reuses valid results and revalidates the affected part. Status is read-only. Discussion follows the user's current question. A handoff includes verified state, remaining work and the original path. Completion requires the deliverable and its applicable checks. Unrelated small edits proceed directly.

Before repeating a saved check, compare the code, inputs and acceptance it covered with the current work. Reuse results that still apply; validate changed behavior and new entry points, and complete required project checks. Other notes can link to the current plan instead of copying its status.

In Claude Code and Codex, the session can remember an explicitly selected plan path when the host provides a reliable session ID. The SessionStart hook restores that location and can include complete current sections from the original file. When the preview is too large or the current sections cannot be identified reliably, it marks the omission and keeps a way to read the original. Large files remain selectable after the path and regular-file checks, with their contents left for the host to read. Use the original path if identity or hook context is unavailable. Select the same file again when moving to another host. A fresh session needs a target for a bare “continue”.

The Claude Code installation imports the shared project instructions when a project already has its own `CLAUDE.md`. For other agents, give the original plan path when resuming work.

### Finding and closing the callback task

If you just need the retry limit, ask the agent directly. It can answer from the existing rule. In the development version after RC.1, ask “Where is the payment callback plan?” or “Which callback checks are still open?” Task lists candidates from `.trellis/work/*/task_plan.md` and older `.trellis/work/*.md` files. It opens relevant originals to distinguish completed, waiting and unclear items. The answer identifies unreadable files or incomplete coverage. Supply the path for a plan elsewhere, such as `docs/plans/payment.md`. A lookup is read-only. To continue, name the goal and ask for execution. A fresh session with only “continue” still needs you to select the task.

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
