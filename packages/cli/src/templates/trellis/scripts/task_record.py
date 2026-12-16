#!/usr/bin/env python3
"""Find plans in the current project and associate a host session with its chosen plan."""

from __future__ import annotations

import argparse
import codecs
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import sys
import tempfile
from typing import Any

# A read from a freshly installed checkout must not create __pycache__.
sys.dont_write_bytecode = True

from common.paths import get_repo_root
from common.recording_lock import recording_lock

# Task paths must be portable even when the current host is not Windows.
if sys.version_info >= (3, 13):
    from ntpath import isreserved as is_windows_reserved
else:
    def is_windows_reserved(part: str) -> bool:
        # Match the Windows component rules on Python 3.9–3.12.
        if part.endswith((" ", ".")) or re.search(r'[\x00-\x1f<>"|?*]', part):
            return True
        stem = part.partition(".")[0].rstrip(" ").upper()
        return stem in {"CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$"} or (
            re.fullmatch(r"(?:COM|LPT)[1-9¹²³]", stem) is not None
        )

MAX_BYTES = 1_000_000  # Per-read budget for bindings and optional plan previews.
MAX_EXCERPT_CHARS = 320
DISCOVERY_ENTRIES = 100
DISCOVERY_PREFIX_BYTES = 4_096
WORK = Path(".trellis/work")
MATERIALS = ("task_plan.md", "findings.md", "progress.md")


class RecordError(Exception):
    def __init__(self, status: str, detail: str, source: str | None = None):
        super().__init__(detail)
        self.status = status
        self.source = source


def checked_path(root: Path, source: str) -> Path:
    parts = source.split("/")
    if (
        not source
        or "\\" in source
        or Path(source).suffix.lower() != ".md"
        or any(
            p in ("", ".", "..")
            or p.casefold() == ".git"
            or ":" in p
            or is_windows_reserved(p)
            for p in parts
        )
    ):
        raise RecordError("invalid_source", "Use a project-relative Markdown path.")
    return checked_location(root, root / source)


def checked_location(root: Path, target: Path, *, directory: bool = False) -> Path:
    path = root
    for part in target.relative_to(root).parts:
        path = path / part
        if path.is_symlink() or path.resolve() != path:
            raise RecordError("invalid_source", "Source crosses a symbolic link.")
        if (directory or path != target) and ((path / ".git").exists() or (path / ".trellis").is_dir()):
            raise RecordError("invalid_source", "Source belongs to a nested project.")
    return path


def read_bytes(path: Path, *, prefix_bytes: int | None = None) -> tuple[bytes, bool]:
    """Bound the read on the same regular file descriptor that was checked."""
    if not stat.S_ISREG(path.lstat().st_mode):
        raise RecordError("invalid_source", "Source must be a regular file.")
    flags = (
        os.O_RDONLY
        | getattr(os, "O_NOFOLLOW", 0)
        | getattr(os, "O_NONBLOCK", 0)
        | getattr(os, "O_BINARY", 0)
    )
    with os.fdopen(os.open(path, flags), "rb") as handle:
        info = os.fstat(handle.fileno())
        if not stat.S_ISREG(info.st_mode):
            raise RecordError("invalid_source", "Source must be a regular file.")
        if prefix_bytes is None and info.st_size > MAX_BYTES:
            return b"", True
        limit = MAX_BYTES if prefix_bytes is None else prefix_bytes
        data = handle.read(limit + 1)
    return data[:limit], len(data) > limit


def decode(data: bytes, *, complete: bool = True) -> str:
    try:
        return codecs.getincrementaldecoder("utf-8")().decode(data, final=complete)
    except UnicodeDecodeError as exc:
        raise RecordError("invalid_source", "Source must be UTF-8.") from exc


