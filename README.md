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

<p align="center"><a href="https://mini-trellis.github.io/install/"><strong>Get started</strong></a> · <a href="https://mini-trellis.github.io/design/">Architecture</a> · <a href="https://mini-trellis.github.io/benchmarks/">Experiments</a> · <a href="https://github.com/Tiger-zzZ/mini-trellis/blob/main/README_CN.md">简体中文</a></p>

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

[Design decisions](https://mini-trellis.github.io/design/) · [Real-world scenarios](https://mini-trellis.github.io/scenarios/) · [How we measure knowledge use](https://mini-trellis.github.io/benchmarks/)

## Get started

- **[Set up mini for the first time](https://mini-trellis.github.io/install/)** in an empty repository or an existing codebase with the commands below.
- **[Migrate from Trellis](https://mini-trellis.github.io/migration/)** by backing up the project and previewing changes with `mini-trellis migrate --dry-run` at the repository root. Follow the migration guide and skip `init` below.

You need Git, Node.js 18.17+ and Python 3.9+. For Codex, run these commands at the root of your Git repository. Replace `Alex` with your name.

```bash
npm install -g mini-trellis
mini-trellis init -u Alex --codex
mini-trellis doctor
```

For Claude Code or Antigravity, replace `--codex` with `--claude` or `--antigravity`. In Codex, confirm project trust, review and approve the [project hook](https://mini-trellis.github.io/agents/#codex) in `/hooks` and open a new session.

**Joining an existing project?** Ask your agent for a walkthrough.

```text
I just joined this project. Read the README and the code. How do I run the app and tests?
Trace one common feature from the user action to the implementation. Show me the key files.
Keep this first pass read-only.
```

Try the steps. Then say “Use mini to add the setup steps we verified to the README.” In a fresh session, ask how to run the project and check which passage the agent cites.

**Starting with an empty repository?** [Build a shipping tool](https://mini-trellis.github.io/install/#new-project). Agree on the format, generate a CSV a warehouse can import, then [add a feature and change the requirements](https://mini-trellis.github.io/scenarios/#new-feature).

[0.5.0 release notes](https://mini-trellis.github.io/releases/v0.5.0/) · [Upgrade an existing project](https://mini-trellis.github.io/upgrade/) · [Host capabilities](https://mini-trellis.github.io/agents/#task-continuity) · [First retrieval](https://mini-trellis.github.io/first-run/)

---

[Documentation](https://mini-trellis.github.io/docs/) · [FAQ](https://mini-trellis.github.io/faq/) · [Contributing](https://github.com/Tiger-zzZ/mini-trellis/blob/main/CONTRIBUTING.md) · [AGPL-3.0](https://github.com/Tiger-zzZ/mini-trellis/blob/main/LICENSE) · [Community on LINUX DO](https://linux.do/t/topic/3017334) · [From Trellis to mini-trellis (in Chinese)](https://linux.do/t/topic/3430174) · [Star History](https://www.star-history.com/?repos=Tiger-zzZ%2Fmini-trellis&type=date&legend=top-left)
