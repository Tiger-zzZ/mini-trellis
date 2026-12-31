# 从 Trellis 迁移到 mini

<a id="从-trellis-迁移"></a>

Trellis 和 mini 共用 `.trellis/`。从 Trellis 0.5.19、0.6.17 或 0.7 beta 切换过来，直接用 `migrate`，跳过新项目的 `init`。你可以继续用自己写的规范、日志和调研，旧任务默认归档。

本页适用于 mini 0.5.1 至 0.5.3。如果你已经迁过，助手还在要求执行 Trellis 命令，先[升级 CLI](upgrade_CN.md)，再[检查旧入口](#repair)。

## 1. 备份并预览

把 `.trellis/`、`AGENTS.md` 和助手配置目录另存到项目外。别漏掉 Git 忽略的文件和共享的 `.agents/`。用 Antigravity 时，`.agent/` 和 `.agents/` 两个目录都要备份。还没装 CLI 的话，先[安装命令行工具](install_CN.md)。

<a id="preview"></a>
在项目根目录打开终端，先看哪些文件会变。这一步只预览。

```bash
mini-trellis migrate --dry-run
```

确认预览列出的助手和你正在用的一致。检查待移除的技能、Hook 和脚本，尤其留意自己加过的文件。首次迁移会替换 `.trellis/config.yaml` 和内置脚本，记下要保留的包配置和本地改动。遇到路径冲突，先解决再预览。

### 迁移前整理（可选）

改过工作流或技能的项目，可以把预览结果和这段话一起发给原来的助手。如果业务约定都在项目规范里，可以直接[确认迁移](#confirm)。

```text
我要从 Trellis 迁移到 mini。请对照预览，只读检查将被删除或覆盖的文件和技能附件。
哪些业务规则只写在这些地方？列出原文位置、适用条件和建议放入的项目规范。
再找出没做完的任务，给出原需求、已验结果和下一步。先别改文件。
```

例如，“跨月退款要财务复核”值得写进退款规范。只适用于这次上线的例外留在任务里。整理后再预览一次。

**用过 0.7 beta 的项目**还要看看 `.trellis/workflows/` 和带 `paths` 的规范。mini 不接管 Trellis 的多工作流和 Agent 调度。原先改动某类文件时自动加载的规范，迁移后由助手按需读取。请把要沿用的业务要求写入对应规范，在 `.trellis/index.md` 补一行，写清什么时候读它。下面的路径和适用条件请替换成项目里的实际内容。

```markdown
- .trellis/spec/backend/refund.md — 修改 src/refund/ 下的退款或对账逻辑时读
```

<a id="confirm"></a>
## 2. 确认迁移

确认预览里的改动都符合预期后，运行下面这条命令。

```bash
mini-trellis migrate
```

第一问默认取消。确认继续时输入 `y`。如果接着问旧任务文件怎么处理，建议选默认的 **Archive**，以后还能找回需求和验收材料。选 **Delete permanently** 会永久删除这部分文件。

如果预览列出 `Local or unverified files`，迁移会先把这些文件按原相对路径另存到 `.trellis/.backup-migrate-<随机串>/`。按输出路径打开副本，把仍适用的业务约定补到项目规范里。标为 `kept in place` 的工作流留在原处，请核对其中的旧指令。

核对 Git 变更和助手配置，再检查安装情况。

```bash
mini-trellis doctor
```

留意 `instructions` 一行。如果它提示 `AGENTS.md is missing the managed mini-trellis block`，说明这个旧项目还缺少给助手的项目指引。**迁移完成后**再为所用助手补一次接入。例如用 Codex 就运行 `mini-trellis init -u Alex --codex`，把 `Alex` 换成你的名字，再跑一次 `mini-trellis doctor`。看到 `instructions` 已通过就可以跳过这一步。

按[助手配置](agents_CN.md)审查新的 Hook，在同一个项目里新开会话。比如用 Codex，就在 `/hooks` 里查看并批准项目 Hook。

<a id="resume-check"></a>
## 3. 试着找回一条旧约定

挑一个你熟悉的功能，把下面的“报表导出”换成它。把问题发给助手，先让它给出处。

```text
我要给报表导出加个格式。项目里对导出有哪些约定？
请找到现有规范和相关实现，给我文件路径。先只查资料。
```

打开助手引用的原文，核对约定及其适用条件。确认它找到了你以前维护的规范，就可以按[日常用法](using_CN.md)开发。

<a id="resume-legacy"></a>
## 4. 接着做一项未完的旧任务

旧任务不会自动变成 mini 计划。例如选择归档后，原来的 `.trellis/tasks/12-03-report-export/prd.md` 会移到 `.trellis/research/12-03-report-export/legacy/prd.md`。先请助手按任务名查进度。

```text
帮我找迁移前的“报表导出”需求和验收结果。
按原需求逐项列出已完成、还缺什么、依据在哪。先查进度。
```

假设 CSV 已经验过，JSON 还在等样例。拿到样例后，把它和下面的话一起发给助手。

```text
继续“报表导出”。用 mini 找到同一目标的计划，沿用它。
如果只有旧需求，就给这项工作建一份计划，链接原需求和已有结果。
按附件补上 JSON 验收。CSV 的检查仍然适用就沿用，完成后把结果写回计划。
```

[原计划](using_CN.md#follow-a-plan)记录这次还要做的事，旧材料留在归档里。下次可以直接给出计划路径。若迁移时选了删除，先从备份恢复需要的材料。

<a id="repair"></a>
## 已迁过的项目怎么检查旧入口

在项目根目录运行 `mini-trellis doctor`。如果它发现 Trellis 残留，先用 `mini-trellis migrate --dry-run` 查看将要处理的文件。备份并确认后，再运行 `mini-trellis migrate` 和 `mini-trellis doctor`。新开会话，[找一条旧约定](#resume-check)试试。

已经迁过的任务，mini 会检查在用研究主题里的 `legacy/prd.md` 或 `legacy/task.json`。确认原件存在、目标明确时修复断链，仍然有效的相对链接保持原样。如果原件缺失，请对照[材料去向](#task-files)查找备份。

如果助手还在引用旧命令，让它指出具体来源。自己改过的规范里可能同时写着业务要求和旧流程。对照备份移除已停用的步骤，检查自定义目录里的链接是否还能打开。

<a id="task-files"></a>
## 任务材料的去向

`.trellis/tasks/<name>/` 迁到 `.trellis/research/<name>/`。原先已归档的任务保留 `archive/YYYY-MM/<name>/` 层级。下表列出相对于每个任务目录的路径。

| 原文件 | 选择 Archive 后 |
| --- | --- |
| `design.md`、`research/` | 保留原有结构 |
| `prd.md`、`task.json`、`implement*`、`check.jsonl`、`drafts/` 等其他材料 | 移到 `legacy/` |

`--yes` 使用默认的 **Archive**。选择 **Delete permanently** 会删除第二行的材料。

例如，归档后 `design.md` 里指向 `./prd.md` 的 Markdown 链接改指 `./legacy/prd.md`。项目目录 `.trellis/index.md`、规范、现有调研和迁入笔记里指向本批任务的 `.trellis/tasks/…` 路径也会更新。目标不明确的引用保留原样。日志、旧归档和其他仓库中的引用需自行核对。

迁移会清空 `.trellis/.runtime/sessions/*.json` 中的 `current_task`。只有 `.trellis/tasks/` 搬空后才会移除。

如果 `.trellis/research/` 下已有目标路径，或任务根已有 `legacy` 条目，migrate 会在修改前停止并列出冲突。请移动或重命名冲突条目后重试。迁移目录必须是真实目录。`tasks/` 中未处理的条目（包括失效符号链接）会保留并告警，不会随目录删除。改写笔记时不会跟随符号链接。

## 集成与配置更新

迁移会合并助手设置。预览时请核对以下文件。

- Trae 迁移仅逐文件移除 `.trae/` 下内容与 Trellis 安装清单一致的工作流命令、技能文件、Agent 和两项注入脚本。同为 `trellis-` 前缀的自定义项、改过的模板和新增技能附件保留。清单缺失或无效时，这些文件也保留，请核对仍在使用的工作流指令。迁移在 `.trae/hooks.json` 中将已识别的旧注册换成一个 mini-trellis SessionStart，保留其他用户 Hook 与设置。Hook 配置无效时，在修改前停止迁移。
- `.claude/settings.json` 和 `.codex/hooks.json` 会先去掉指向 `inject-*.py` 和旧 `session-start.py` 的 Trellis Hook，Claude Code 还会处理 `statusline.py`，再写入 mini-trellis 的 SessionStart。无关的 Hook、`env` 和其他字段保留。文件名也符合这些规则的自建脚本请在迁移前另存。
- Cursor 迁移会清理 `.cursor/` 下 Trellis 自带的命令、技能、子代理和注入脚本，包括 0.5.19 的旧技能 `trellis-spec-bootstarp`。`.cursor/hooks.json` 中对应的旧注入注册会移除，指向 `.cursor/hooks/session-start.py` 的条目统一替换为一条 mini-trellis `sessionStart`。其他 Hook 和配置保留。Hook 配置无效时，迁移会在修改文件前停止。
- mini 同样合并 `.codebuddy/settings.json`。已识别的 Trellis 阶段 hook 即使脚本已丢失也会清理，同事件下的用户 hook 保留。配置无效时在修改文件前停止迁移。
- Kiro 迁移将 Trellis 技能、四个内置 Trellis Agent 和流程状态 Hook 替换为 CLI V3 / IDE 1.x 的项目技能与独立 SessionStart Hook，保留其他 Agent 和 Hook 文件。使用 `kiro-cli chat --v3` 启动。若原默认 Agent 为 Trellis，切换到 Kiro 内置 Agent。
- Antigravity 迁移会清理 `.agent/` 中可确认来自 Trellis 的原版工作流和技能，包括旧的 `workflows/continue.md`。mini 在 `.agents/` 安装共享技能，并在 `.agents/hooks.json` 注册 `SessionStart` 和 `PreInvocation`。如果预览里没有 Antigravity，迁移后可用 `mini-trellis init --antigravity -y` 补装。
- Droid 迁移清理 Trellis 随附的命令、技能、droid 和三个注入脚本，并从项目设置及当前生效的独立 Hook 文件移除旧注册。脚本已删除时也能清理残留注册。mini-trellis 在 Droid 读取该事件的文件中注册一个 SessionStart，保留用户已有的启动项和自定义脚本，例如 `.factory/hooks/inject-company-context.py`。
- 迁移会在 `.zcode/config.json` 的 `hooks.events` 中移除已识别的 Trellis Hook 调用，包括 process/args 和脚本已缺失的注册。其他 Hook、技能和配置保留。配置无效时在修改前停止。迁移后用 `zcode hooks trust review --workspace . --json` 审查新声明，接受后自行授予摘要信任。迁移不改用户级配置或信任。
- `.pi/settings.json` 会去掉 `./extensions/trellis/index.ts` 和 `npm:pi-subagents`，保留其他 extension 与 package。
- `.codex/config.toml` 会去掉 Trellis 写入的说明和 `[agents] max_depth = 1`，再写上 mini-trellis 的项目配置。用户自己的键会附在后面。

旧脚本已删除时，迁移仍能移除识别到的旧 Hook 注册，包括 Claude Code、Codex 和 CodeBuddy 直接运行 Python 脚本或通过解释器调用的情况。组合 Shell 命令保留，请人工核对。

## 文件与配置明细

- **规范**　mini 清理能确认的 Trellis 原版模板，保留项目自定义规范，并在 `.trellis/spec/guides/index.md` 补上 `mini-memory.md` 的入口。
- **日志与调研**　`.trellis/workspace/` 保留开发者日志，`.trellis/research/` 中的原有调研继续可查。
- **配置**　首次迁移替换 `.trellis/config.yaml`。已经有 mini 安装清单的项目再次迁移时保留现有配置。请核对本地包配置和对内置脚本的修改。
- 缺少 `.trellis/.gitignore` 时会补上，让本地身份与运行状态保持在 Git 之外，已有用户规则保留。不会取消 Git 对已跟踪文件的跟踪。
- `mem recall` 可查迁入的调研和归档笔记。助手按需读取原文。
- `.trellis/.version` 被移除，mini-trellis 自己不会再写这个文件，Trellis CLI 在这个项目里不会再有更新提示。

## 迁移时的 OpenCode 协议

为 OpenCode 首次安装 mini 时默认使用 V2。迁移时原有的 V1 入口继续使用 V1。如果 CLI 提示选择协议，可以用 `mini-trellis migrate --opencode-version 1 --dry-run` 预览 V1，也可以把 `1` 换成 `2` 预览 V2。

从 Trellis 的 V1 入口升级到 V2 时，先按 V1 完成迁移，再运行 `mini-trellis refresh --opencode --opencode-version 2 --dry-run`。切换时只移除安装清单能确认的未修改入口，其他插件保留。宿主程序、API、模型和全局信任设置不变。

## 迁移后整理已有历史

如果旧对话里还有值得保留的决定，可以请 `mini-trellis-session-insight` 整理指定会话或导出的 Markdown、文本文件。它会更新已有文档，保留依据，列出待确认的冲突。整理时使用 `--no-commit`，即使旧配置开启了自动提交也不会提交。见[历史整理指南](history_CN.md)。
