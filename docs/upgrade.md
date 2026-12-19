# Upgrade, refresh, and uninstall

Update the CLI and project integration from the project root. Before changing managed files, back up custom configuration and knowledge, including Git-ignored files.

## Upgrade the CLI and refresh a project

```bash
mini-trellis upgrade --dry-run
mini-trellis upgrade
mini-trellis doctor
```

From 0.3.8 onward, after npm succeeds, `upgrade` calls the new CLI to refresh the current initialized project. Outside an initialized project it updates only the CLI; run `mini-trellis refresh` separately in other projects. Open a new agent session afterward.

When moving from a release that searched documents and conversations together, add `--source all` to scripts that need that behavior. The new `mem recall` default searches project documents. Use `--source history` for original turns. Refresh each project's hook and skills so compact recovery offers the appropriate history command. Existing `mem context <session-id>` commands still work.

From v0.4.5, the refreshed remember skill makes journals optional. If your stock mini-memory guide still calls for a journal after every topic edit, update just that instruction. Custom project recording rules remain yours.

`refresh` preserves your project's `.trellis/spec/guides/mini-memory.md`. If its Recall row says conversations are searched by default, update just that row to say “Project Markdown by default, `--source history` for original turns” and keep your other edits.

The default tag follows the installed release channel (`latest`, `beta`, or `rc`); `--tag 0.4.5` selects a version explicitly. `--dry-run` previews the steps.

After `npm install -g mini-trellis@latest`, or an `upgrade` started by 0.3.7 or earlier, refresh the project once:

```bash
mini-trellis refresh --dry-run
mini-trellis refresh
mini-trellis doctor
```

Normal updates to recorded templates run directly. When local edits or missing previous-version records cause a content conflict, refresh lists the files and asks once `[y/N]`. Enter `Y` to replace the listed files and complete the update. `N`, Enter or EOF leaves the project unchanged. Shared JSON settings are merged, `AGENTS.md` keeps instructions outside the managed block, and project knowledge stays in place. A missing or damaged manifest can be rebuilt through the same confirmation.

If `doctor` reports a marker error under `instructions`, `refresh` stops even if you enter `Y`. Back up `AGENTS.md` and check its history. Keep exactly one `<!-- TRELLIS:START -->` followed by one `<!-- TRELLIS:END -->` around the mini-trellis instructions only. If an older version appended a second block, move any handwritten rules between the two start markers outside the block. Verify the rules before running `mini-trellis refresh --dry-run`. When both markers are absent, refresh appends a block.

`refresh --dry-run` previews the changes. For replacements requiring confirmation, `--json` and non-interactive runs report the affected files and return exit code 1; run `mini-trellis refresh` in a terminal to confirm and complete those replacements. Updates without content conflicts complete directly.

## Add an agent

```bash
mini-trellis init --antigravity -y
mini-trellis doctor
```

Adding Antigravity or Trae to an existing project also updates the managed lock and session identity modules its hook requires. When a module needs an update, local edits or a missing ownership record produce a conflict for review with `mini-trellis refresh`.

Review the new integration's project/hook trust prompts. To refresh only one integration, use its flag, such as `mini-trellis refresh --codex --dry-run`.

## Switch the OpenCode protocol

Ordinary refresh preserves the installed protocol. Preview an explicit switch:

```bash
mini-trellis refresh --opencode --opencode-version 2 --dry-run
mini-trellis refresh --opencode --opencode-version 2
```

Use `1` to return to V1. A switch requires the replaced plugin assets to be unchanged and manifest-owned; custom or unowned entries are reported for review. See [OpenCode setup](agents.md#opencode).

## Uninstall from a project

**Uninstall deletes all of `.trellis/`, including spec, research, and journals, along with managed integration files.** Save the knowledge and custom configuration you want to keep before continuing.

```bash
mini-trellis uninstall --dry-run
mini-trellis uninstall
```

The interactive command asks for confirmation; `-y` skips that prompt. Removing the global npm package alone does not remove project files:

```bash
npm uninstall -g mini-trellis
```

Existing Trellis projects should use [migration](migration.md) before using the mini-trellis project maintenance commands.
