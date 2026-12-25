<h1 align="center">
  <a href="https://mini-trellis.github.io/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/wordmark-dark.svg" />
      <img src="https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/wordmark-light.svg" alt="mini-trellis" width="460" />
    </picture>
  </a>
</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/mini-trellis"><img src="https://img.shields.io/npm/v/mini-trellis?style=flat-square&amp;logo=npm&amp;logoColor=white&amp;labelColor=173f35&amp;color=28785e" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/mini-trellis"><img src="https://img.shields.io/npm/dm/mini-trellis?style=flat-square&amp;logo=npm&amp;logoColor=white&amp;label=downloads&amp;labelColor=173f35&amp;color=28785e" alt="npm downloads per month" /></a>
  <a href="https://mini-trellis.github.io/"><img src="https://img.shields.io/badge/docs-website-28785e?style=flat-square&amp;logo=readthedocs&amp;logoColor=white&amp;labelColor=173f35" alt="Documentation website" /></a>
  <a href="https://github.com/Tiger-zzZ/mini-trellis/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-64766f?style=flat-square&amp;labelColor=173f35" alt="AGPL-3.0 license" /></a>
</p>

<p align="center"><strong>Project knowledge, ready for the next session.</strong></p>

<p align="center">Keep conventions, research, and development notes in project Markdown.<br/>Find the source in your docs and local agent conversations, and update it as the code evolves.</p>

<p align="center">
  <a href="https://mini-trellis.github.io/docs/">Documentation</a> ·
  <a href="https://mini-trellis.github.io/install/">Quick start</a> ·
  <a href="https://mini-trellis.github.io/agents/">Supported agents</a> ·
  <a href="https://mini-trellis.github.io/faq/">FAQ</a> ·
  <a href="https://github.com/Tiger-zzZ/mini-trellis/blob/main/README_CN.md">简体中文</a>
</p>

## Carry the useful parts forward

