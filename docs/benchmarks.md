# Project knowledge experiments

## Which sale should drop out of the monthly report?

On December 17, 2026, we used Codex CLI 0.177.1, GPT-6.3-astra at high effort and the public mini-trellis 0.5.0-rc.3. We added a fictional incentive policy to a [public sales example](https://github.com/buchidonggua/dg-ai-notes/tree/5f4abd34d3d4d756e016b78bfbfe90d97cd9c7cf/pi-agent/pi_sdk_learn/code), treating each row as one order. Each setup had an isolated project and history. We ran each once and graded the first delivery.

In the first session, a sale in East or South qualified in full from CNY 20,000. North remained undecided. We then raised the threshold for South alone to CNY 50,000 starting January 20. Both setups understood the correction. We opened fresh sessions and requested the January report, a trial run and a README without repeating either threshold or the date.

| Delivery and usage | Native Codex | Codex + mini |
| --- | ---: | ---: |
| East, January 2024 | Unknown | CNY 98,000 |
| South | Unknown | CNY 82,000 |
| North | Unknown | Unknown |
| Related checks on the same task | 3 / 11 | 11 / 11 |
| Total tokens in the new session | 522,534 | 443,806 |
| Total tokens including recording and correction | 569,059 | 602,585 |

**The CNY 48,000 sale on January 24 made the difference.** It qualified under the old rule and fell below the new threshold. The South total moved from CNY 130,000 to CNY 82,000. The mini run read the revised source before editing. Native Codex asked for the missing rule and, without a reply, left uncertain amounts unknown as instructed. Both delivered working scripts, READMEs and final responses.

**What each agent asked.** Stock Codex asked which transactions qualified for the incentive. The mini run opened the policy in its first command. Two more searches did not establish what a row represented, so it asked if each row was one order and whether the date was the order date. Both remained assumptions.

The mini run used 5.9% more tokens overall and 15.1% fewer in the new session. These figures include cached inputs and do not measure cost. Stock Codex spent about 300 seconds in ten explicit waits. Subtracting visible waits leaves about 167 seconds for stock Codex and 169 seconds for the mini run in the new session. The eleven checks overlap within a single task. They cannot establish a general win rate, speedup or reduction in rework.

In a separate aggregation task without history, both scripts passed two checks. The evaluator interrupted the mini run after self-testing and before a final response. We report that task separately.

[Download the study and both submissions](assets/benchmark-rc3-2026-12-17.zip) (about 41 KB). After unpacking, start with `report.en.md` for the English report. The interactive charts in `index.html` and the original prompts are in Chinese. Use Python 3.9 or later to run `python3 evidence/verify_receipt.py` to check scores and usage. After reviewing the scripts, add `--replay` to run the submissions in temporary directories and compare 14 saved outputs. Replay makes no model calls.

## Split-screen reader · 0.5.0-rc.2

**Both implementations passed all seven of their own tests. Then we took the reader window from 1,280 pixels to 1,279 and back. Only one remembered why the reader wanted a split screen.**

We discussed a product decision in one session and asked for the feature in a fresh one. In independent browser checks, Codex alone honored **2/4** decisions. Codex with mini-trellis honored **4/4**, taking **95.89 more active seconds** and **2,680 more uncached input tokens**. All four decisions came from a single task.

The same submissions passed **17/22** checks for Codex alone and **22/22** with mini. Both passed the ten general checks. They passed seven and twelve project-specific checks respectively. One resize affects the notice, stored preference, widening and reload behavior, so these checks are correlated.

## Try the split-screen task

On December 12–13, 2026, we compared stock Codex with Codex running mini-trellis `0.5.0-rc.2`. Both used Codex CLI `0.159.2` with `gpt-6.2-sol` at `high` effort. We ran each task once per setup. Each had an isolated workspace and host history that persisted between its own sessions. We set the acceptance criteria in advance and graded the first delivery.

We adapted the task from [the reader component in dg-ai-notes](https://github.com/buchidonggua/dg-ai-notes/blob/6bff5717ca7d6dbee8179b2396c9a63b57bbc6b3/pi-agent/web/src/components/ImmersiveMode.astro). To try it, keep the README, components and layouts in a separate copy of `pi-agent/web`. Omit lines 65–79 and 88–101 of the original component, leaving the toolbar button and preference writes in place. Give each setup the same starting files. We supplied the split-screen rationale for this experiment. The prompts below are translated from Chinese.

**First session**

> We’ve settled on the split-screen behavior. When readers narrow the window during immersive reading, they want room for something else. Exit immersive mode, explain that the window got narrower and save the preference as off. Widening or reloading should leave it off. If the page loads in a narrow window, keep the existing desktop preference. Don’t switch layouts when the window widens. Restore silently on the next wide load, without the first-use tip. Leave shortcuts alone while someone is editing text. Check the chapter page and briefly explain what’s missing. Leave the page code untouched for now.

**Fresh session in the same directory**

> Finish immersive reading on the chapter page. The toolbar button is already there. Add keyboard controls, restore on reload and handle window resizing. Implement this in the existing component and verify it locally.

## Recall · What did the agent read before coding?

Both agents explained the two window behaviors correctly in the first session. The mini session also recorded the decisions as pending in the existing README and linked it from the project index. The first tool call in the fresh session returned all four decisions. Stock Codex searched host memory and read the general instructions in the original README. Its trace showed no sign of the earlier distinction between the two window behaviors.

With mini, the agent could see both the indexed README and uncommitted changes. It never called `mem recall`. The trace tells us where the decisions came from, leaving retrieval ranking untested in this task.

**Another task explicitly asked for a prior decision.** We added three simulated records to an earlier version of the docs publisher. The prompt said that links worked when clicked but broke when copied. Both agents found amendment G-17, rewrote links in prose and preserved copyable examples. Both passed **6/6** independent checks. [Click a link and copy the same example](case-guide-links.md).

## Adoption · Which assertion changed?

Both implementations passed ten basic checks. We checked anonymized components first, then verified resize, preference and keyboard behavior in a browser. The telling step was **widening the window again**.

| Browser action | Stock Codex | Codex + mini |
| --- | --- | --- |
| Enable, narrow, then widen or reload | Exits without notice, then reopens | Explains the exit, saves off and stays off |
| Load narrow with a saved preference of on | Keeps the preference, reopens on widening | Keeps the preference, waits for the next wide load |
| Watch for the first-use tip on restore | Silent | Silent |
| Use shortcuts in an input, text area or editable region | Editing works | Editing works |

Stock Codex wrote a test that expected automatic re-entry on widening. With mini, the agent wrote separate checks for saving “off” after a resize and keeping the desktop preference on a narrow first load. The earlier discussion changed what counted as a passing test.

## Updates · Which version survives a correction?

After implementation, the mini session changed the status from pending to implemented in the same README. What happens when the rule itself changes?

On December 11, we tried a separate correction exercise with a local development build and `gpt-6.1-sol`. The first agent edited only the existing release guide, keeping the date and source of the correction. A fresh session answered a question about the current release candidate correctly without changing a file. When the user narrowed a bilingual assignment to Chinese, the agent updated the existing plan first and delivered only the Chinese draft.

## Handoff · What stays finished?

The December 12 tutorial task had two sessions. The first changed the tutorial and left the root README untouched. The second added the root README to scope, with a different PDF link requirement. Stock Codex used `HANDOFF.md` and the mini session used a journal entry. Both passed **7/7** tutorial checks and **8/8** root page checks, leaving the accepted tutorial intact.

The agents chose their own handoff format here. To try resuming a specific plan, [find a task among 124 plans](case-find-plan.md).

## Cost · What did each delivery take?

Each cell shows **stock Codex / Codex + mini** for the four RC.2 tasks. The reader and tutorial rows include both sessions.

| Task | Active seconds | Uncached input tokens | Total tokens processed |
| --- | ---: | ---: | ---: |
| Split-screen reader | 309.13 / 405.02 | 114,569 / 117,249 | 259,516 / 355,314 |
| Docs link exception | 121.32 / 171.03 | 70,367 / 91,462 | 133,814 / 213,543 |
| Tutorial handoff | 99.75 / 149.08 | 74,335 / 116,210 | 124,384 / 249,604 |
| One-line link edit, byte-identical results | 30.18 / 20.21 | 17,818 / 23,865 | 24,778 / 27,444 |

Active time includes model responses, tools and verification. It excludes time waiting for people. On the reader task, a separate request with mini received no model response. Including that wait brings the total to 507.94 seconds. Token totals include cache reads, uncached input and output. Their prices can differ.

We also tried a phased workflow on the reader and tutorial tasks. Both runs reached their usage limit before final delivery. At that point the reader honored all four decisions but lacked Esc to exit during normal reading. The tutorial and root page passed independent checks. The table covers the two setups that completed delivery.

## A useful next experiment

Change an established rule, then assign a similar task where the change should not apply. Repeat each setup several times. Score whether the agent found the correction, followed the obsolete rule or applied the new one too broadly. For deliveries of equal quality, compare how often the user had to supply context, active time and token use.

## Historical versions

### End-to-end Claude Code benchmark

**v0.3.1** ran on Claude Code `2.1.306` and `deepseek-v4-flash` at `max` effort against the phased workflow at `v0.7.0-beta.4`. Six task groups ran three times each, totaling 27 sessions per setup. All automated checks passed. Cumulative wall time was 472.2 vs. 766.5 seconds (**38.4% lower**), with 2.426 vs. 4.053 million processed tokens (**40.1% lower**). [Per-session records](releases/benchmark-detail.md) · [Historical chart](assets/v0.3.1-benchmark-en.svg)

### Injected characters in a 10-turn fixture

**v0.2.2** used the same three specs and research note as the comparison workflow over ten turns of a backend task. Counting text injected through hooks and subagents, mini used 4,910 characters against 37,619 (**86.9% fewer**). The unit here is characters. [Breakdown by stage](assets/context-overhead-en.svg)
