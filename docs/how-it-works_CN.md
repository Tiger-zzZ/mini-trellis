# 工作原理

mini-trellis 连接项目文档、Agent 技能和本地对话历史。Markdown 文件保存知识，CLI 查找相关段落，编程 Agent 在开发中读取和更新这些内容。

## 知识保存在项目中

| 内容 | 位置 | 示例 |
| --- | --- | --- |
| 项目约定 | `.trellis/spec/` | 回调必须携带幂等键。 |
| 调研依据 | `.trellis/research/` | 重试策略的选择原因、来源和备选方案。 |
| 开发日志 | `.trellis/workspace/<name>/` | 值得按日期查找的重要变化、交接及相关链接。 |
| 已有文档 | 根目录 README、`docs/`、`doc/` | 当前架构与使用说明。 |
| 任务计划 | `.trellis/work/` 或明确选定的原计划 | 回调验收的范围、余项和实际回执。 |
| 知识目录 | `.trellis/index.md` | 何时按路径打开哪个主题。 |
| 本地状态 | `.trellis/.runtime/` | 会话选择及最近的 Hook 或记录器结果。 |
| 对话依据 | Agent 本机会话目录 | 当时讨论某项决定的原文。 |

已有项目文档继续在原处维护。日志链接到当前主题，完整说明保留在主题正文中。详见[编写知识](writing-notes_CN.md)。

## 启动入口指向知识位置

支持注入的 Agent 会收到当前日志位置和 `.trellis/index.md` 选入的条目。目录预算为 1200 字符，每行给出文档路径和适用场景。目录不存在或没有可用条目时，hook 列出现有 spec 索引。

不同平台读取项目知识的时机不同。Claude Code 使用 SessionStart，OpenCode V2 在每次模型请求中重建短入口，DeepSeek Harness 和 MiniMax Code 通过项目说明和技能读取知识。启用项目 Hook 后，MiniMax Code 还会通过 SessionStart 接收短入口。差异见[平台能力表](agents_CN.md#capabilities)。启动文本大小需要结合平台和版本测量。

## 按目录读正文，按需补查

```bash
mini-trellis mem recall "回调 重试"
mini-trellis mem read "<ref-from-recall>"
```

`recall` 默认搜索项目 Markdown。`--source history` 查已支持的本地对话，`--source all` 两者同查。结果带短摘录和来源引用，`read` 可按引用展开。检索在本地按词项和标识符匹配，直接使用资料中的文字，无需配置 Embedding 服务。

## 随项目变化更新知识

规则变化时，更新原有文档。调研笔记可以保留之前的判断依据和放弃的方案。整篇文档被替换时，通过 `superseded_by` 记录关系，帮助召回定位当前笔记。

项目指引提醒 Agent 何时查知识、保存更正、打开计划。Hook 在支持的事件上提供项目入口及本会话选定的计划位置。Skill 指导规划、任务推进、查证和知识保存。怎样调查、实施和测试，由 Agent 按任务决定。[命令与技能](commands_CN.md#skills)

## 任务怎样接续

Plan 与 Task 共用[只读查找入口](commands_CN.md#skills)。脚本返回路径、首行提示和未查清的范围。Agent 阅读原件，对照实际产物判断交付情况。会话绑定只保存路径。支持恢复的宿主可通过 Hook 一起显示简短状态和下一步。当前请求决定允许执行的动作。

原计划可链接调查依据、验收回执和项目规则。没有值得单独留日志的变化时，更新原计划就能供下一次接续。[沿同一计划跨会话推进](using_CN.md#follow-a-plan)

## 本地存储与共享

CLI 读取本地文件。项目知识可以通过 Git 审阅和共享，原始对话保留在各 Agent 的本地存储中。编程 Agent 读取的摘录可能随上下文发送到其配置的模型服务。需要共享或忽略哪些文件，见[配置与共享](configuration_CN.md#sharing)。
