# 检索与召回

查找项目问题的依据时使用 `recall`；需要定位一段具体对话时，使用 `search`、`list` 和 `context`。

## 查找来源并展开

```bash
mini-trellis mem recall "回调重试次数"
mini-trellis mem read "<ref-from-recall>"
```

`recall` 默认查项目文档。查原话或否决理由用 `--source history`，文档和对话一起查用 `--source all`。

`recall` 默认每页最多三条，输出预算为 3,000 字符，包含引用和状态。`read` 整批共用 4,000 字符。用 `--limit` 调整查询每页的条数，用 `--max-chars` 调整两个命令的输出预算。所有符合来源规则的文档仍可参与搜索。

以下是输出形态示例：

```text
[doc] .trellis/spec/backend/callbacks.md:1  § 支付回调规则  weak
  ref: <ref-from-recall>
  回调失败后最多重试四次，永久错误只尝试一次。
```

使用时复制实际返回的 `ref`。同一份文档的命中可显示两处相关章节及原文行号，`read` 用同一引用展开这两处，并提示来源是否已变化。嵌套 Markdown 章节的摘录会保留上级标题，并在预算内附上引言。归档和被替代的状态会保留到 `read`。参见[决定变化后](writing-notes_CN.md#changed-decisions)。

### 继续查找和读取

| 还缺什么 | 下一步 |
| --- | --- |
| 更多查询结果 | `mini-trellis mem recall "回调重试次数" --continue "<next>"` |
| 读过一份文档后仍缺少的原文 | `mini-trellis mem read "<ref>" --continue "<next>"` |
| `superseded_by` 指向的现行规则 | `mini-trellis mem read "<old-ref>" --successor` |

文本输出会提示下一步参数。使用 JSON 时，查询翻页取顶层的 `next`，保持原查询、项目和来源选项。续读一份文档时，取 `reads[i].next` 和同一条的 `ref`。续读从命中后的未读处开始，再回到前面的遗漏部分。返回原文的起点为 `offset`，按 UTF-16 代码单元计。若出现 `unreadFrom`，从输入引用列表的这个下标起重新提交剩余引用，下标从 0 开始。连一条引用都放不下时再调大输出预算。

来源不变时，重复同一请求得到同一页。查询翻页会重新检查当前来源。若结果、顺序或已核实的后继原文发生变化，去掉 `--continue` 重新查询。即使后继没有命中查询词，也会核对其版本。每次读取都会核对来源和版本。通过 Markdown 链接发现的文档，还会核对链接所在的原文和该链接。看到 `changed` 时重新查询定位。旧的间接引用缺少路径线索时，可能需要重新发现来源，`ref-scope-unverified` 表示本次未能核实。

直接展开旧引用仍读旧原文。`--successor` 沿已核实的替代关系返回现行原件和新引用，之后用新引用续读。即使整体扫描不完整，也可以直接核对已知后继。`lineageFault: bounded` 表示核验未完成，`missing-target` 表示目标缺失或被排除。出现循环时不会选定现行规则。

可按业务编号查找，例如 `P0-3`。支持全角写法与常见句尾标点，只有 `P0-30` 时不会当成 `P0-3` 的精确命中。有区分作用的单字和数字可以保留在查询中。覆盖相同查询词时，检索会看是否有小节标题完整匹配、项目指南或规范是否有正文依据，以及关键词是否集中在同一节。要查某份历史材料，直接使用其路径。采用规则前核对来源和适用版本。

例如，“合作方回执”下有一节叫“自动投递”。召回可以把上级标题和当前小节放在一起匹配，同级小节各自判断。Markdown 链接在这项比较中只计入可见文字。

用词不同的记录也可能因链接原文而出现。`relatedTo` 给出它引用的文档。指向父标题的链接也包含该标题下的子节。同一节的多条引用可能并列显示。相邻两次会话引用同一章节时，第二段摘录可能显示后一条记录。采用更正前需核对双方的对象和条件，单凭链接不能认定替代关系。

`excerptTruncated` 表示摘录只展示了部分原文，缺条件时展开该引用。`successorExcerptOmitted` 表示后继正文无法完整放下，可用 `--successor` 或直接打开 `supersededBy`。为保留引用和依据，标题和匹配词列表可能先省略。`omittedTerms` 是省略的匹配词数。

<a id="sources"></a>
## 文档来源

| 位置 | 发现范围 |
| --- | --- |
| `.trellis/spec/`、`research/`、`workspace/` | Markdown，包括被 Git 忽略的项目知识 |
| 仓库根目录 | `README*.md`、`AGENTS.md`、`CLAUDE.md` |
| `docs/` 和 `doc/` | Markdown 与 MDX，按文本读取 |
| 相对 Markdown 链接 | 在仓库内进行一层有限扩展 |

根 README 可以通过 `notes/%E7%BB%93%E8%AE%BA.md`、`notes/结论%201.md` 或 `<notes/结论 1.md>` 这样的地址链接文件。发现与 `read` 使用同一套地址解析。移除唯一有效链接后，旧引用不能再展开目标正文。仅在 `.trellis/index.md` 加入导航不会把子包纳入扫描。[日志关联](writing-notes_CN.md#journal-links)另有范围。

普通文档遵循 `.gitignore`。运行状态、脚本、疑似密钥文件和依赖目录被排除。在 `docs/`、`doc/` 和表中列出的三个知识目录内，`build`、`dist`、`out` 和 `coverage` 可以是文档主题。通过链接指向项目其他位置的这些构建产物目录时，仍不纳入检索。检索分批检查目录和链接，只为选中的结果生成摘录。扫描中断或来源无法读取时，按告警处理后重新查询。已有结果仍可翻页，翻页期间保留覆盖不完整的提示。

本地对话读取支持 Claude Code、Codex、OpenCode V1、Pi、Factory Droid 和 Antigravity，平台差异见 [Agent 配置](agents_CN.md#capabilities)。

Codex 历史可直接读取 `~/.codex/sessions/` 和 `~/.codex/archived_sessions/` 中的 `.jsonl` 和 Zstandard 压缩的 `.jsonl.zst`。先按项目筛选，再为同一会话选择副本。活动目录优先于归档目录，同名文件优先读可用的明文。只要引用对应的对话没有变化，压缩或归档后仍可展开原引用。

整份文件不可读时，`recall` 标记 `incomplete` 并保留其他命中。读到部分记录后解码失败时，保留已读记录并提示 `history-gap`。如果 JSON 输出超出字符预算，`recall` 和 `read` 会先按原因汇总同类告警，再按需缩短本页。标准错误输出保留完整明细。

<a id="maintenance"></a>
## 检查变更影响和历史依据

```bash
mini-trellis mem related docs/payments.md
mini-trellis mem related docs/payments.md --query "签名 订单" --json
mini-trellis mem related --query "签名 订单"
mini-trellis mem journal --developer alex
mini-trellis mem journal --developer alex --volume 2 --session 47
```

从项目相对路径开始，文件已移走也能查谁还在引用旧路径。`related` 检查双向 Markdown 行内链接、目录条目、反引号里的准确路径和显式替代关系。也可以传入代码文件路径，找出引用它的文档。

检查范围包括以上文档来源、`.trellis/index.md`、`.trellis/work/*.md` 和 `.trellis/work/*/task_plan.md`。点名 `packages/sdk/README.md` 等项目内 Markdown 文件时，本次检查也会纳入该文件。普通文档的排除规则仍然有效，当前任务和普通召回范围保持不变。

用 `--query` 查找同一文件中多处匹配的段落。段落可以沿用上级标题的语境。不同列表项、表格行和日志事件分别匹配。查询使用可见的链接文字，仅在隐藏网址中出现的词不作为主题依据。按项目路径可查引用。

以项目文档作为依据时，先检查是否有指向它的更正。内部笔记可用相对 Markdown 链接指向原文，项目文档无需补字段或回链。草案也能引用同一段，采用前须核对决定和适用范围。

检查 research 时还会标出最大的章节和每份匹配文件中最长的相同段落（`same-passage`）。按行号对照两边的原文，核对版本、范围和确认状态。

| 结果 | 建议核对 |
| --- | --- |
| `missing` | 找不到本地路径，检查文件是否移动 |
| `unchecked` | 目标超出检查范围或无法核实 |
| `check-heading` | 对照原始标题及渲染器核实锚点 |
| `cycle` | 顺着替代声明检查循环 |

对于 `superseded_by`，`target` 是直接引用，`supersededBy` 是经过核对的替代链终点。后续路径无法核实时，按 `lineageFault` 回查原声明。后继缺失或未经核对时，无法据此确认现行规则。

`journal` 从最近的日志原卷开始读。只有一个开发者目录时可省略 `--developer`。按路径和行号回到完整记录。命令读到足够展示本页并确定下一条的位置就停止。浏览可直接从原卷重建，记录和故障恢复仍需保留完整历史表。

两个命令只读。保持查询范围，用 `--continue "<next>"` 翻到更早的记录或更多引用。追加日志后，仍从第一条未读记录接续。若该位置或检查结果发生变化，去掉续页参数重查。出现 `incomplete` 时核对告警。引用过长时，`related` 会保留来源路径和行号，标记 `detailsOmitted`，仍可继续翻页。打开原文对应行查看完整引用。若状态和定位信息也放不下，可提高 `--max-chars`。日志事件边界存疑时，按提示核对原卷对应行。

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

`mem projects` 列出已发现的项目路径。文本输出可能缩短会话 ID，查询上下文时从 JSON 结果复制完整 ID。ID 有歧义时，根据提示进一步限定项目和平台。`context --grep` 对全半角和编号边界使用与 `recall` 相同的判断，多个空格分隔的词须在同一轮中出现。

<a id="compact"></a>
## compact 之后

Claude Code、Codex、Factory Droid 和 Antigravity 的 compact 交接提示可以携带当前会话 ID。按提示执行命令，并使用对应平台参数：

```bash
mini-trellis mem context <完整会话-id> --platform codex
```

未指定 `--grep` 时，存在压缩边界的会话会返回最近一次压缩前的有限轮次。更早的条件可以用 `--grep "关键词"` 定位。压缩摘要被排除在关键词匹配和相邻摘录之外。Codex 在下一条用户消息开始时交付 compact 提示。

OpenCode V1 和 Pi 需要先用 `mem list` 选定会话，再以完整 ID 调用 `context`；它们提供历史查找，尚无精确 compact 边界交接。其他 Agent 可以通过 `recall` 继续使用已保存的项目文档。

## 理解结果状态

- `truncated` 表示有命中或正文尚未展示。检查 `next` 和 `excerptTruncated`。即使首屏还有空间，相关性较弱的结果也可能从下一页开始。
- `incomplete` 表示本次选择的来源有部分未能扫描。`source` 给出本次范围。
- `history-gap` 告警表示已读取的历史有内容缺失，例如压缩前的助手回复、加密载荷或损坏的记录。`incomplete` 为假时也要检查告警，空结果只能说明在可用资料中未找到。
- `session-history-missing` / `session-history-unreadable`：未找到选定历史，或文件无法读取。
- `opencode-v2-history-unsupported`：已跳过 V2 对话；项目文档和 V1 历史仍可检索。

接下来可查阅[命令参数](commands_CN.md#mem-options)或[故障排查](troubleshooting_CN.md)。
