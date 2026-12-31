# Hand the work to a fresh session

Close the session that made the plan. Open a new one in the same repository. You can also switch from Codex to Claude Code. The piece you hand over is a project file that both agents can open.

[![A new session opens the original plan and checks the English and Chinese guides](assets/guide-handoff-en.png)](assets/guide-handoff-en.gif)

[Play the handoff replay](assets/guide-handoff-en.gif) · [Create the plan first](case-plan.md)

## Give the new session the original path

Use the path your planning session returned. The dated path below belongs to the recording. You can also name the `mini-trellis-task` skill in Claude Code or use `$mini-trellis-task` in Codex.

> Continue .trellis/work/12-09-release-guides/task_plan.md. Deliver the first worked example in English and Chinese. Check it from the project root, update the original plan with the result and show me both files.

The original plan gives the new session the latest goal and acceptance checks. Before handing off to a teammate, verify that the plan, referenced evidence and working files are available in their checkout. A plan ignored by Git can work locally and still be missing on another machine. Flag any gap and agree on a sharing method before publishing files. Local chats stay on the machine that recorded them. [Project sharing](configuration.md)

## Check what came back

Run this from the practice repository after the agent delivers the pair. It checks the parts of the tutorial the plan asked for. Then run the recall command from either guide and open its source.

```bash
python3 - <<'PY'
from pathlib import Path
for name in ("case-memory.md", "case-memory_CN.md"):
    guide = Path("docs") / name
    text = guide.read_text(encoding="utf-8")
    assert "mini-trellis mem recall" in text, guide
    assert "maintenance-workflow.md" in text, guide
    print("OK", guide)
PY
```

```text
OK docs/case-memory.md
OK docs/case-memory_CN.md
```

Open the original plan again. The first pair has two files and a check behind it. The remaining plan and handoff tutorials stay visible as separate work. In mini’s full site build, each generated page also carries the corresponding draft in its `source_path`. [How the site sync works](maintenance-workflow.md#documentation-source)

## Try a different handoff

Ask for “the status of this plan” to inspect it. Ask to “finish the next tutorial in this plan” to resume work. Give the path if you have it. Otherwise ask “Find the three bilingual release tutorials and tell me which one passed.” Confirm the right original if several goals match. [Practice finding a plan](case-find-plan.md) · [Task and session continuity](using.md#follow-a-plan) · [Back to all examples](scenarios.md)
