# 换个会话，把下一份成果交回来

关掉制定计划时那段会话，在同一仓库里另开一段。也可以从 Codex 切到 Claude Code。真正交给下一位的，是两个 Agent 都能打开的项目文件。

[![新会话接回原计划，并检查英文和中文指南](assets/guide-handoff-zh.png)](assets/guide-handoff-zh.gif)

[播放交接动图](assets/guide-handoff-zh.gif) · [先建立一份计划](case-plan_CN.md)

## 把原路径给新会话

用你实际拿到的路径替换下例中的日期目录。在 Claude Code 里可以点名 `mini-trellis-task` 技能，Codex 里用 `$mini-trellis-task`。

> 使用 mini-trellis-task 继续 .trellis/work/12-09-release-guides/task_plan.md。完成第一篇检索案例的中英文稿，从仓库根目录验证，把结果写回原计划，给我看这两个文件。

新会话从这条路径读到当前目标和验收，包括中途补上的要求。它可以使用工作区里已有的发布约定与文件。换一台机器或交给同事时，把计划、它引用的资料和正在改的文件一起共享；团队可按自己的约定用 Git 或传文件。原始聊天保存在录制它的机器上。[项目共享方式](configuration_CN.md)

## 看看它实际交回了什么

Agent 写好后，在练习仓库根目录运行下面的命令，检查这次约定的两项内容。然后任选一篇，把里面的检索命令跑一次，打开命中的原文。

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

再打开原计划。第一篇已经有两份成稿和核对结果，后两篇仍是各自独立的待办。在 mini 的完整官网构建里，还能从两个页面的 `source_path` 分别追到各自的原稿。[看官网同步方式](maintenance-workflow.md#documentation-source)

## 试试两种交接请求

说「看看这份计划做到哪了」，可以只读进展。说「把这份计划中的下一篇教程做完」，就会接着推进。原路径最直接。忘了路径时可以说「找到上次给发布补三篇双语教程的计划，先告诉我哪一篇验过了」。有多个相似目标时先确认原件。[动手找一份旧计划](case-find-plan_CN.md) · [任务与会话接续](using_CN.md#follow-a-plan) · [返回全部案例](scenarios_CN.md)
