# Prompts by task

**First time here?** [Try recall in an empty repo](first-run.md). Change one line of a publishing policy and ask the same question again. All you need is Git and the CLI.

Already [set up your agent](agents.md)? Pick the situation closest to yours. These prompts use mini’s [bilingual publishing guide](maintenance-workflow.md#documentation-source). Substitute the files and rules from your project.

| What do you need to do? | Start here |
| --- | --- |
| Find out which copy of a web page to edit | [Trace it to the source · Recall](#recall) |
| Stop repeating the same review comment | [Save or correct a rule · Remember](#remember) |
| Recover a decision buried in an old discussion | [Read a selected conversation · Session Insight](#insight) |
| Agree on the first deliverable of three | [Define what to check · Plan](#plan) |
| Check progress, switch agents or finish the work | [Continue the original plan · Task](#task) |

Recall is the retrieval capability. The five skills are `remember`, `update-spec`, `session-insight`, `plan` and `task`.

<a id="recall"></a>
## Find the file to edit in an unfamiliar project

```text
I need to update an English guide on our website. Look up source_path and the publishing
script. Trace a generated page back to its original. Which file should I edit, why,
and which translation should I check? Cite the paths and sections. Read only.
```

In mini’s website repo, pick a generated page and read its `source_path`. Open that file in the main repo. Check that both the path and the text match. If you only have the main repo, start with the maintenance guide and script. Check the generated page after the next sync.

To look it up yourself, run this from the main repo root. Open a matching reference with `mem read`. [Read a recall result](recall.md)

```bash
mini-trellis mem recall "source_path" --limit 3
```

<a id="remember"></a>
## Turn a review comment into a rule the next editor can find

Someone edits the website directly. The change disappears overnight. Once the team knows what happened, put the explanation where the next editor will look.

```text
Use mini-trellis-remember to update the publishing section of docs/maintenance-workflow.md.
Edit originals in docs/ in the main repo. The next sync overwrites edits on generated pages.
Explain how to follow source_path back to the original. Reuse any existing explanation.
```

Later the team changes the release schedule. Correct the same passage.

```text
Update that guide. Each English tutorial now ships with its _CN.md translation.
If the guide allows translations to follow later, mark that policy as retired.
Keep the source location and sync instructions intact.
```

In a fresh session, ask “Can we ship just the English guide today? Cite the rule.” The answer should point to the current policy and identify the missing Chinese file. [Watch the save and lookup in a terminal](case-memory.md)

For a lasting interface contract, use `update-spec` to maintain the spec and its index. For example, once the team agrees on the CLI output contract, try this.

```text
Use mini-trellis-update-spec to update the CLI output spec and its index.
In JSON mode, only the result goes to stdout. Send diagnostics to stderr.
Link the existing tests and flag any gaps in coverage.
```

<a id="insight"></a>
## Recover the reason behind a decision

Remember debating link rewriting but forget which option won? On the machine that holds the conversation, choose a session from [local history](history.md) or provide a text export. Substitute your export path below.

```text
Use mini-trellis-session-insight to review the link discussion in exports/publishing.md.
Check the publishing script and tests. Update the guide with the final decision,
its exceptions, the reason and the source. Identify any later corrections.
Leave unresolved choices for me to confirm.
```

Try [this real link](case-guide-links.md). The link in the paragraph opens the page. Copy the example in the code block and it still says `install.md`. The guide should explain why the same line of Markdown needs two treatments. If future tasks will revisit the trade-off, keep the evidence together in a [research topic](writing-notes.md).

<a id="plan"></a>
## Agree on an outcome you can check

Use Plan when the goal needs work or the change spans several deliveries. If you already have a plan, [go straight to Task](#task).

```text
Use mini to plan three release tutorials on saving a decision, planning and handing off.
Check the bilingual publishing policy. The first tutorial should let a newcomer save
a decision and find the original again. Name the files, checks and sources in the plan.
Return the plan path first. Hold off on drafting.
```

Open the returned `task_plan.md`. Look for two editions of the first guide, a command that works in both and the file it should find. The other two guides should still be in scope. You can now check a deliverable against the policy you found earlier.

### Change scope partway through

```text
Revise the original plan. Ship only the first bilingual tutorial this time.
Move the other two to the next release. Add a check that both editions’ commands run
from the repo root. Edit only this plan and keep the checks that already passed.
```

Open the same file again. Only the first guide is due now, the other two have a destination and the new check is in place. [Follow the planning exercise](case-plan.md)

<a id="task"></a>
## Pick up the same plan in a fresh session

### Check progress first

```text
Find the bilingual release tutorial plan. How far did we get on the first guide?
Which checks are still open? Report only. Give me the original path and evidence.
If several plans match, list them so I can choose.
```

Check the path and the latest change of scope. This lookup is read-only. If you forget a directory name, ask by goal. [Try it with 124 plans that share a title](case-find-plan.md)

### Continue once you know which plan to use

Paste the actual path into the new session. When switching from Codex to Claude Code or Antigravity, make sure the receiving agent can open the plan, its references and the work in progress. [Continuity by host](agents.md#task-continuity) · [After compaction](recall.md#compact)

```text
Use mini-trellis-task to continue the plan at the path I pasted. Check the latest scope
and acceptance criteria. Finish both editions of the first tutorial. Run both examples
from the repo root and check which source each finds. Compare with the original goal.
Record results, evidence and gaps in the original plan. Close it if all checks pass.
```

**Check it yourself.** Copy the command from each tutorial. Both should find `docs/maintenance-workflow.md`. The plan should identify the files tested and the results, with the other two guides still scheduled for the next release. [See the full handoff and verification script](case-handoff.md)

Progress, tests and next steps stay in the original plan or report. Update the relevant guide only when a new, confirmed finding will help another task. Finishing a task takes no extra `remember` request. For a handoff worth finding by date, you can add “Record this handoff in today’s journal and link to the plan and verification results.”

## Pick a hands-on exercise

- **Follow the terminal replays.** [Save a decision](case-memory.md) → [define the checks](case-plan.md) → [deliver in another session](case-handoff.md). The three exercises share one practice repo. The replays show actual operations.
- **Reproduce a lookup.** [Metering task METER-Q7](case-find-plan.md) includes sample data and a check script. Use the project code to find the task, preserve the verified readings and fill in the total.
- **Explore a scenario.** [The order handoff](case-order-handoff.md) uses a fictional incident to show how a past review can supply a check for a new task.
