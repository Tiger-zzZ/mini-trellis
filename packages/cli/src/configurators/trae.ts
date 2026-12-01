import { AI_TOOLS } from "../types/ai-tools.js";
import { readScript } from "../templates/extract.js";
import { TRAE_SESSION_START } from "../utils/trae-hooks.js";
import {
  collectSharedHooks,
  collectSkillTemplates,
  resolveAllAsSkills,
  resolveBundledSkills,
  resolvePlaceholders,
} from "./shared.js";

const TRAE_SKILL_NOTE = `

## Trae

SessionStart supplies a short project knowledge entry on new sessions. Follow the project instructions and open the relevant catalog entry. Fill gaps with \`mini-trellis mem recall\`, then \`mini-trellis mem read\`. Trae conversation history and compression boundaries are not parsed. After a confirmed decision, use \`/mini-trellis-remember\`.
`;

/** Trae desktop skills and its startup-only SessionStart contract. */
export function collectTraeTemplates(): Map<string, string> {
  const ctx = AI_TOOLS.trae.templateContext;
  const files = collectSkillTemplates(
    ".trae/skills",
    resolveAllAsSkills(ctx),
    resolveBundledSkills(ctx),
  );
  const insight = ".trae/skills/mini-trellis-session-insight/SKILL.md";
  const body = files.get(insight);
  if (body) files.set(insight, `${body.trimEnd()}\n${TRAE_SKILL_NOTE}`);
  // Incremental installs must ship the helpers used by the new hook too.
  for (const script of ["common/recording_lock.py", "common/active_task.py"]) {
    files.set(`.trellis/scripts/${script}`, readScript(script));
  }
  for (const [relative, content] of collectSharedHooks(".trae/hooks", "trae")) {
    files.set(relative, content);
  }
  files.set(
    ".trae/hooks.json",
    resolvePlaceholders(
      JSON.stringify(
        {
          version: 1,
          hooks: {
            SessionStart: [
              {
                hooks: [
                  {
                    type: "command",
                    command: `{{PYTHON_CMD}} ${TRAE_SESSION_START}`,
                    timeout: 30,
                  },
                ],
              },
            ],
          },
        },
        null,
        2,
      ) + "\n",
      ctx,
    ),
  );
  return files;
}
