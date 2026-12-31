#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Session Start Hook - Inject structured context
"""
from __future__ import annotations

# IMPORTANT: Suppress all warnings FIRST
import warnings
warnings.filterwarnings("ignore")

import json
import hashlib
import os
import re
import shlex
import subprocess
import sys

# Importing the installed plan reader during a hook must not create project bytecode.
sys.dont_write_bytecode = True
from datetime import datetime, timezone
import tempfile
from io import StringIO
from pathlib import Path
from typing import BinaryIO, Iterator


def _normalize_windows_shell_path(path_str: str) -> str:
    """Normalize Unix-style shell paths to real Windows paths.

    On Windows, shells like Git Bash / MSYS2 / Cygwin may report paths like
    `/d/Users/...` or `/cygdrive/d/Users/...`. `Path.resolve()` will misinterpret
    these as `D:/d/Users...` on drive D: (or similar), breaking repo root
    detection.

    This function is intentionally conservative: it only rewrites patterns that
    unambiguously represent a drive letter mount.
    """
    if not isinstance(path_str, str) or not path_str:
        return path_str

    # Only relevant on Windows; keep other platforms untouched.
    if not sys.platform.startswith("win"):
        return path_str

    p = path_str.strip()

    # Already a Windows drive path (C:\... or C:/...)
    if re.match(r"^[A-Za-z]:[\/]", p):
        return p

    # MSYS/Git-Bash style: /c/Users/... or /d/Work/...
    m = re.match(r"^/([A-Za-z])/(.*)", p)
    if m:
        drive, rest = m.group(1).upper(), m.group(2)
        rest = rest.replace('/', '\\')
        return f"{drive}:\\{rest}"

    # Cygwin style: /cygdrive/c/Users/...
    m = re.match(r"^/cygdrive/([A-Za-z])/(.*)", p)
    if m:
        drive, rest = m.group(1).upper(), m.group(2)
        rest = rest.replace('/', '\\')
        return f"{drive}:\\{rest}"

    # WSL mounted drive (sometimes leaked into env): /mnt/c/Users/...
    m = re.match(r"^/mnt/([A-Za-z])/(.*)", p)
    if m:
        drive, rest = m.group(1).upper(), m.group(2)
        rest = rest.replace('/', '\\')
        return f"{drive}:\\{rest}"

    return path_str


MAX_CONTEXT_CHARS = 4000

RUNTIME_STATUS_VERSION = 1
_LAST_PROJECT_DIR: Path | None = None


def _resolve_project_dir(start: Path) -> Path:
    """Use the same nearest-project/Git boundary as recording and recall."""
    current = start.resolve()
    while True:
        trellis = current / ".trellis"
        if trellis.is_dir() and not trellis.is_symlink():
            return current
        marker = current / ".git"
        if marker.exists():
            return current if marker.is_file() or (marker / "HEAD").is_file() else start.resolve()
        if current == current.parent:
            return start.resolve()
        current = current.parent


def _antigravity_install_dir() -> Path | None:
    script = Path(__file__).absolute()
    if script.parts[-4:] == (".agents", "hooks", "mini-trellis", "session-start.py"):
        return script.parents[3]
    return None


def _workspace_dir(value: object) -> Path | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        path = Path(_normalize_windows_shell_path(value))
        if path.is_absolute() and path.is_dir():
            return path.resolve()
    except (OSError, RuntimeError, ValueError):
        pass
    return None


def _antigravity_project_dir(install_dir: Path, hook_input: dict) -> Path | None:
    owner = install_dir.resolve()
    if not Path(__file__).resolve().is_relative_to(owner):
        return None
    paths = hook_input.get("workspacePaths")
    if not isinstance(paths, list) or not paths:
        return None
    workspaces: list[Path] = []
    for value in paths:
        workspace = _workspace_dir(value)
        if workspace is None:
            return None
        workspaces.append(workspace)

    # Newer agy supplies cwd. Older payloads identify only the mounted folders.
    cwd = hook_input.get("cwd")
    if cwd is not None and cwd != "":
        current = _workspace_dir(cwd)
        if (
            current is None
            or not any(current.is_relative_to(workspace) for workspace in workspaces)
            or _resolve_project_dir(current) != owner
        ):
            return None
    elif {_resolve_project_dir(workspace) for workspace in workspaces} != {owner}:
        return None
    return owner

# Force UTF-8 on stdin/stdout/stderr on Windows. Default codepage there is
# cp936 / cp1252 / etc. — non-ASCII content (Chinese task names, prd snippets)
# both in stdin (hook payload from host CLI) and stdout (our emitted blocks)
# raises UnicodeDecodeError / UnicodeEncodeError. Equivalent to `python -X utf8`
# but applied per-stream so we don't depend on host CLI's command wiring.
if sys.platform.startswith("win"):
    import io as _io
    for _stream_name in ("stdin", "stdout", "stderr"):
        _stream = getattr(sys, _stream_name, None)
        if _stream is None:
            continue
        if hasattr(_stream, "reconfigure"):
            try:
                _stream.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[union-attr]
            except Exception:
                pass  # Optional Windows stream setup; keep hook startup non-fatal.
        elif hasattr(_stream, "detach"):
            try:
                setattr(sys, _stream_name, _io.TextIOWrapper(_stream.detach(), encoding="utf-8", errors="replace"))
            except Exception:
                pass  # Optional Windows stream setup; keep hook startup non-fatal.



def should_skip_injection() -> bool:
    """Honor global opt-outs and the running host's own non-interactive mode."""
    if os.environ.get("TRELLIS_HOOKS") == "0":
        return True
    if os.environ.get("TRELLIS_DISABLE_HOOKS") == "1":
        return True
    flags = {
        "claude": "CLAUDE_NON_INTERACTIVE",
        "qoder": "QODER_NON_INTERACTIVE",
        "droid": "FACTORY_NON_INTERACTIVE",
        "cursor": "CURSOR_NON_INTERACTIVE",
        "gemini": "GEMINI_NON_INTERACTIVE",
        "kiro": "KIRO_NON_INTERACTIVE",
        "copilot": "COPILOT_NON_INTERACTIVE",
        "trae": "TRAE_NON_INTERACTIVE",
        "zcode": "ZCODE_NON_INTERACTIVE",
    }
    disabled = {host for host, var in flags.items() if os.environ.get(var) == "1"}
    if not disabled:
        return False
    platform = _detect_platform({})
    return platform is None or platform in disabled


