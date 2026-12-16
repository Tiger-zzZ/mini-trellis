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

The default command installs the stable version. For Plan and Task, install the published candidate with `npm install -g mini-trellis@rc`. Check the version before following the [RC.3 upgrade steps](releases/v0.5.0-rc.3.md).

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

Agent flags include `--claude`, `--codex`, `--cursor`, `--trae`, `--opencode`, `--pi`, `--omp`, `--kiro`, `--dsh`, `--codebuddy`, `--zcode`, `--antigravity`, and `--droid`. See [Agent setup](agents.md) for trust prompts and platform differences.

Initialization creates `.trellis/`, the managed instruction block, and the selected agent's integration files. If the project already contains plans or knowledge under `.trellis/`, incremental setup fills in the missing scripts and starter files and keeps the existing material. Use `refresh --dry-run` to inspect changes to installed assets. A developer journal lives under `.trellis/workspace/<name>/`. Initialization writes files; review and commit the changes with your usual Git workflow.

## Save one useful decision

Open a new agent session. For this example, assume your team has agreed on the following callback behavior:

```text
Record this project rule: every callback carries an idempotency key;
repeated callbacks return the first result. Update the existing spec for
callbacks, or create a short spec if none exists. Use mini-trellis-remember to save the rule.
```

In Claude Code, the recording command is `/mini-trellis:remember`. The [command reference](commands.md#skills) lists each agent's entry point.

Check that the topic contains the rule and its conditions. Example projects can use `.trellis/spec/backend/callbacks.md`; an existing README or docs page is also a valid home.

## Find it in a new session

```bash
mini-trellis mem recall "callback idempotency"
```

The result contains a source, a short excerpt, and a `ref`. Expand the returned reference when you need more detail:

```bash
mini-trellis mem read "<ref-from-recall>"
```

You now have a complete first use: record a decision, start another session, and retrieve the source. Continue with [day-to-day use](using.md), or use [troubleshooting](troubleshooting.md) if the expected result is missing.
