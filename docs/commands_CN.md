# 命令与技能

请在项目根目录运行 `init`、`refresh` 等安装命令。只读的 `doctor` 也可从子目录运行。它会提示正在检查的根目录，遇到独立 Git 仓库或工作树就停止向上查找。`mini-trellis --help`、`<命令> --help` 和 `mini-trellis mem help` 显示当前安装版本的帮助。

## 项目命令

| 命令 | 用途 | 参数 |
| --- | --- | --- |
| `init` | 创建项目知识目录与 Agent 集成文件 | `-u, --user <name>`、平台参数、`-y`、`-f`、`-s` |
| `migrate` | 转换 Trellis 安装 | `--dry-run`、`-y`、`--opencode-version <version>` |
| `upgrade` | 更新全局 CLI，并刷新当前已初始化项目 | `--dry-run`、`--tag <标签或版本>` |
| `refresh` | 更新受管项目文件 | `--dry-run`、`--json`、平台参数、`--opencode-version <version>` |
| `doctor` | 检查配置、文件和最近的 Hook 记录。还能[定位缺失的受管入口和脚本](upgrade_CN.md#check-capabilities) | `--json` |
| `platforms` | 列出已配置的 Agent | `--json` |
| `uninstall` | 删除项目集成与整个 `.trellis/` | `--dry-run`、`-y` |

init 和 refresh 接受 `--claude`、`--codex`、`--cursor`、`--trae`、`--opencode`、`--pi`、`--omp`、`--kiro`、`--dsh`、`--mcode`、`--codebuddy`、`--zcode`、`--antigravity` 和 `--droid`。OpenCode 还可选 `--opencode-version 1|2`。

`init -u` 用于指定个人日志目录名。新项目运行 `init -y` 且未指定平台时，默认选择 Claude Code。`-s` 跳过已有文件，`-f` 覆盖已有文件。添加集成时建议使用普通 init 并检查提示。refresh 直接更新常规受管文件；需要覆盖确认时，列出文件并统一询问 `[y/N]`。详见[升级与刷新](upgrade_CN.md)。

**卸载会删除 `.trellis/` 中的全部知识，包括规范、调研和日志。** 请先备份，再检查 `uninstall --dry-run`。详见[升级与卸载](upgrade_CN.md)。

## 记忆命令

| 命令 | 读取内容 | 典型用途 |
| --- | --- | --- |
| `mem recall "查询"` | 默认查项目文档 | 查找决定或规则 |
| `mem read "ref" ["ref" ...]` | recall 引用指向的来源 | 展开一条或多条摘录 |
| `mem list` | 本地会话信息 | 选择会话 |
| `mem search "关键词"` | 本地对话正文 | 查找讨论 |
| `mem context <会话-id>` | 选定会话的轮次 | 阅读有限长度摘录 |
| `mem extract <会话-id>` | 整理后的对话 | 完整检查或导出会话 |
| `mem projects` | 已发现的本地项目 | 查找项目路径 |

<a id="mem-options"></a>
## 记忆命令参数

| 参数 | 适用命令 | 含义与默认值 |
| --- | --- | --- |
| `--cwd <path>` | recall、read、list、search、context、extract | 选择项目，默认当前工作目录 |
| `--source docs\|history\|all` | recall | 项目文档（默认）、已支持的本地对话、两者同查 |
| `--platform <name>` | recall、会话命令 | `claude`、`codex`、`opencode`、`pi`、`droid`、`antigravity` 或 `all`，默认 all |
| `--global` | list、search、context、extract | 包含所有项目；recall 不接受该参数 |
| `--since`、`--until` | 会话筛选 | 包含边界的日期范围，格式 `YYYY-MM-DD` |
| `--limit N` | recall、list、search、projects | 默认分别为 3、50、50、30 |
| `--grep "词项"` | context、extract | 按词项筛选轮次，多个词使用 AND |
| `--turns N` | context | 返回的命中轮次，默认 3 |
| `--around N` | context | 每条命中的相邻轮次，默认 1 |
| `--max-chars N` | recall、read、context | 输出预算，默认 3000 / 4000 / 6000 |
| `--continue <next>` | recall、read | 原查询翻页，或续读单个文档引用中未展示的原文 |
| `--successor` | read | 打开单个文档已核实的后继并返回新引用 |
| `--include-children` | search、context | 将 OpenCode V1、Droid 或 Antigravity 子会话合入父会话 |
| `--phase <name>` | extract | `brainstorm`、`implement` 或 `all`，默认 all |
| `--json` | 除 help 外的全部记忆命令 | 输出机器可读 JSON |

recall 的平台参数在 `--source history` 和 `--source all` 下筛选对话来源。日期参数用于会话命令，不筛选统一召回结果。read 读取选定项目中的引用。extract 不限制输出大小，也不使用 `--max-chars`。

```bash
mini-trellis mem recall "回调 重试" --limit 5 --max-chars 5000
mini-trellis mem list --platform codex --json --limit 10
mini-trellis mem context <完整会话-id> --platform codex --grep "重试" --turns 3
mini-trellis mem search "回调" --cwd /path/to/project
```

<a id="skills"></a>
## Agent 技能

这些是在编程 Agent 中使用的技能入口。

| 技能 | 用途 |
| --- | --- |
| `mini-trellis-remember` | 将已确认的更正、调研发现或项目介绍写回所属原文，按需记录有追溯价值的日志。 |
| `mini-trellis-plan` | 调查项目现状，澄清范围并形成有验收条件的计划。 |
| `mini-trellis-task` | 按原计划查进度、执行、验收与交接。也可按目标查找和只读盘点。[示例](using_CN.md#follow-a-plan) |
| `mini-trellis-update-spec` | 维护长期契约和索引。已有 docs 承载契约时直接维护原文。 |
| `mini-trellis-session-insight` | 查项目资料和历史依据，按要求整理选定对话。也可只读检查冲突、重复和断链。 |

### 用已安装的脚本查找计划

直接请 Agent 按名称或编号找计划。`mem recall` 查文档时跳过 `.trellis/work/`。文档无命中且输出空间足够时，结果会给出 `scopeHint`。强匹配的文档也可能是已否决的提案，需打开原文核对更正和批准记录。

第一次建计划前，项目里可能还没有 `.trellis/work/`。此时 `list` 返回 `not_found`，不会创建目录。已经有计划时，先确认当前项目根目录和计划的实际位置。

想缩小范围时运行 `python3 .trellis/scripts/task_record.py list --match "METER-Q7"`。它在路径和正文里逐字查找，忽略大小写，也会检查被 Git 忽略的计划。结果可给出命中行 `match_line`。游标保留查询词，换词请从头查。即使当页无命中，`truncated: true` 仍表示有后续目录项。

在项目根目录运行 `python3 .trellis/scripts/task_record.py list`。每批检查最多 100 个目录项，跳过的文件也计入。结果较长时可能提前分页。若 `truncated` 为真，把返回的 `next_cursor` 原样填入 `python3 .trellis/scripts/task_record.py list --cursor "<next_cursor>"`。宿主截断 JSON 时，保留原来的分页参数，加上 `--limit 10` 缩小批次重读，范围为 1–100。

游标会检查工作目录是否有变化。遇到 `directory_changed`，丢弃已经拼出的清单，从头重查一次。若仍有变化，说明尚未核实的范围。旧版脚本使用 `next_offset` 和 `--offset N`，这种方式不检查两批之间的目录变化。两种方式都不能锁定计划正文。每批都要检查 `issues`，按原路径合并结果，打开原件核对最新目标和条件。首个非空行最多展示 320 个字符，`first_line_truncated` 表示内容不全。列表无需会话 ID，也不改变绑定。[Task 如何判读结果](using_CN.md#follow-a-plan)

在 Codex 用 `python3 .trellis/scripts/task_record.py selected --host codex` 查看选定原件。Claude Code 换成 `--host claude`。`whole_plan` 表示命令返回了整份短计划。启动提示先给知识入口和恢复指引留出空间，放得下整份计划才附上正文。`excerpt_omitted` 为真时，按返回的路径读原件。选定和恢复计划都会校验原件的 UTF-8 编码。即使省略预览，恢复时仍会通读原件定位章节。`current_lines` 可指向常用标题段，其他布局可能给出开头的 `opening_lines`。两者均为可选的定位提示，行号从 1 起，含首尾。`line_count` 是原件总行数。可选的 `section_lines` 给出最后至多八个一、二级标题的行号，仅供定位。若工具输出提前结束，分段核对后面的变更、暂停条件和验收结果。无法读全时，指出尚未核实的部分。文件变更后重新定位。

### 各宿主保存入口

| Agent | 记录入口 |
| --- | --- |
| Claude Code / OpenCode | `/mini-trellis:remember` |
| Codex / ZCode | `$mini-trellis-remember` 或同名技能 |
| Pi / OMP / Kiro / Antigravity / Droid / Trae / MiniMax Code | `/mini-trellis-remember` |
| Cursor / DeepSeek Harness | `mini-trellis-remember` 技能 |
| CodeBuddy | 同名技能；CLI 也支持 `/mini-trellis:remember` |

其他技能可以在请求中按名称指定。各平台配置见 [Agent 配置](agents_CN.md)。
