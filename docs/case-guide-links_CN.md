# 官网发布器检查

维护 `scripts/sync-docs-site.py` 时，用同一行 Markdown 检查两种输出。官网正文里的链接需要转换成网页地址。教程代码块要保留仓库里的相对路径，方便读者复制。[维护约定](maintenance-workflow.md#literal-markdown) · [原始修复](https://github.com/Tiger-zzZ/mini-trellis/commit/c0b2ae2c4369c4e8b22c1220876129fecbf97155)

## 核对发布页面

两种语言共用这个指向英文安装页的样本。点正文链接应打开 `/install/`，复制代码块应得到原来的 `install.md`。

<!-- guide-link-sample -->
[Install mini](install.md)

```markdown
[Install mini](install.md)
```
<!-- end-guide-link-sample -->

## 在主仓检查导出结果

在 mini-trellis 源码仓库根目录运行。脚本把官网原稿导出到临时目录，检查结束后自动清理。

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
