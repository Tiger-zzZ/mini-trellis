# Turn a project rule into a release plan

You have a rule about where guides live. The release needs three tutorials. A good plan connects the two tightly enough that a different person can tell when the first tutorial is ready.

[![A retrieved source becomes two acceptance checks in the original plan](assets/guide-plan-en.png)](assets/guide-plan-en.gif)

[Play the planning replay](assets/guide-plan-en.gif) · [Set up the practice repository](case-memory.md)

## Ask for a deliverable

Open the repository from the first example in your agent. Give it the goal and the decision you still own. The following request authorizes planning.

> Use mini-trellis-plan to plan three release tutorials about saving knowledge, making a plan and resuming it. Use our publishing rule. Help me choose the first deliverable and how we’ll know it works. Write the plan and stop there.

Plan uses the discussion and checks the sources it needs. When a choice changes what ships, answer it. In this example the choice is whether the first review covers outlines for all three tutorials or one complete pair. Choose **one working example in both languages**. The other tutorials stay in scope.

## Read the part the next agent will use

Mini tasks live in `.trellis/work/<MM-DD-goal>/task_plan.md`. Keep the path returned for your run. This excerpt comes from the plan used for the replay.

```text
Goal        Show how a publishing decision becomes two finished guides.
First pair  docs/case-memory.md and docs/case-memory_CN.md
Acceptance  Write the guide in docs/ and ship both editions together.
Source      docs/maintenance-workflow.md#documentation-source
```

The full release also checks that each generated page points to its draft. In the small practice repository, agree on a check you can run there: each draft contains a runnable recall command and names the source that a reader should find. Link the publishing section in the plan. If you already have a proposal under `docs/plans/`, give its path to Plan as background.

## Capture a scope change

> Make the terminal example runnable from the project root. Add that to the first pair’s acceptance. Keep the remaining two tutorials in scope.

Open the **same** plan. You should find the new condition beside the first deliverable, the original source link and the two tutorials still to do. Copy the plan path for the handoff. [Continue in a fresh session](case-handoff.md) · [Plan and Task in daily use](using.md#follow-a-plan)
