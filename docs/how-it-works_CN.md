# 工作原理

mini-trellis 把做决定的理由留在代码旁边，把这次交付的证据留在原计划里。

## 一条项目经验怎样走到交付

1. **先找依据。** 查发布指南，读到双语教程需要同时交付。再顺着生成页的 `source_path` 找到主仓原稿。
2. **目标和验收还要定时，用 Plan。** 约定两份原稿的文件名，明确生成页上的链接要点得开，代码块里的示例要能复制使用。已有计划时，直接让 Task 按目标找回它，或给出原路径。
3. **让 Task 沿原计划推进。** 授权它执行，新会话也可以打开同一份文件，沿用仍适用的结果，补验剩余项。交付时对照原目标，把实际结果或具体缺项留在原计划或报告里。
4. **留下下一项任务用得上的东西。** 新确认的长期规则写回负责它的指南或规范。如果这次只是验证已有规则，写好验收结果就收尾，无需你另外调用 `remember`。

[跨会话接手教程](case-handoff_CN.md) · [沿已有计划继续](using_CN.md#follow-a-plan)

## 知识保存在项目中

| 内容 | 位置 | 示例 |
| --- | --- | --- |
| 知识目录 | `.trellis/index.md` | 何时按路径打开哪个主题。 |
| 项目约定 | `.trellis/spec/` | 回调必须携带幂等键。 |
| 跨任务调研 | `.trellis/research/` | 哪些上游响应可以重试，以及这个判断的依据。 |
| 任务与验收 | `.trellis/work/` 或指定的原计划 | 本次目标、已验结果、证据链接和剩余事项。 |
| 本地状态 | `.trellis/.runtime/` | 会话选择及最近的 Hook 或记录器结果。 |
| 开发日志 | `.trellis/workspace/<name>/` | 值得按日期查找的重要变化、交接及相关链接。 |
| 已有文档 | 根目录 README、`docs/`、`doc/` | 当前架构与使用说明。 |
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

Agent 可以用 `session-insight` 找回原始讨论，用 `remember` 或 `update-spec` 更新负责该主题的文档。明确要求留档，或某次里程碑、交接值得按日期追溯时，再单独记 journal。[编写与更新知识](writing-notes_CN.md) · [命令与技能](commands_CN.md#skills)

项目指引帮助 Agent 选择入口。Hook 提供当前会话的线索，Skill 说明如何查证、规划和验收。调查、实施和测试方法由 Agent 根据项目决定。

## 任务怎样接续

Plan 与 Task 共用[只读查找入口](commands_CN.md#skills)。脚本返回路径、首行提示和未查清的范围。Agent 阅读原件，对照实际产物判断交付情况。会话绑定只保存路径。支持恢复的宿主可通过 Hook 一起显示简短状态和下一步。当前请求决定允许执行的动作。

原计划可链接调查依据、验收回执和项目规则。没有值得单独留日志的变化时，更新原计划就能供下一次接续。[沿同一计划跨会话推进](using_CN.md#follow-a-plan)

## 本地存储与共享

CLI 读取本地文件。项目知识可以通过 Git 审阅和共享，原始对话保留在各 Agent 的本地存储中。编程 Agent 读取的摘录可能随上下文发送到其配置的模型服务。需要共享或忽略哪些文件，见[配置与共享](configuration_CN.md#sharing)。
