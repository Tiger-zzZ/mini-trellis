<h1 align="center">
  <a href="https://mini-trellis.github.io/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/wordmark-dark.svg" />
      <img src="https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/wordmark-light.svg" alt="mini-trellis" width="400" />
    </picture>
  </a>
</h1>

<h2 align="center">Keep the why with the code.</h2>
<p align="center">A lightweight, open-source harness for frontier coding agents.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/mini-trellis"><img src="https://img.shields.io/npm/v/mini-trellis?style=flat-square&amp;logo=npm&amp;logoColor=white&amp;labelColor=173f35&amp;color=28785e" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/mini-trellis"><img src="https://img.shields.io/npm/dm/mini-trellis?style=flat-square&amp;logo=npm&amp;logoColor=white&amp;label=downloads&amp;labelColor=173f35&amp;color=28785e" alt="npm downloads per month" /></a>
  <a href="https://mini-trellis.github.io/docs/"><img src="https://img.shields.io/badge/docs-website-28785e?style=flat-square&amp;logo=readthedocs&amp;logoColor=white&amp;labelColor=173f35" alt="Documentation website" /></a>
</p>

<p align="center"><a href="https://mini-trellis.github.io/docs/"><strong>Documentation</strong></a> · <a href="https://mini-trellis.github.io/design/">Architecture</a> · <a href="https://mini-trellis.github.io/benchmarks/">Experiments</a> · <a href="https://github.com/Tiger-zzZ/mini-trellis/blob/main/README_CN.md">简体中文</a></p>

<p align="center">
  <a href="https://mini-trellis.github.io/design/">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/agent-harness-en.png" />
      <img src="https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/agent-harness-en.gif" width="1000" alt="A model traces its own route while the project carries the decision into the next change." />
    </picture>
  </a>
</p>

## Models evolve. Knowledge compounds.

If tomorrow’s model were ten times more capable, how much of today’s harness would you keep?

A stronger model might find a better implementation. It can rarely tell from the code which promising approach your team already tried, or why you walked away. **Give the next model the benefit of every hard lesson.**

mini-trellis keeps decisions, their rationale and the evidence behind them in the repository. The next time a change touches the same boundary, an agent can turn that history into an acceptance check. How it gets there is up to the model.

## Inside 0.5 · Retrieval and tasks, rebuilt

![How mini-trellis works. Agents read project sources on demand and verify work against the original plan. Confirmed lessons return to their source for future tasks.](https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/harness-en.svg)

**Project memory that carries across tasks.** Start with a map. Retrieve relevant passages as you work, follow references to the source and check whether the decision still applies. When a rule changes, revise it in place. Review the history in Git.

**One plan across sessions.** Use Plan to agree on scope and acceptance criteria. Already have a plan? Go straight to Task. A fresh session, even on a different agent, can open the original, reuse valid evidence and pick up what remains.

**Freedom to choose the approach.** You define what counts as done. The model picks the tools, steps and implementation. At handoff, check the result against the original goal. Only a new lesson another task can use goes back into project knowledge.

[Design decisions](https://mini-trellis.github.io/design/) · [Prompts by task](https://mini-trellis.github.io/scenarios/) · [How we measure knowledge use](https://mini-trellis.github.io/benchmarks/)

## Get started

You’ll need Git, Node.js 18.17+ and Python 3.9+. If the project already uses Trellis, read the [migration guide](https://mini-trellis.github.io/migration/) first.

For Codex, run these commands at the root of your Git repository. Replace `your-name` with your name.

```bash
npm install -g mini-trellis
mini-trellis init -u your-name --codex
mini-trellis doctor
```

On the first run, `doctor` may show no recorded hook runs. Open the project in Codex, confirm project trust, review and approve the [project hook](https://mini-trellis.github.io/agents/#codex) in `/hooks`, then start a new session.

**[0.5.0 release notes](https://mini-trellis.github.io/releases/v0.5.0/)** · Already on an RC? Run `mini-trellis upgrade --tag latest` in your project to switch to the stable channel.

We focus on **Codex, Claude Code and Antigravity**. In 0.5, every supported host can pick up a plan by path. Automatic session recovery varies by host.

[First retrieval](https://mini-trellis.github.io/first-run/) · [Installation and hosts](https://mini-trellis.github.io/install/) · [Upgrade an existing project](https://mini-trellis.github.io/upgrade/) · [Host capabilities](https://mini-trellis.github.io/agents/#task-continuity)

---

[Documentation](https://mini-trellis.github.io/docs/) · [FAQ](https://mini-trellis.github.io/faq/) · [Contributing](https://github.com/Tiger-zzZ/mini-trellis/blob/main/CONTRIBUTING.md) · [AGPL-3.0](https://github.com/Tiger-zzZ/mini-trellis/blob/main/LICENSE) · [Community on LINUX DO](https://linux.do/t/topic/3017334) · [From Trellis to mini-trellis (in Chinese)](https://linux.do/t/topic/3430174) · [Star History](https://www.star-history.com/?repos=Tiger-zzZ%2Fmini-trellis&type=date&legend=top-left)
