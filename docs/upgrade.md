# Upgrade, refresh, and uninstall

Update the CLI and project integration from the project root. Before changing managed files, back up custom configuration and knowledge, including Git-ignored files.

## Upgrade the CLI and refresh a project

**Upgrading to 0.5.3 from an RC or a previous stable version?** Select `latest` from the root of an initialized project. An RC follows `rc` when you omit `--tag`. Stable installations follow `latest`. Supply the original `TRELLIS_PYTHON_CMD` during upgrade and refresh if you set it at initialization.

```bash
mini-trellis upgrade --tag latest --dry-run
mini-trellis upgrade --tag latest
mini-trellis --version
mini-trellis platforms
mini-trellis doctor
```

To pin this release, replace `latest` with `0.5.3`. [What changed in 0.5.3](releases/v0.5.3.md)

From 0.3.8 onward, after npm succeeds, `upgrade` calls the new CLI to refresh the current initialized project. Outside an initialized project it updates only the CLI; run `mini-trellis refresh` separately in other projects. Open a new agent session afterward.

When moving from a release that searched documents and conversations together, add `--source all` to scripts that need that behavior. The new `mem recall` default searches project documents. Use `--source history` for original turns. Refresh each project's hook and skills so compact recovery offers the appropriate history command. Existing `mem context <session-id>` commands still work.

From v0.4.5, the refreshed remember skill makes journals optional. If your stock mini-memory guide still calls for a journal after every topic edit, update just that instruction. Custom project recording rules remain yours.

`refresh` preserves your project's `.trellis/spec/guides/mini-memory.md`. If its Recall row says conversations are searched by default, update just that row to say “Project Markdown by default, `--source history` for original turns” and keep your other edits.

After `npm install -g mini-trellis@latest`, or an `upgrade` started by 0.3.7 or earlier, refresh the project once:

```bash
mini-trellis refresh --dry-run
mini-trellis refresh
mini-trellis doctor
```

Normal updates to recorded templates run directly. When local edits or missing previous-version records cause a content conflict, refresh lists the files and asks once `[y/N]`. Enter `Y` to replace the listed files and complete the update. `N`, Enter or EOF leaves the project unchanged. Shared JSON settings are merged, `AGENTS.md` keeps instructions outside the managed block, and project knowledge stays in place. A missing or damaged manifest can be rebuilt through the same confirmation.

If `doctor` reports a marker error under `instructions`, `refresh` stops even if you enter `Y`. Back up `AGENTS.md` and check its history. Keep exactly one `<!-- TRELLIS:START -->` followed by one `<!-- TRELLIS:END -->` around the mini-trellis instructions only. If an older version appended a second block, move any handwritten rules between the two start markers outside the block. Verify the rules before running `mini-trellis refresh --dry-run`. When both markers are absent, refresh appends a block.

If a marker error interrupts `upgrade`, check `mini-trellis --version` after the repair. If the old version remains, repeat the upgrade command. If the CLI already reports the target version, preview and run `mini-trellis refresh` in this project.

`refresh --dry-run` previews the changes. For replacements requiring confirmation, `--json` and non-interactive runs report the affected files and return exit code 1; run `mini-trellis refresh` in a terminal to confirm and complete those replacements. Updates without content conflicts complete directly.

Repeating `init -y` can keep older skills and scripts. Use `refresh` to update them. The text report groups unchanged paths by count. Use `refresh --dry-run --json` for the full list. New installs add the package context scripts with OpenCode. Previously installed copies remain eligible for repair. Refresh preserves existing journals and project guides.

Use the same Python launcher for migration. If older hooks repeat a path or argument, refresh with the original `TRELLIS_PYTHON_CMD` to repair them. Without an override, the CLI looks for an available Python 3.9+ launcher. Run `mini-trellis platforms --json` to check which integrations a plain refresh will update. A settings file shared with other tools can remain after uninstall.

`refresh` removes a retired task module only if its contents match the project manifest. If it reports a conflict for a retired module, review the file, move it outside `.trellis/scripts/` and retry. The template overwrite prompt cannot authorize removal.

<a id="check-capabilities"></a>
### Check an existing installation

Run `mini-trellis doctor` in the project. A `task-support` warning can mean the installation predates Plan and Task. A `managed-capabilities` error names missing files for detected hosts, including a missing task helper. Claude Code installs remember as a command. Codex and Antigravity share skill files.

For a `task-compatibility` warning or a `PureWindowsPath.is_reserved` error on Python 3.15, check `.trellis/scripts/task_record.py` in the affected checkout. Each project has its own copy. Refresh each one with the updated CLI to keep existing plans and session selections.

Preview `mini-trellis refresh --dry-run` with the intended CLI version. Review conflicts, run `mini-trellis refresh`, then run doctor again. Refresh keeps existing plans. Start a new host session to check the updated hook. A runtime result of `unknown` means no usable observation is available yet.

## Add an agent

```bash
mini-trellis init --antigravity -y
mini-trellis doctor
```

Adding an agent to an older project updates the shared task and knowledge catalog scripts its skills and hooks use. Antigravity and Trae also need the lock and session identity modules. Missing scripts are installed. Existing scripts are updated only if they match the project's managed copy.

If a required update conflicts with local edits, a missing ownership record or `--skip-existing`, setup stops before adding the agent. Review `mini-trellis refresh --dry-run`, save any custom changes, run `mini-trellis refresh` and retry setup.

Review the new integration's project and hook trust prompts. Earlier integrations can still use older skills and hooks. Run `mini-trellis refresh` to update them too. To preview changes for one integration, use its flag, such as `mini-trellis refresh --codex --dry-run`.

## Switch the OpenCode protocol

Ordinary refresh preserves the installed protocol. Preview an explicit switch:

```bash
mini-trellis refresh --opencode --opencode-version 2 --dry-run
mini-trellis refresh --opencode --opencode-version 2
```

Use `1` to return to V1. A switch requires the replaced plugin assets to be unchanged and manifest-owned; custom or unowned entries are reported for review. See [OpenCode setup](agents.md#opencode).

## Uninstall from a project

**Uninstall deletes all of `.trellis/`, including spec, research, journals, and native plans under `.trellis/work/`, along with managed integration files.** Save the knowledge and custom configuration you want to keep before continuing.

```bash
mini-trellis uninstall --dry-run
mini-trellis uninstall
```

Uninstall checks for uncommitted and ignored project material, including Markdown plans elsewhere under `.trellis/`. Clearing a session selection preserves this protection. In 0.5.0-rc.4 and later, pressing Enter cancels interactive removal. Type `y` to confirm deletion. Earlier versions may default to deletion, so check the prompt. A scripted `-y` run stops by default when it detects uncommitted project material.

Back up anything you want to keep outside `.trellis/`, including files ignored by Git. To remove only the global CLI and leave the project files in place, use the following command.

```bash
npm uninstall -g mini-trellis
```

Existing Trellis projects should use [migration](migration.md) before using the mini-trellis project maintenance commands.