def read_file(path: Path, fallback: str = "") -> str:
    try:
        return path.read_text(encoding="utf-8")
    except (FileNotFoundError, PermissionError):
        return fallback


def _repo_relative(repo_root: Path, path: Path) -> str:
    try:
        return path.relative_to(repo_root).as_posix()
    except ValueError:
        return str(path)


def _run_git(repo_root: Path, args: list[str]) -> str | None:
    try:
        result = subprocess.run(
            ["git", *args],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=3,
            cwd=str(repo_root),
        )
    except (subprocess.TimeoutExpired, FileNotFoundError, PermissionError):
        return None
    if result.returncode != 0:
        return None
    return result.stdout.strip()


def _format_git_state(repo_root: Path) -> str:
    branch = _run_git(repo_root, ["branch", "--show-current"])
    status = _run_git(repo_root, ["status", "--porcelain"])
    if branch is None and status is None:
        return "Git: unavailable."
    name = "(unknown)" if branch is None else branch or "(detached)"
    changes = "changes unknown"
    if status is not None:
        changes = f"dirty {len(status.splitlines())} paths" if status else "clean"
    return f"Git: branch {name}; {changes}."


def _session_project_dir(owner: Path, cwd: object) -> Path | None:
    """Desktop may run the main checkout's hook for a linked worktree."""
    if cwd is None or cwd == "":
        return owner
    current = _workspace_dir(cwd)
    if current is None:
        return None
    project = _resolve_project_dir(current)
    if project == owner:
        return owner
    # A session can also cd into an unrelated project. Only switch to a
    # checkout registered by the repository that supplied the hook.
    listing = _run_git(owner, ["worktree", "list", "--porcelain", "-z"]) or ""
    for field in listing.split("\0"):
        if field.startswith("worktree ") and Path(field[len("worktree "):]) == project:
            return project
    return None


# Several hosts export CLAUDE_PROJECT_DIR as a compatibility alias. Prefer
# their own keys for both platform identification and project state.
PROJECT_DIR_ENV = {
    "ZCODE_PROJECT_DIR": "zcode",
    "CURSOR_PROJECT_DIR": "cursor",
    "CODEX_PROJECT_DIR": "codex",
    "CODEBUDDY_PROJECT_DIR": "codebuddy",
    "FACTORY_PROJECT_DIR": "droid",
    "GEMINI_PROJECT_DIR": "gemini",
    "QODER_PROJECT_DIR": "qoder",
    "KIRO_PROJECT_DIR": "kiro",
    "COPILOT_PROJECT_DIR": "copilot",
    "TRAE_PROJECT_DIR": "trae",
    "CLAUDE_PROJECT_DIR": "claude",
}


def _installed_platform() -> str | None:
    # Only the immediate installation path identifies this hook. A Codex
    # checkout may itself live under .claude/worktrees/ or inherit its env.
    folder = Path(__file__).parent
    if folder.name != "hooks":
        return None
    host = folder.parent.name
    if host == ".factory":
        return "droid"
    if host == ".minimax":
        return "minimax"
    return next((platform for platform in PROJECT_DIR_ENV.values() if host == "." + platform), None)


