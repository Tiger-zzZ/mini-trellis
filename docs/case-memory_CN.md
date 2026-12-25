# 存下一条决定，下次找回原文

有人直接在官网改好英文教程，下次同步又被盖回去了。这件事值得记住的只有几句：去哪儿改原稿，中英文为什么要一起交，又怎么从网页找到那份原稿。mini 这次写自己的文档，用的就是这条约定。

[![终端回放，保存双语维护约定并找回原文](assets/guide-memory-zh.png)](assets/guide-memory-zh.gif)

[播放这段终端动图](assets/guide-memory-zh.gif) · [查看发布约定原文](maintenance-workflow.md#documentation-source)

## 准备一份能动手改的材料

三个案例在同一个练习目录里做。准备好 Git、[mini-trellis 0.5 CLI](install_CN.md) 和[你要用的 Agent](agents_CN.md)。在平时放练习项目的目录里新建仓库。

```bash
mkdir mini-guides-lab && cd mini-guides-lab
git init
mkdir docs
```

创建 `docs/maintenance-workflow.md`，写下最初知道的这一点。

```markdown
# 文档维护

<a id="documentation-source"></a>
## 文档正文与官网同步

官网从项目的 Markdown 指南生成页面。
```

接入日常使用的工具。想在第三篇体验 Codex 与 Claude Code 之间的交接，可以一起初始化。随后新开 Agent 会话，按宿主提示信任项目集成。

```bash
mini-trellis init -u guide-author --codex --claude
mini-trellis doctor
```

## 把刚定下来的事留在原处

把下面这段发给 Agent。在 Codex 里也可以直接点名 `$mini-trellis-remember`。

> 使用 mini-trellis-remember 更新 docs/maintenance-workflow.md 里的发布约定。我们定了，指南在主仓 docs/ 改，英文原稿和 _CN.md 中文稿一起交。官网生成页用 source_path 指向原稿。写清原因，方便后来的人知道直接改网页会被下一次同步覆盖。

打开它改的那一段。你应该能只凭这段话回答三个问题：改哪个文件，要一起交哪一个，怎么核对网页来自哪份原稿。以后如果改了约定，继续在这一处修订。

## 换个终端，找回原文

在同一仓库开一个新终端，运行：

```bash
mini-trellis mem recall "source_path" --limit 3
```

找到来自 `docs/maintenance-workflow.md` 的结果。它会给出摘录、章节或行号，以及一段 `ref`。需要上下文时，把**这次输出里的引用**填进下一条命令。

```bash
mini-trellis mem read "<替换成刚返回的 ref>"
```

我们录制时，命中的是「文档正文与官网同步」一节。原文要求在主仓交付两份稿，再用网页的 `source_path` 对上原文件。这句话在下一篇会变成具体的验收条件。[继续做计划](case-plan_CN.md)