def list_plans(root: Path, offset: int = 0, limit: int = DISCOVERY_ENTRIES) -> dict[str, Any]:
    """Report original paths and first lines. Task status belongs to the plan."""
    if offset < 0:
        raise RecordError("invalid_offset", "Use a non-negative directory entry offset.")
    if not 1 <= limit <= DISCOVERY_ENTRIES:
        raise RecordError("invalid_limit", f"Use a batch size from 1 to {DISCOVERY_ENTRIES}.")
    work = checked_location(root, root / WORK, directory=True)
    candidates: list[dict[str, Any]] = []
    issues: list[dict[str, str]] = []
    scanned = 0
    truncated = False
    with os.scandir(work) as entries:
        # Count raw entries, including files which produced no candidate or issue.
        for index, entry in enumerate(entries):
            if index < offset:
                continue
            if scanned == limit:
                truncated = True
                break
            scanned += 1
            path = WORK / entry.name
            try:
                if entry.is_symlink():
                    raise RecordError("invalid_source", "Source crosses a symbolic link.")
                if entry.is_dir(follow_symlinks=False):
                    path /= MATERIALS[0]
                elif path.suffix.lower() != ".md":
                    continue
                data, partial = read_bytes(checked_path(root, path.as_posix()), prefix_bytes=DISCOVERY_PREFIX_BYTES)
                prefix = decode(data, complete=not partial)
                raw = next((line for line in prefix.splitlines(keepends=True) if line.strip()), "")
                first_line = raw.strip()
                candidate: dict[str, Any] = {"source": path.as_posix(), "first_line": first_line[:MAX_EXCERPT_CHARS]}
                if len(first_line) > MAX_EXCERPT_CHARS or (partial and not raw.endswith(("\r", "\n"))):
                    candidate["first_line_truncated"] = True
                candidates.append(candidate)
            except FileNotFoundError:
                issues.append({"source": path.as_posix(), "status": "missing"})
            except (RecordError, OSError) as exc:
                status = exc.status if isinstance(exc, RecordError) else "read_failed"
                issues.append({"source": path.as_posix(), "status": status, "detail": str(exc)})
    return {"status": "listed", "offset": offset, "scanned_entries": scanned, "truncated": truncated,
            **({"next_offset": offset + scanned} if truncated else {}),
            "candidates": sorted(candidates, key=lambda c: c["source"]),
            "issues": sorted(issues, key=lambda i: i["source"])}


HOST_IDS = {"claude": "CLAUDE_CODE_SESSION_ID", "codex": "CODEX_THREAD_ID"}


def selection_path(root: Path, host: str, session_id: str | None) -> Path:
    if host not in HOST_IDS or not session_id or not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", session_id):
        raise RecordError("unavailable", "No verified host session identity. Use the explicit plan path.")
    # Include the checkout in the opaque filename so copied local runtime data cannot bind another worktree.
    key = hashlib.sha256((str(root) + "\0" + session_id).encode()).hexdigest()
    return checked_location(root, root / ".trellis" / ".runtime" / "plan-sessions" / host / (key + ".json"))


def selected_source(binding: Path) -> str | None:
    try:
        data, oversized = read_bytes(binding)
    except FileNotFoundError:
        return None
    if oversized:
        raise RecordError("invalid_source", "Session selection exceeds its read budget.")
    try:
        value = json.loads(decode(data))
    except ValueError as exc:
        raise RecordError("invalid_source", "Unreadable session selection.") from exc
    if not isinstance(value, dict) or not isinstance(value.get("source"), str):
        raise RecordError("invalid_source", "Unreadable session selection.")
    return value["source"]


def plan_excerpt(text: str) -> tuple[str, bool]:
    """Keep the text-only preview interface for callers that do not need a location."""
    excerpt, omitted, _ = _plan_preview(text)
    return excerpt, omitted