def _detect_platform(input_data: dict) -> str | None:
    if _antigravity_install_dir() is not None:
        return "antigravity"
    installed = _installed_platform()
    # Trae can import a second copy from Claude settings. Treat it as Trae
    # only when the native session and both project roots match this copy.
    if installed == "claude" and os.environ.get("TRAE_ENV_FILE"):
        owner = Path(__file__).absolute().parents[2].resolve()
        if (_workspace_dir(os.environ.get("TRAE_PROJECT_DIR")) == owner
                and _workspace_dir(os.environ.get("CLAUDE_PROJECT_DIR")) == owner):
            return "trae"
    if installed:
        return installed
    # Older or standalone copies can have a neutral script path.
    if isinstance(input_data.get("cursor_version"), str):
        return "cursor"
    return next((host for key, host in PROJECT_DIR_ENV.items() if os.environ.get(key)), None)


def _resolve_context_key(input_data: dict, platform: str | None) -> str | None:
    from common.active_task import resolve_context_key  # type: ignore[import-not-found]

    # An inherited shell identity cannot prove two startup events belong to
    # the same session. Deliver again when the host supplies no identity.
    return resolve_context_key(input_data, platform=platform, allow_environment_context=False)


def _persist_context_key_for_bash(context_key: str | None, platform: str, owner: Path) -> None:
    """Expose Trellis session identity to later shell commands.

    Claude Code and Trae SessionStart hooks can append exports to their native
    env file; those variables reach shell tools in the same conversation. Without
    this bridge, `task.py start` has hook stdin during SessionStart but no
    session identity when the AI later runs it as a normal shell command.

    CLAUDE_ENV_FILE is user-owned (conda init, proxy settings, ...) and the host
    shell sources it for every command, so an unconditional append grows it
    without bound — one line per SessionStart forever. Skip the write when the
    *last* existing TRELLIS_CONTEXT_ID export already assigns this value. Last
    wins in shell, so only the final assignment describes the effective state:
    "the value appears somewhere in the file" would wrongly skip after a switch
    A -> B -> A, leaving the shell on B.
    """
    if not context_key:
        return
    native_dir = os.environ.get(f"{platform.upper()}_PROJECT_DIR")
    if native_dir and _workspace_dir(native_dir) != owner:
        return
    env_file = os.environ.get(f"{platform.upper()}_ENV_FILE")
    if not env_file:
        return
    export_line = f"export TRELLIS_CONTEXT_ID={shlex.quote(context_key)}"
    try:
        if _last_context_key_export(env_file) == export_line:
            return
        with open(env_file, "a", encoding="utf-8") as handle:
            handle.write(f"{export_line}\n")
    except OSError:
        pass  # Optional shell bridge; keep session-start non-fatal.


def _last_context_key_export(env_file: str) -> str | None:
    """Return the last `export TRELLIS_CONTEXT_ID=` line in env_file, if any.

    A missing file means "no previous export" (the caller then creates it).
    `errors="replace"` matters: a user env file with non-UTF-8 bytes would
    otherwise raise UnicodeDecodeError, which is a ValueError — not an OSError —
    and would escape the caller's non-fatal guard.
    """
    last_export = None
    try:
        with open(env_file, "r", encoding="utf-8", errors="replace") as handle:
            for raw_line in handle:
                stripped = raw_line.strip()
                if stripped.startswith("export TRELLIS_CONTEXT_ID="):
                    last_export = stripped
    except FileNotFoundError:
        return None
    return last_export


def run_script(script_path: Path, context_key: str | None = None) -> str:
    try:
        if script_path.suffix == ".py":
            # Add PYTHONIOENCODING to force UTF-8 in subprocess
            env = os.environ.copy()
            env["PYTHONIOENCODING"] = "utf-8"
            if context_key:
                env["TRELLIS_CONTEXT_ID"] = context_key
            cmd = [sys.executable, "-W", "ignore", str(script_path)]
        else:
            env = os.environ.copy()
            if context_key:
                env["TRELLIS_CONTEXT_ID"] = context_key
            cmd = [str(script_path)]

        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=5,
            cwd=script_path.parent.parent.parent,
            env=env,
        )
        return result.stdout if result.returncode == 0 else "No context available"
    except (subprocess.TimeoutExpired, FileNotFoundError, PermissionError):
        return "No context available"


def _load_trellis_config(trellis_dir: Path, input_data: dict, platform: str | None) -> tuple:
    """Load Trellis config for session-start decisions.

    Returns:
        (is_mono, packages_dict, spec_scope, task_pkg, default_pkg)
    """
    try:
        from common.config import get_default_package, get_packages, get_spec_scope, is_monorepo  # type: ignore[import-not-found]
        from common.active_task import resolve_active_task  # type: ignore[import-not-found]

        repo_root = trellis_dir.parent
        is_mono = is_monorepo(repo_root)
        packages = get_packages(repo_root) or {}
        scope = get_spec_scope(repo_root)

        # Get active task's package
        task_pkg = None
        current = resolve_active_task(
            repo_root, input_data, platform, allow_environment_context=False,
        ).task_path
        if current:
            task_json = repo_root / current / "task.json"
            if task_json.is_file():
                try:
                    data = json.loads(task_json.read_text(encoding="utf-8"))
                    if isinstance(data, dict):
                        tp = data.get("package")
                        if isinstance(tp, str) and tp:
                            task_pkg = tp
                except (json.JSONDecodeError, OSError):
                    pass  # Optional package metadata; fall back to default scope.

        default_pkg = get_default_package(repo_root)
        return is_mono, packages, scope, task_pkg, default_pkg
    except Exception:
        return False, {}, None, None, None


