"""Exercise a packed npm executable in a fresh project outside the build tree."""

import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile


def smoke(executable: Path, root: Path) -> None:
    env = {**os.environ, "CODEX_THREAD_ID": "delivery", "PYTHONUTF8": "1"}

    def run(*args, payload=None):
        result = subprocess.run(
            args, cwd=root, env=env, encoding="utf-8", capture_output=True,
            input=json.dumps(payload) if payload else None, timeout=30,
        )
        if result.returncode:
            raise RuntimeError(f"{args}: {result.stderr or result.stdout}")
        return result.stdout

    def cli(*args):
        return json.loads(run(executable, *args, "--json"))

    run("git", "init", "-q")
    expected = json.loads((Path(__file__).resolve().parents[2] / "package.json").read_text(encoding="utf-8"))
    assert run(executable, "--version").strip() == expected["version"]
    run(executable, "init", "--yes", "--user", "tester", "--codex", "--claude", "--antigravity")
    assert cli("doctor")["ok"]

    spec = root / ".trellis/spec/callbacks.md"
    spec.write_text("# Payment callbacks\nDuplicate receipts reuse the original order.\n", encoding="utf-8")
    hit = cli("mem", "recall", "Duplicate receipts")["hits"][0]
    assert hit["path"] == ".trellis/spec/callbacks.md"
    assert "reuse the original order" in cli("mem", "read", hit["ref"])["reads"][0]["text"]

    source = ".trellis/work/回调 review/task_plan.md"
    plan = root / source
    plan.parent.mkdir(parents=True)
    plan.write_text("# Payment\n## Next step\nCheck receipts.\n", encoding="utf-8")
    helper = ".trellis/scripts/task_record.py"
    run(sys.executable, helper, "select", "--host", "codex", "--source", source)
    report = cli("refresh")
    assert report["ok"] and all(item["action"] == "unchanged" for item in report["items"])
    config = json.loads((root / ".codex/hooks.json").read_text(encoding="utf-8"))
    command = config["hooks"]["SessionStart"][0]["hooks"][0]["command"]
    # The clean CI environment uses a plain python/python3 or py -3 launcher.
    result = run(*command.split(), payload={"source": "resume", "session_id": "delivery"})
    context = json.loads(result)["hookSpecificOutput"]["additionalContext"]
    assert source in context and "Check receipts." in context
    print(f"Packaged CLI {expected['version']} passed on {sys.platform} / Python {sys.version.split()[0]}")


if __name__ == "__main__":
    binary = Path(sys.argv[1]).absolute()
    if os.name == "nt":
        binary = binary.with_suffix(".cmd")
    with tempfile.TemporaryDirectory(prefix="mini project ") as directory:
        smoke(binary, Path(directory).resolve())
