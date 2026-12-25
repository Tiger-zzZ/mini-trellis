# Save a decision and find it again

Someone fixes the English guide on the website. The next sync replaces the edit. The useful thing to remember is which copy owns the text, and why the Chinese edition must travel with it. This is the rule we used while writing mini’s own guides.

[![Terminal replay of the publishing rule being saved and found](assets/guide-memory-en.png)](assets/guide-memory-en.gif)

[Play the short terminal replay](assets/guide-memory-en.gif) · [Read the publishing rule](maintenance-workflow.md#documentation-source)

## Give the next session something to find

Follow these three examples in the same practice directory. You need Git, the [mini-trellis 0.5 CLI](install.md), and one [connected agent](agents.md). From a directory where you keep scratch projects, start a new one.

```bash
mkdir mini-guides-lab && cd mini-guides-lab
git init
mkdir docs
```

Create `docs/maintenance-workflow.md` with this starting material. The heading is in the language of mini’s original guide.

```markdown
# Guide publishing

<a id="documentation-source"></a>
## 文档正文与官网同步

Website pages are generated from the project’s Markdown guides.
```

Set up the tool you use. For example, to try the later handoff between Codex and Claude Code, run the following in the practice directory, then open a new agent session and complete any host trust prompt.

```bash
mini-trellis init -u guide-author --codex --claude
mini-trellis doctor
```

## Save the part that changed

Give the agent this request. In Codex you can invoke `$mini-trellis-remember` directly.

> Use mini-trellis-remember to update the publishing section of docs/maintenance-workflow.md. We’ve agreed to edit guides under docs/ and ship the English original with its _CN.md Chinese edition. Each generated page’s source_path identifies the original. Preserve why this matters when the site is regenerated.

Open the updated section. You should be able to answer three questions from it alone. Which file gets edited? Which other file has to ship? How can you trace a published page back to its source? If the rule changes again, revise this same passage.

## Retrieve the source

In a fresh terminal in the same repository, run this query.

```bash
mini-trellis mem recall "source_path" --limit 3
```

Look for `docs/maintenance-workflow.md`. The result includes an excerpt, a section or line, and a `ref`. To see the source with its surrounding conditions, paste the returned reference into this command.

```bash
mini-trellis mem read "<ref-from-your-result>"
```

On mini’s own documentation run, the hit was the section **文档正文与官网同步**. It said to deliver both drafts in the source repository and check the generated pages’ `source_path`. That sentence is about to become an acceptance check. [Continue to the plan](case-plan.md)