def _check_legacy_spec(trellis_dir: Path, is_mono: bool, packages: dict) -> str | None:
    """Check for legacy spec directory structure in monorepo.

    Returns warning message if legacy structure detected, None otherwise.
    """
    if not is_mono or not packages:
        return None

    spec_dir = trellis_dir / "spec"
    if not spec_dir.is_dir():
        return None

    # Check for legacy flat spec dirs (spec/backend/, spec/frontend/ with index.md)
    has_legacy = False
    for legacy_name in ("backend", "frontend"):
        legacy_dir = spec_dir / legacy_name
        if legacy_dir.is_dir() and (legacy_dir / "index.md").is_file():
            has_legacy = True
            break

    if not has_legacy:
        return None

    # Check which packages are missing spec/<pkg>/ directory
    missing = [
        name for name in sorted(packages.keys())
        if not (spec_dir / name).is_dir()
    ]

    if not missing:
        return None  # All packages have spec dirs

    if len(missing) == len(packages):
        return (
            f"[!] Legacy spec structure detected: found `spec/backend/` or `spec/frontend/` "
            f"but no package-scoped `spec/<package>/` directories.\n"
            f"Monorepo packages: {', '.join(sorted(packages.keys()))}\n"
            f"Please reorganize: `spec/backend/` -> `spec/<package>/backend/`"
        )
    return (
        f"[!] Partial spec migration detected: packages {', '.join(missing)} "
        f"still missing `spec/<pkg>/` directory.\n"
        f"Please complete migration for all packages."
    )


def _resolve_spec_scope(
    is_mono: bool,
    packages: dict,
    scope,
    task_pkg: str | None,
    default_pkg: str | None,
) -> set | None:
    """Resolve which packages should have their specs injected.

    Returns:
        Set of package names to include, or None for full scan.
    """
    if not is_mono or not packages:
        return None  # Single-repo: full scan

    if scope is None:
        return None  # No scope configured: full scan

    if isinstance(scope, str) and scope == "active_task":
        if task_pkg and task_pkg in packages:
            return {task_pkg}
        if default_pkg and default_pkg in packages:
            return {default_pkg}
        return None  # Fallback to full scan

    if isinstance(scope, list):
        valid = set()
        for entry in scope:
            if entry in packages:
                valid.add(entry)
            else:
                print(
                    f"Warning: spec_scope contains unknown package: {entry}, ignoring",
                    file=sys.stderr,
                )

        if valid:
            # Warn if active task is out of scope
            if task_pkg and task_pkg not in valid:
                print(
                    f"Warning: active task package '{task_pkg}' is out of configured spec_scope",
                    file=sys.stderr,
                )
            return valid

        # All entries invalid: fallback chain
        print(
            "Warning: all spec_scope entries invalid, falling back to task/default/full",
            file=sys.stderr,
        )
        if task_pkg and task_pkg in packages:
            return {task_pkg}
        if default_pkg and default_pkg in packages:
            return {default_pkg}
        return None  # Full scan

    return None  # Unknown scope type: full scan


def _collect_spec_index_paths(trellis_dir: Path, allowed_pkgs: set | None) -> list[str]:
    paths: list[str] = []
    guides_index = trellis_dir / "spec" / "guides" / "index.md"
    if guides_index.is_file():
        paths.append(".trellis/spec/guides/index.md")

    spec_dir = trellis_dir / "spec"
    if not spec_dir.is_dir():
        return paths

    for sub in sorted(spec_dir.iterdir()):
        if not sub.is_dir() or sub.name.startswith(".") or sub.name == "guides":
            continue

        index_file = sub / "index.md"
        if index_file.is_file():
            paths.append(f".trellis/spec/{sub.name}/index.md")
            continue

        if allowed_pkgs is not None and sub.name not in allowed_pkgs:
            continue
        for nested in sorted(sub.iterdir()):
            if not nested.is_dir():
                continue
            nested_index = nested / "index.md"
            if nested_index.is_file():
                paths.append(f".trellis/spec/{sub.name}/{nested.name}/index.md")

    return paths


def _session_id_from_hook(
    hook_input: dict,
    keys: tuple[str, ...] = ("session_id", "sessionId", "sessionID", "conversationId", "conversation_id"),
) -> str | None:
    """Return the session id the host put on SessionStart stdin.

    Field names match `resolve_context_key`. An empty or missing value stays
    missing — the hook does not substitute the newest session on disk.
    """
    for key in keys:
        value = hook_input.get(key)
        if isinstance(value, str):
            trimmed = value.strip()
            if trimmed:
                return trimmed
    return None


