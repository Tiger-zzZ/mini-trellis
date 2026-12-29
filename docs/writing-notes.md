# Writing and updating knowledge

Start with the source that answers the question. Check its conditions, any confirmed changes and which files the request authorizes you to edit.

## Choose a location

| Material | Recommended home |
| --- | --- |
| Project purpose, modules, implemented behavior | Existing README or architecture guide |
| A confirmed or corrected rule that applies to future changes | The existing contract or a new `.trellis/spec/` topic when needed |
| A question another task will face, with evidence and trade-offs | The existing topic or a stable topic in `.trellis/research/` |
| Task progress, test results, outstanding checks and next steps | The original plan or report, with a link to the result |
| A requested dated record, or an event or handoff worth finding by date | An optional `.trellis/workspace/<name>/journal-*.md` entry |

Project documents under README, `docs/`, and `doc/` participate in recall. The [source reference](recall.md#sources) describes discovery in detail.

## Working with project documents

A README or project guide can be the sole authority. Before relying on a named document, check linked corrections with `mini-trellis mem related docs/callbacks.md` using its actual path, or reuse a current check. Read the cited passage and compare versions, exceptions and approval. An incoming link can also be a proposal.

| Request | Expected changes |
| --- | --- |
| Check a decision or look up a plan | Report the evidence and gaps. Leave project files untouched |
| Remember a change or organize history | Maintain the relevant internal topic. Leave project docs in their original format and location |
| Edit a specific document | Edit that document in place. A docs-only request needs no internal copy, catalog change or journal |

Project rules may also authorize updates to affected docs as part of development. An authorized task can maintain its original plan under `docs/`. Neither case extends permission to every linked file.

If an approved change is missing from a project guide, save only the difference in the authorized internal topic. Include its conditions, decision source and pending sync. For example, in `.trellis/spec/backend/callbacks.md` use `[delivery guide](../../../docs/callbacks.md#delivery)`. For a guide without stable headings, link the file and identify the passage in the internal note. Verify the reference. The guide needs no backlink or metadata.

When the guide catches up, compare each condition and stop applying changes it already covers. Retire resolved or withdrawn differences during authorized maintenance. Preserve the earlier evidence. If the decision or its scope is uncertain, flag the gap instead of selecting a rule based on location or date.

## Internal navigation

Create `.trellis/index.md` on the first internal topic write. Give each selected topic one line, for example `- .trellis/spec/backend/callbacks.md — changing delivery retries`. Update the line when the topic moves or its purpose changes. Keep the current rule, exceptions, date and status in the owning document. When a value changes, update the affected version and keep other active versions explicit. Link the earlier decision or test. If this note is the only source for an old value or its rationale, preserve that evidence here.

Hand-written entries can also use `- path.md - when to read` or `- [when to read](path.md)`. Use paths relative to the project root. Markdown links can use URL encoding, for example `[callback rules](docs/回调%20规则.md)`. An entry may point to a README or a document under `docs/` or `doc/` in a nested Git checkout or a package with a `package.json`. This adds a navigation link without expanding recall’s search roots. The startup message gives the number of invalid entries and up to three source line numbers. If no entry is usable, it lists the existing spec indexes.

## A short spec

```markdown
# Callback idempotency

## Current conclusions

Every callback carries an idempotency key. Repeated delivery returns the
first result. The uniqueness check happens within the ledger transaction.

Implemented. The duplicate-delivery test covers retries of the same key.
```

Link a new spec from the relevant directory's `index.md`. Keep each rule scoped to the module it affects. Ask the agent to use `mini-trellis-update-spec` when maintaining a durable convention. Include the business name, identifiers, conditions and a concrete example or test where useful. A plan can link directly to this rule and explain how it changes the acceptance check.

## A research note

```markdown
# Callback retries

## Current conclusions

Agreed on <confirmation date>, pending implementation. Allow up to four total
attempts for `transient` failures, including the first. Allow one for `permanent`.

## Evidence

The upstream service has confirmed idempotent handling.
Rejected: deduplication before the ledger transaction broke reconciliation.
Sources: link the provider documentation and the relevant code or test.
```

This is an illustrative note; replace the policy and sources with those confirmed for your project. Retain the conditions, rejected alternatives, and corrections that explain the decision.

<a id="a-journal-entry"></a>
## Topics, plans and optional journals

Use remember for ordinary corrections and requested project descriptions. For durable contracts, use update-spec to maintain the authorized section and its internal navigation. Preserve the source, conditions and applicable version. Verify the change once. When only an internal index link is missing, repair just that link within scope. Keep status, next steps and test runs in the existing plan or report.

Start a research topic when evidence can inform a specific future decision and no existing document answers the question. Compare the question, subject and scope. Experiments on two upstream services can both refine the same retry topic. Manual resend approval belongs to a separate topic. Keep conclusions, reasoning, evidence links and open questions there. Link detailed runs in the original report. Once a spec or docs page owns the rule, keep the rationale in research and link to the current rule.

Write a short journal only on explicit request or when a milestone or handoff is worth finding by date. For a lookup or a restatement of the same handoff, link to the original entry as written. Record a later occurrence, a new milestone or an explicitly requested separate entry even if the title matches. A journal can carry a handoff without a plan. During cleanup, recover unique decisions and corrections from older journals into their topics before reducing visibility. Keep original events and their sources accessible.

<a id="journal-links"></a>
### Linking a journal to a topic

`add_session.py --topic` accepts a readable, nonempty `.md` file in `.trellis/spec/` or `.trellis/research/`, a root `README*.md`, or a `.md` or `.mdx` file in project-root `docs/` or `doc/`. A package README and a task plan are outside this set. When a text reference suffices, put the actual path in `--summary` and omit the unsupported argument. If a structured link is required, report that gap. Correct invalid input before retrying.

Journal entries retain the full subject for each commit, including subjects supplied with `--commit-subject`. If a retry finds an older entry with a shortened subject, check the original commit for the complete wording.

Test bullets retain the supplied outcome, including failures or tests not run. No commit evidence means only that there are no associated commits. A successful recorder exit verifies the journal and index, not the topic's meaning or the completion of development.

Recording uses a bounded process lock within one checkout. A partial index failure keeps the journal and reports a checkpoint. Verify the existing event, resolve the cause and retry the same command. If a topic is missing, inspect the original entry and link. Report the incomplete step and wait for the original to be available. Dropping `--topic` changes the event and can duplicate it. Leave conflicting files untouched. New topic-linked records include the topic's content version in their retry identity, so a correction can create a new entry even with the same title and summary. Legacy records without that version retain their old retry identity and report the limitation.

Keep workspace and runtime writes in their original directories. The recorder rejects redirected directories, shared file links and conflicting edits to the volume or index. Recheck the actual files before retrying.

The recorder checks distinct commits at the tips of local and remote-tracking branches in batches when choosing a session number. Separate worktrees can still choose the same uncommitted session number. After merging, inspect complete entries and both history rows; choosing one index side or using Git union is insufficient. A detected duplicate number stops new recording until repaired. Direct edits to the same topic also need normal conflict review.

<a id="changed-decisions"></a>
## When a decision changes

Run [`mem related`](recall.md#maintenance) on the owning path. Compare what the cited documents and plans say under the same conditions. Keep the current value in one place and link to it. Preserve dated observations, reasons for the old rule and unresolved alternatives. If the update stopped partway through, verify the owner, references and catalog separately. Recheck the current request before completing missing edits. Preserve the original acceptance criteria of earlier tasks.

For research, combine equivalent conclusions under matching conditions and retain counterexamples. Split independent questions. Prefer retiring an active catalog entry in place, so the original remains searchable. Before a move, check incoming links, old anchors and unfinished journal writes. Keep the original in place if coverage or retries are uncertain. Verify both paths after a move. Changing location alone leaves the decision in effect.

For an internal note, edit the affected section in place. When the entire note has been replaced, keep the old note and identify its successor at the top.

```markdown
---
status: superseded
superseded_by: .trellis/research/current-retries.md
---
```

The target is relative to the repository root. Recall follows the chain within eligible sources. It quotes the complete replacement when space allows. Use `mini-trellis mem read "<old-ref>" --successor` to open a verified replacement and get its own reference. Reading the previous reference alone returns the previous text.

A missing target, path outside the document sources, cycle or incomplete check leaves the replacement unverified. A changed modification time alone does not establish a replacement relationship.

## Review before sharing

Check the current code or tests for claims about implemented behavior. Preserve the document's language and useful source links. Review the diff for credentials, private conversations, and project-specific information before adding it to a shared repository.
