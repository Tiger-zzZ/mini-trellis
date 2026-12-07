# 日常使用

需要历史决定时查阅资料，得到可复用结论后记录下来。下面以一次回调修复为例，说明如何从检索走到后续复用。

## 先留下第一条有用知识

| 起点 | 第一条有用知识 |
| --- | --- |
| 空项目 | 从讨论确认一条真实约定再保存；工具指南不算项目规则。 |
| 已有代码和文档 | 更新原本说明该行为的 README、指南或主题；已实现的说法要核对代码。 |
| 已有会话 | 选定要[整理的会话或文本导出](history_CN.md)，保留纠正和来源链接。 |
| Trellis 或其他工具 | 适用时按[迁移说明](migration_CN.md)接入，继续维护原有知识文件。 |

保存后沿链接核对更新后的主题。记录成功只表示笔记已保存，开发和测试结果仍以实际工作为准。已有文档沿用原语言，新笔记跟随讨论或指定语言。

## 查找已有约定

```bash
mini-trellis mem recall "回调 幂等"
```

阅读来源及适用条件。摘录缺少上下文时，展开返回的引用：

```bash
mini-trellis mem read "<ref-from-recall>"
```

没有命中时，继续核对当前代码和相关文档。[检索指南](recall_CN.md)介绍了来源范围和告警含义。

## 修改并验证

沿用项目的开发工具完成修复，留下测试结果和后续改动需要遵守的新结论。例如：重复回调返回第一次的结果，并已增加覆盖重复投递的回归测试。

## 保存结论

```text
把确认的幂等规则更新到已有回调规范。
在研究笔记里补充放弃的方案及原因。
使用 mini-trellis-remember，保存结论和对应的证据链接。
```

核对主题正文。测试过程留在原计划或报告；需要按时间追溯的重要变化或交接可以另记日志。新安装默认由你决定何时进行 Git 提交。

## 维护项目现状

更新已有 README、docs 页面或 spec 中相关的章节。已实现行为以当前代码或测试为依据，已确认的后续工作单独标明。沿用文件原有语言，改名时同步修改受影响的路径和符号引用。

排版和改名可以按普通文档修改处理；新增可复用结论时，更新所属主题。详见[编写与更新知识](writing-notes_CN.md)。

## 在新会话中继续使用

```text
在 policy.py 实现 attempt_limit(failure_kind, upstream_idempotent)，
返回回调允许的总尝试次数，并增加基本测试。
```

在新会话直接提出开发需求。检查实际实现：对应 README 示例，幂等 transient 失败最多 2 次，其他情况 1 次。若 Agent 漏掉条件，先核对来源和读取过程，再判断需要修正什么。

之后确认仅将幂等 transient 失败改为总共 4 次，其他情况保持 1 次。更新同一主题，保留原决定的来源，再到新会话提出开发需求。普通拼写修正和未确认想法无需新增知识记录。

<a id="follow-a-plan"></a>
## 从规划到跨会话接续

在装有 Plan 和 Task 的项目里，直接向 Agent 说明目标和本次授权范围。

```text
使用 mini 创建任务，结合项目现状规划支付回调验收，帮我持续跟进。先做计划，暂缓实施。
```

`mini-trellis-plan` 先用当前上下文。缺少背景时，从 `.trellis/index.md` 找适用原文，仍有缺口再用 `mini-trellis mem recall` 查项目文档。摘录缺少适用条件时用 `mem read` 展开。要找原话或尚未写入文档的决定时才用 `--source history` 查会话历史。Agent 核对相关实现和测试，把来源链接到受它约束的工作段或验收条件。[检索与召回](recall_CN.md)

例如，哪些回调允许重试，可以查现行规则。本批验收哪些队伍，需要业务决定。Plan 用随包的 grilling 方法说明取舍并询问待决范围，给出每段的产物、依赖、验证方式和可开始的下一步。以上请求只授权规划。

