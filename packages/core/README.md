# mini-trellis-core

The [mini-trellis](https://github.com/Tiger-zzZ/mini-trellis) CLI uses these `mem` primitives to search project Markdown by default and read source excerpts on demand. Use `source: "history"` for local conversations from Claude Code, Codex, OpenCode V1, Pi, Factory Droid and Antigravity. Use `source: "all"` to search both documents and conversations. The CLI performs this retrieval against local files. A coding agent can include retrieved excerpts in requests to its configured model provider.

```ts
import { recallMem, readMemRefs } from "mini-trellis-core/mem";

const options = { query: "callback retries", cwd: process.cwd() };
const page = recallMem(options);
if (page.next) {
  const more = recallMem({ ...options, continuation: page.next });
}
const hit = page.hits[0];
if (hit?.sourceKind === "doc") {
  const part = readMemRefs({ refs: [hit.ref], successor: hit.successorExcerptOmitted }).reads[0];
  if (part?.next) {
    const more = readMemRefs({ refs: [part.ref], continuation: part.next });
  }
}
```

Reuse each token with its original query or document ref. Restart a query on `recall-page-invalid`. Each page rechecks the versions of its ranked sources and their verified replacements, including those absent from the hit list. Check `warnings` and `incomplete` before interpreting a miss. `maxChars` covers compact JSON records. Set `includeStatus: true` to reserve space for page status and separators as well. Account for diagnostics separately. A synchronous host can signal cancellation between sources with `cancelled(relativePath)`.

Most people want the CLI instead: `npm install -g mini-trellis`.

AGPL-3.0-only. See `LICENSE` and `COPYRIGHT`.
