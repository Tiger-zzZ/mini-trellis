# 命令、升级、任务与规范

在**终端**安装和检查 mini。开始开发后，直接在**助手对话框**里说你想做什么。比如“把下载按钮改成导出发货单，跑一下相关测试”，这样的小改动可以直接做。

## 1. 常用命令和技能

在项目根目录运行命令。

| 我想做什么 | 在终端输入 |
| --- | --- |
| 确认装了哪个版本 | `mini-trellis --version` |
| 给项目接入 Codex | [`mini-trellis init -u Alex --codex`](install_CN.md) |
| 预览旧 Trellis 项目的迁移 | [`mini-trellis migrate --dry-run`](migration_CN.md) |
| 查看这个项目接了哪些助手 | `mini-trellis platforms` |
| 检查项目配置 | `mini-trellis doctor` |
| 看看能查到哪些发货资料 | [`mini-trellis mem recall "发货单"`](recall_CN.md) |

在对话里，可以用自己的话说，也可以直接点名技能。

| 你可以这样说 | 对应技能 |
| --- | --- |
| 把刚核实的启动方法补回 README | `mini-trellis-remember` |
| 帮我找出当时为什么定了这个顺序，给我看原文 | `mini-trellis-session-insight` |
| 使用 mini 创建“导出发货单”任务，先定验收 | `mini-trellis-plan` |
| 找到“导出发货单”原计划，继续剩下的工作 | `mini-trellis-task` |
| 把新确认的接口约定更新到现有规范 | `mini-trellis-update-spec` |

例如，要指定记录技能，Codex 里输入 `$mini-trellis-remember`，Claude Code 里输入 `/mini-trellis:remember`，后面接你想保存的内容。[各助手的调用方式](commands_CN.md#skills)

## 2. 升级 mini 或刷新项目

**准备升级到正式版**，先备份自己的配置和项目资料。在已接入 mini 的仓库根目录预览。

```bash
mini-trellis upgrade --tag latest --dry-run
```

核对版本和文件变更，确认后执行 `mini-trellis upgrade --tag latest`。从 RC 切回正式版时要带上 `--tag latest`。

**这台电脑已经升级，另一个仓库还没更新**，在那个仓库运行 `mini-trellis refresh --dry-run`。确认后运行 `mini-trellis refresh`。

最后用 `mini-trellis doctor` 检查，在助手里开新会话。[检查升级后的功能](upgrade_CN.md#check-capabilities)

<a id="follow-a-plan"></a>
## 3. 规划、推进和接手任务

如果一个需求要分几次做，先把“怎么才算做完”谈清楚。这里接着用[发货工具](install_CN.md#new-project)。

### 把要求写进计划

```text
使用 mini 创建“导出发货单”任务。我想每天用一条命令把订单导成发货单。
请查项目里的发货约定，写出一份输入和预期结果。先给我计划路径，等我确认。
```

Plan 会结合原有讨论、项目文档、代码和测试，找出需要你决定的事。已有同目标计划就继续用。新计划一般放在 `.trellis/work/<日期-目标>/task_plan.md`。

### 确认后开始做

打开计划，看看预期文件是否符合仓库的要求。确认后再说。

```text
按这份计划实现导出，实际跑一遍。把运行命令、产物路径、各项检查的结果写回原计划。
```

Task 按计划推进。中途变更范围时，在同一份计划里写清新增、取消和暂缓的内容，再继续受影响的工作。[看一次临时加需求](scenarios_CN.md#change-scope)

<a id="task-inventory"></a>
### 换个会话，先看进度

```text
“导出发货单”上次做到哪儿了？请找到原计划，逐项说明哪些验过、哪些还在等。先只查进度。
```

有路径就直接贴，包括项目已有的 `docs/plans/export.md`。只记得名字时，Task 会[分批查找](commands_CN.md#skills) `.trellis/work/*/task_plan.md` 和旧的 `.trellis/work/*.md`，读原件并说明还有哪些地方没查完。查进度会保留原计划和当前会话的选择。

支持恢复的助手可以提示已选的计划路径。长计划有时只显示路径或行号，执行时要重读原件。文件打不开时先核对路径。[各助手的恢复方式](agents_CN.md#task-continuity)

### 补完剩下的检查

例子里普通订单已经验过，最后还差一批全是取消单的样例。把进度和继续条件放在一起，下次接手就能看到。

```markdown
## 当前状态与下一步
普通批次已通过，样例和结果见下方。等仓库确认空批次格式后，再处理全是取消单的情况。
```

拿到确认后，发给接手的助手。

```text
仓库确认空批次只留表头。继续原计划，补上这项检查。
已经通过的结果仍然适用就沿用，最后按原需求逐项核对。
```

检查每项需求对应的实际结果。没通过的继续修，仍在等确认的写清条件。取消或被替代的事项注明原因。收尾时保存原计划，只解除当前会话对这份计划的选择。

## 4. 维护项目规范

任务完成后，如果“空批次只留表头”对以后所有导出都适用，就把它补回发货说明。

```text
仓库已确认，今后所有空批次都只留表头。用 mini 更新现有发货说明，
把适用范围和验过的样例写清楚，给我看改动。
```

已有说明在 `docs/` 就改那一份。项目用 `.trellis/spec/` 管理接口约定时，维护对应规范和索引。区分已经约定、已经实现和实际验过的行为。临时加做的一次统计留在计划里就够了。[知识写在哪里](writing-notes_CN.md)

## 更多指南

<a id="opencode-v1-与-v2"></a>
[OpenCode V1 与 V2 配置](agents_CN.md#opencode)

<a id="codebuddy-cli-与-ide"></a>
[CodeBuddy CLI 与 IDE 配置](agents_CN.md#codebuddy)

<a id="pi-and-omp"></a>
[Pi / OMP 配置](agents_CN.md#pi-and-omp)

<a id="kiro"></a>
[Kiro 配置](agents_CN.md#kiro)

[Antigravity 配置](agents_CN.md#antigravity)

[Factory Droid 配置](agents_CN.md#droid)

[MiniMax Code 配置](agents_CN.md#minimax)

<a id="升级与刷新"></a>
[升级与刷新](upgrade_CN.md)

<a id="zcode-zai"></a>
[ZCode 配置](agents_CN.md#zcode)

<a id="在-cursor-里"></a>
[Cursor 配置](agents_CN.md#cursor)

<a id="把选定历史整理成项目知识"></a>
<a id="把选定聊天整理成项目知识"></a>
[整理选定历史](history_CN.md)

<a id="compact-之后怎么定位"></a>
[compact 后找回上下文](recall_CN.md#compact)

<a id="排障"></a>
[故障排查](troubleshooting_CN.md)
