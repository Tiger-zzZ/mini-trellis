# Install and get started

Choose the path that fits your project. Then save one project rule and try it in a fresh session.

- **[Set up mini for the first time](#setup)** Choose this for a new project or a codebase that has never used Trellis.
- **[Migrate from Trellis](migration.md)** Preview file changes, keep your specs and pick up unfinished work.

Already ran `init`? Jump to [your first conversation](#first-project). For a project running an earlier version of mini, see [Upgrade and refresh](upgrade.md).

<a id="setup"></a>
## 1. Install the CLI

You need Git, Node.js 18.17+, Python 3.9+ and a coding agent. Python is usually available as `python3` on macOS and Linux, or `python` on Windows.

Run this once in a **terminal**.

```bash
npm install -g mini-trellis
mini-trellis --version
```

The second command prints the installed version. Install once per machine and connect each project separately. Already using Trellis? [Return to the migration preview](migration.md#preview).

## 2. Set up the project and connect your agent

**Have a repository?** Open a terminal at its root and skip to `mini-trellis init`.

**Starting from scratch?** Create an empty repository to try the example.

```bash
mkdir my-project
cd my-project
git init
```

This example uses Codex. Replace `Alex` with your name. For Claude Code, use `--claude` in place of `--codex`. For Antigravity, use `--antigravity`.

```bash
mini-trellis init -u Alex --codex
mini-trellis doctor
```

`init` sets up `.trellis/`, project instructions and files for the selected agent. `doctor` checks the files and configuration. Once you see `Doctor passed.`, open your agent in this directory.

- **Codex** — Confirm project trust. Review and approve the project hook in `/hooks`, then start a new session.
- **Claude Code** — Review the project and hook prompts, then open a new session.
- **Antigravity** — Check for `mini-trellis-session-start` in the CLI's `/hooks` or the app's Customizations, then open a new session.

Use both agents in one project with `mini-trellis init -u "Alex Lee" --codex --claude`. The name is used for your journal directory. Quote names containing spaces. See [all platform flags](commands.md).

The first doctor run may have no hook activity to report yet. If a check fails, see [Agent setup](agents.md) or [Troubleshooting](troubleshooting.md).

<a id="first-project"></a>
## 3. Your first conversation

Send the following prompts in **your agent's chat**. Pick the starting point that fits your project.

<a id="existing-project"></a>
### Joining an existing project

Ask for a walkthrough. If you know what you will work on, substitute its name for “one common feature” in the prompt.

```text
I just joined this project. Read the README, the project docs and the relevant code.
Who uses it? How do I run it locally and run the tests? Where are the main modules?
Trace one common feature from a user action to the result and show me the key files.
List any differences between the docs and the code for me to check with the team.
Keep this first pass read-only.
```

Try the steps yourself. Correct anything that has changed and tell the agent what you have confirmed. For example, once you have started the app locally, send this follow-up.

```text
The startup steps we just tried worked. Use mini to fill any gaps in the README
about the project's purpose, setup and tests. Add the module entry points we checked
to the existing developer guide. Link me to any details already covered.
Show me the edits and any questions I still need to ask the team.
```

Open the changed files. Could the next developer get the project running from these instructions? Future sessions can read the existing README and `docs/` directly. [See a project walkthrough](scenarios.md#existing-project).

<a id="new-project"></a>
### Starting in an empty repository

Discuss the first feature you want to build. Suppose you are writing a shipping tool for a small shop. The warehouse importer reads columns by position, a detail that matters for every export.

```text
I'm building a shipping tool. Our warehouse importer reads CSV columns by position.
Export only orders with status ready. The columns must be sku,quantity,order_id in that order.
Use mini to save this decision and the reason in docs/shipping.md.
Mark it as pending implementation. Show me the note first.
```

Open `docs/shipping.md`. Check the column order and the reason for it. The project now has a decision you can use to guide the first change.

<a id="next-session"></a>
## 4. Work in a fresh session

Open a new session in the same repository. If you joined an existing project, name the feature you explored. For example, “I need to change order exports. Which file should I start with and how should I test the change? Show me your sources.”

For the shipping tool, send just this prompt.

```text
Generate shipping.csv following the project conventions.
Show me which document you used.

order_id,status,sku,quantity
A17,ready,SKU-9,2
A08,cancelled,SKU-7,1
```

Open `shipping.csv`. The SKU comes first and the cancelled order stays out of the export. The agent's source should take you to `docs/shipping.md`.

```csv
sku,quantity,order_id
SKU-9,2,A17
```

To see what mini can find, run `mini-trellis mem recall "warehouse importer"` in your terminal. You can also [try retrieval with the CLI alone](first-run.md).

## 5. Your first task, a reusable export command

Ask for small edits directly. If you expect the work to span sessions, agree on a plan and checks first.

```text
Use mini to create a task called “Export shipments”. I want one command to turn an
orders file into a shipping manifest. Use the warehouse rules to write an acceptance
example. Give me the plan path and wait for me to confirm.
```

Review the example. Then say “Implement the plan, run the command and record how to run it and what happened in the plan.” In another session, paste the path or ask for “Export shipments” by name.

[How it works](how-it-works.md) · [Commands, upgrades, tasks and specs](using.md) · [Adding and changing requirements](scenarios.md#new-feature)
