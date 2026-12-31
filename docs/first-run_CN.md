# 第一次检索

项目已经[接入 Agent](agents_CN.md) 时，可以从项目根目录开新会话，问一个你知道答案、但新人容易改错的问题。例如维护官网时，可以这样问。

```text
我要改官网上的一段说明。帮我从仓库找出它的原稿和发布约定。
引用实际文件和段落，告诉我改哪里、还要一起交什么、怎样确认网页用的是这份稿。
只查资料，先别改文件。
```

打开它引用的原文，核对路径和发布条件。如果仓库里还没有这条约定，让 Agent 指出缺少的依据，等确认后再[补进项目](scenarios_CN.md#remember)。

## 在终端试一次更正

只交英文稿，今天能发吗？

给一个空仓库放进一条发布约定，找到答案，再亲手改掉它。用 Git 和 [mini-trellis CLI](install_CN.md) 就能做完这次练习。全程在本地终端运行，无需启动 Agent 或调用模型。

先运行 `mini-trellis --version`。如果还没安装 CLI，请准备好 Node.js 18.17 或更高版本，再运行 `npm install -g mini-trellis`。这次练习无需初始化 mini-trellis。

### 1. 写一份只有三行正文的指南

在 macOS、Linux 或 Git Bash 里，找个放练习项目的地方，粘贴下面的命令。接下来都在新建的 `mini-recall-lab` 里操作。

```bash
mkdir mini-recall-lab && cd mini-recall-lab && git init -q && mkdir docs &&
cat > docs/maintenance-workflow.md <<'GUIDE'
# 双语指南发布约定

在主仓 docs/ 修改正文。直接改官网，下一次同步会覆盖。
生成页的 source_path 指向主仓原稿。
英文稿可以先发，中文稿可以稍后补齐。
GUIDE
```

### 2. 从一个字段找到原文

假设你只记得网页里出现过 `source_path`。

```bash
mini-trellis mem recall "source_path" --limit 1
```

在结果里找 `docs/maintenance-workflow.md`。你会看到摘录和一行 `ref:`。把这一行冒号后面的完整值复制到下面的引号里。

```bash
mini-trellis mem read "替换成刚才返回的 ref"
```

读到最后一行就能回答，**今天可以先发英文稿**。再读第一行，能解释为什么直接改官网会丢稿。

### 3. 改掉决定，再查同一个词

现在两种语言要同步发布了。打开练习目录里的 `docs/maintenance-workflow.md`，把最后一行替换为下面这句，保存文件。

```text
英文稿和对应的 _CN.md 中文稿必须一起交付。
```

```bash
mini-trellis mem recall "source_path" --limit 1
```

也可以用上一步保存的旧 `ref` 再读一次。文件改过以后，`mem read` 会显示 `(changed)`，并提示重新检索。用本次检索得到的新 `ref` 才能展开修订后的原文。

**同一个词，同一份指南，答案变了。** 摘录里应该能找到「一起交付」。如果只看到部分内容，用这次返回的 `ref` 再读一遍。现在只交英文稿就少了一份文件。下一份发布计划里，可以直接写出两份稿的文件名和检查方式。

如果没找到指南，先确认终端在 `mini-recall-lab` 根目录，再检查文件名和 [文档检索范围](recall_CN.md#sources)。

接下来可以[从一条约定做到跨会话交付](case-memory_CN.md)。