即使已有 `docs/plans/payment.md`，mini 也会把它作为来源，在 `.trellis/work/12-07-payment-callbacks/task_plan.md` 建任务。同目标的 mini 任务在原处修订，兼容旧的 `.trellis/work/<slug>.md`。不同目标分别建档，重名时先列目标和路径供选择。复杂任务另用 `findings.md` 留依据、`progress.md` 留执行历史。 新目录使用创建当天的月日，同一任务跨日期继续时沿用原路径。

只点 Plan 就会澄清影响交付或授权的选择。持续推进时，Task 根据阶段证据实际开始下一项可做的验证。一次性评估可以用否定结论交付，已约定的预算用完时说明剩余缺口。

例如，用户确认“本批只做 blue，amber 推迟到下月”后，把原计划的待决范围改成这个决定。如果用户同时要求实施，第一笔代码或测试修改落盘时，原计划应已写明确认范围。这项决定只记一处。发现了影响判断的新依据时才补 findings；已有规则、测试报告和业务回执直接引用，另有值得接手的执行过程才记入 progress。

新会话可以说“继续 `.trellis/work/12-07-payment-callbacks/task_plan.md`，按现行规则完成 blue，amber 留到下月”。`mini-trellis-task` 先核对现场和回执，复用有效成果，验证受变化影响的部分。“看看进度”只读，“继续讨论”只讨论。交接给出现状、余项和原文路径；完成要有实际产物和验收结果。普通小改直接处理。

重复执行已有检查前，先比较它覆盖的代码、输入和验收范围。仍适用的结果直接复用；行为有变化、新入口尚未覆盖时补验，并完成项目要求的检查。其他材料需要说明当前任务状态时，链接原计划即可。

Claude Code 和 Codex 能在取得可靠会话身份时记住用户选定的计划路径。SessionStart hook 恢复原位置，并可附上原文件中完整的当前段落。预览过大或无法可靠辨认当前段时，会说明省略，并保留原文读取入口。大文件通过路径和普通文件检查后仍可选定，正文由宿主工具按需读取。宿主未提供身份或 hook 上下文时，给出原路径即可接续。跨宿主重新选定同一份原计划。新会话只说“继续”且没有目标时，需要先确定计划。

本地实测中，Codex CLI 0.159.2 app-server 搭配 `gpt-6.2-astra`，在项目 hook 受信任时，于真实 compact 后的首轮同时送达更新过的原计划摘要和项目知识目录。已选会话也可由 Task 查询原路径。此前 Claude Code 2.1.306 搭配 `gemini-4-neon`，在真实 compact 后送达了更新过的摘要，普通 `--resume` 恢复后可由 Task 回读原文取得最新改动。同版本 Claude Code 搭配 `claude-fable-5-2` 的已有计划实测中，首次确认完成了范围保存与答复。项目已有自己的 `CLAUDE.md` 时，Claude 安装会通过导入载入共同指令。其他宿主验证到安装与刷新，试用接续时请给出原计划路径。

## 更多指南

<a id="opencode-v1-与-v2"></a>
[OpenCode V1 与 V2 配置](agents_CN.md#opencode)

<a id="codebuddy-cli-与-ide"></a>
[CodeBuddy CLI 与 IDE 配置](agents_CN.md#codebuddy)

<a id="pi-and-omp"></a>
[Pi / OMP 配置](agents_CN.md#pi-and-omp)

<a id="kiro"></a>
[Kiro 配置](agents_CN.md#kiro)

[Antigravity 配置](agents_CN.md#antigravity)

[Factory Droid 配置](agents_CN.md#droid)

<a id="升级与刷新"></a>
[升级与刷新](upgrade_CN.md)

<a id="zcode-zai"></a>
[ZCode 配置](agents_CN.md#zcode)

<a id="在-cursor-里"></a>
[Cursor 配置](agents_CN.md#cursor)

<a id="把选定历史整理成项目知识"></a>
<a id="把选定聊天整理成项目知识"></a>
[整理选定历史](history_CN.md)

<a id="compact-之后怎么定位"></a>
[compact 后找回上下文](recall_CN.md#compact)

<a id="排障"></a>
[故障排查](troubleshooting_CN.md)
