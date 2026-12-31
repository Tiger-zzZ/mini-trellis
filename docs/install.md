# Install and get started

Start in the root of your Git repository. An existing Trellis installation should follow [the migration guide](migration.md).

## Requirements

- Node.js 18.17 or later
- Python 3.9 or later (`python3` on macOS/Linux, `python` on Windows)
- Git and a supported coding agent

## Install the CLI

```bash
npm install -g mini-trellis
mini-trellis --version
```

The default npm channel is `latest`. Plan and Task ship with 0.5. If you already have an RC, run `mini-trellis upgrade --tag latest` in your project and [check each checkout](upgrade.md).

To try retrieval before setting up an agent, [change a decision and repeat the search](first-run.md) in an empty repository.

## Set up the project

Choose the agent you use at the project root. This example uses Claude Code.

```bash
mini-trellis init --claude
mini-trellis doctor
```

Review the project and hook prompts, then open a new session. Ask “How do I run the tests here? Cite the files. Leave them unchanged.” Check the answer against the project scripts. You can also [search the project documents directly](first-run.md).

You can combine flags.

```bash
mini-trellis init --claude --codex
```

Agent flags include `--claude`, `--codex`, `--cursor`, `--trae`, `--opencode`, `--pi`, `--omp`, `--kiro`, `--dsh`, `--mcode`, `--codebuddy`, `--zcode`, `--antigravity`, and `--droid`. See [Agent setup](agents.md) for trust prompts and platform differences.

Initialization adds `.trellis/`, a managed block in `AGENTS.md` and files for the selected agent. Incremental setup fills in missing scripts and settings while keeping existing plans and project knowledge. Review the Git changes before sharing. Use `mini-trellis refresh --dry-run` to preview updates in an existing project.

A fresh setup leaves `.trellis/spec/` and `.trellis/research/` empty. Add the first rule or finding when you have one. Use the project README, docs and source code in the meantime. Existing guides remain in place.

You can search, maintain rules and make plans without a personal journal. Setup does not create a journal from your Git name. To start a journal, run `mini-trellis init -u "Alex Lee"` with a name or alias you can share. Pick one directory name without path separators. The shared index reserves `index.md`. Review `.trellis/workspace/<name>/` and the journal merge rule in `.gitattributes` before sharing. An existing journal keeps its name.

In an initialized project you can also run `mini-trellis init` and choose **Set up a personal journal**. Leave the name blank to cancel. Leaving the list of additional platforms empty also exits without changing the project.

## Save one useful decision

The example above selected Claude Code. Start a new Claude Code session at the project root and give it a decision your team has confirmed.

```text
/mini-trellis:remember Every callback carries an idempotency key.
Repeated callbacks return the first result. We agreed on this behavior but have yet to implement it.
Update the existing callback guide, or create docs/callbacks.md if there is no guide.
```

In Codex, replace the initial command with `$mini-trellis-remember`. See the [command reference](commands.md#skills) for other agents.

Open the file the agent points to. Check that it names the idempotency key, the result of a repeat callback and the pending implementation. Testing the code comes later.

## Find it in a new session

```bash
mini-trellis mem recall "callback idempotency"
```

The result contains a source, a short excerpt, and a `ref`. Expand the returned reference when you need more detail:

```bash
mini-trellis mem read "<ref-from-recall>"
```

You now have a complete first use: record a decision, start another session, and retrieve the source. Continue with [day-to-day use](using.md), or use [troubleshooting](troubleshooting.md) if the expected result is missing.
