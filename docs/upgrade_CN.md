# 升级、刷新与卸载

在项目根目录更新 CLI 与项目集成。修改受管文件前，先备份自定义配置和项目知识，包括被 Git 忽略的文件。

## 升级 CLI 并刷新项目

**从 RC 或旧正式版升级到 0.5.3**，在已初始化的项目根目录指定 `latest`。RC 用户省略 `--tag` 会继续跟随 `rc`，正式版用户默认跟随 `latest`。如果初始化时指定了 `TRELLIS_PYTHON_CMD`，升级和刷新时也要提供同一设置。

```bash
mini-trellis upgrade --tag latest --dry-run
mini-trellis upgrade --tag latest
mini-trellis --version
mini-trellis platforms
mini-trellis doctor
```

只安装指定版本时，可把 `latest` 换成 `0.5.3`。[查看 0.5.3 的变化](releases/v0.5.3.md#中文)

从 0.3.8 开始，`upgrade` 在 npm 更新成功后调用新版 CLI，刷新当前已初始化项目。在未初始化的目录运行时只更新 CLI；其他项目需要分别运行 `mini-trellis refresh`。完成后开启新的 Agent 会话。

从文档和对话默认同查的版本升级时，需要保留原行为的脚本应加 `--source all`。新版 `mem recall` 默认查项目文档，查原话用 `--source history`。逐个刷新项目的 hook 和技能，压缩恢复时就会提示正确的历史查询命令。原有的 `mem context <会话 ID>` 仍可用。

v0.4.5 刷新后的 remember 已改为按需记日志。若旧的内置指南仍要求每次更新主题后都写 journal，可以只更新该条说明，并保留项目自定的记录要求。

`refresh` 会保留项目自有的 `.trellis/spec/guides/mini-memory.md`。如果其中 Recall 一行还写着默认也查对话，只把这一行改为“默认查项目 Markdown，查对话原话用 `--source history`”，保留其他自定义内容。

通过 `npm install -g mini-trellis@latest`，或从 0.3.7 及更早版本执行 `upgrade` 时，随后刷新一次项目：

```bash
mini-trellis refresh --dry-run
mini-trellis refresh
mini-trellis doctor
```

已记录的旧模板正常更新时直接完成。本地改动或缺失旧版本记录导致内容冲突时，refresh 列出文件并统一询问 `[y/N]`。输入 `Y` 覆盖列出的文件并完成更新；输入 `N`、直接回车或遇到 EOF，项目保持原样。共享 JSON 配置按结构合并，`AGENTS.md` 保留托管区块之外的说明，项目知识继续保留。清单缺失或损坏时，也可通过同一次确认重新生成。

若 `doctor` 在 `instructions` 项报告标记错误，`refresh` 会停止，无法用 `Y` 覆盖。先备份 `AGENTS.md`，对照历史版本，让文件只保留一对按顺序排列的 `<!-- TRELLIS:START -->` 和 `<!-- TRELLIS:END -->`，且只包住 mini-trellis 的说明。旧版若已追加第二个块，请把两个起始标记之间的手写规则移到块外。确认规则完整后再运行 `mini-trellis refresh --dry-run`。如果两种标记都不存在，刷新会追加管理块。

如果是 `upgrade` 被标记错误中断，修复后先运行 `mini-trellis --version`。仍是旧版就重跑原升级命令。已是目标版说明 CLI 更新完成，接下来只需在这个项目预览并执行 `mini-trellis refresh`。

`refresh --dry-run` 预览更新。需要确认覆盖时，`--json` 或非交互运行会列出相关文件并返回退出码 1；在终端运行 `mini-trellis refresh` 即可确认并完成这些更新。没有内容冲突的更新直接完成。

重复执行 `init -y` 可能保留旧技能和脚本。用 `refresh` 更新。文本结果只显示未变化文件的数量，用 `refresh --dry-run --json` 查看完整清单。新安装会在接入 OpenCode 时添加包上下文脚本，已安装过这些脚本的项目仍可修复。已有日志和项目指南保留。

迁移也沿用初始化时的 Python 启动命令。遇到旧 Hook 中重复的路径或参数，刷新时提供原来的 `TRELLIS_PYTHON_CMD` 可修复。未指定时，CLI 自动查找可用的 Python 3.9 或更新版本。用 `mini-trellis platforms --json` 查看默认刷新会更新哪些集成。卸载后，共享配置中的其他设置仍可保留。

`refresh` 只会移除内容仍与项目托管清单一致的废弃任务模块。如果这类文件出现冲突，请检查文件，将需要保留的内容移到 `.trellis/scripts/` 之外再重试。确认覆盖模板也不会删除这些冲突文件。

<a id="check-capabilities"></a>
### 核对已有安装

在项目中运行 `mini-trellis doctor`。`task-support` 警告可能表示旧安装尚无 Plan 和 Task。`managed-capabilities` 错误列出已识别宿主缺失的受管文件，包括任务脚本。Claude Code 的 remember 通过命令安装。Codex 与 Antigravity 共用技能文件。

出现 `task-compatibility` 或 Python 3.15 的 `PureWindowsPath.is_reserved` 报错时，检查当前工作目录里的 `.trellis/scripts/task_record.py`。各项目都有自己的脚本副本。用新版 CLI 分别刷新，已有计划和会话选择会保留。

用目标版本执行 `mini-trellis refresh --dry-run`，审阅冲突再执行 `mini-trellis refresh`，随后复查 doctor。刷新保留原计划。开启新的宿主会话检查 Hook 是否生效。运行结果为 `unknown` 表示还没有可用的执行记录。

## 添加 Agent

```bash
mini-trellis init --antigravity -y
mini-trellis doctor
```

在旧项目增装 Agent 时，安装程序会同步技能和 Hook 依赖的任务脚本与知识目录脚本。Antigravity 和 Trae 还需要锁和会话识别模块。缺失的脚本会补齐，已有脚本只有在内容与项目托管记录一致时才会自动更新。

如果需要更新的脚本有本地修改、缺少托管记录，或指定了 `--skip-existing`，安装程序会在增装前停止。先用 `mini-trellis refresh --dry-run` 核对路径，另存自定义改动，再运行 `mini-trellis refresh` 并重试增装。

审查新集成的项目与 Hook 信任提示。先前安装的宿主可能仍使用旧技能和 Hook，运行 `mini-trellis refresh` 可以一并更新。只预览某个平台的更新时，可使用对应参数，例如 `mini-trellis refresh --codex --dry-run`。

## 切换 OpenCode 协议

普通刷新保留已安装的协议。需要切换时先预览：

```bash
mini-trellis refresh --opencode --opencode-version 2 --dry-run
mini-trellis refresh --opencode --opencode-version 2
```

改为 `1` 可切回 V1。替换的插件资产需要保持未修改且由 manifest 管理，自定义或未托管入口会报告出来供检查。详见 [OpenCode 配置](agents_CN.md#opencode)。

## 从项目卸载

**卸载会删除整个 `.trellis/`，包含规范、调研、日志和 `.trellis/work/` 中的原生计划，以及受管集成文件。** 继续前先保存需要保留的知识和自定义配置。

```bash
mini-trellis uninstall --dry-run
mini-trellis uninstall
```

卸载前会检查未提交或被 Git 忽略的项目材料，包括放在 `.trellis/` 其他目录的 Markdown 计划。原位计划即使已解除会话关联，仍受这项检查保护。使用 0.5.0-rc.4 及后续版本时，交互卸载默认取消。直接回车保留文件，输入 `y` 才会确认删除。旧版的默认选项可能是删除，请先核对提示。发现未提交的项目材料时，脚本化的 `-y` 默认停止。

卸载前将需要保留的资料备份到 `.trellis/` 外，别漏掉被 Git 忽略的文件。只想移除全局 CLI 时，使用以下命令，项目文件会保留。

```bash
npm uninstall -g mini-trellis
```

已有 Trellis 的项目，应先按[迁移指南](migration_CN.md)转换，再使用 mini-trellis 的项目维护命令。
