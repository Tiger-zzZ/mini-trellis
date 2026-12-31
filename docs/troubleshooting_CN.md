# 故障排查

先确认项目目录和安装版本，再分别检查配置与实际召回结果。

```bash
mini-trellis --version
mini-trellis doctor
mini-trellis platforms --json
```

## 安装与 Hook

| 检查结果 | 下一步 |
| --- | --- |
| `legacy-trellis` | 检查 `mini-trellis migrate --dry-run`，按[迁移指南](migration_CN.md)处理。 |
| `legacy-task-links` | 已归档的任务仍有链接指向旧位置。用 `mini-trellis migrate --dry-run` 预览，再按[已迁项目检查](migration_CN.md#repair)修复。 |
| `project-root` | 在提示的根目录启动 Agent。从子目录调用相对路径的 Hook 时，可能在写入记录前就失败。请勿在子目录重复初始化。 |
| `memory-layer` | 检查项目根目录和本地 `.trellis/`。若它是软链接，先确认目标工作树，启动 Hook 会跳过这类链接。缺少安装时再初始化。 |
| `instructions` | 若 `AGENTS.md` 没有管理块，用 `init` 添加。若标记缺失、重复或顺序错误，先备份文件，再按[升级指南](upgrade_CN.md)手动修复边界。 |
| 未配置平台 | 用实际使用的 Agent 参数运行 init。 |
| `<host>-runtime: unknown` | 记录缺失、不可读、宿主不符，或启动文件比记录更新。查看提示中的文件和时间，检查宿主的信任提示，从根目录开启新会话后再查。 |
| `<host>-runtime: warn` | 阅读具体错误，检查提示中的脚本或配置。 |
| `task-search` | 项目脚本可能还不支持 `list --match`。先用 `list` 查找并核对原件。用 `mini-trellis refresh --dry-run` 预览更新。 |
| `knowledge-catalog` | 直接读项目索引或相关文件。用 `mini-trellis refresh --dry-run` 预览缺失脚本的修复。 |
| `task-compatibility` | 项目仍在用旧的 `task_record.py`。Python 3.15 下可能出现 `PureWindowsPath.is_reserved` 报错。升级 CLI 后，在每个项目运行 `mini-trellis refresh --dry-run`，检查后执行 `mini-trellis refresh`，再运行 `mini-trellis doctor`。 |
| `codex-config` / `claude-code-config` / `pi-config` | 先修正提示的 JSON 格式或配置项。若缺少注册，用 `refresh --dry-run` 预览修复。更新后复查宿主信任。 |
| `cursor-config` | 修正 JSON/Hook 结构，或通过 init 补回缺失的 sessionStart 注册。 |
| `kiro-config` | 检查 `.kiro/hooks/mini-trellis.json` 与 SessionStart 注册，用 `mini-trellis refresh --kiro --dry-run` 预览更新。 |
| `zcode-config` / `zcode-trust` | 检查项目 Hook 注册，在 ZCode 钩子面板或 CLI 中审查信任。 |

`doctor --json` 中的 `okScope: "setup"` 表示 `ok` 只检查安装是否有阻塞。`hookExecution` 列出各已识别 Hook 的执行证据，`modelUse: "unverified"` 表示仍需从回答中验证模型是否采用了规则。即使显示 `ok`，也要核对时间是否对应刚开启的会话。该检查不读取宿主的信任设置。配置文件仅修改了其他字段也可能触发重新核对。`deduped` 表示相同上下文已跳过，输出可为零。启动信息中的 `Git: unavailable` 或 `changes unknown` 表示无法确认状态，有需要时在该工作树核对 `git status`。

验证时，让 Agent 找到一条项目特有的规则，给出原文件和适用条件。即使 Hook 没有运行，仍可直接查项目文档。

## 已保存的笔记没有出现在结果里

1. 确认文件已保存，正文包含预期词项。
2. 在正确仓库执行 recall，或通过 `--cwd` 指定项目。
3. 检查[文档发现范围](recall_CN.md#sources)，以及普通文档是否被 `.gitignore` 排除。
4. 阅读 `incomplete` 告警；结果被截断时调整 `--max-chars`。
5. 尝试使用来源中明确的标识符、路径或短语。

平台参数筛选对话来源，项目文档仍参与搜索。原始历史暂不支持的平台，可以提供文本导出交给 [session-insight](history_CN.md)。

## 无法读取会话

在目标项目使用 `mem list --platform <name> --json`，复制完整 ID，并在 `mem context` 中指定相同平台。会话属于其他项目时，使用 `--cwd` 选择该项目。

`session-history-missing` 可能表示记录尚未落盘；`session-history-unreadable` 表示读取失败；`opencode-v2-history-unsupported` 表示跳过了 V2 来源。先查看具体告警，再决定如何调整查询。

## 刷新或迁移提示冲突

备份自定义内容，检查报告中的具体路径。refresh 列出需要覆盖的文件并统一询问 `[y/N]`；输入 `N`、回车或遇到 EOF 时，项目文件保持原样。`--json` 或非交互运行报告需要确认的覆盖时，在终端运行 refresh 完成确认。详见[升级与刷新](upgrade_CN.md)。迁移遇到目标路径冲突或支持平台的无效配置时会停止；需要移动或改名的主题，先检查正文再处理。完成后重新执行 `--dry-run`，确认变更后应用。

## 提交问题反馈

提供 mini-trellis 版本、Agent 及版本、操作系统、执行命令、预期结果、实际输出和相关 `doctor` 诊断。移除凭据与私有对话内容，优先给出最小来源片段或可复现示例。

[提交 Issue](https://github.com/Tiger-zzZ/mini-trellis/issues)。
