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

选择实际使用的 Agent，将 `your-name` 换成开发者名称。该名称用作日志目录名，不能包含路径分隔符。含空格时请加引号，例如 `-u "Alex Lee"`。省略 `-u` 时会优先读取 Git 用户名。

```bash
mini-trellis init -u your-name --claude
mini-trellis doctor
```

同一个项目可以使用多个工具：

```bash
mini-trellis init -u your-name --claude --codex
```

平台参数包括 `--claude`、`--codex`、`--cursor`、`--trae`、`--opencode`、`--pi`、`--omp`、`--kiro`、`--dsh`、`--mcode`、`--codebuddy`、`--zcode`、`--antigravity` 和 `--droid`。信任设置及平台差异见 [Agent 配置](agents_CN.md)。

初始化创建 `.trellis/`、受管说明块和所选 Agent 的集成文件，保留已有项目知识。若 `.trellis/` 下已有计划或资料，增量安装会补齐缺失的脚本和基础文件；已有内容原位保留。可用 `refresh --dry-run` 查看已安装资源的更新。开发日志位于 `.trellis/workspace/<name>/`。初始化完成后，按项目惯例检查并提交文件变更。

## 保存第一条知识

上面选了 Claude Code。打开新的 Claude Code 会话，把这条已确认的业务约定交给它。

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
