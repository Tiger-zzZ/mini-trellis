# Website publisher check

When editing `scripts/sync-docs-site.py`, check both outputs of the same Markdown line. Links in prose must point to the website route. A code sample must keep the relative path a reader can paste into a repository. [Maintenance rule](maintenance-workflow.md#literal-markdown) · [Original fix](https://github.com/Tiger-zzZ/mini-trellis/commit/c0b2ae2c4369c4e8b22c1220876129fecbf97155)

## Check the published page

Both editions use this sample pointing to the English install guide. Clicking the prose link should open `/install/`. Copying the code block should preserve `install.md`.

<!-- guide-link-sample -->
[Install mini](install.md)

```markdown
[Install mini](install.md)
```
<!-- end-guide-link-sample -->

## Check the export in the source repository

Run this at the root of the mini-trellis source repository. It exports the guides to a temporary directory that is removed when the check finishes.

```bash
mini-trellis mem recall "Markdown literal install.md" --limit 3
```

Open the result for `docs/maintenance-workflow.md`. It covers prose links, inline code and fenced examples. If you share the work, give the next session the same checkout and the actual plan path.

> Use mini-trellis-task to continue the plan at the path I’m pasting. Find the publishing rule, run the two checks on the generated guide, and record both results in that plan.

## Check the published artifact

The sample at the top is part of the real guide. To see what the publisher produces before the site is built, run this from mini’s source root. It writes the generated guides into a temporary directory.

```bash
python3 - <<'PY'
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

with TemporaryDirectory() as directory:
    site = Path(directory)
    (site / "_config.yml").touch()
    run(["python3", "scripts/sync-docs-site.py", "--site", directory], check=True)
    text = (site / "case-guide-links.md").read_text()
    sample = text.split("<!-- guide-link-sample -->", 1)[1].split("<!-- end-guide-link-sample -->", 1)[0]
    prose, snippet, _ = sample.split("```")
    assert "[Install mini](/install/)" in prose
    assert "[Install mini](install.md)" in snippet
    print("Prose opens /install/. The snippet keeps install.md.")
PY
```
