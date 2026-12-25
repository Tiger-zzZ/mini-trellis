# mini-trellis-core

The [mini-trellis](https://github.com/Tiger-zzZ/mini-trellis) CLI uses these `mem` primitives to search project Markdown by default and read source excerpts on demand. Use `source: "history"` for local conversations from Claude Code, Codex, OpenCode V1, Pi, Factory Droid and Antigravity. Use `source: "all"` to search both documents and conversations. The CLI performs this retrieval against local files. A coding agent can include retrieved excerpts in requests to its configured model provider.

```ts
import { recallMem, readMemRefs } from "mini-trellis-core/mem";
```

Most people want the CLI instead: `npm install -g mini-trellis`.

AGPL-3.0-only. See `LICENSE` and `COPYRIGHT`.
