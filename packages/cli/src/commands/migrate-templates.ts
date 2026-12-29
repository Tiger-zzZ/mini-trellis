import fs from "node:fs";
import path from "node:path";
import { guidesIndexContent } from "../templates/markdown/index.js";
import { hashContent } from "../utils/managed-manifest.js";
import { lstatIfPresent } from "../utils/managed-path-safety.js";
import { writeFileAtomic } from "../utils/atomic-write.js";

import { originals } from "../constants/trellis-originals.js";

const guide = ".trellis/spec/guides/index.md";
interface TemplateRepair {
  relative: string;
  before: string;
  after: string | null;
}

// A template is never identified through an alias to another project file.
function readOriginal(root: string, relative: string): string | undefined {
  const target = path.join(root, relative);
  let file = root;
  for (const part of relative.split("/")) {
    file = path.join(file, part);
    const stat = lstatIfPresent(file);
    if (file === target && stat?.isFile()) return fs.readFileSync(file, "utf8");
    if (!stat?.isDirectory()) return;
  }
}

/** Shared by doctor and migrate, including projects already using mini. */
export function templateRepairs(
  root: string,
  migrating = false,
): TemplateRepair[] {
  const changes = new Map<string, TemplateRepair>();
  for (const [relative, digest, prefix] of originals) {
    if (changes.has(relative)) continue;
    const before = readOriginal(root, relative);
    if (before === undefined) continue;
    const text = before.replaceAll("\r\n", "\n");
    if (hashContent(text.slice(0, prefix)) !== digest) continue;
    changes.set(relative, {
      relative,
      before,
      after: prefix ? text.slice(prefix) : null,
    });
  }
  // Replace a stock index with just the remaining project topics. Never
  // regenerate an index that a user composed or edited in place.
  for (const item of changes.values()) {
    if (item.after === null) continue;
    const dir = path.posix.dirname(item.relative);
    const links = fs
      .readdirSync(path.join(root, dir), { withFileTypes: true })
      .filter(
        (e) =>
          e.isFile() &&
          e.name.endsWith(".md") &&
          !["index.md", "mini-memory.md"].includes(e.name) &&
          !changes.has(dir + "/" + e.name) &&
          !item.after?.includes(e.name),
      )
      .map(
        (e) =>
          "- [" +
          path.basename(e.name, ".md") +
          "](./" +
          encodeURIComponent(e.name) +
          ")",
      );
    const heading = item.relative === guide ? guidesIndexContent : "";
    item.after =
      [heading, item.after, links.length ? links.join("\n") + "\n" : ""]
        .filter(Boolean)
        .join("\n") || null;
  }
  if (!changes.has(guide) && (migrating || changes.size)) {
    const before = readOriginal(root, guide);
    if (before !== undefined && !before.includes("mini-memory.md"))
      changes.set(guide, {
        relative: guide,
        before,
        after: before + "\n- [Mini-Trellis Memory Layer](./mini-memory.md)\n",
      });
  }
  return [...changes.values()];
}

export function applyTemplateRepairs(
  root: string,
  repairs: TemplateRepair[],
): void {
  for (const { relative, before } of repairs) {
    if (readOriginal(root, relative) !== before)
      throw new Error(
        relative + " changed after preview. Run migrate --dry-run again.",
      );
  }
  for (const { relative, after } of repairs) {
    const file = path.join(root, relative);
    if (after === null) fs.unlinkSync(file);
    else writeFileAtomic(file, after);
  }
}
