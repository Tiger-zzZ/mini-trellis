# Real-world scenarios

A shop needs a list of orders to ship. On day one, a single file will do. The next day, the owner wants a command they can run every morning. At the end of the month, finance asks for a one-time count.

Try the examples with the sample orders below. [Connect your agent](install.md) and use the same project throughout. Finished the quickstart? Skip to [the next batch](#recall).

[Join a project](#existing-project) · [Start from scratch](#new-project) · [Add a feature](#new-feature) · [Change scope](#change-scope) · [Resume work](#task) · [Investigate a bug](#bug-fix)

<a id="existing-project"></a>
## Join an existing project

If your team already exports orders, start here. Replace “order exports” with the feature you maintain.

```text
I'm taking over order exports. Read the project docs and follow the code.
From the click on Export, where are orders filtered, what determines column order
and where are the test samples? Show me how to run it locally and give me the key paths.
List any differences between the docs and code. Keep this read-only.
```

Open the files and run an existing sample. If the command in the README is out of date, paste the working command into the chat.

```text
I just ran the command above successfully. Use mini to correct the README.
Add the export entry point and sample paths to the developer guide.
Leave open questions for me to check with the team.
```

In a new session ask “Where can I find a sample to test a change to order exports?” Try opening the suggested file. Repeat for the next module when you start working on it.

<a id="new-project"></a>
<a id="remember"></a>
## Start from scratch with a warehouse rule

Use an empty repository with mini configured. The warehouse importer reads the first column as the SKU, even if the header says otherwise.

```text
I'm building a shipping tool. Our warehouse importer reads CSV columns by position.
Only orders with status ready should ship. The columns must be sku,quantity,order_id.
Use mini to save this decision and its reason in docs/shipping.md.
Mark it as pending implementation and show me the note.
```

Open `docs/shipping.md`. Check the status filter, the order of the three columns and why their positions matter.

<a id="recall"></a>
## Try the next batch in a fresh session

Open a **new chat in the same repository**. Send the raw orders. Leave the filter and column order in the guide.

```text
Here are today's orders. Save them as orders.csv and generate shipping.csv.
Tell me which project document you used.

order_id,status,sku,quantity
B31,ready,SKU-6,3
B32,cancelled,SKU-8,4
B33,ready,SKU-2,2
```

Open `shipping.csv`. Look for this header and these two rows. Either row order is fine.

```csv
sku,quantity,order_id
SKU-6,3,B31
SKU-2,2,B33
```

B32 was cancelled and should stay out of the shipment. Check that the agent cites the file you wrote. If it copied the input unchanged, ask it to find the shipping guide and check whether the original instructions cover both requirements. [Find project documents](recall.md).

<a id="new-feature"></a>
<a id="plan"></a>
## Add a feature for daily use

Keep the input and the file you just checked as a pair of test fixtures.

```text
Use mini to create a task called “Export shipments”. I want to process each day's orders
with one command. Find the project rules, use these two files to design a check and
consider a day with nothing to ship. Show me the plan and the open questions first.
Wait for confirmation before implementing.
```

Open the proposed `task_plan.md`. You can compare a regular batch with the sample. Ask the warehouse whether it needs a file on days with nothing to ship.

```text
Implement the regular batch first. Write to a separate file and compare it with
the shipping.csv we checked. Record the command and the comparison in the plan.
Wait for the warehouse to confirm how to handle an empty batch.
```

Run the command yourself. The plan should show the regular batch result and the decision still needed for an empty batch.

<a id="change-scope"></a>
## Change scope for a one-time count

```text
Finance also needs a count of the orders and units we are actually shipping today.
Add this to the existing plan and give me the numbers for this batch.
Keep the export command and the warehouse file unchanged.
```

Expect **2 orders and 5 units**. Check that the count appears in the existing plan. The CSV should still have three columns and tomorrow's shipping rules should stay the same.

<a id="task"></a>
## Resume in a new session

In the same project, open a fresh session with just the task name.

```text
Find the original “Export shipments” plan. What passed and what are we waiting for?
Just check progress.
```

Check the plan path. The regular batch and the count have results. The empty batch is still waiting for a reply. Now the warehouse has answered.

```text
The warehouse has confirmed it needs a header-only file whenever there is nothing to ship.
Continue the original plan. Test a batch of cancelled orders and check whether the previous
results still apply. Update the shipping guide with the rule and the plan with the results.
```

Open the output. It should contain only `sku,quantity,order_id`. Check that each requirement has a result in the original plan. If the change affected regular batches, check the earlier sample again.

<a id="insight"></a>
## Recover the reason for sending an empty file

Sometimes the guide has the rule and a colleague wants to know why. If you have the original exchange, paste the relevant lines into the chat. Try this example.

```text
Use mini-trellis-session-insight to compare this discussion with the shipping guide.
Why does the warehouse need an empty file? Add the confirmed reason to the guide
and show me the change.

Shop: Can we skip the upload on days with nothing to ship?
Warehouse: Please send it. Every night we check for missing uploads.
Warehouse: A file with only the header tells us there was nothing to ship.
```

A colleague can now tell the difference between a missed upload and an empty shipping day. The one-time count for finance still belongs in the task.

<a id="bug-fix"></a>
## Investigate a bug with one order

Suppose someone reports a cancelled order in the shipping file. Give the agent the report and a sample it can test.

```text
A teammate saw a cancelled order in the export. Run the actual command with B32
from orders.csv and compare the output with our rules. If you can reproduce the bug,
fix it, rerun the check and verify the regular orders. If the sample passes,
tell me what else to ask my teammate for.
```

Check whether B32 appears and whether B31 and B33 retain their quantities. If the sample passes, compare the original input, command and version with your teammate's.

## More practice

- [Find a plan](case-find-plan.md) by a business identifier among 124 candidates.
- [Hand off an order engine change](case-order-handoff.md) using a past incident to design a check.
- [Follow a terminal walkthrough](case-memory.md) in a documentation project, then [make a plan](case-plan.md) and [resume the task](case-handoff.md).
