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

Choose your agent and replace `your-name` with one directory name for your journal. Quote names with spaces, for example `-u "Alex Lee"`. Leave out `-u` to use your Git name when available.

```bash
mini-trellis init -u your-name --claude
mini-trellis doctor
```

You can combine flags:

```bash
mini-trellis init -u your-name --claude --codex
```

Agent flags include `--claude`, `--codex`, `--cursor`, `--trae`, `--opencode`, `--pi`, `--omp`, `--kiro`, `--dsh`, `--mcode`, `--codebuddy`, `--zcode`, `--antigravity`, and `--droid`. See [Agent setup](agents.md) for trust prompts and platform differences.

Initialization creates `.trellis/`, the managed instruction block, and the selected agent's integration files. If the project already contains plans or knowledge under `.trellis/`, incremental setup fills in the missing scripts and starter files and keeps the existing material. Use `refresh --dry-run` to inspect changes to installed assets. A developer journal lives under `.trellis/workspace/<name>/`. Initialization writes files; review and commit the changes with your usual Git workflow.

## Save one useful decision

The example above selected Claude Code. Open a new Claude Code session and give it a decision your team has confirmed.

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
