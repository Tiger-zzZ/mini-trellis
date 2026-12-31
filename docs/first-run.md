# Your first search

If your project [already uses an agent](agents.md), start a new session at the project root. Ask about something a newcomer could get wrong. For a project with a website, try this question.

```text
I want to change a paragraph on our website. Find its source and our publishing rules.
Cite the files and sections. Where should I edit it, what else ships with it, and how
can I check that the page came from this file? Just investigate. Leave files untouched.
```

Check the source path and publishing conditions in the cited files. If the rule is missing, ask the agent to identify the gap. Once your team confirms the rule, [add it to the project](scenarios.md#remember).

## Try a correction in the terminal

Can we publish the English guide today if the translation isn't ready?

Put a release policy in an empty repo, find the answer and change it yourself. You'll need Git and the [mini-trellis CLI](install.md). The entire exercise runs in your terminal without an agent or a model call.

Run `mini-trellis --version` first. If the CLI is missing, make sure you have Node.js 18.17 or later, then run `npm install -g mini-trellis`. You can skip project initialization for this exercise.

### 1. Write a three-line guide

Open a terminal on macOS, Linux or Git Bash. Paste this block where you keep practice projects. Stay in the new `mini-recall-lab` directory for the rest of the exercise.

```bash
mkdir mini-recall-lab && cd mini-recall-lab && git init -q && mkdir docs &&
cat > docs/maintenance-workflow.md <<'GUIDE'
# Publishing bilingual guides

Edit the originals in docs/ in the main repo. The next sync overwrites edits on the site.
The source_path field on each generated page points to its original.
English can ship first. The Chinese translation can follow later.
GUIDE
```

### 2. Trace one field to its source

Suppose all you remember is a field called `source_path` on a web page.

```bash
mini-trellis mem recall "source_path" --limit 1
```

Look for `docs/maintenance-workflow.md`, an excerpt and a line starting with `ref:`. Copy the entire value after the colon into the quotes below.

```bash
mini-trellis mem read "replace this with the ref you just received"
```

The last line answers the question. **English can ship today.** The first line explains why your edits on the site might disappear.

### 3. Change the decision and repeat the search

The two languages now share a release date. Open `docs/maintenance-workflow.md` in the practice repo, replace the last line with this one and save it.

```text
Ship the English guide and its _CN.md translation together.
```

```bash
mini-trellis mem recall "source_path" --limit 1
```

Try reading the old `ref` once more. After an edit, `mem read` marks it `(changed)` and asks you to search again. Use the new `ref` to open the revised guide.

**Same query, same guide, new answer.** Look for “together” in the excerpt. If it cuts off, read the new `ref`. An English-only release is now one file short. The next release plan can name both files and spell out how to check them.

If the guide is missing, check that your terminal is in the root of `mini-recall-lab`, then check the filename and [document sources](recall.md#sources).

Next, [take a publishing decision through a handoff](case-memory.md).
