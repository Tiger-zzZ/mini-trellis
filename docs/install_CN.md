# 安装与快速开始

在 Git 项目根目录操作。项目中已安装 Trellis 时，先阅读[迁移指南](migration_CN.md)。

## 环境要求

- Node.js 18.17 或更新版本
- Python 3.9 或更新版本（macOS/Linux 使用 `python3`，Windows 使用 `python`）
- Git，以及一个支持的编程 Agent

## 安装 CLI

```bash
npm install -g mini-trellis
mini-trellis --version
```

默认安装 npm 的 `latest` 正式版，0.5 已包含 Plan 和 Task。已有 RC 的项目请运行 `mini-trellis upgrade --tag latest`，按[升级指南](upgrade_CN.md)检查各工作目录。

想先体验检索？装好 CLI 后，在空仓库里[改一次约定，再查同一个词](first-run_CN.md)。

## 初始化项目

在项目根目录指定你实际使用的 Agent。以 Claude Code 为例。

```bash
mini-trellis init --claude
mini-trellis doctor
```

按宿主提示审查项目和 Hook，再开新会话。先问「这个项目怎么运行测试？请引用实际文件，只查不改。」对照项目脚本检查答案。也可以[直接从项目文档检索](first-run_CN.md)。

同一项目还可以同时接入多个工具。

```bash
mini-trellis init --claude --codex
```

平台参数包括 `--claude`、`--codex`、`--cursor`、`--trae`、`--opencode`、`--pi`、`--omp`、`--kiro`、`--dsh`、`--mcode`、`--codebuddy`、`--zcode`、`--antigravity` 和 `--droid`。信任设置及平台差异见 [Agent 配置](agents_CN.md)。

初始化创建 `.trellis/`、`AGENTS.md` 中的受管说明块和所选 Agent 的集成文件。项目已有计划或知识时，增量安装补齐缺失的脚本和配置，保留已有材料。共享前先检查 Git 变更。已有项目用 `mini-trellis refresh --dry-run` 预览更新。

新项目的 `.trellis/spec/` 和 `.trellis/research/` 初始为空。先用项目 README、文档和代码回答问题，有了第一条规则或调研结论再记录。旧项目已有的指南原样保留。

检索、维护规则和做计划都不需要个人日志。默认安装不会用 Git 用户名创建日志。需要时在项目根目录运行 `mini-trellis init -u "Alex Lee"`，把示例换成愿意共享的名字或别名。目录名不能包含路径分隔符，`index.md` 留给共享索引。共享前检查 `.trellis/workspace/<name>/` 和 `.gitattributes` 中的日志合并规则。已有日志沿用原名。

已接入的项目也可以运行 `mini-trellis init`，选择 **Set up a personal journal**。名称留空即可取消。增装平台时一个都不选也会直接退出，项目文件保持不变。

## 保存第一条知识

上面选了 Claude Code。在项目根目录打开新的 Claude Code 会话，把这条已确认的业务约定交给它。

```text
/mini-trellis:remember 每个回调都携带幂等键，重复回调返回第一次的结果。
把这条已确认、待实现的约定写回项目的回调说明。没有对应文档就新建 docs/callbacks.md。
```

用 Codex 时，把开头的命令换成 `$mini-trellis-remember`。其他宿主见[各宿主保存入口](commands_CN.md#skills)。

沿 Agent 给出的路径打开原文。确认「幂等键」「重复回调返回第一次的结果」和「待实现」都在。此时还没有验证代码行为。

## 在新会话中找回

```bash
mini-trellis mem recall "回调 幂等"
```

结果包含来源、短摘录和 `ref`。需要更多细节时，复制结果中的真实引用：

```bash
mini-trellis mem read "<ref-from-recall>"
```

至此已经完成一次完整使用：保存决定、开启新会话、找回原文。接下来阅读[日常使用](using_CN.md)；如果没有看到预期结果，按[故障排查](troubleshooting_CN.md)检查。
