import fs from "node:fs";
import path from "node:path";
import { AI_TOOLS } from "../types/ai-tools.js";
import { readScript } from "../templates/extract.js";
import {
  MINIMAX_HOOKS_PATH,
  checkMiniMaxHooks,
  miniMaxHooksTemplate,
} from "../utils/minimax-hooks.js";
import { lstatIfPresent } from "../utils/managed-path-safety.js";
import {
  assertProjectTemplatePaths,
  collectSharedHooks,
  collectSkillTemplates,
  getPythonCommandForPlatform,
  resolveAllAsSkills,
  resolveBundledSkills,
  renderTemplateMap,
} from "./shared.js";

// mcode also discovers .agents and .claude. Keep its copy in the native root
// so a refresh cannot change the skills installed for another host.
export function collectMiniMaxTemplates(): Map<string, string> {
  const context = AI_TOOLS.minimax.templateContext;
  const files = collectSkillTemplates(
    ".minimax/skills",
    resolveAllAsSkills(context),
    resolveBundledSkills(context),
  );
  // An incremental init must also install the helpers the hook imports.
  for (const script of [
    "common/recording_lock.py",
    "common/active_task.py",
    "common/knowledge_catalog.py",
  ]) {
    files.set(`.trellis/scripts/${script}`, readScript(script));
  }
  for (const [relative, content] of collectSharedHooks(
    ".minimax/hooks",
    "minimax",
  )) {
    files.set(relative, content);
  }
  files.set(
    MINIMAX_HOOKS_PATH,
    miniMaxHooksTemplate(getPythonCommandForPlatform()),
  );
  return files;
}

export function checkMiniMaxProject(cwd: string): {
  files: string[];
  registered: boolean;
} {
  const files = renderTemplateMap(collectMiniMaxTemplates());
  assertProjectTemplatePaths(cwd, files);
  return {
    files: [...files.keys()].filter((file) => file.startsWith(".minimax/")),
    registered: checkMiniMaxHooks(cwd, files),
  };
}

// mcode 0.8.x applies this UTF-8 budget to each project instruction file.
const INSTRUCTION_BUDGET = 32 * 1024;

/** mcode uses the first non-empty instruction file in each directory. */
export function miniMaxInstructionIssue(cwd: string): string | undefined {
  const file = path.join(cwd, "CLAUDE.md");
  const agents = path.join(cwd, "AGENTS.md");
  try {
    const stat = lstatIfPresent(file);
    if (
      stat?.isFile() &&
      (stat.size > INSTRUCTION_BUDGET || fs.readFileSync(file, "utf8").trim())
    ) {
      return "MiniMax Code reads CLAUDE.md before AGENTS.md. Make sure CLAUDE.md tells it to read the mini-trellis instructions in AGENTS.md.";
    }
    if (
      stat?.isSymbolicLink() &&
      fs.realpathSync(file) !== fs.realpathSync(agents)
    ) {
      return "CLAUDE.md is a link and may override AGENTS.md in MiniMax Code. Check the project instructions in a new session.";
    }
    if ((lstatIfPresent(agents)?.size ?? 0) > INSTRUCTION_BUDGET) {
      return "MiniMax Code may truncate AGENTS.md at 32 KiB. Keep the mini-trellis block near the top and check it in a new session.";
    }
  } catch {
    return "Could not check project instructions. Verify that MiniMax Code sees the mini-trellis block in AGENTS.md.";
  }
  return undefined;
}