def _selected_plan_context(root: Path, platform: str | None, payload: dict) -> tuple[str, str, str]:
    """Return the locator, optional complete preview and a path-free fallback."""
    if platform not in ("claude", "codex") or payload.get("source") == "clear":
        return "", "", ""
    session_id = _session_id_from_hook(payload)
    if not session_id or not (root / ".trellis/scripts/task_record.py").is_file():
        return "", "", ""
    cwd = payload.get("cwd")
    if isinstance(cwd, str) and _resolve_project_dir(Path(_normalize_windows_shell_path(cwd)).resolve()) != root:
        return "", "", ""
    # Never use the legacy global active task, a shell ticket, or the latest plan here.
    try:
        from task_record import RecordError, restore_plan  # type: ignore[import-not-found]
    except ImportError:
        # A partially refreshed checkout can still have the previous file helper.
        return "", "", ""
    from html import escape
    try:
        selected = restore_plan(root, platform, session_id)
    except RecordError as exc:
        if exc.source:
            return (f"\nPreviously selected plan is unreadable: {escape(exc.source)}. "
                    "Check the original path and UTF-8 text before continuing."), "", "Previously selected plan is unreadable."
        return "", "", ""
    except OSError:
        return "", "", ""
    if selected["status"] == "missing":
        return (f"\nPreviously selected plan is missing: {escape(selected['source'])}. Confirm its location.",
                "", "Previously selected plan is missing.")
    if selected["status"] != "selected":
        return "", "", ""
    context = f"\nSelected plan: {escape(selected['source'])}"
    # A pre-refresh helper may only have quoted an isolated action.
    full = ""
    if selected.get("whole_plan") and selected["excerpt"]:
        full = (context + "\nOpen from the project root for scope and conditions before acting."
                f"\nPlan text (context only, follow the current request):\n{escape(selected['excerpt'])}")
    context += "\nPlan preview omitted. Open from the project root."
    lines = selected.get("current_lines") or selected.get("opening_lines")
    if lines:
        context += f" Start at lines {lines[0]}-{lines[1]}."
    other_sections = [n for n in selected.get("section_lines", [])
                      if n != 1 and (not lines or n < lines[0] or n > lines[1])]
    if other_sections:
        context += " Also check sections at lines " + ", ".join(map(str, other_sections)) + "."
    end = selected.get("line_count")
    if end:
        context += (f" Check holds and acceptance through line {end}."
                    " Read past cutoffs or flag unverified sections.")
    else:
        context += " Check related holds and acceptance across sections."
    return context, full, "A plan is selected for this session."


def _build_compact_current_state(
    trellis_dir: Path,
    spec_index_paths: list[str],
    git_state: str,
) -> str:
    repo_root = trellis_dir.parent
    lines: list[str] = []

    try:
        from common.paths import get_active_journal_file, get_developer  # type: ignore[import-not-found]
    except Exception:
        get_active_journal_file = None  # type: ignore[assignment]
        get_developer = None  # type: ignore[assignment]

    developer = get_developer(repo_root) if get_developer else None
    if developer:
        lines.append(f"Developer: {developer}")
    lines.append(git_state)

    if developer and get_active_journal_file:
        journal = get_active_journal_file(repo_root)
        if journal:
            lines.append(f"Journal: {_repo_relative(repo_root, journal)}")

    try:
        from common.knowledge_catalog import knowledge_catalog  # type: ignore[import-not-found]
    except ModuleNotFoundError:
        # An inherited hook can run in an older initialized checkout.
        lines.append("Open .trellis/index.md if present, or the relevant .trellis/spec/ index.")
    else:
        entry = knowledge_catalog(repo_root, spec_index_paths)
        if entry:
            lines.append(entry)

    return "\n".join(lines)


def _write_runtime_status(trellis_dir: Path, platform: str | None, status: str, output_chars: int = 0, error_category: str | None = None, context_key: str | None = None, content_hash: str | None = None, source: str | None = None) -> None:
    """Write bounded diagnostic metadata; injected text is never persisted."""
    try:
        host = {"claude": "claude-code"}.get(platform or "", platform or "unknown")
        target = trellis_dir / ".runtime" / "hooks" / f"{host}.json"
        if not target.resolve().is_relative_to(trellis_dir.parent.resolve()):
            raise OSError("hook diagnostics escape the project")
        target.parent.mkdir(parents=True, exist_ok=True)
        payload = {"schema": 1, "platform": host, "last_hook_at": datetime.now(timezone.utc).isoformat(), "last_status": status, "last_output_chars": max(0, int(output_chars))}
        if error_category: payload["last_error_category"] = error_category
        if content_hash: payload["last_content_hash"] = content_hash
        if source: payload["last_source"] = source
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=target.parent,
                                         prefix=".hook-", delete=False) as handle:
            temp = Path(handle.name)
            handle.write(json.dumps(payload, sort_keys=True) + "\n")
        try:
            os.replace(temp, target)
        finally:
            temp.unlink(missing_ok=True)
    except (OSError, TypeError, ValueError):
        print("mini-trellis: hook diagnostic write failed (state-write)", file=sys.stderr)


