# One link. Two jobs.

Open the link below. Then copy the line under it. You’ve just tried the two acceptance checks for a real fix in mini’s own publishing pipeline.

<!-- guide-link-sample -->
[Install mini](install.md)

```markdown
[Install mini](install.md)
```
<!-- end-guide-link-sample -->

On the website the first link opens `/install/`. In the snippet, `install.md` survives exactly as typed. Both started as the same Markdown. One takes you somewhere. The other shows you what to write in a repository. [The original fix](https://github.com/Tiger-zzZ/mini-trellis/commit/c0b2ae2c4369c4e8b22c1220876129fecbf97155)

## Give the agent the part only the team can decide

“Fix the links” leaves an important product choice open. A blanket replacement makes the page look right and quietly teaches readers the wrong source syntax. Here is a request you can use in a checkout of mini with [the harness installed](install.md).

> We publish this guide as both GitHub Markdown and a website. Readers should be able to follow the first link on the site and copy the second into their own Markdown. Use mini-trellis-plan to make those the two acceptance checks. Choose the implementation yourself.

Keep the path to the plan mini creates under `.trellis/work/`. The team owns those two outcomes. The agent can inspect the publisher, choose a parser or a small change, and decide what to test.

## Give that decision a second use

After the behavior is confirmed, ask the agent to use `mini-trellis-remember` to update the publishing guide with **why** examples stay literal. In mini, the existing passage lives in the [maintenance guide](maintenance-workflow.md#literal-markdown). To find it from a fresh session in this project, run:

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

Next time the publisher changes, a new agent can recover the reason and run the same two checks. For a longer task, [follow the three terminal exercises](scenarios.md).