def _plan_preview(text: str) -> tuple[str, bool, tuple[int, int] | None]:
    """Locate complete current sections in the same read used for the preview."""
    # A comment can hide headings or split a condition across visible lines.
    if "<!--" in text:
        return "", True, None
    title = ""
    sections: list[list[str]] = []
    active: list[str] | None = None
    fence = ""
    details_depth = 0
    historical_document = False
    labels: set[str] = set()
    ambiguous = False
    outside_sections = False
    current_heading = re.compile(
        r"current (?:state|status)(?: and next (?:action|step)s?)?|"
        r"next (?:action|step)s?|当前(?:状态|进度|工作|结论)(?:[与和及、]下一步)?|"
        r"现状|下一步(?:行动|动作)?", re.I,
    )
    # A separate approval section can qualify even an otherwise complete action.
    condition_heading = re.compile(
        r"(?:pending )?(?:approvals?|authorization|hold|pause)(?: conditions?)?|(?:pre)?conditions?|"
        r"(?:审批|批准|授权|暂停|复核|等待)(?:前提|条件)?|前提(?:条件)?|条件", re.I,
    )
    history_heading = re.compile(r"history|historical|archive|历史|归档", re.I)
    # Use physical Markdown lines, including anchors skipped in the excerpt.
    lines = re.split(r"\r\n?|\n", text)
    start = end = 0
    current_level = 2
    for number, raw in enumerate(lines, 1):
        stripped = raw.strip()
        if active is None and stripped and not stripped.startswith("#"):
            outside_sections = True
        marker = re.match(r"^(`{3,}|~{3,})", stripped)
        if marker:
            token = marker[1]
            if not fence:
                fence = token
            elif token[0] == fence[0] and len(token) >= len(fence):
                fence = ""
            if active is not None:
                active.append(raw)
            continue
        if fence:
            if active is not None:
                active.append(raw)
            continue
        folds = re.findall(r"<(/?)details(?=[\s>]|$)", raw, re.I)
        if details_depth or folds:
            # A fold inside the current section may contain a condition on the action.
            if active is not None:
                ambiguous = True
            for closing in folds:
                if closing and not details_depth:
                    ambiguous = True
                else:
                    details_depth += -1 if closing else 1
            continue
        heading = re.match(r"^(#{1,6})\s+(.+?)(?:\s+#+)?\s*$", raw)
        if heading and len(heading[1]) <= 2:
            level, label = len(heading[1]), heading[2]
            is_current = current_heading.fullmatch(label)
            # An H2 under an H1 current section is part of it, just like an H3
            # under an H2. Still check explicit state/action headings for conflicts.
            if active is not None and level > current_level and not is_current and not history_heading.search(label):
                active.append(raw)
                continue
            follows_section = active is not None
            if follows_section:
                end = number - 1
            active = None
            if level == 1:
                historical_document = bool(history_heading.search(label))
            if not historical_document and is_current:
                keys = {"next"} if re.match(r"next|下一步", label, re.I) else {"current"}
                if re.search(r" and next |[与和及、]下一步", label, re.I):
                    keys.add("next")
                # A separate heading between the state and action can qualify either.
                if sections and not follows_section:
                    ambiguous = True
                ambiguous = ambiguous or bool(keys & labels)
                labels.update(keys)
                if not sections:
                    start = number
                current_level = min(current_level, level)
                active = [raw]
                sections.append(active)
            elif not title and not sections and level == 1:
                title = label
            else:
                if not historical_document and condition_heading.fullmatch(label):
                    ambiguous = True
                outside_sections = True
        elif active is not None and not re.fullmatch(r"<a\b[^>]*>\s*</a\s*>", stripped, re.I):
            active.append(raw)
    excerpt = title if len(title) <= MAX_EXCERPT_CHARS else ""
    # A standalone Next step is safe to quote only when it is the entire plan body.
    if (not sections or ambiguous or details_depth or fence
            or ("current" not in labels and outside_sections)
            or any(not any(line.strip() for line in section[1:]) for section in sections)):
        return excerpt, True, None
    if active is not None:
        end = len(lines)
    while end > start and not lines[end - 1].strip():
        end -= 1
    blocks = ["\n".join(section).strip() for section in sections]
    preview = "\n\n".join(filter(None, [excerpt, *blocks]))
    if len(title) > MAX_EXCERPT_CHARS or len(preview) > MAX_EXCERPT_CHARS:
        return excerpt, True, (start, end)
    return preview, False, (start, end)