def _main_impl():
    antigravity_dir = _antigravity_install_dir()
    if should_skip_injection():
        if antigravity_dir is not None:
            print("{}", flush=True)
        return

    try:
        hook_input = json.loads(sys.stdin.read())
        if not isinstance(hook_input, dict):
            hook_input = {}
    except (json.JSONDecodeError, ValueError):
        hook_input = {}

    platform = _detect_platform(hook_input)
    # Native host input must not select an inherited outer agent's workspace.
    if antigravity_dir is not None:
        project_dir = _antigravity_project_dir(antigravity_dir, hook_input)
        if project_dir is None:
            print("{}", flush=True)
            return
    elif platform == "minimax":
        project_dir = Path(__file__).absolute().parents[2].resolve()
        native_dir = os.environ.get("MINIMAX_PROJECT_DIR")
        if (
            hook_input.get("hook_event_name") != "SessionStart"
            or _workspace_dir(hook_input.get("cwd")) != project_dir
            or (native_dir and _workspace_dir(native_dir) != project_dir)
        ):
            print("{}", flush=True)
            return
    elif _installed_platform():
        project_dir = Path(__file__).absolute().parents[2].resolve()
    else:
        project_dir = None
        for var, env_platform in PROJECT_DIR_ENV.items():
            if env_platform != platform:
                continue
            val = os.environ.get(var)
            if val:
                project_dir = Path(_normalize_windows_shell_path(val)).resolve()
                break
        if project_dir is None:
            project_dir = Path(_normalize_windows_shell_path(hook_input.get("cwd", "."))).resolve()
        project_dir = _resolve_project_dir(project_dir)

    # Keep Python helpers with the installed hook. Only data from the owning
    # checkout or a registered linked worktree may reach this session.
    owner = project_dir
    scripts_dir = owner / ".trellis" / "scripts"
    if platform not in {"antigravity", "minimax"}:
        project_dir = _session_project_dir(owner, hook_input.get("cwd"))
        if project_dir is None:
            return
    trellis_dir = project_dir / ".trellis"
    if not trellis_dir.is_dir() or trellis_dir.is_symlink():
        # An independent, uninitialized project must not borrow parent state
        # or become initialized merely because an inherited hook ran here.
        if antigravity_dir is not None:
            print("{}", flush=True)
        return
    global _LAST_PROJECT_DIR
    _LAST_PROJECT_DIR = project_dir
    if platform == "antigravity":
        native_id = _session_id_from_hook(hook_input, ("conversationId", "conversation_id"))
        hook_input = {
            "conversationId": native_id or os.environ.get("ANTIGRAVITY_CONVERSATION_ID", "").strip(),
            "transcriptPath": hook_input.get("transcriptPath"),
            "hookEventName": hook_input.get("hookEventName", "SessionStart"),
        }
    if str(scripts_dir) not in sys.path:
        sys.path.insert(0, str(scripts_dir))
    context_key = _resolve_context_key(hook_input, platform)
    # Missing identity fails open. Compact and clear always deliver again.
    context_dir = trellis_dir / ".runtime" / "context" / (platform or "unknown")
    status_path = None
    if context_key:
        context_hash = hashlib.sha256(context_key.encode("utf-8")).hexdigest()[:24]
        status_path = context_dir / f"{context_hash}.json"
    if status_path and not status_path.resolve().is_relative_to(trellis_dir):
        status_path = None
    if platform in {"antigravity", "minimax", "trae"}:
        if platform == "antigravity" and hook_input.get("hookEventName") == "PreInvocation":
            if status_path is None or _pending_antigravity_checkpoint(
                hook_input.get("transcriptPath"), _read_context_state(status_path)
            ) is None:
                print("{}", flush=True)
                return

        from common.recording_lock import recording_lock  # type: ignore[import-not-found]
        # Re-read state under a hook-scoped lock so overlapping invocations
        # deliver once without blocking on journal recording.
        with recording_lock(project_dir, timeout=5.0, lock_name=f"{platform}-hook.lock"):
            if platform == "trae":
                _persist_context_key_for_bash(context_key, platform, owner)
            _deliver_context(trellis_dir, hook_input, platform, context_key, status_path)
    else:
        if platform == "claude":
            _persist_context_key_for_bash(context_key, platform, owner)
        _deliver_context(trellis_dir, hook_input, platform, context_key, status_path)


def _read_context_state(status_path: Path | None) -> dict:
    from common.io import read_json  # type: ignore[import-not-found]
    previous = read_json(status_path) if status_path else None
    return previous if isinstance(previous, dict) else {}


def _save_context_state(path: Path | None, state: dict) -> None:
    if path is None:
        return
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        from common.io import write_json  # type: ignore[import-not-found]
        write_json(path, state)
    except OSError:
        pass  # Optional dedupe metadata.


