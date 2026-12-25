# 同一个链接，两种结果

先点下面的「Install mini」，再复制灰框里那一行。你刚才试的，就是 mini 给自己的官网修过的一个问题。这里用英文安装页做样本，方便两种语言的读者核对同一份结果。

<!-- guide-link-sample -->
[Install mini](install.md)

```markdown
[Install mini](install.md)
```
<!-- end-guide-link-sample -->

在官网，第一处会打开 `/install/`。第二处复制出来，文件名还是 `install.md`。两处的 Markdown 原稿一模一样，但读者在第一处想跳转，到了第二处，是想把写法带回自己的仓库。[查看当时的修复](https://github.com/Tiger-zzZ/mini-trellis/commit/c0b2ae2c4369c4e8b22c1220876129fecbf97155)

## 哪句话值得由你来讲

如果只说「把链接修好」，全局替换就能让正文看起来全对，读者却会复制到官网专用的网址。可以在[已接入 mini](install_CN.md) 的项目源码仓库里，把需求这样给 Agent。

> 这篇指南同时发到 GitHub 和官网。官网正文里的链接要能点，教程代码块里的写法要能复制回仓库。使用 mini 创建任务，把这两个结果写进验收。怎么改发布脚本，你来选。

留下它实际创建的 `.trellis/work/` 下的计划路径。这里产品要决定的就两件事。用解析器还是改几行现有逻辑、读哪些文件、怎么测，Agent 看过项目后自己选。

## 让这次决定下次也用得上

行为确认后，可以让 Agent 使用 `mini-trellis-remember`，把「示例为什么要原样保留」补回项目的文档维护指南。mini 自己的[维护原文](maintenance-workflow.md#literal-markdown)已经有这一段。在这个仓库新开会话，可以这样找它。

```bash
mini-trellis mem recall "Markdown literal install.md" --limit 3
```

打开指向 `docs/maintenance-workflow.md` 的结果，里面同时说明了正文链接、行内代码和围栏示例的约定。现在把同一份项目材料和刚才的计划路径交给下一段会话。

> 用 mini-trellis-task 接着做我贴的这份计划。找到发布约定，在生成的指南上验一下那两个结果，把结果写回原计划。

## 亲手验一次

本页开头就是实际样本。在 mini 项目源码根目录运行下面的命令，不用搭官网，就能看到发布器对同一行 Markdown 做了什么。生成内容放在自动清理的临时目录中。

```bash
python3 - <<'PY'
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

with TemporaryDirectory() as directory:
    site = Path(directory)
    (site / "_config.yml").touch()
    run(["python3", "scripts/sync-docs-site.py", "--site", directory], check=True)
    text = (site / "zh" / "case-guide-links.md").read_text()
    sample = text.split("<!-- guide-link-sample -->", 1)[1].split("<!-- end-guide-link-sample -->", 1)[0]
    prose, snippet, _ = sample.split("```")
    assert "[Install mini](/install/)" in prose
    assert "[Install mini](install.md)" in snippet
    print("正文打开 /install/，示例保留 install.md。")
PY
```

下次改发布器，接手的 Agent 可以找回这个决定，再对着产物验一次。想跟着完整做一遍知识沉淀、计划和交接，继续看[三篇终端练习](scenarios_CN.md)。
