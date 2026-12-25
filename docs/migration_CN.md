# 迁移已有项目

<a id="从-trellis-迁移"></a>

[返回 README](../README_CN.md)

Trellis 与 mini-trellis 共用 `.trellis/`。已有 Trellis 的项目应通过迁移命令替换集成，避免两套指令同时生效。操作前先备份项目知识与宿主配置，包括被 Git 忽略的文件。

```bash
mini-trellis migrate --dry-run   # 预览迁移变更
mini-trellis migrate             # 确认迁移，默认 no
```

迁移会将检测到的宿主的 hook、settings、skill 和命令替换为 mini-trellis 版本，移除 Trellis 专用的流程文件（skill、命令、agent、每轮注入插件、`workflow.md`、`task.py`），替换 `AGENTS.md` 中的 Trellis 管理块，并移除 `.trellis/.version`，停止 Trellis CLI 在该项目中的更新提示。

## 集成与配置更新

宿主配置按字段合并：

- Trae 迁移仅逐文件移除 `.trae/` 下内容与 Trellis 安装清单一致的工作流命令、技能文件、Agent 和两项注入脚本。同为 `trellis-` 前缀的自定义项、改过的模板和新增技能附件保留；清单缺失或无效时，这些文件也保留，预览会提示人工核对保留的工作流指令。迁移在 `.trae/hooks.json` 中将已识别的旧注册换成一个 mini-trellis SessionStart，保留其他用户 Hook 与设置。Hook 配置无效时，在修改前停止迁移。
- `.claude/settings.json` 和 `.codex/hooks.json` 会先去掉指向 `inject-*.py`、`statusline.py` 和旧 `session-start.py` 的 Trellis hook，再写入 mini-trellis 的 SessionStart。用户自己的 hook、`env` 和其他字段保留。
- Cursor 迁移会清理 `.cursor/` 下 Trellis 自带的命令、技能、子代理和注入脚本。`.cursor/hooks.json` 中对应的旧注入注册会移除，指向 `.cursor/hooks/session-start.py` 的条目统一替换为一条 mini-trellis `sessionStart`。其他 Hook 和配置保留。Hook 配置无效时，迁移会在修改文件前停止。
- 0.3.5 同样合并 `.codebuddy/settings.json`。已识别的 Trellis 阶段 hook 即使脚本已丢失也会清理，同事件下的用户 hook 保留。配置无效时在修改文件前停止迁移。
- Kiro 迁移将 Trellis 技能、四个内置 Trellis Agent 和流程状态 Hook 替换为 CLI V3 / IDE 1.x 的项目技能与独立 SessionStart Hook；保留其他 Agent 和 Hook 文件。使用 `kiro-cli chat --v3` 启动；若原默认 Agent 为 Trellis，切换到 Kiro 内置 Agent。
- Antigravity 迁移按 Trellis 清单哈希识别 `.agent/` 中未修改的 workflow 和技能，再在 `.agents/` 安装共享技能，并在 `.agents/hooks.json` 注册 `SessionStart` 和 `PreInvocation`。压缩后的交接提示由 `PreInvocation` 投递。已编辑的 workflow 和其他用户配置原地保留。用 dry run 确认文件列表；没有 Trellis 清单哈希时，可在迁移后运行 `mini-trellis init --antigravity -y` 添加接入。
- Droid 迁移清理 Trellis 随附的命令、技能、droid 和三个注入脚本，并从项目设置及当前生效的独立 Hook 文件移除旧注册。脚本已删除时也能清理残留注册。mini-trellis 在 Droid 读取该事件的文件中注册一个 SessionStart，保留用户已有的启动项和自定义脚本，例如 `.factory/hooks/inject-company-context.py`。
- 迁移会在 `.zcode/config.json` 的 `hooks.events` 中移除已识别的 Trellis hook 调用，包括 process/args 和脚本已缺失的注册；保留其他 hook、技能和配置。配置无效时在修改前停止。迁移后用 `zcode hooks trust review --workspace . --json` 审查新声明，接受后自行授予摘要信任；迁移不改用户级配置或信任。
- `.pi/settings.json` 会去掉 `./extensions/trellis/index.ts` 和 `npm:pi-subagents`，保留其他 extension 与 package。
- `.codex/config.toml` 会去掉 Trellis 写入的说明和 `[agents] max_depth = 1`，再写上 mini-trellis 的项目配置。用户自己的键会附在后面。

如果之前迁移后还留有 `inject-*.py` 注册，或 Cursor 重复注册了 mini-trellis 启动项，可先运行 `mini-trellis migrate --dry-run` 查看修复计划，再执行 `mini-trellis migrate`。旧脚本已经删除时也可以修复。

v0.4.6 统一了 Claude Code、Codex 和 CodeBuddy 的脚本删除与配置清理规则，支持直接执行 Python 脚本、通过 Python 解释器调用，以及普通脚本参数。组合 shell 命令保留，需人工核对。环境变量或 `echo` 中仅提到旧路径的文字不再触发旧 hook 报错。

