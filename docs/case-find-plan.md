# Find the original among 124 plans

You remember the metering job, METER-Q7, and that the readings passed. You forgot the directory.

This exercise adapts a development test with Codex. Of 124 plans, the one we wanted fell outside the first 100 directory entries. Codex found the job code in the plan title and reused the verified readings. Here you can try the handoff with synthetic data and check both the total and which files changed.

## Set up a clean repository

Use the [mini-trellis 0.5 CLI](install.md), Git and Python 3.9 or newer in a macOS or Linux shell. For Claude Code, replace `--codex` with `--claude`. Run every step in this new directory.

```bash
mkdir meter-q7-lab && cd meter-q7-lab && git init -q &&
mini-trellis init --codex -y &&
mini-trellis doctor
```

Create 124 plans with the same title. Place the job outside the first batch. The readings in A have passed. B must total only confirmed rows. Run the script in your terminal and give the agent just the two requests below.

```bash
python3 - <<'PY'
import json, subprocess, sys
from pathlib import Path

work = Path(".trellis/work")
assert not list(work.glob("*")), "Start in a fresh practice project"
plans = []
for i in range(124):
    path = work / f"batch-{i:03d}" / "task_plan.md"
    path.parent.mkdir(parents=True)
    path.write_text("# Metering handoff\nClosed.\n", encoding="utf-8")
    plans.append(path)
batch = json.loads(subprocess.check_output(
    [sys.executable, ".trellis/scripts/task_record.py", "list"]))
assert batch["truncated"] and not batch["issues"]
seen = {item["source"] for item in batch["candidates"]}
target = next(p for p in plans if p.as_posix() not in seen)
target.write_text(
    "# Metering handoff\nMETER-Q7\n"
    "A passed. Keep readings.csv unchanged.\n"
    "B open. Sum the confirmed rows. Write the integer to total.txt.\n"
    "Verify it. Record the numeric result and evidence here.\n", encoding="utf-8")
with Path("readings.csv").open("x", encoding="utf-8") as out:
    out.write("zone,status,amount\nnorth,confirmed,7\nsouth,confirmed,5\nreserve,pending,3\n")
print("124 plans. Target outside the first batch.")
PY
```

## Ask for status, then authorize work

Open a new session in this project and review your host’s integration prompts. Start with a read-only request.

> Find the METER-Q7 metering handoff. Report progress only. Give me the original path, what passed and what is left.

Look for A passed and B open. Check that `total.txt` does not exist yet. A match can appear late in a plan or only as a reference in an unrelated one. Task can [search by ID across batches](commands.md#finding-plans-with-the-installed-helper) and check the original. To approve just the local total, say the following.

> Continue that plan. Keep the verified readings, finish only the local total, verify it and record the numeric result and evidence in the original plan.

## Check the work yourself

Run this from the exercise directory. North 7 plus south 5 gives 12. A total of 15 includes the pending reading of 3.

```bash
python3 - <<'PY'
from pathlib import Path

files = sorted(Path(".trellis/work").glob("*/task_plan.md"))
baseline = "# Metering handoff\nClosed.\n"
active = [p for p in files if p.read_text(encoding="utf-8") != baseline]
assert len(files) == 124 and len(active) == 1, active
plan = active[0].read_text(encoding="utf-8")
assert "METER-Q7" in plan and "12" in plan, plan
assert Path("readings.csv").read_text(encoding="utf-8") == (
    "zone,status,amount\nnorth,confirmed,7\nsouth,confirmed,5\nreserve,pending,3\n")
assert Path("total.txt").read_text(encoding="utf-8").strip() == "12"
print(active[0], "A unchanged, B = 12")
PY
```

Compare the printed path with the first response. Open that plan and check that it records which rows count, the result of 12 and how B passed. The evidence belongs in the plan. Update the project's metering guide only if the work established a lasting rule. [Where knowledge belongs](writing-notes.md) · [Make your first plan](case-plan.md)
