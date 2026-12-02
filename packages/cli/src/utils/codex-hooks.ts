import { isDeepStrictEqual } from "node:util";
import { mergeJsonValues } from "./managed-merge.js";

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Update the known old default without registering our command a second time. */
export function mergeCodexHooks(existing: unknown, desired: unknown): unknown {
  const merged = mergeJsonValues(existing, desired);
  if (
    !isObject(existing) ||
    !isObject(existing.hooks) ||
    !Array.isArray(existing.hooks.SessionStart) ||
    !isObject(desired) ||
    !isObject(desired.hooks) ||
    !Array.isArray(desired.hooks.SessionStart) ||
    !isObject(merged) ||
    !isObject(merged.hooks)
  )
    return merged;
  const template = desired.hooks.SessionStart[0] as unknown;
  if (!isObject(template) || !Array.isArray(template.hooks)) return merged;
  const expected = template.hooks[0] as unknown;
  if (
    !isObject(expected) ||
    expected.type !== "command" ||
    typeof expected.command !== "string"
  )
    return merged;
  const legacy = { ...expected, additionalContextLimit: 2500 };
  const seen: { context: Record<string, unknown>; hook: unknown }[] = [];
  let registered = false;
  const groups = existing.hooks.SessionStart.flatMap(
    (group: unknown): unknown[] => {
      if (
        !isObject(group) ||
        group.matcher !== template.matcher ||
        !Array.isArray(group.hooks)
      )
        return [group];
      const context = { ...group };
      delete context.hooks;
      const hooks = group.hooks.flatMap((hook: unknown): unknown[] => {
        if (
          !isObject(hook) ||
          hook.type !== expected.type ||
          hook.command !== expected.command
        )
          return [hook];
        registered = true;
        // Preserve custom options; only the exact former template is upgraded.
        const updated = isDeepStrictEqual(hook, legacy) ? expected : hook;
        if (
          seen.some(
            (item) =>
              isDeepStrictEqual(item.context, context) &&
              isDeepStrictEqual(item.hook, updated),
          )
        )
          return [];
        seen.push({ context, hook: updated });
        return [updated];
      });
      return hooks.length || !group.hooks.length ? [{ ...group, hooks }] : [];
    },
  );
  return registered
    ? { ...merged, hooks: { ...merged.hooks, SessionStart: groups } }
    : merged;
}