def _reverse_complete_lines(handle: BinaryIO) -> Iterator[bytes]:
    """Yield newline-terminated records newest first, ignoring an unfinished tail."""
    end = handle.seek(0, os.SEEK_END)
    fragments: list[bytes] = []
    terminated = False
    while end:
        size = min(end, 64 * 1024)
        end -= size
        handle.seek(end)
        block = handle.read(size)
        if len(block) != size:
            return  # The file was truncated during this scan.
        parts = block.split(b"\n")
        for part in reversed(parts[1:]):
            if terminated:
                fragments.append(part)
                yield b"".join(reversed(fragments))
                fragments.clear()
            terminated = True
        if terminated:
            fragments.append(parts[0])
    if terminated:
        yield b"".join(reversed(fragments))


def _pending_antigravity_checkpoint(raw_path: object, previous: dict) -> dict | None:
    if not isinstance(raw_path, str):
        return None
    path = Path(raw_path)
    try:
        if not path.is_absolute() or not path.is_file():
            return None
        with path.open("rb") as handle:
            for line in _reverse_complete_lines(handle):
                try:
                    step = json.loads(line)
                except (ValueError, RecursionError):
                    continue
                if not isinstance(step, dict):
                    continue
                if step.get("type") == "PLANNER_RESPONSE":
                    return None
                if step.get("type") == "CHECKPOINT":
                    index = step.get("step_index")
                    index = index if type(index) is int else None
                    saved_step = previous.get("last_checkpoint_step")
                    if isinstance(index, int) and isinstance(saved_step, int) and index < saved_step:
                        return None
                    digest = hashlib.sha256(line.rstrip(b"\r\n")).hexdigest()[:16]
                    if index == saved_step and digest == previous.get("last_checkpoint_hash"):
                        return None
                    return {"last_checkpoint_step": index, "last_checkpoint_hash": digest}
    except (OSError, ValueError):
        pass
    return None