**New in v0.4.8.** Use `mini-trellis init --mcode` to add MiniMax Code. If the managed markers in `AGENTS.md` are damaged, refresh now stops before it can overwrite handwritten rules. [Release notes](https://github.com/Tiger-zzZ/mini-trellis/blob/v0.4.8/docs/releases/v0.4.8.md)

**0.5 release candidate.** Find an unfinished task by its goal and resume from the last verified result. RC.4 adds MiniMax Code support and protects handwritten project rules. [Changes and upgrade checks](docs/releases/v0.5.0-rc.4.md)

| Capability | How you use it |
| --- | --- |
| **Keep project knowledge** | Maintain conventions and conclusions in existing README, docs, spec, and research files. Use a journal for dated milestones or handoffs. |
| **Find the source** | `mem recall` returns excerpts and references from project documents. Use `--source history` for local conversations or `--source all` for both. |
| **Organize past discussions** | `session-insight` turns selected conversations or text exports into existing project documents. |
| **Update decisions** | Edit the current topic, retain the reasoning, and link old notes to their replacements. |
| **Follow a plan across sessions · 0.5 RC** | Use `mini-trellis-plan` to connect each request with project rules, work and acceptance checks. Resume the original plan with `mini-trellis-task`. [Example](docs/using.md#follow-a-plan) |
| **Work across agents** | Different coding tools use the same project Markdown; the platform matrix lists native history support. |

![How project conventions, research, and verification records are reused in later sessions](https://raw.githubusercontent.com/Tiger-zzZ/mini-trellis/main/docs/assets/knowledge-en.svg)

## Quick start

Requires Node.js ≥ 18.17, Python ≥ 3.9, and Git. In the project root:

```bash
npm install -g mini-trellis
mini-trellis init -u your-name --claude
mini-trellis doctor
```

Open a new Claude Code session after the setup above. For Codex, use `--codex` during setup and start the message with `$mini-trellis-remember`.

```text
/mini-trellis:remember Save this confirmed decision in the project's callback guide. Implementation is pending.
Transient callback failures allow at most 2 attempts including the first, only when upstream idempotency is guaranteed.
Otherwise, and for permanent failures, allow 1 attempt and never retry.
```

Follow the agent's link to the updated topic. In a new session,
give it a normal development request:

```text
Implement attempt_limit(failure_kind, upstream_idempotent) in policy.py,
returning the total number of callback attempts. Add basic tests.
```

Check the generated behavior against the saved conditions. Later, confirm a
change to 4 attempts for idempotent transient failures, update the same topic,
and repeat the development request. Keep permanent failures at 1 attempt.
The [day-to-day guide](docs/using.md) covers starting with existing documents,
selected history, or a migrated project.

For a manual lookup, expand a returned `ref` only if its excerpt lacks context:

```bash
mini-trellis mem recall "callback idempotency"
mini-trellis mem read "<ref-from-recall>"
```

The [installation guide](https://mini-trellis.github.io/install/) covers requirements, trust settings, and verifying your first use.

## Supported agents

Claude Code · Codex · Cursor · Trae · OpenCode V1/V2 · Pi · OMP · Kiro · DeepSeek Harness · MiniMax Code · CodeBuddy · ZCode · Antigravity · Factory Droid

Combine init flags, such as `--claude --codex`. Native transcript readers support Claude Code, Codex, OpenCode V1, Pi, Factory Droid, and Antigravity. See [Agent setup](https://mini-trellis.github.io/agents/) for the knowledge entry, recording command, and setup steps for each tool.

## Documentation

| What you want to do | Guide |
| --- | --- |
| Find and record decisions during development | [Day-to-day use](https://mini-trellis.github.io/using/) |
| Organize existing conversations | [History](https://mini-trellis.github.io/history/) |
| Write conventions, research, and journals | [Writing knowledge](https://mini-trellis.github.io/writing-notes/) |
| Look up options and project settings | [Commands and skills](https://mini-trellis.github.io/commands/) · [Configuration](https://mini-trellis.github.io/configuration/) |
| Move from Trellis or maintain an installation | [Migration](https://mini-trellis.github.io/migration/) · [Upgrades](https://mini-trellis.github.io/upgrade/) |
| Diagnose installation or search issues | [Troubleshooting](https://mini-trellis.github.io/troubleshooting/) |

The complete guides are also available in the repository's [docs](https://github.com/Tiger-zzZ/mini-trellis/blob/main/docs/index.md).

## Frequently asked questions

**How does this work with AGENTS.md / CLAUDE.md?** Keep those files as project entry points and maintain detailed knowledge in the existing documents. mini-trellis provides recording skills and unified retrieval.

**What should I save explicitly?** Decisions, investigations, and fixes that will help a later change. Routine edits follow your own development process.

**Where does the data live?** The CLI reads local document and conversation files. Project knowledge can be shared through Git; an agent may send retrieved text to its configured model provider.

[Read the full FAQ](https://mini-trellis.github.io/faq/).

## Measured results

In the published Claude Code comparison, mini-trellis v0.3.1 versus Trellis v0.7.0-beta.4 across six task groups with three runs each used **38.4% less total wall time** and **40.1% fewer processed tokens**. These are historical measurements for the tested versions and configuration. Processed tokens include cache reads and are not a direct measure of cost.

See [Benchmarks](https://mini-trellis.github.io/benchmarks/) for the environment, per-task results, and separate injected-character experiment.

## Contributing and license

Share feedback through [Issues](https://github.com/Tiger-zzZ/mini-trellis/issues), or follow the [contribution guide](https://github.com/Tiger-zzZ/mini-trellis/blob/main/CONTRIBUTING.md).

Licensed under [AGPL-3.0](https://github.com/Tiger-zzZ/mini-trellis/blob/main/LICENSE).

## Star History

[![Star History](https://img.shields.io/badge/Star_History-view_chart-28785e?style=for-the-badge&logo=github&logoColor=white&labelColor=173f35)](https://www.star-history.com/?repos=Tiger-zzZ%2Fmini-trellis&type=date&legend=top-left)

[Explore the star history](https://www.star-history.com/?repos=Tiger-zzZ%2Fmini-trellis&type=date&legend=top-left)
