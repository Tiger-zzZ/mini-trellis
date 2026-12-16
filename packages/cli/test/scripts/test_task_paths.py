"""Run the task helper with the exact Python selected by the platform CI job."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


TEMPLATES = Path(__file__).resolve().parents[2] / "src/templates"
HELPER = ".trellis/scripts/task_record.py"
SOURCE = ".trellis/work/分屏 review/task_plan.md"


class TaskPaths(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name).resolve()
        shutil.copytree(TEMPLATES / "trellis/scripts", self.root / ".trellis/scripts")
        plan = self.root / SOURCE
        plan.parent.mkdir(parents=True)
        plan.write_text("# Reader\n## Next step\nCheck preferences.\n", encoding="utf-8")
        # Avoid inheriting an outer host's project, hook settings or session.
        self.env = {
            k: v for k, v in os.environ.items()
            if k.upper() in {"PATH", "SYSTEMROOT", "TEMP", "TMP"}
        }
        self.env.update(CODEX_THREAD_ID="reader", CLAUDE_CODE_SESSION_ID="reader")

    def invoke(self, script, *args, payload=None, code=0):
        result = subprocess.run(
            [sys.executable, "-B", "-X", "utf8", script, *args],
            cwd=self.root, env=self.env, encoding="utf-8", capture_output=True,
            input=json.dumps(payload) if payload else None, timeout=15,
        )
        self.assertEqual(result.returncode, code, result.stderr or result.stdout)
        return json.loads(result.stdout)

    def test_list_and_restore(self):
        self.assertEqual(
            self.invoke(HELPER, "list")["candidates"],
            [{"source": SOURCE, "first_line": "# Reader"}],
        )
        for host in ("codex", "claude"):
            with self.subTest(host=host):
                args = ["--host", host, "--source", SOURCE]
                self.assertEqual(self.invoke(HELPER, "select", *args)["status"], "selected")
                restored = self.invoke(HELPER, "selected", "--host", host)
                self.assertEqual(restored["status"], "selected")
                self.assertEqual(restored["source"], SOURCE)
                hook = self.root / f".{host}/hooks/session-start.py"
                hook.parent.mkdir(parents=True)
                shutil.copyfile(TEMPLATES / "shared-hooks/session-start.py", hook)
                output = self.invoke(hook, payload={"source": "resume", "session_id": "reader"})
                context = output["hookSpecificOutput"]["additionalContext"]
                self.assertIn(f"Selected plan: {SOURCE}", context)
                self.assertIn("Check preferences.", context)
                self.assertEqual(self.invoke(HELPER, "unselect", *args)["status"], "unselected")

    def test_windows_names_on_every_host(self):
        for source in (
            "Nul.md", "aux/plan.md", "conin$.md", "LPT²/plan.md", "COM1 .md",
            "name./plan.md", "C:plan.md", "bad?/plan.md",
        ):
            with self.subTest(source=source):
                result = self.invoke(HELPER, "select", "--host", "codex", "--source", source, code=1)
                self.assertEqual(result["status"], "invalid_source")


if __name__ == "__main__":
    unittest.main()