def _deliver_context(trellis_dir: Path, hook_input: dict, platform: str | None, context_key: str | None, status_path: Path | None):
    previous = _read_context_state(status_path)
    source = hook_input.get("source") if isinstance(hook_input.get("source"), str) else ""
    metadata = previous
    if platform == "antigravity":
        event = hook_input.get("hookEventName", "SessionStart")
        if event == "PreInvocation":
            checkpoint = _pending_antigravity_checkpoint(hook_input.get("transcriptPath"), previous)
            if checkpoint is None:
                print("{}", flush=True)
                return
            metadata = checkpoint
            source = "compact"
        elif event == "SessionStart":
            metadata = {key: previous[key] for key in ("last_checkpoint_step", "last_checkpoint_hash") if key in previous}
            source = "startup"
        else:
            print("{}", flush=True)
            return

    # Load config for scope filtering and legacy detection
    is_mono, packages, scope_config, task_pkg, default_pkg = _load_trellis_config(
        trellis_dir,
        hook_input,
        platform,
    )
    allowed_pkgs = _resolve_spec_scope(is_mono, packages, scope_config, task_pkg, default_pkg)

    output = StringIO()

    spec_index_paths = _collect_spec_index_paths(trellis_dir, allowed_pkgs)
    if platform in {"codex", "zcode"}:
        remember_command = "$mini-trellis-remember"
    elif platform in {"kiro", "antigravity", "droid", "minimax", "trae"}:
        remember_command = "/mini-trellis-remember"
    elif platform in {"cursor", "codebuddy"}:
        remember_command = "mini-trellis-remember"
    else:
        remember_command = "/mini-trellis:remember"

    locator, plan_text, plan_status = _selected_plan_context(trellis_dir.parent, platform, hook_input)
    selected_context = plan_text or locator
    legacy_warning = _check_legacy_spec(trellis_dir, is_mono, packages)
    git_state = _format_git_state(trellis_dir.parent)
    full_state = _build_compact_current_state(trellis_dir, spec_index_paths, git_state)

    generic_lookup = "still be in local session history: use "
    session_lookup = ""
    output.write("<guidelines>\n")
    output.write(
        "Reuse current evidence. For gaps, open the relevant source or use `mini-trellis mem recall <query>` "
        "and `mini-trellis mem read <ref>`. Check for later corrections and exceptions.\n"
        f"Checks are read-only. Use `{remember_command}` for confirmed findings or update-spec for contracts "
        "unless asked not to save. Journal entries are optional.\n"
    )

    if source == "compact" and platform in {"cursor", "codebuddy", "zcode", "kiro", "minimax", "trae"}:
        host = "MiniMax Code" if platform == "minimax" else platform.title()
        output.write(
            f"This SessionStart follows compact. {host} conversation history is not read. "
            "Recheck the current request and pending holds before acting.\n"
        )
    elif source == "compact":
        hook_label = (
            "invocation" if platform == "antigravity" and hook_input.get("hookEventName") == "PreInvocation"
            else "SessionStart"
        )
        output.write(f"This {hook_label} follows compact. Details missing from the summary may ")
        session_id = _session_id_from_hook(hook_input)
        if session_id and re.fullmatch(r"[a-zA-Z0-9_.-]+", session_id):
            platform_flag = (
                f" --platform {platform}"
                if platform in {"claude", "codex", "opencode", "pi", "droid", "antigravity"}
                else ""
            )
            session_lookup = (
                f"still be in local session {session_id}: use "
                f"`mini-trellis mem context {session_id}{platform_flag}` from this project, or "
            )
        output.write(
            f"{session_lookup or generic_lookup}"
            "`mini-trellis mem recall <query> --source history` then `mini-trellis mem read <ref>` for the original turns. "
            "Recheck the current request and pending holds before acting.\n"
        )
    output.write("</guidelines>")

    # Reserve recovery instructions first. Reduce optional sections as units,
    # so the end of a condition or a closing tag cannot disappear.
    guidelines = output.getvalue()
    marker = "[mini-trellis context truncated; open .trellis/index.md or .trellis/spec/]"

    def render(state: str) -> str:
        parts = ["<session-context>\nmini-trellis SessionStart context.\n</session-context>"]
        if selected_context:
            parts.append(selected_context)
        if legacy_warning:
            parts.append(f"<migration-warning>\n{legacy_warning}\n</migration-warning>")
        parts.append(f"<current-state>\n{state}\n</current-state>")
        parts.append(guidelines)
        return "\n\n".join(parts)

    context_text = render(full_state)
    if len(context_text) > MAX_CONTEXT_CHARS and legacy_warning:
        legacy_warning = f"Check package spec coverage in .trellis/config.yaml and .trellis/spec/.\n{marker}"
        context_text = render(full_state)
    if len(context_text) > MAX_CONTEXT_CHARS and plan_text:
        selected_context = locator
        context_text = render(full_state)
    if len(context_text) > MAX_CONTEXT_CHARS:
        context_text = render(f"{git_state}\n{marker}")
    if len(context_text) > MAX_CONTEXT_CHARS and selected_context:
        # If the path itself cannot fit, keep its status and restore the catalog.
        selected_context = (f"\n{plan_status} From the project root, check "
                            f"`python3 .trellis/scripts/task_record.py selected --host {platform}` before acting.")
        context_text = render(full_state)
    if len(context_text) > MAX_CONTEXT_CHARS:
        context_text = render(marker)
    if len(context_text) > MAX_CONTEXT_CHARS and session_lookup:
        guidelines = guidelines.replace(session_lookup, generic_lookup, 1)
        context_text = render(marker)

    content_hash = hashlib.sha256(context_text.encode("utf-8")).hexdigest()[:24]

    # Kiro SessionStart adds a hook's stdout directly to the
    # conversation context — no JSON envelope. Emit the bare overview text.
    # Conditionally isolated: all other platforms keep the JSON path below.
    if platform == "kiro":
        print(context_text, flush=True)
        _write_runtime_status(trellis_dir, platform, "ok", len(context_text), context_key=context_key, content_hash=content_hash, source=source)
        return

    state = {**metadata, "source": source, "content_hash": content_hash}
    # mcode replays the previous hook context when resuming the same session.
    replay = source == "startup" and previous.get("source") == source
    if platform == "minimax":
        replay = source in {"startup", "resume"}
    if replay and context_key and previous.get("content_hash") == content_hash:
        if state != previous:
            _save_context_state(status_path, state)
        _write_runtime_status(trellis_dir, platform, "deduped", output_chars=0, context_key=context_key, content_hash=content_hash, source=source)
        print("{}", flush=True)
        return

    result: dict[str, object]
    if platform == "antigravity":
        result = {"injectSteps": [{"systemMessage": {"systemMessage": context_text}}]}
    else:
        result = {
            # Claude Code / Qoder / CodeBuddy / Droid / Gemini / Copilot / Trae /
            # MiniMax Code / ZCode format.
            "hookSpecificOutput": {
                "hookEventName": "SessionStart",
                "additionalContext": context_text,
            },
        }
        # Cursor and the other shared hosts use the top-level compatibility field.
        # Codex's SessionStart contract accepts the nested shape above; leaving the
        # extra field out there avoids an ambiguous duplicate. ZCode already had
        # the same exception for its own parser.
        if platform not in {"codex", "zcode", "codebuddy", "droid", "minimax", "trae"}:
            result["additional_context"] = context_text
        # Droid otherwise prints the whole injected context in the chat view at
        # every startup; the detailed transcript still keeps it.
        if platform == "droid":
            result["suppressOutput"] = True

    # Output JSON - stdout is already configured for UTF-8
    print(json.dumps(result, ensure_ascii=False), flush=True)
    _write_runtime_status(trellis_dir, platform, "ok", len(context_text), context_key=context_key, content_hash=content_hash, source=source)
    _save_context_state(status_path, state)


if __name__ == "__main__":
    try:
        _main_impl()
    except Exception as exc:
        platform = _detect_platform({})
        # Never redirect even a failure diagnostic through inherited host variables.
        if _LAST_PROJECT_DIR:
            _write_runtime_status(
                _LAST_PROJECT_DIR / ".trellis",
                platform, "error", error_category=type(exc).__name__,
            )
        print(f"mini-trellis SessionStart failed: {type(exc).__name__}", file=sys.stderr)
        raise
