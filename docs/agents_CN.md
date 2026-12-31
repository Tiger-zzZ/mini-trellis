# Agent 配置

以下能力对应 0.5.3。Codex、Claude Code 和 Antigravity 是目前重点维护的宿主，其他集成根据实际使用反馈持续改进。

<a id="capabilities"></a>
## 平台能力

<a id="task-continuity"></a>
### 怎样接回一份计划

用 0.5 初始化或刷新后，下列集成都提供 Plan、Task、remember、update-spec 和 session-insight，入口随宿主采用技能、命令或提示词。在任一宿主都可以把原 Markdown 计划路径交给 Task。Codex 和 Claude Code 取得可靠会话标识时，还能定位同一工作树里由你明确选过的计划。查进度还是继续执行，由当前请求决定。

| 宿主 | 五项能力入口 | 已选计划怎样恢复 |
| --- | --- | --- |
| Codex | 全部 | 项目 Hook 注册 `startup`、`resume`、`clear`、`compact`。Hook 获得信任后，启动、恢复和压缩后可以带回已选计划。 |
| Claude Code | 全部 | 项目 Hook 在启动、普通恢复（`resume`）和压缩后可带回已选计划。旧项目升级后请[检查并刷新集成](upgrade_CN.md#check-capabilities)。 |
| Antigravity | 全部 | SessionStart 给出知识入口，PreInvocation 可在压缩后提供交接线索。可让 Task 按目标查找或直接给出原路径。此宿主没有 `task_record` 会话绑定。 |
| 其余已接入宿主 | 全部 | 用目标或原路径接手，由 Task 读取原计划。 |

Codex 和 Claude Code 的 `clear` 都会跳过上一次选定的计划。原件缺失或不可读时保留原绑定。仅凭共享的 `.agents/skills/` 目录无法确定安装了哪些宿主。换到新会话或其他宿主时，共享原计划和它引用的文件。在同一项目里，Task 还能[按目标找回计划](case-find-plan_CN.md)。恢复提示只提供线索，执行前仍需打开原件，核对暂停条件和本次授权。[跨会话接手教程](case-handoff_CN.md)

### 项目知识和对话历史

| Agent | 初始化参数 | 知识入口 | 本地历史 | compact 交接 |
| --- | --- | --- | --- | --- |
| Claude Code | `--claude` | SessionStart，含 resume | 支持 | 当前会话与压缩边界 |
| Codex | `--codex` | 信任后的项目 Hook，含 resume | 支持 | 当前会话与压缩边界 |
| Cursor | `--cursor` | 本地 sessionStart 与技能 | — | 已保存的项目文档 |
| Trae IDE | `--trae` | 新会话 SessionStart 与技能 | — | 已保存的项目文档 |
| OpenCode V1 | `--opencode --opencode-version 1` | 插件 | 支持 | 手动选择会话 |
| OpenCode V2 | `--opencode` | 每次模型请求 | — | 已保存的项目文档 |
| Pi | `--pi` | 扩展与命令 | 支持 | 手动选择会话 |
| Oh My Pi (OMP) | `--omp` | 原生扩展与命令 | — | 已保存的项目文档 |
| Kiro CLI V3 / IDE 1.x | `--kiro` | SessionStart 与技能 | — | 已保存的项目文档 |
| DeepSeek Harness | `--dsh` | 项目说明与技能 | — | 已保存的项目文档 |
| MiniMax Code | `--mcode` | 技能与可选的 SessionStart | — | 已保存的项目文档 |
| CodeBuddy CLI / IDE | `--codebuddy` | SessionStart 与技能 | — | 已保存的项目文档 |
| ZCode | `--zcode` | 信任后的 SessionStart | — | 已保存的项目文档 |
| Google Antigravity | `--antigravity` | SessionStart、PreInvocation 和技能 | 支持 | 当前会话与压缩边界 |
| Factory Droid | `--droid` | SessionStart 与技能 | 支持 | 当前会话与压缩边界 |

“—”表示尚未解析该平台的原始对话。可以提供 Markdown/文本导出供 [session-insight](history_CN.md) 整理。同一仓库可组合多个初始化参数。

<a id="claude"></a>
## Claude Code

```bash
mini-trellis init --claude
```

从当前工作树的项目根目录启动 Claude Code，审查项目和 Hook 提示后再开新会话。从子目录直接启动时，Claude Code 可能没有加载根目录的 Hook。可在子目录运行 `mini-trellis doctor` 确认根目录。记录使用 `/mini-trellis:remember`。历史读取来自 Claude 的本地项目存储；compact 交接提供完整会话 ID 后，可使用 `mem context --platform claude` 查找。

[Claude Desktop 工作树会话](https://code.claude.com/docs/en/worktrees#worktree-sessions-from-the-desktop-app)可能从主工作树运行 Hook。从 0.5.3 起，Hook 会读取当前工作树的分支、项目知识和已选计划。当前工作树没有自己的 `.trellis/` 时，mini-trellis 跳过启动上下文注入。请在安装 Hook 的目录（通常是主工作树）[升级](upgrade_CN.md)。如果已用 npm 单独更新 CLI，请在该目录运行 `mini-trellis refresh --claude`。

## Codex

```bash
mini-trellis init --codex
```

1. 从项目根目录启动 Codex，审查项目信任提示。
2. 在 `/hooks` 中审查并批准项目 Hook。
3. 当前 Codex 版本要求显式开启时，在用户配置的 `[features]` 下启用 `hooks = true`。
4. 开启新会话，再运行 `mini-trellis doctor` 核对 `codex-runtime` 的时间。

安装的启动命令使用相对路径 `.codex/hooks/session-start.py`。从子目录启动时，命令可能找不到脚本。用 `mini-trellis doctor` 确认根目录，从那里重新开启 Codex。想留在当前会话时，可以让 Agent 直接读相关项目文件。

记录使用 `$mini-trellis-remember`。项目信任和 Hook 信任分别检查。更新后若 `/hooks` 显示声明变更，请重新审查。暂时不开启 Hook，也能让 Agent 直接查找并引用项目文件。读取历史时使用 `--platform codex`，并从 JSON 结果或 compact 提示中取得完整会话 ID。


<a id="cursor"></a>
## 在 Cursor 里

```bash
mini-trellis init --cursor -y
```

init 会写入 `AGENTS.md` 里的托管说明、`.cursor/skills/` 下的项目技能，以及只注册 `sessionStart` 的 `.cursor/hooks.json`。记录用技能 `mini-trellis-remember`。找回用 `mini-trellis mem recall`，摘录缺条件时再 `mem read`。

启动上下文从当前 Cursor 项目读取，即使启动环境还带有其他 Agent 的项目路径。

Cursor 本地 `sessionStart` 短入口已在 3.27.22 验证。确认整体使用效果时，新开会话并让 Agent 找回一条已保存的规则。短入口不可用时，也可以使用 `AGENTS.md` 和 `mem recall`。Cursor 托管云端不运行 `sessionStart`，自托管机器仍未验证。不解析 Cursor 对话历史。

第一次这样走：

1. 在项目根执行上面的 init。
2. 新开一个本地 Agent 对话。`mini-trellis doctor` 里 `cursor` 和 `cursor-trigger` 应为 ok。hook 还没在磁盘留下记录时，`cursor-runtime` 是 unknown。
3. 确认一条规则。让 Agent 更新已有主题；没有合适文件时再写一篇短 spec，然后使用 `mini-trellis-remember`。核对主题正文和知识目录条目。
4. 再开一个对话，对这条规则执行 `mem recall`。摘录里要还在条件和来源。

再次 init 或 refresh 会保留 `.cursor/hooks.json` 里不相干的 hook，也会保留用户写的 `version`。文件不是合法 JSON 或 hook 结构无效时，init 打印 `Skipped .cursor/hooks.json` 并留下原文件，refresh 停在 conflict。`doctor` 会对这些错误以及缺失的 mini-trellis `sessionStart` 注册报告 `cursor-config`。

| 看到什么 | 怎么处理 |
| --- | --- |
| Hooks 日志里没有加载项目 `sessionStart` | 打开的是含 `.cursor/hooks.json` 的项目根。 |
| `cursor-runtime` 为 unknown | 还没有成功的 hook 记录。开一轮本地 Agent 对话，再看 `.trellis/.runtime/hooks/cursor.json`。 |
| hook 成功了，模型却没有 recall 说明 | 根据 `AGENTS.md` 的项目入口，在新会话中明确要求执行 `mini-trellis mem recall`。 |
| `cursor-config` 警告 | 按详情处理：先修正 JSON 或 hook 结构错误；缺少注册时运行 `init --cursor` 补回。用户 hook 会保留。 |
| Cursor 托管云端 Agent | 不跑 `sessionStart`。仓库里的笔记还在，需要时自己 recall。 |

<a id="trae"></a>
## Trae IDE

```bash
mini-trellis init --trae
mini-trellis doctor
```

在 Trae 中打开项目，将目录设为可信，在「设置 → Hooks → 项目」启用「已配置的 Hooks」。审查 SessionStart 命令后开启新对话并发送第一条消息，再运行 `mini-trellis doctor` 检查 Hook 执行情况。初始化安装 `.trae/skills/` 下的五个项目技能，在 `.trae/hooks.json` 注册一个 SessionStart。使用 `/mini-trellis-remember` 保存确认的知识，在后续会话中通过 `mem recall`、`mem read` 找回项目文档。

Trae 当前文档中的 SessionStart 只对应新建会话（`source: startup`）。不解析 Trae 原始对话和压缩边界；跨会话复用依靠已保存的 Markdown。Trae 自带的项目记忆与已更新文档冲突时，按文档中的最新确认和更正记录核对当前规则。

重复 init 和 refresh 保留用户 Hook 与设置。Hook JSON 或结构无效时，在写入资产前停止更新。旧项目加装 Trae 时会更新所需的受管会话与锁模块；这些模块有本地修改时，需通过 refresh 审查更新。卸载移除 mini-trellis 的注册和技能，保留用户 Hook 与技能。

接入依据为 [Trae IDE Hook 合同](https://docs.trae.cn/ide_hook-configuration-reference)和[项目技能发现规则](https://docs.trae.cn/ide_skills)。

<a id="opencode"></a>
## OpenCode V1 与 V2

从 0.3.5 起，新项目默认 OpenCode V2，后续功能以 V2 为主。已有项目沿用已安装的协议。新安装不要求本机存在二进制，也不再询问协议：

```bash
mini-trellis init --opencode -y
```

若仍使用 V1 宿主，显式加 `--opencode-version 1`，作为旧版兼容选项。V1 使用 `.opencode/plugins/session-start.js`，V2 使用 `.opencode/plugins/mini-trellis/index.js`。短入口和知识写入规则共用。V2 在每个模型请求中提供短入口，不把它保存成用户消息，也不全量加载笔记。

| 机制 | V1 | V2 |
| --- | --- | --- |
| 插件注册 | 工厂函数返回 hooks | `id` / `setup(ctx)` 注册 hooks |
| 短入口注入 | `experimental.chat.messages.transform` 修改消息副本 | `ctx.session.hook("context")` 修改请求中的 system 上下文 |
| 项目定位 | 插件实例的 `directory` | 根据 session ID 取得实际会话目录 |

两者复用短入口生成和知识技能，都不把入口写入原始聊天记录。同一项目只启用一种插件协议；V1/V2 用户共用仓库时需要明确选择和切换，不支持两份入口同时活动。协议差异见[官方迁移说明](https://opencode.ai/v2/docs/build/plugins/migrate-v1/)。

普通 `refresh` 保留已安装协议，即使本机二进制已升级也不会静默切换。主动切换先看具体文件变更：

```bash
mini-trellis refresh --opencode --opencode-version 2 --dry-run
mini-trellis refresh --opencode --opencode-version 2
```

改为 `1` 可切回。只移除 manifest 证明未修改的旧托管入口；插件资产有本地修改或未托管时，切换在写入前停止，其他插件保留。项目 package.json 按结构合并，保留宿主固定的 SDK 版本和用户依赖；结构无效或 CommonJS 类型与 V2 不兼容时停止更新。两套入口并存会报告冲突。`doctor` 报告本机版本/插件协议不一致和最近 hook 结果，可在新会话中进一步检查 Agent 是否收到入口。

卸载保留共享的 `.opencode/package.json`，包括宿主或其他插件使用的 SDK 依赖。

协议目标为 V1 1.18.29、V2 2.2.0。V1 SQLite 读取器不解析 V2 的 `session_v2`/`session_message` 历史。`opencode-v2-history-unsupported` 表示这些对话被跳过，该告警只涉及 V2 对话来源。已保存的项目 Markdown 和 V1 历史仍可读取。

<a id="codebuddy"></a>
## CodeBuddy CLI 与 IDE

需要 0.3.5：

```bash
mini-trellis init --codebuddy -y
```

两端共用 `.codebuddy/settings.json` 和 `.codebuddy/skills/`，共同的记录入口是 `mini-trellis-remember` 技能。CLI 还会将 `.codebuddy/commands/mini-trellis/remember.md` 加载为 `/mini-trellis:remember`，正文由同一份共享说明生成。只需安装一次，写入规则相同。在 CodeBuddy 中按提示登录并审核项目/hook 信任；mini-trellis 不修改 API、模型或全局信任。修改 hook 配置后新开会话。

用 `mini-trellis-remember` 技能记录确认的结论（CLI 也可 `/mini-trellis:remember`），优先更新原主题。`mem recall`/`mem read` 可查已保存的项目知识；不解析 CodeBuddy 转录本。

重复 init/refresh 保留用户 hook、环境和权限。非法 JSON、settings 为数组/null、hook 分组或 matcher 无效时，先停止宿主更新，不覆盖原文件。`doctor` 报告注册缺失和最近运行错误；未观察到运行保持 unknown。



<a id="zcode"></a>
## ZCode（智谱/Z.ai）

安装与 Codex 共用的 `.agents/skills/` 项目技能，并在 `.zcode/config.json` 注册 SessionStart hook：

```bash
mini-trellis init --zcode -y
```

桌面版启动 ZCode App，在「设置 → 钩子」选择当前项目，审查 `.zcode/hooks/session-start.py` 后点击「信任」，随后开启新会话，载入项目知识入口。

独立 ZCode CLI 使用宿主显示的工作区路径运行：

```bash
zcode skills list --cwd . --json
zcode hooks trust review --workspace . --json
```

审查命令与脚本，再授予返回的 `hookDeclarationDigest` 并检查结果：

```bash
zcode hooks trust grant --workspace . --hook-digest <审查到的-hookDeclarationDigest>
zcode hooks trust status --workspace . --json
mini-trellis doctor
```

使用 `$mini-trellis-remember` 或同名技能记录已确认的决定。已有主题沿用原语言，如需按日期记录，journal 链接指向更新后的文件。`mini-trellis-session-insight` 通过 `mem recall`/`mem read` 找回项目知识，也可将提供的 Markdown/文本整理为项目文档。

compact 后，`AGENTS.md` 引导 Agent 继续读取同一份已保存知识与技能。ZCode 桌面 3.17.2 / core 0.17.1 在新会话启动时执行入口，compact 后沿用宿主提供的项目指引。

init 和 refresh 保留用户配置、hook 和其他技能。刷新改变 hook 声明后，在 ZCode 中重新审查。若 `.zcode/skills/` 已有同名技能，先移动或改名，再安装共享技能。`doctor` 显示项目注册与最近观察到的执行；信任状态通过 ZCode 钩子面板或 `trust status` 查看。

<a id="pi"></a>
<a id="pi-and-omp"></a>
## Pi / Oh My Pi (OMP)

使用 mini-trellis 0.3.8 或更新版本，按实际宿主选择：

```bash
# Pi
mini-trellis init --pi -y
pi

# Oh My Pi（OMP）
mini-trellis init --omp -y
omp
```

在项目根目录执行。Pi 使用 `.pi/extensions/`、`.pi/prompts/` 和共享的 `.agents/skills/`；OMP 使用原生 `.omp/extensions/`、`.omp/prompts/`、`.omp/skills/`。两者通过 `before_agent_start` 加载同一份简短记忆入口，OMP 会自动发现安装的资源。同一项目使用两者时，初始化加上 `--pi --omp`。

Pi 在支持时使用独立的系统提示段，OMP 将记忆入口放在单独的提示块中。两者在同一会话内复用入口，在下次提问前检查 `.trellis/index.md` 是否变化，压缩或切换会话后重新加载。只改了被引用文档的正文时，直接核对原文。

已有 mini-trellis 项目，使用新版本 CLI 更新宿主资源：

```bash
mini-trellis refresh --pi
# 在同一项目添加或更新 OMP：
mini-trellis refresh --omp
```

Pi 按宿主提示确认项目信任，安装或刷新后新开宿主会话。模型沿用各宿主的常规配置。在对话中可单独运行 `/mini-trellis-remember` 整理本次讨论，也可直接附上确认结论：

```text
/mini-trellis-remember 仅幂等回调自动重试，最多 3 次，首次延迟 427ms；非幂等回调需手动处理。
```

Agent 更新已有主题并回读核对，返回主题链接。下次会话直接询问“项目的回调重试规则是什么”，或在终端运行 `mini-trellis mem recall "回调重试"`。需要整理 Markdown/text 对话导出时，在对话中要求使用 `mini-trellis-session-insight`；维护长期约定时要求使用 `mini-trellis-update-spec`。

Pi 支持检索本地原始会话；OMP 的召回读取已保存的项目 Markdown，整理 OMP 对话时提供 Markdown/text 导出。宿主机制参考官方 [Pi 提示模板](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/prompt-templates.md)与 [OMP 资源发现](https://github.com/can1357/oh-my-pi/blob/v18.18.3/docs/extension-loading.md)。

<a id="kiro"></a>
## Kiro CLI 与 IDE

使用支持独立项目 Hook 的 Kiro CLI V3 或 IDE 1.x：

```bash
mini-trellis init --kiro -y
kiro-cli chat --v3
```

打开项目并按 Kiro 提示信任工作区。`.kiro/hooks/mini-trellis.json` 注册 SessionStart，`.kiro/skills/` 提供 remember、session-insight、update-spec、plan 和 task 技能。新会话载入简短项目入口；用 `/mini-trellis-remember` 保存已确认结论，后续通过 `mini-trellis mem recall <关键词>` 召回。compact 后通过 `AGENTS.md` 和 recall 继续读取已保存的项目知识。

`refresh --kiro` 更新项目资产，`doctor` 检查注册与最近执行。已有 Trellis 项目使用 `mini-trellis migrate`，将 Trellis 技能、Agent 配置和流程 Hook 替换为此项目入口。接入采用 Kiro 当前的[独立 Hook 格式](https://kiro.dev/docs/hooks/)与 [Agent Skills](https://kiro.dev/docs/skills/)。

<a id="antigravity"></a>
## Google Antigravity

在项目根目录安装，然后在 Antigravity App、CLI（`agy`）或独立 IDE 中打开该项目。

```bash
mini-trellis init --antigravity -y
mini-trellis doctor
```

与 Codex、ZCode 共用 `.agents/skills/` 中的 remember、session-insight、update-spec、plan 和 task。用 `/mini-trellis-remember` 保存决定，后续在新会话用 `mini-trellis mem recall <关键词>` 找到原项目约定。

项目的 `.agents/hooks.json` 在 `mini-trellis-session-start` 组中注册 `SessionStart` 和 `PreInvocation`。在 CLI 的 `/hooks` 或桌面端自定义面板核对该组，再开启新会话。`doctor` 显示注册与最近观察到的执行。

现行版本使用 `.agents/` 并支持 `SessionStart`。CLI 从 1.5.4 起提供 `cwd`，早期输入则根据挂载目录定位同一个已初始化项目。只识别 `.agent/skills` 或没有 `SessionStart` 的旧版，可以打开项目根目录，让 Agent 读取 `AGENTS.md` 或按文件路径使用共享技能。参见官方[技能](https://antigravity.google/docs/skills)与 [Hook](https://antigravity.google/docs/hooks) 说明。

对话压缩后，`PreInvocation` 提供一次交接提示，要求 Hook 输入包含 `hookEventName`，CLI 从 1.5.4 起提供该字段。运行 `mini-trellis mem context <conversationId> --platform antigravity` 可读取压缩前的对话。历史读取器依次检查 `ANTIGRAVITY_APP_DATA_DIR` 和 `~/.gemini/` 下的 `antigravity-cli`、`antigravity`、`antigravity-ide`。多工作区会话在每个所属工作区都可查到。为 search 或 context 加上 `--include-children` 可包含子会话。

仅注册了 SessionStart 的旧版可通过 `mini-trellis refresh --antigravity` 升级，添加 `--dry-run` 可预览。刷新保留已有 Hook 组和启用状态。旧自定义目录已有同名技能时，先移动或改名，再启用共享技能。

<a id="droid"></a>
## Factory Droid

```bash
mini-trellis init --droid -y
droid
```

两条命令都在项目根目录执行。初始化在 `.factory/skills/` 安装 remember、session-insight、update-spec、plan、task 五项技能，写入 Hook 脚本 `.factory/hooks/session-start.py`，并在项目当前生效的配置中注册 SessionStart（`startup|resume|clear|compact`）。新项目使用 `.factory/hooks.json`。如果该事件来自 `.factory/settings.json` 或旧版 `.factory/hooks/hooks.json`，就在原文件中更新。Hook 命令使用相对项目根目录的路径，因此请在项目根目录启动 `droid`。在 `/hooks` 中核对该项，再开启新会话。

记录使用 `/mini-trellis-remember`。本地历史读取自 `~/.factory/sessions/`。子 Agent 会话会标出父会话；注入的提醒、技能正文和界面提示不计入对话。compact 交接提示带有会话 ID，可用 `mini-trellis mem context <完整会话-id> --platform droid` 查找。

初始化和刷新保留用户的其他 Hook、显式置空的事件和 `hooksDisabled`。项目配置支持 JSONC 注释和 UTF-8 BOM。JSON 语法有误或 `SessionStart` 不是数组时，写入前会报错。`doctor` 检查注册是否覆盖四种会话来源，并用 `droid-runtime` 报告最近一次 Hook 执行。

<a id="minimax"></a>
## MiniMax Code

```bash
mini-trellis init --mcode
mini-trellis doctor
mcode
```

在项目根目录运行。已有 mini-trellis 的项目用 `mini-trellis init --mcode` 增加支持。

普通 `refresh` 根据 mini-trellis 专属技能或安装记录识别 MiniMax Code。项目自带的 `.minimax/hooks/session-start.py` 不会触发接入。显式运行 `init --mcode` 或 `refresh --mcode` 时，如果同名脚本属于用户，命令会停止并保留原文件。

Git 检出时可能把脚本的换行改成 CRLF。从 RC.4 开始，如果换行以外的内容与模板或安装记录一致，脚本可以进入常规刷新流程。先用 `mini-trellis refresh --dry-run` 查看清单。若提示覆盖，核对每个文件后再确认。

mini-trellis 在 `AGENTS.md` 中维护项目说明，并在 [MiniMax Code 的项目技能目录](https://github.com/MiniMax-AI/minimax-code/blob/main/docs/tui-capabilities.md#skill-directory-links) `.minimax/skills/` 安装五项技能。开启新会话后用 `/skills` 查看。用 `/mini-trellis-remember` 保存决定、`/mini-trellis-update-spec` 维护规范、`/mini-trellis-session-insight` 查找项目知识或整理 `/export` 导出的 Markdown。用 `/mini-trellis-plan` 制定计划。跨会话接续时，把原计划路径交给 `/mini-trellis-task`。

若要自动注入，请先审查 `.minimax/hooks/session-start.py` 和 `.minimax/hooks.json` 中的对应配置。在提供项目 Hook 设置的客户端里启用当前项目和 `mini-trellis-session-start`，再从项目根目录启动新的 `mcode` 会话。[这两项授权由 MiniMax Code 管理](https://github.com/MiniMax-AI/minimax-code/blob/83d6ef829e74471eef2ab0adfac9fad361c71967/packages/local-runtime-v2/src/service/hook-config/turn-hook-source.ts#L174-L202)。如果客户端没有相应开关，项目说明和五项技能仍然可用。mini-trellis 会保留原有用户设置。

SessionStart 发送简短的项目概况和知识目录。恢复同一会话时，内容没变就跳过，压缩或清空后重新发送。`mini-trellis doctor` 会检查注册情况并报告最近一次执行记录。下次会话能否执行，取决于宿主当前的授权。

技能目录可以链接到项目内的独立目录，请避开其他 Agent 的配置目录。`SKILL.md` 本身必须是普通文件。历史整理使用导出文件，不直接读取 MiniMax Code 的本地对话库。

同一目录中有非空的 `CLAUDE.md` 时，mcode 会[优先读取它](https://github.com/MiniMax-AI/minimax-code/blob/v0.8.5/packages/local-runtime-v2/src/service/turn-system/agent-host/preparation/static-prompt-reader.ts#L183-L192)。请在该文件中提示 Agent 读取 `AGENTS.md` 里的 mini-trellis 说明。初始化和 `doctor` 会提示这一情况，保留原文件。

mcode 0.8.x 对每个项目说明文件有 [32 KiB 的读取上限](https://github.com/MiniMax-AI/minimax-code/blob/v0.8.5/packages/local-runtime-v2/src/service/turn-system/agent-host/preparation/static-prompt-reader.ts#L240-L264)。若 `doctor` 提示文件过长，请把完整的管理块移到文件前部。

`mini-trellis mem recall` 和写日志的 `add_session.py` 可能需要 Shell 授权。非交互的 `mcode exec` 若返回 `PERMISSION_CONFIRMATION_UNAVAILABLE`，对应命令没有执行。先核对已经写入的主题，再在交互式 `mcode` 或支持审批的 ACP 客户端中确认剩余命令。

<a id="dsh"></a>
## DeepSeek Harness

```bash
mini-trellis init --dsh
```

安装内容包括 `.dsh/skills/` 和项目说明。通过 `mini-trellis-remember` 技能记录，需要项目知识时调用 `mem recall`。该平台没有项目级 SessionStart 集成，DSH 压缩转录格式暂未解析。
