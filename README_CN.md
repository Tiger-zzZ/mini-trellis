<h1 align="center">
  <a href="https://mini-trellis.github.io/zh/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/wordmark-dark.svg" />
      <img src="https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/wordmark-light.svg" alt="mini-trellis" width="400" />
    </picture>
  </a>
</h1>

<h2 align="center">把「为什么」也留在仓库里。</h2>
<p align="center">面向前沿编程 Agent 的轻量开源 Harness。</p>

<p align="center">
  <a href="https://www.npmjs.com/package/mini-trellis"><img src="https://img.shields.io/npm/v/mini-trellis?style=flat-square&amp;logo=npm&amp;logoColor=white&amp;labelColor=173f35&amp;color=28785e" alt="npm 版本" /></a>
  <a href="https://www.npmjs.com/package/mini-trellis"><img src="https://img.shields.io/npm/dm/mini-trellis?style=flat-square&amp;logo=npm&amp;logoColor=white&amp;label=downloads&amp;labelColor=173f35&amp;color=28785e" alt="npm 月下载量" /></a>
  <a href="https://mini-trellis.github.io/zh/docs/"><img src="https://img.shields.io/badge/docs-website-28785e?style=flat-square&amp;logo=readthedocs&amp;logoColor=white&amp;labelColor=173f35" alt="中文文档" /></a>
</p>

<p align="center"><a href="https://mini-trellis.github.io/zh/docs/"><strong>阅读文档</strong></a> · <a href="https://mini-trellis.github.io/zh/design/">架构设计</a> · <a href="https://mini-trellis.github.io/zh/benchmarks/">实验记录</a> · <a href="https://github.com/Tiger-zzZ/mini-trellis/blob/main/README.md">English</a></p>

<p align="center">
  <a href="https://mini-trellis.github.io/zh/design/">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/agent-harness-zh.png" />
      <img src="https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/agent-harness-zh.gif" width="1000" alt="模型选择实现路径，团队定下的验收和理由随代码流转。" />
    </picture>
  </a>
</p>

## 模型持续进化，知识持续复利。

如果明天的模型强上十倍，今天为 Agent 做的工程，还有多少值得留下？

它也许能想出更好的实现，却很难从一行代码里读出团队当初放弃了哪条路。**最值得留给下一个模型的，是项目付过的学费。**

mini-trellis 把决定、理由和验收依据写进仓库。下次改动触及同一个边界，Agent 能找到当时的原文，把它变成今天的一项检查。至于怎么实现，交给眼前最好的模型。

## 0.5 重构了检索和任务

![mini-trellis 架构。Agent 按需读取项目知识，沿原计划验证交付。新确认的长期结论回到原文，供下一个任务使用。](https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/harness-zh.svg)

**项目记忆，跨任务生效。** 启动时给 Agent 一张地图。工作中按需检索，沿引用回到原文，判断一条经验在今天还适不适用。约定变了，修订原来的那一条。你可以在 Git 里审阅它的每一次变化。

**一份计划，跨会话交付。** 目标还没定，用 Plan 谈清范围和验收。已经有计划，直接交给 Task。换一个会话，甚至换一个 Agent，仍然可以沿用原件，复用有效的验证结果，把剩下的工作做完。

**模型有选择，项目有标准。** 你决定什么叫完成。模型自己选择工具、步骤和实现。收尾时回到最初的目标，交出结果和依据。只有下个任务也会用到的新结论，才写回项目知识。

[设计取舍](https://mini-trellis.github.io/zh/design/) · [按场景选提示词](https://mini-trellis.github.io/zh/scenarios/) · [怎样衡量知识有没有用上](https://mini-trellis.github.io/zh/benchmarks/)

## 开始使用

准备好 Git、Node.js 18.17+ 和 Python 3.9+。已在用 Trellis 的项目请先看[迁移指南](https://mini-trellis.github.io/zh/migration/)。

以 Codex 为例，在 Git 仓库根目录运行以下命令，把 `your-name` 换成你的名字。

```bash
npm install -g mini-trellis
mini-trellis init -u your-name --codex
mini-trellis doctor
```

首次运行 `doctor` 时，可能还没有 Hook 执行记录。请在 Codex 中确认项目信任，在 `/hooks` 中审查并批准[项目 Hook](https://mini-trellis.github.io/zh/agents/#codex)，再开一个新会话。

**[0.5.0 发布说明](https://mini-trellis.github.io/zh/releases/v0.5.0/)**　已经在用 RC？在项目根目录运行 `mini-trellis upgrade --tag latest` 切回正式版。

重点维护 **Codex、Claude Code、Antigravity**。0.5 支持的宿主均可通过路径接手计划，会话恢复方式随宿主而异。

[第一次检索](https://mini-trellis.github.io/zh/first-run/) · [安装与宿主选择](https://mini-trellis.github.io/zh/install/) · [已有项目升级](https://mini-trellis.github.io/zh/upgrade/) · [宿主能力表](https://mini-trellis.github.io/zh/agents/#task-continuity)

---

[文档](https://mini-trellis.github.io/zh/docs/) · [FAQ](https://mini-trellis.github.io/zh/faq/) · [参与贡献](https://github.com/Tiger-zzZ/mini-trellis/blob/main/CONTRIBUTING_CN.md) · [AGPL-3.0](https://github.com/Tiger-zzZ/mini-trellis/blob/main/LICENSE) · [LINUX DO 讨论](https://linux.do/t/topic/3017334) · [设计手记 · 从 Trellis 到 mini-trellis](https://linux.do/t/topic/3430174) · [Star History](https://www.star-history.com/?repos=Tiger-zzZ%2Fmini-trellis&type=date&legend=top-left)