## 任务材料的去向

`.trellis/tasks/` 中的任务材料迁入研究目录：

- 每个任务目录转为一个 research topic：`.trellis/tasks/<name>/` → `.trellis/research/<name>/`，归档任务迁入 `.trellis/research/archive/YYYY-MM/<name>/`。日期前缀和目录名保留，保留内容内部的相对链接不变。指向已移入 `legacy/` 或删除文件的链接（如 `../prd.md`）不会修复。
- 每个 topic 保留 `research/` 子树和 `design.md` 的结构。其余任务材料——`task.json`、`prd.md`、`implement*`、`check.jsonl`、`drafts/` 及未识别文件——按迁移开始时的选择归档到 `.trellis/research/<topic>/legacy/` 或删除。默认归档，`--yes` 同样使用归档方式。
- 留在原地的笔记里，repo-relative 的 `.trellis/tasks/…` 提及按完整来源路径改指到新位置；归档前的旧路径只在任务名唯一时修复。有歧义或不支持的引用保持原样并计数告警，其他仓库的引用不改写。
- `.trellis/.runtime/sessions/*.json` 里的 `current_task` 指针置 null；`tasks/` 搬空后才删除。

如果 `.trellis/research/` 下已有目标路径，或任务根已有 `legacy` 条目，migrate 会在修改前停止并列出冲突。请移动或重命名冲突条目后重试。迁移目录必须是真实目录；`tasks/` 中未处理的条目（包括失效符号链接）会保留并告警，不会随目录删除。改写笔记时不会跟随符号链接。

迁移前请备份项目知识和自定义配置，包括被 Git 忽略的文件。迁移命令不会自动创建备份；选择删除的文件将被永久移除。

<a id="resume-legacy"></a>
## 继续一项未完成的旧任务

假设迁移保留了 `.trellis/research/12-03-report-export/legacy/prd.md`。原需求是报表导出 CSV 和 JSON。CSV 已有验收回执，JSON 还缺一份样例。可以告诉 Agent “继续这项报表导出，保留已验收的 CSV”。

1. 阅读保留的需求、相关设计和实际 CSV 产物，核对旧回执适用的输入和当前授权。若迁移时已删除 PRD，先从备份找回需求，缺少关键决定时再确认。
2. 在 `.trellis/work/` [查找同目标原计划](using_CN.md#follow-a-plan)，找到就复用。没有匹配项时才用 Plan 为这一项目标建档，例如 `.trellis/work/12-12-report-export/task_plan.md`。链接旧 PRD 和回执，归档证据留在原处。
3. 原计划写明“等待 JSON 样例”。拿到样例后，用 Task 按原要求验收 JSON，记录实际结果。CSV 回执仍适用就直接复用。

迁移把历史资料留在 research。只有选定的目标进入当前工作，旧材料里的项目约定也要另行核实。

## 迁移之后

- `.trellis/spec/`、`research/`、`workspace/` 原样保留。已有 spec 内容，包括 Trellis 创建的 `backend/`、`frontend/` 文档，仍可检索；SessionStart 提供短入口，文档按需查找。
- 首次迁移将 `.trellis/config.yaml` 替换为 mini-trellis 默认配置。已有 mini-trellis 清单的项目重跑迁移时会保留现有配置。两种情况都会安装内置 `.trellis/scripts/`，对内置脚本的本地修改需在迁移后重新应用。
- 缺少 `.trellis/.gitignore` 时会补上，让本地身份与运行状态保持在 Git 之外，已有用户规则保留。不会取消 Git 对已跟踪文件的跟踪。
- 迁移后的任务目录是 `.trellis/research/` 下的 topic，`mem recall` 可查活跃和归档笔记，启动时不枚举全部主题；只有没有未处理条目时才删除 `.trellis/tasks/`。
- `.trellis/.version` 被移除，mini-trellis 自己不会再写这个文件，Trellis CLI 在这个项目里不会再有更新提示。

## 迁移时的 OpenCode 协议

0.3.5 新项目默认 V2；迁移保留已有的 V1 入口作为兼容，不静默跨协议升级。迁移需要明确选择协议时，用 `migrate --opencode-version 1|2 --dry-run` 预览。未托管的 Trellis 入口不能直接跨协议替换：先原地迁移，再检查 `refresh --opencode --opencode-version 2 --dry-run`。切换只移除 manifest 证明未修改的旧托管入口，其他插件保留；迁移和刷新均不修改宿主二进制、API、模型或全局信任。

## 迁移后整理已有历史

迁移保留项目知识，不会把所有旧聊天自动变成 spec。安装 0.3.6 或更新版本并刷新技能后，可明确要求 `mini-trellis-session-insight` 整理选定的已支持会话或提供的 Markdown/文本导出，更新已有文档、保留来源，未解决冲突保持开放。该整理流程使用 `--no-commit`，即使旧配置开启自动提交也不自动提交。见[历史整理指南](history_CN.md)。
