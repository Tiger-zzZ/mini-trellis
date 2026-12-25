# Why mini works this way

A model can work out how to change a function by reading it. It has a harder time discovering why your team kept an exception, or which half of a release someone already checked. mini gives that information a home in the repository and lets the agent decide when to use it.

![Project knowledge informs the task. New decisions return to their source.](assets/harness-en.svg)

## Start with a map

[OpenAI’s harness engineering team](https://openai.com/index/harness-engineering/) uses the repository instructions as a table of contents. In mini, `.trellis/index.md` points to the project’s own sources.

At startup, a supported integration points the agent to the project’s knowledge. The agent can open a relevant entry, search project documents with `mem recall` and read the full source when the excerpt leaves a condition unclear. The session starts small even when the project has years of decisions.

Anthropic describes the same opportunity in context engineering: an agent can hold short references and fetch details during the task. In our publishing example, the agent needs one passage about bilingual guides before choosing its deliverables. [Context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) · [Try the lookup](case-memory.md)

## Give an old decision an address

A useful record says what the team decided, when it applies and where the evidence is. Update the guide or spec that owns the subject. The next reader can find the current answer and, when it matters, follow its history. Supported local conversation search helps recover the original wording.

LongMemEval evaluates whether systems can use information across sessions, handle changes in what they know and reason about time. Those distinctions informed a small editorial choice in mini: revise the current topic when a rule changes. A team that once shipped English first can now keep its bilingual publishing rule in the same section. Anthropic’s account of agent memory also distinguishes saving an experience from turning it into knowledge that later work can retrieve. [The components of agent memory](https://www.anthropic.com/research/components-of-agent-memory) · [LongMemEval, ICLR 2025](https://arxiv.org/abs/2410.10813) · [Maintain a decision](writing-notes.md)

## Set the outcome and give the model room

For a piece of work that needs a handoff, the plan names the deliverable, its constraints and what would count as done. The agent chooses how to inspect the project, edit files and verify the result with its own tools. A later session gets the same plan, including what has already passed.

In Anthropic’s long-running app experiments, stronger models let the team remove some intermediate steps while keeping planning and evaluation where they helped. Our choice is to keep project-specific goals and evidence in the repo, and give the model discretion over the route. For the guide handoff, the result is easy to inspect: open both guides and run the command in them. [Harness design for long-running application development](https://www.anthropic.com/research/harness-design-long-running-apps) · [Try the handoff](case-handoff.md)

## Two questions for the design

**Did the agent find the right source?** Let two conflicting rules take effect in sequence. Repeat the question and inspect the source, conditions and date behind the answer. [MemDev-Bench](https://arxiv.org/abs/2610.27524) considers which history was available at the time and how relevant it was. [SWE Context Bench](https://arxiv.org/abs/2602.08316) asks whether agents can reuse experience across related tasks.

**Did it change the work?** After an agent finds the bilingual rule, inspect the proposed change for both guides and check that both pages work. [Our development experiments](benchmarks.md) separate retrieval traces, independent checks and cost.
