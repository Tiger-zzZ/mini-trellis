import fs from "node:fs";
import path from "node:path";

import { isManagedPath, isManagedRootDir } from "../configurators/index.js";
import { FILE_NAMES } from "../constants/paths.js";
import { managedBlockRange } from "./managed-merge.js";
import {
  assertSafeManagedPath,
  ManagedAssetConflict,
} from "./managed-path-safety.js";

export const TRELLIS_BLOCK_START = "<!-- TRELLIS:START -->";
export const TRELLIS_BLOCK_END = "<!-- TRELLIS:END -->";

/** Both products use the same markers. Check their boundaries before ownership. */
export function readAgentsBlock(
  cwd: string,
): "absent" | "mini-trellis" | "legacy" {
  let agents: string;
  try {
    const file = assertSafeManagedPath(
      fs.realpathSync(cwd),
      FILE_NAMES.AGENTS,
      {
        followLeaf: true,
      },
    );
    if (!fs.existsSync(file)) return "absent";
    agents = fs.readFileSync(file, "utf8");
  } catch (error) {
    throw new ManagedAssetConflict(
      FILE_NAMES.AGENTS,
      error instanceof Error ? error.message : String(error),
    );
  }
  const range = managedBlockRange(
    agents,
    TRELLIS_BLOCK_START,
    TRELLIS_BLOCK_END,
  );
  if (!range) return "absent";
  const block = agents.slice(range.start, range.end);
  return /^# mini-trellis\r?$/m.test(block) &&
    block.includes("Managed by mini-trellis.")
    ? "mini-trellis"
    : "legacy";
}

/** Remove empty managed parents without deleting a managed root directory. */
export function cleanupEmptyDirs(cwd: string, dirPath: string): void {
  const dirPosix = dirPath.replace(/\\/g, "/");
  const segments = dirPosix.split("/");

  if (
    path.posix.isAbsolute(dirPosix) ||
    segments.some(
      (segment) => segment === "" || segment === "." || segment === "..",
    ) ||
    !isManagedPath(dirPosix) ||
    isManagedRootDir(dirPosix)
  ) {
    return;
  }

  const canonicalCwd = fs.realpathSync(cwd);
  const fullPath = path.resolve(canonicalCwd, ...segments);
  const relative = path.relative(canonicalCwd, fullPath);
  if (
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    return;
  }
  if (!fs.existsSync(fullPath)) return;

  try {
    const canonicalFullPath = fs.realpathSync(fullPath);
    const canonicalRelative = path.relative(canonicalCwd, canonicalFullPath);
    if (
      canonicalRelative === "" ||
      canonicalRelative === ".." ||
      canonicalRelative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(canonicalRelative)
    ) {
      return;
    }

    const stat = fs.lstatSync(fullPath);
    if (!stat.isDirectory() || stat.isSymbolicLink()) return;

    if (fs.readdirSync(fullPath).length === 0) {
      fs.rmdirSync(fullPath);
      const parent = path.posix.dirname(dirPosix);
      if (parent !== "." && parent !== dirPosix && !isManagedRootDir(parent)) {
        cleanupEmptyDirs(cwd, parent);
      }
    }
  } catch {
    // Cleanup is best-effort; permission/race failures leave the directory.
  }
}
