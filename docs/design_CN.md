# mini 为什么这样设计

读一遍函数，模型通常能弄明白从哪里改。要知道团队为什么保留那个例外，或者昨天发布前哪项检查已经做过，它还需要项目自己的材料。mini 把这些材料留在仓库里，让 Agent 在工作中取用。

![项目记忆为任务提供依据，新结论回到原文](assets/harness-zh.svg)

## 给一张地图，读眼前需要的原文

支持启动集成的宿主会给 Agent 一个简短的项目知识入口。`.trellis/index.md` 指向项目自己的原文。Agent 可以打开相关条目，用 `mem recall` 查文档，摘录看不出适用条件时再展开原文。启动目录有显示上限，较长的目录会提示打开原件。能在文件中找到一条规则，和模型会在下一次修改中用对它，是两项独立的检查。

[OpenAI 的 Harness 实践](https://openai.com/index/harness-engineering/)把仓库的入口文件当作目录。Anthropic 介绍了按需读取的做法，保存简短引用，等工作需要时再取详情。用在本次发布，Agent 只要找到「双语指南怎么维护」那一段，就有依据决定要交哪两份稿。[上下文工程原文](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) · [动手找一次原文](case-memory_CN.md)

## 让旧决定有一个能回去的地方

一条有用的记录要回答几件事：团队定了什么，在什么条件下适用，回哪里能看到依据。把它写回负责这件事的指南或规范。下一位能找到当前答案，如果要追当时的原话，再去查支持的本地会话。

LongMemEval 分开评估跨会话使用信息、理解先后顺序、处理知识更新等能力。在 mini 中，约定变了就修订原来的主题。比如以前先发英文，现在要求两种语言一起交，后来的人仍能在同一节找到现行约定。Anthropic 关于 Agent 记忆的研究也区分了两件事：留住一次经历，把经历整理成以后能找回的知识。[Agent 记忆的组成](https://www.anthropic.com/research/components-of-agent-memory) · [LongMemEval，ICLR 2025](https://arxiv.org/abs/2410.10813) · [维护一条决定](writing-notes_CN.md)

## 定清交付，把做法留给模型

需要交接的工作，在计划里写清要交什么、受哪些条件约束、怎么验收。读哪些文件、如何编辑、用哪个工具验证，让 Agent 自己选。下一段会话接回同一份计划，也能看到哪些结果已经验过。

Anthropic 在长任务应用实验中发现，换上更强的模型后，可以收掉一部分中间步骤，按任务需要保留规划与评估。mini 选择把项目自己的目标、约定和结果留在仓库里，把具体路线交给模型。拿这次教程来说，交付结果很好验：打开中英文两份稿，把里面的命令跑一遍。[长任务 harness 实践](https://www.anthropic.com/research/harness-design-long-running-apps) · [动手接一次任务](case-handoff_CN.md)

## 一个设计要过两道检查

**资料找对了吗？** 在同一个仓库里，让两份互相冲突的约定先后生效。用同一个问题去问，核对 Agent 引用的原文、适用条件和更新顺序。[MemDev-Bench](https://arxiv.org/abs/2610.27524) 把历史的时间边界和任务的相关程度纳入评测。[SWE Context Bench](https://arxiv.org/abs/2602.08316) 关心相近任务之间能否复用已有经验。

**交付变好了吗？** 找到「中英文一起交」以后，再看提交里有没有两份稿，能不能按计划生成两张可用的网页。我们在[开发期的对照记录](benchmarks_CN.md)里分别列出检索过程、外部验收和开销。
