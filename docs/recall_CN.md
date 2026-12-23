# 检索与召回

查找项目问题的依据时使用 `recall`；需要定位一段具体对话时，使用 `search`、`list` 和 `context`。

## 查找来源并展开

```bash
mini-trellis mem recall "回调重试次数"
mini-trellis mem read "<ref-from-recall>"
```

`recall` 默认查项目文档。查原话或否决理由用 `--source history`，文档和对话一起查用 `--source all`。

`recall` 默认最多返回三条命中，标准输出预算为 3,000 字符，包含引用和状态。`read` 的整批输出预算为 4,000 字符。两者均可使用 `--max-chars`，`recall` 还支持 `--limit`。

以下是输出形态示例：

```text
[doc] .trellis/spec/backend/callbacks.md:1  § 支付回调规则  weak
  ref: <ref-from-recall>
  回调失败后最多重试四次，永久错误只尝试一次。
```

使用时复制实际返回的 `ref`。同一份文档的命中可显示两处相关章节及原文行号，`read` 用同一引用展开这两处，并提示来源是否已变化。嵌套 Markdown 章节的摘录会保留上级标题，并在预算内附上引言。归档和被替代的状态会保留到 `read`。参见[决定变化后](writing-notes_CN.md#changed-decisions)。

RC.2 按已有引用核对文件和来源。对一层 Markdown 链接产生的新引用，`read` 会检查来源文档及其中的链接。后来加入的无关资料不会占用这条定位路径的发现预算。旧的间接引用缺少来源线索时，仍按原有预算查找；出现 `ref-scope-unverified` 表示这次未能核实其来源资格。

对显式 `superseded_by` 路径，RC.2 会在扫描未到达后继时按文档来源规则定位核对。整体检索仍可能为 `incomplete`，同时给出当前后继。来源尚未核实报告 `lineageFault: bounded`，目标缺失或被排除则报告 `missing-target`。

RC.3 可按业务编号查找，例如 `P0-3`。支持全角写法与常见句尾标点，只有 `P0-30` 时不会当成 `P0-3` 的精确命中。有区分作用的单字和数字可以保留在查询中。覆盖相同查询词时，有正文依据的主题可以优先于重复日志和仅命中标题或链接文字的索引。要查某份历史材料，直接使用其路径。采用规则前核对来源和适用版本。

摘录优先展示命中的章节，有余量时再补充相邻段落。文档未完整展开时，按返回的路径和定位行核对原件，尤其注意其他段落的限制。先保留匹配项和引用，再用剩余空间完整展示尚未返回的后继正文。放不下时，`successorExcerptOmitted` 与 `truncated` 会提示正文省略，按 `supersededBy` 打开现行原件。已存在但超过文件读取预算的后继返回 `bounded`。展开旧引用仍会读取旧文档。

<a id="sources"></a>
## 文档来源

| 位置 | 发现范围 |
| --- | --- |
| `.trellis/spec/`、`research/`、`workspace/` | Markdown，包括被 Git 忽略的项目知识 |
| 仓库根目录 | `README*.md`、`AGENTS.md`、`CLAUDE.md` |
| `docs/` 和 `doc/` | Markdown 与 MDX，按文本读取 |
| 相对 Markdown 链接 | 在仓库内进行一层有限扩展 |

RC.2 支持从根 README 通过 `notes/%E7%BB%93%E8%AE%BA.md`、`notes/结论%201.md` 或 `<notes/结论 1.md>` 这样的地址链接文件。发现与 `read` 使用同一套地址解析。移除唯一有效链接后，旧引用不能再展开目标正文。仅在 `.trellis/index.md` 加入导航不会把子包纳入扫描。[日志关联](writing-notes_CN.md#journal-links)另有范围。

普通文档遵循 `.gitignore`。运行状态、脚本、疑似密钥文件和依赖/构建目录被排除。发现过程设有文件数量、大小、深度和时间限制，部分搜索会通过告警与 `incomplete` 标明。

本地对话读取支持 Claude Code、Codex、OpenCode V1、Pi、Factory Droid 和 Antigravity，平台差异见 [Agent 配置](agents_CN.md#capabilities)。

Codex 历史可直接读取 `~/.codex/sessions/` 和 `~/.codex/archived_sessions/` 中的 `.jsonl` 和 Zstandard 压缩的 `.jsonl.zst`。先按项目筛选，再为同一会话选择副本。活动目录优先于归档目录，同名文件优先读可用的明文。只要引用对应的对话没有变化，压缩或归档后仍可展开原引用。

整份文件不可读时，`recall` 标记 `incomplete` 并保留其他命中。读到部分记录后解码失败时，保留已读记录并提示 `history-gap`。如果 JSON 输出超出字符预算，`recall` 和 `read` 会先汇总同类历史告警，再按需缩减结果。文件级明细仍可在标准错误输出中查看。

## 选择有效查询词

当前上下文不足时，先按 `.trellis/index.md` 打开相关正文。如果非零命中仍然缺条件、互相冲突或不相关，可以展开相关引用，或依据项目叫法、笔记语言改写一次。证据足够就停止。

使用资料中出现的词或标识符，例如“回调重试次数”、API 名称或文件名。宽泛查询效果不佳时，换成模块中更有辨识度的词。中文连写时，正文有多个词匹配的笔记可以排在同名标题前。命中强度表示字面匹配程度，依据摘录里的条件和来源状态判断规则是否适用。查旧资料时可使用明确的路径或标识符。

## 定位一段对话

```bash
mini-trellis mem search "回调 重试" --platform claude
mini-trellis mem list --platform claude --json --limit 10
mini-trellis mem context <完整会话-id> --platform claude --grep "重试"
```

会话命令默认限定当前项目。使用 `--cwd /path/to/project` 选择其他项目，或在会话命令中用 `--global` 扩大范围。`recall` 始终按项目检索，不接受 `--global`。平台参数在 `--source history` 和 `--source all` 下筛选对话来源。

`mem projects` 列出已发现的项目路径。文本输出可能缩短会话 ID，查询上下文时从 JSON 结果复制完整 ID。ID 有歧义时，根据提示进一步限定项目和平台。RC.3 的 `context --grep` 对全半角和编号边界使用与 `recall` 相同的判断，多个空格分隔的词须在同一轮中出现。

<a id="compact"></a>
## compact 之后

Claude Code、Codex、Factory Droid 和 Antigravity 的 compact 交接提示可以携带当前会话 ID。按提示执行命令，并使用对应平台参数：

```bash
mini-trellis mem context <完整会话-id> --platform codex
```

未指定 `--grep` 时，存在压缩边界的会话会返回最近一次压缩前的有限轮次。更早的条件可以用 `--grep "关键词"` 定位。压缩摘要被排除在关键词匹配和相邻摘录之外。Codex 在下一条用户消息开始时交付 compact 提示。

OpenCode V1 和 Pi 需要先用 `mem list` 选定会话，再以完整 ID 调用 `context`；它们提供历史查找，尚无精确 compact 边界交接。其他 Agent 可以通过 `recall` 继续使用已保存的项目文档。

## 理解结果状态

- `truncated`：实际内容或命中数量超过返回条数或输出预算。
- `incomplete` 表示本次选择的来源有部分未能扫描。`source` 给出本次范围。
- `history-gap` 告警表示已读取的历史有内容缺失，例如压缩前的助手回复、加密载荷或损坏的记录。`incomplete` 为假时也要检查告警，空结果只能说明在可用资料中未找到。
- `session-history-missing` / `session-history-unreadable`：未找到选定历史，或文件无法读取。
- `opencode-v2-history-unsupported`：已跳过 V2 对话；项目文档和 V1 历史仍可检索。

接下来可查阅[命令参数](commands_CN.md#mem-options)或[故障排查](troubleshooting_CN.md)。
