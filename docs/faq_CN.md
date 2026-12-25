# 常见问题

## 刚装好怎么用？怎么让助手熟悉我的项目？

如果只装了命令行工具，先[接入助手](install_CN.md#setup)。用过 Trellis 的项目走[迁移](migration_CN.md)。接入后，在项目根目录运行 `mini-trellis doctor` 检查配置。

打开助手的新会话，让它先读 README、找启动命令，选一个常用功能带你走一遍。你跑通后，再让它把核实的内容补回原有说明。下一次会话问这个功能怎么跑，核对它给的文件和命令。

[复制接手项目的第一段对话](install_CN.md#existing-project) · [空仓库从头做一次](install_CN.md#new-project) · [继续旧任务](migration_CN.md#resume-legacy)

## 新会话应该给它哪一个路径？

把原计划路径交给 Task，例如 `.trellis/work/12-09-release-guides/task_plan.md` 或项目已有的 `docs/plans/payment.md`。告诉它这次要查进度还是继续执行。换机器时带上计划、它引用的材料和正在改的文件。[跨会话接手教程](case-handoff_CN.md) · [各宿主怎样恢复计划](agents_CN.md#task-continuity)

## 忘了原计划路径怎么办？

可以问“之前的支付回调计划在哪？只查进度”，也可以问“项目还有哪些任务没结束？”Task 会分批查找当前项目的 `.trellis/work/`，说明不可读或未查完的部分，保留原绑定。同名计划按目标区分，其他位置的计划可直接给路径。已选原件缺失或不可读时先核对路径。[试一次按目标查找](case-find-plan_CN.md) · [盘点与收尾](using_CN.md#task-inventory) · [接续迁移前的任务](migration_CN.md#resume-legacy)

## 计划里需要写到每个操作步骤吗？

需要定目标、范围和验收时用 Plan。写清要交的成果和怎么验，比如同一篇中英文指南里都能跑通检索命令。已有合适计划就直接用 Task。日常小改可以直接处理。[把一条规则写进验收](case-plan_CN.md)

## 如何与 AGENTS.md 或 CLAUDE.md 配合？

这些文件继续作为项目入口。mini-trellis 增加受管说明块、主题文档、记录技能，以及项目文档和已支持本地对话的检索。保留项目已有的有效指引，将详细知识维护在对应主题文档里。见[工作原理](how-it-works_CN.md)。

## 哪些操作自动发生，哪些需要主动提出？

安装并完成所需信任设置后，支持启动集成的平台会提供简短知识入口。当你确认或纠正一条长期规则时，项目指引会让 Agent 更新负责这件事的原文。要查进度还是继续执行，则在请求中告诉 Task。[试一次保存与召回](install_CN.md)

## 每次会话都要记录吗？

Task 交付时对照原目标，把进度、测试结果和剩余项写回原计划或报告。只验证了已有规则，到这里就完成了，无需你再调用 `remember`。新确认的长期规则更新原文，能跨任务复用的调研归入稳定主题。明确要求留档，或某次事件、交接值得按日期追溯时，才写 journal。[知识放在哪里](writing-notes_CN.md)

## 技能应该怎么选？

查依据或只读体检用 `session-insight`。获准更新时，项目介绍和可复用结论用 `remember`，长期契约用 `update-spec`。现行规则只维护一处。用 `plan` 约定目标和验收，用 `task` 找原计划、查进度或接续获准的工作。详见[命令与技能](commands_CN.md#skills)。

## 需要把已有文档搬进 .trellis 吗？

继续在原位置维护即可。根目录 `README*.md` 以及 `docs/` 和 `doc/` 中的 Markdown/MDX 会和 `.trellis` 知识一起被发现。普通文档遵循 `.gitignore`，`.trellis` 知识有对应的[发现规则](recall_CN.md#sources)。

## 一个项目能使用多个编程 Agent 吗？

可以组合初始化参数，也可以后续添加集成。各 Agent 共享项目 Markdown，原始对话读取和启动机制则因平台而异，见[平台能力表](agents_CN.md#capabilities)。

## 支持某个 Agent，就意味着能读取它的历史聊天吗？

原生历史检索支持 Claude Code、Codex、OpenCode V1、Pi、Factory Droid 和 Antigravity。所有已接入的 Agent 都可以用项目 Markdown；其他历史可以导出为文本，再交给 [session-insight](history_CN.md) 整理。

## doctor 通过了，为什么 Agent 仍没用到保存的规则？

`doctor` 检查配置、安装文件和最近观察到的 Hook 结果。缺件时先[预览刷新并复查](upgrade_CN.md#check-capabilities)。Hook 执行成功也不能说明 Agent 采用了哪份文档。接着新开会话，用笔记中有辨识度的词要求执行 `mem recall`，核对返回内容，再让 Agent 据此处理任务。这样可以分别定位安装、检索覆盖和来源使用的问题。详见[故障排查](troubleshooting_CN.md)。

## recall 没有结果时怎么处理？

检查项目路径、查询词、来源范围和告警。来源被跳过或搜索不完整，需要与完整搜索后的零命中分开判断。查原始历史时，用 `mem list --platform <name> --json` 核对会话所属项目和完整 ID。

## 旧规则被替换后怎么处理？

局部变化直接更新当前主题。整篇笔记被替代时，将旧笔记标记为 `superseded`，并通过 `superseded_by` 链接新文档。历史判断依据保留在调研或日志中。见[决定变化后](writing-notes_CN.md#changed-decisions)。

## compact 后可以找回什么？

已保存的 Markdown 可通过 recall 查找。Claude Code、Codex、Antigravity 和 Factory Droid 在宿主提供所需会话信息时，可以定位当前会话的压缩线索。OpenCode V1 和 Pi 可以手动选择历史会话。要继续某项工作，给 Task 原计划路径即可。[找压缩前的历史](recall_CN.md#compact) · [恢复已选计划](agents_CN.md#task-continuity)

## 数据保存在哪里，会发给谁？

CLI 读取本地文件。Markdown 可通过仓库共享，原始对话保留在 Agent 的本地存储中。编程 Agent 读取摘录后，可能将其包含在发送给模型服务的请求中。见[数据处理与共享](configuration_CN.md#sharing)。

## 记录会自动创建 Git 提交吗？

新安装使用 `session_auto_commit: false`。旧项目需要检查该设置。session-insight 整理流程需要写日志时使用 `--no-commit`。详见[配置说明](configuration_CN.md)。

<a id="mini-trellis-与-trellis-是什么关系"></a>
<a id="从-trellis-迁移时原有项目知识会保留吗"></a>
## 迁移已有项目时，哪些知识会保留？

迁移保留项目规范、调研和开发日志。两套集成共用 `.trellis/`，因此迁移会替换原集成，并默认归档旧任务材料。先备份 `.trellis/` 和自定义配置，再用 `mini-trellis migrate --dry-run` 预览变更。具体文件处理见[迁移指南](migration_CN.md)。

## 怎样理解评测数字？

公开测量对应特定版本、任务夹具和 Agent/模型配置。耗时、处理 Token 和注入字符是不同指标。[实验记录](benchmarks_CN.md)集中说明测试条件与来源记录。

## 卸载会保留笔记吗？

**项目卸载会删除 `.trellis/`，包括笔记、日志和原生任务计划。** 先备份需要保留的内容，再检查 `mini-trellis uninstall --dry-run`。详见[卸载步骤](upgrade_CN.md)。
