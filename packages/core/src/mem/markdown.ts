/** Markdown structure shared by section matching, citations and journal browsing.
 * Masking preserves UTF-16 offsets so excerpts and references use the source. */
const FENCE = /^ {0,3}(`{3,}|~{3,})([^\r]*)/;
const MARKER = /^<!-- trellis-session: (?:v=\d+ )?fp=[0-9a-f]{16} -->\r?$/;

function recorded(lines: string[], at: number): boolean {
  return /^## Session \d+:/.test(lines[at]) && MARKER.test(lines[at + 1] ?? "") &&
    !lines[at + 2]?.trim() && /^\*\*Date\*\*: \d{4}-\d\d-\d\d\s*$/.test(lines[at + 3] ?? "") &&
    /^\*\*Task\*\*: /.test(lines[at + 4] ?? "");
}

/** A complete example in a closed block is still an example. A new opening
 * with an info string belongs to the following record, not the old fence. */
function closingFence(lines: string[], at: number, fence: string): number {
  for (let i = at; i < lines.length; ++i) {
    const match = FENCE.exec(lines[i]);
    if (!match?.[1].startsWith(fence)) continue;
    return match[2].trim() ? -1 : i;
  }
  return -1;
}

export function markdownProse(text: string, uncertain?: (line: number) => void): string {
  if (!text.includes("```") && !text.includes("~~~") && !text.includes("<!--")) return text;
  const lines = text.split("\n");
  let fence: string | undefined;
  let comment = false;
  let exampleEnd = -1;
  let unresolved: number | undefined;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // A pasted diagnostic can leave an open block. Never rely on a title or
    // marker alone when resuming at the next recorder-generated header.
    if ((fence || comment) && i > exampleEnd && recorded(lines, i)) {
      exampleEnd = fence ? closingFence(lines, i + 5, fence) : -1;
      if (exampleEnd !== -1) uncertain?.(i + 1);
      else {
        if (unresolved) uncertain?.(unresolved);
        unresolved = undefined;
        fence = undefined;
        comment = false;
      }
    }
    if ((fence || comment) && i > exampleEnd && /^## Session \d+:/.test(line))
      unresolved ??= i + 1;
    const marker = !comment && FENCE.exec(line);
    if (fence || (marker && (marker[1][0] !== "`" || !marker[2].includes("`")))) {
      if (!fence && marker) fence = marker[1];
      else if (fence && marker && marker[1].startsWith(fence) && !marker[2].trim()) {
        fence = undefined;
        unresolved = undefined;
      }
      lines[i] = " ".repeat(line.length);
      continue;
    }
    if (!comment && !line.includes("<!--")) continue;
    let shown = "";
    let from = 0;
    for (;;) {
      const start = comment ? 0 : line.indexOf("<!--", from);
      if (start < 0) break;
      const close = line.indexOf("-->", comment ? 0 : start + 4);
      comment = close < 0;
      shown += line.slice(from, start);
      from = comment ? line.length : close + 3;
      shown += " ".repeat(from - start);
      if (comment) break;
      unresolved = undefined;
    }
    lines[i] = shown + line.slice(from);
  }
  if (unresolved) uncertain?.(unresolved);
  return lines.join("\n");
}

/** Delimiters of the same length form an inline example. Don't erase its
 * source text from keyword search, only ignore links inside it. */
function maskInlineCode(text: string): string {
  if (!text.includes("`")) return text;
  let open: RegExpExecArray | undefined;
  let result = "";
  let from = 0;
  for (const run of text.matchAll(/`+|\n/g)) {
    if (run[0] === "\n") open = undefined;
    else if (!open) open = run;
    else if (open[0] === run[0]) {
      const end = run.index + run[0].length;
      result += text.slice(from, open.index) + " ".repeat(end - open.index);
      from = end;
      open = undefined;
    }
  }
  return result + text.slice(from);
}

interface InlineLink {
  start: number;
  labelEnd: number;
  target: string;
  end: number;
}

/** Single-line inline Markdown links. Keep balanced label brackets separate
 * from parentheses in the destination, including old unescaped topic labels. */
export function* inlineLinks(text: string): Generator<InlineLink> {
  if (!text.includes("](")) return;
  text = maskInlineCode(markdownProse(text));
  const stack: number[] = [];
  const suffix = /(?:[ \t]+(?:"[^"\r\n]*"|'[^'\r\n]*'))?[ \t]*\)/y;
  const tokens = /\\[^\r\n]|[\n[\]]/g;
  for (let match; (match = tokens.exec(text)); ) {
    if (match[0] === "\n") stack.length = 0;
    if (match[0] === "[") stack.push(match.index);
    if (match[0] !== "]") continue;
    const start = stack.pop();
    if (start === undefined || text[tokens.lastIndex] !== "(") continue;
    let pos = tokens.lastIndex + 1;
    while (text[pos] === " " || text[pos] === "\t") pos++;
    const angle = text[pos] === "<";
    if (angle) pos++;
    const from = pos;
    let depth = 0;
    while (pos < text.length) {
      const ch = text[pos];
      if (/[\r\n<>]/.test(ch)) break;
      if (!angle) {
        if (/\s/.test(ch) || (ch === ")" && depth === 0)) break;
        if (ch === "(") depth++;
        if (ch === ")") depth--;
      }
      if (ch === "\\" && /[()\\]/.test(text[pos + 1])) pos++;
      pos++;
    }
    if (depth) {
      // This run has no balanced destination. Don't re-scan the same
      // suffix for each subsequent "](" in a malformed run.
      tokens.lastIndex = pos;
      continue;
    }
    if (pos === from || (angle && text[pos] !== ">")) continue;
    suffix.lastIndex = pos + Number(angle);
    if (!suffix.test(text)) continue;
    // A recognized link cannot itself form the label of another link.
    stack.length = 0;
    tokens.lastIndex = suffix.lastIndex;
    const target = text.slice(from, pos).replace(/\\([()\\])/g, "$1");
    yield { start, labelEnd: match.index, target, end: tokens.lastIndex };
  }
}

export function linkText(text: string, mode: "index" | "label" | "offsets"): string {
  if (!text.includes("](")) return text;
  let result = "";
  let from = 0;
  for (const { start, labelEnd, end } of inlineLinks(text)) {
    result += text.slice(from, start);
    const label = text.slice(start + 1, labelEnd);
    if (mode === "index") result += " ";
    else if (mode === "label") result += label;
    else result += " " + label + " ".repeat(end - labelEnd);
    from = end;
  }
  return result + text.slice(from);
}
