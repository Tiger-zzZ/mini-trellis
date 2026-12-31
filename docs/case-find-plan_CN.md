# 从 124 份计划找回原来那一份

你记得业务代号 METER-Q7，记得分区明细已经验过。至于计划在哪个目录，忘了。

这道练习改编自一次开发期 Codex 测试。当时目录里有 124 份计划，首批 100 个目录项里没有目标。Agent 从计划标题找到代号，复用了已验收的明细。下面用同名文件和模拟读数重现查找与交接，你可以自己检查总数和修改范围。

## 准备一个独立仓库

用 [mini-trellis 0.5 CLI](install_CN.md)、Git、Python 3.9 或更新版本，在 macOS 或 Linux 终端新建练习项目。示例用 Codex，使用 Claude Code 时把 `--codex` 换成 `--claude`。接下来的步骤都在这个新目录运行。

```bash
mkdir meter-q7-lab && cd meter-q7-lab && git init -q &&
mini-trellis init --codex -y &&
mini-trellis doctor
```

下面的脚本创建 124 份标题相同的计划，把任务放到第一批之外。明细 A 已验过。合计 B 只算已确认的两行。脚本在终端运行，给 Agent 的只有后面两句话。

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

## 查进度和继续执行，分两次说

在练习仓库打开新会话，按宿主提示核对项目集成。先发第一句。

> 找出之前的 METER-Q7 计量交接计划。只查进度，告诉我原路径、已经验过什么、还缺什么。

应当看到 A 已通过、B 待做。此时还没有 `total.txt`。编号有时只出现在计划末尾，也可能被其他计划引用。Task 可以[按编号分批查找](commands_CN.md#用已安装的脚本查找计划)并核对原件。只同意做本地合计时，可以这样说。

> 继续这份计划，保留已验的明细，只完成本地合计和验收，把数字和核验结果写回原计划。

## 自己核对交付

在练习目录运行下面的检查。北区 7 加南区 5 等于 12。若算成 15，说明把待确认的 3 也算进去了。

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

对照第一次查询给出的路径，打开检查输出的那份原计划。确认同一路径里写明只统计已确认项、结果为 12、B 如何通过。证据留在计划里即可。只有这次新确认了跨任务适用的计量规则，才更新项目原有的规则说明。[知识写到哪里](writing-notes_CN.md) · [从零创建一份计划](case-plan_CN.md)