def restore_plan(root: Path, host: str, session_id: str | None) -> dict[str, Any]:
    binding = selection_path(root, host, session_id)
    source = selected_source(binding)
    if source is None:
        return {"status": "unbound"}
    try:
        data, oversized = read_bytes(checked_path(root, source))
        text = "" if oversized else decode(data)
    except FileNotFoundError:
        return {"status": "missing", "source": source}
    except RecordError as exc:
        raise RecordError(exc.status, str(exc), source) from exc
    except OSError as exc:
        raise RecordError("read_failed", str(exc), source) from exc
    excerpt, omitted, current_lines = _plan_preview(text)
    return {"status": "selected", "source": source, "excerpt_omitted": oversized or omitted,
            **({"current_lines": current_lines} if current_lines else {}), "excerpt": excerpt}


def change_selection(root: Path, host: str, source: str, operation: str, receipt: dict[str, Any]) -> None:
    binding = selection_path(root, host, os.environ.get(HOST_IDS[host]))
    with recording_lock(root):
        current = selected_source(binding)
        if operation == "unselect":
            if current != source:
                receipt.update(status="unchanged", publication="not_committed")
                return
            binding.unlink()
            receipt.update(status="unselected", publication="committed")
            return
        path = checked_path(root, source)
        if path.parent.parent == root / WORK and path.name in MATERIALS[1:] and (path.parent / MATERIALS[0]).is_file():
            raise RecordError("invalid_source", "Select this task's task_plan.md.")
        # Check the source using the same descriptor. A large plan still has a valid location.
        data, oversized = read_bytes(path)
        if not oversized:
            decode(data)
        if current == source:
            receipt.update(status="selected", publication="not_committed")
            return
        binding.parent.mkdir(parents=True, exist_ok=True)
        fd, name = tempfile.mkstemp(dir=binding.parent)
        temp = Path(name)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump({"source": source}, handle, ensure_ascii=False)
                handle.flush()
                os.fsync(handle.fileno())
            checked_location(root, binding)
            receipt["publication"] = "unknown"
            os.replace(temp, binding)
            receipt.update(status="selected", publication="committed")
        finally:
            temp.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="operation", required=True)
    listing = commands.add_parser("list", help="List candidate plans under .trellis/work without a session identity.")
    listing.add_argument("--offset", type=int, default=0, help="Continue at next_offset from a previous list.")
    listing.add_argument("--limit", type=int, default=DISCOVERY_ENTRIES,
                         help=f"Read a smaller batch of directory entries (1-{DISCOVERY_ENTRIES}).")
    for name in ("select", "selected", "unselect"):
        selection = commands.add_parser(name)
        selection.add_argument("--host", choices=HOST_IDS, required=True)
        if name != "selected":
            selection.add_argument("--source", required=True)
    args = parser.parse_args()
    root = get_repo_root()
    receipt: dict[str, Any] = {"root": str(root)}
    writing = args.operation in ("select", "unselect")
    if args.operation == "list":
        receipt.update(scope=[".trellis/work/*.md", ".trellis/work/*/task_plan.md"], entry_limit=args.limit)
    if writing:
        receipt.update(source=args.source, publication="not_committed")
    ok = False
    try:
        if not (root / ".trellis").is_dir() or (root / ".trellis").is_symlink():
            raise RecordError("invalid_source", "Current checkout is not initialized.")
        if writing:
            change_selection(root, args.host, args.source, args.operation, receipt)
        elif args.operation == "list":
            receipt.update(list_plans(root, args.offset, args.limit))
        else:
            receipt.update(restore_plan(root, args.host, os.environ.get(HOST_IDS[args.host])))
        ok = True
    except RecordError as exc:
        receipt.update(status=exc.status, detail=str(exc))
        if exc.source:
            receipt["source"] = exc.source
    except TimeoutError as exc:
        receipt.update(status="lock_timeout", detail=str(exc))
    except FileNotFoundError as exc:
        receipt.update(status="not_found", detail=str(exc))
    except RecursionError:
        receipt.update(status="invalid_source", detail="Unreadable session selection.")
    except OSError as exc:
        receipt.update(status="write_failed" if writing else "read_failed", detail=str(exc))
    # Keep plan text readable in terminal output, including on Windows.
    reply = json.dumps(receipt, ensure_ascii=False) + "\n"
    sys.stdout.buffer.write(reply.encode("utf-8", errors="backslashreplace"))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
