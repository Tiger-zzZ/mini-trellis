# Commands, upgrades, tasks and specs

Use the **terminal** to set up and check mini. In your **agent chat**, describe what you want to do. For a small edit, “Rename the download button to Export shipments and run the relevant tests” is enough.

## 1. Commands and skills

Run commands at the repository root.

| Goal | Terminal |
| --- | --- |
| Check the installed version | `mini-trellis --version` |
| Connect Codex to this project | [`mini-trellis init -u Alex --codex`](install.md) |
| Preview a migration from Trellis | [`mini-trellis migrate --dry-run`](migration.md) |
| List the agents in this project | `mini-trellis platforms` |
| Check project setup | `mini-trellis doctor` |
| Look for shipping instructions | [`mini-trellis mem recall "warehouse importer"`](recall.md) |

In chat, use your own words or name a skill explicitly.

| Example request | Skill |
| --- | --- |
| Add the startup steps we verified to the README | `mini-trellis-remember` |
| Find the original discussion about this column order | `mini-trellis-session-insight` |
| Use mini to plan “Export shipments” and agree on checks | `mini-trellis-plan` |
| Find the “Export shipments” plan and finish the remaining work | `mini-trellis-task` |
| Update the existing spec with the API contract we agreed on | `mini-trellis-update-spec` |

To call the recording skill directly, type `$mini-trellis-remember` in Codex or `/mini-trellis:remember` in Claude Code followed by the decision to save. See [skill names by agent](commands.md#skills).

## 2. Upgrade mini or refresh a project

**Moving to the stable release?** Back up your configuration and project notes. Preview the upgrade at the root of a repository that already uses mini.

```bash
mini-trellis upgrade --tag latest --dry-run
```

Review the version and file changes. When ready, run `mini-trellis upgrade --tag latest`. Keep `--tag latest` when switching from an RC to stable.

**Upgraded the CLI in another repository?** In this project, run `mini-trellis refresh --dry-run`, review the changes and then run `mini-trellis refresh`.

Run `mini-trellis doctor` and open a new session. [Check the upgraded capabilities](upgrade.md#check-capabilities).

<a id="follow-a-plan"></a>
## 3. Plan, implement and resume a task

For work that spans sessions, agree on what a finished result looks like. This example builds on the [shipping tool](install.md#new-project).

### Agree on a plan

```text
Use mini to create a task called “Export shipments”. I want one command to export each
day's orders. Find the project rules and give me a sample input and expected output.
Send me the plan path and wait for confirmation.
```

Plan checks prior decisions, project docs, code and tests, then brings up choices that affect delivery. It reuses an existing plan for the same goal. A new plan usually lives at `.trellis/work/<date-goal>/task_plan.md`.

### Start the work

Open the plan. Check that the expected file matches the warehouse requirements. When ready, tell your agent to proceed.

```text
Implement the export and run it. Record the command, output path and results of each check
in this plan.
```

Task works from the plan. When scope changes, record additions, cancellations and holds there before continuing the affected work. [See a mid-task change](scenarios.md#change-scope).

<a id="task-inventory"></a>
### Check progress in a new session

```text
Where did we leave “Export shipments”? Find the original plan and show me which checks
passed and what is waiting. Just check progress.
```

Paste the path if you have it, including plans such as `docs/plans/export.md`. With only a name, Task [searches in batches](commands.md#skills) under `.trellis/work/*/task_plan.md` and older `.trellis/work/*.md` files. It reads the plans and reports any gaps. A status request leaves the plan and the session selection untouched.

Supported agents can surface the selected plan. A long plan may appear as a path or line hints. Open the original before doing the work. Check the path if the file is unavailable. [Session recovery by agent](agents.md#task-continuity).

### Finish the remaining checks

Suppose the regular batch passed and the team still needs to agree on a batch with only cancelled orders. Keep that condition next to the next action.

```markdown
## Current state and next action
Regular batch passed. See the sample and output below. Wait for the warehouse to confirm
the empty batch format before handling an all-cancelled batch.
```

Once the warehouse replies, send the decision to the next session.

```text
The warehouse confirmed that an empty batch should contain only the header.
Resume the original plan and add this check. Keep earlier results that still apply.
Verify each original requirement before closing the task.
```

Review the actual result for each requirement. Fix failed checks and identify decisions still pending. Record the reason for cancelled or superseded work. At completion, save the plan and clear only this session's selection of it.

## 4. Maintain project specs

If the header-only rule applies to future exports, put it in the shipping guide.

```text
The warehouse confirmed that all future empty batches must contain only the header.
Use mini to update our shipping guide with the scope and the sample we tested.
Show me the change.
```

Edit the existing guide in `docs/` if that is where the rule lives. If the project maintains contracts in `.trellis/spec/`, update the relevant spec and index. Distinguish what was agreed, what the code does and what a test verified. A one-time count for a single batch can stay in the plan. [Where to save knowledge](writing-notes.md).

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
