import { lstatSync, mkdirSync, renameSync, writeFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { randomUUID } from "node:crypto"

/** Best-effort diagnostics without prompt text, session identifiers or secrets. */
export function writeRuntimeStatus(directory, status, outputChars = 0, errorCategory) {
  const target = join(directory, ".trellis", ".runtime", "hooks", "opencode.json")
  const temporary = `${target}.${randomUUID()}.tmp`
  try {
    let parent = directory
    for (const name of [".trellis", ".runtime", "hooks"]) {
      parent = join(parent, name)
      const entry = lstatSync(parent, { throwIfNoEntry: false })
      if (entry ? !entry.isDirectory() : name === ".trellis") return
    }
    const file = lstatSync(target, { throwIfNoEntry: false })
    if (file && (!file.isFile() || file.nlink !== 1)) return
    mkdirSync(parent, { recursive: true })
    writeFileSync(temporary, JSON.stringify({ schema: 1, platform: "opencode", last_hook_at: new Date().toISOString(), last_status: status, last_output_chars: outputChars, ...(errorCategory ? { last_error_category: errorCategory } : {}) }) + "\n")
    renameSync(temporary, target)
  } catch {
    try { rmSync(temporary, { force: true }) } catch { /* Diagnostics must not block a session. */ }
  }
}
