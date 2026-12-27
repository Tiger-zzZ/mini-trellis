#!/usr/bin/env python3
"""Find plans in the current project and associate a host session with its chosen plan."""

from __future__ import annotations

import argparse
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
import hashlib
import io
import json
import os
from pathlib import Path
import re
import stat
import sys
import tempfile
from typing import Any, BinaryIO, TextIO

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

MAX_BINDING_BYTES = 1_000_000  # Local session metadata only.
DISCOVERY_TITLE_CHARS = 320
SELECTED_TEXT_CHARS = 4_000  # The standalone command. Hooks fit the whole plan into remaining space.
DISCOVERY_ENTRIES = 100
DISCOVERY_PAGE_BYTES = 16 * 1024  # Soft budget for serialized candidates and issues.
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


@contextmanager
def open_regular(path: Path) -> Iterator[BinaryIO]:
    """Read from the same regular file descriptor that was checked."""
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
        yield handle


@contextmanager
def open_plan(path: Path) -> Iterator[TextIO]:
    try:
        with open_regular(path) as raw, io.TextIOWrapper(raw, encoding="utf-8", newline="") as text:
            yield text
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
    page_bytes = 0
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
                with open_plan(checked_path(root, path.as_posix())) as text:
                    first_line = next((line.strip() for line in text if line.strip()), "")
                row: dict[str, Any] = {"source": path.as_posix(), "first_line": first_line[:DISCOVERY_TITLE_CHARS]}
                if len(first_line) > DISCOVERY_TITLE_CHARS:
                    row["first_line_truncated"] = True
            except FileNotFoundError:
                row = {"source": path.as_posix(), "status": "missing"}
            except (RecordError, OSError) as exc:
                status = exc.status if isinstance(exc, RecordError) else "read_failed"
                row = {"source": path.as_posix(), "status": status, "detail": str(exc)}
            # Advance only past delivered rows or entries intentionally skipped.
            # Always return the first row, even for an unusually long path.
            page_bytes += len(json.dumps(row, ensure_ascii=False).encode("utf-8", "backslashreplace")) + 2
            if page_bytes > DISCOVERY_PAGE_BYTES and (candidates or issues):
                scanned -= 1
                truncated = True
                break
            if "status" in row:
                issues.append(row)
            else:
                candidates.append(row)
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
        with open_regular(binding) as handle:
            data = handle.read(MAX_BINDING_BYTES + 1)
    except FileNotFoundError:
        return None
    if len(data) > MAX_BINDING_BYTES:
        raise RecordError("invalid_source", "Session selection exceeds its read budget.")
    try:
        value = json.loads(data.decode("utf-8"))
    except ValueError as exc:
        raise RecordError("invalid_source", "Unreadable session selection.") from exc
    if not isinstance(value, dict) or not isinstance(value.get("source"), str):
        raise RecordError("invalid_source", "Unreadable session selection.")
    return value["source"]


def plan_excerpt(text: str) -> tuple[str, bool]:
    """Only quote a complete, short original. Headings never select text to quote."""
    if len(text) > SELECTED_TEXT_CHARS or not text.strip():
        return "", True
    # Leave hidden material and executable examples for an explicit source read.
    if re.search(r"<!--|</?(?:details|summary)\b|^[ \t]*(```|~~~)", text, re.I | re.M):
        return "", True
    return text, False


def _plan_locations(lines: Iterable[str]) -> dict[str, list[int]]:
    """Optional line hints, never an inference about scope or permission."""
    # Store the last nonblank line before each heading so even a late
    # section can be located without retaining the intervening body.
    headings: list[tuple[int, int, str, int]] = []
    fence = ""
    last = 0
    hidden = False
    for number, line in enumerate(lines, 1):
        if hidden:
            continue  # Finish decoding the original even after the last safe hint.
        line = line.rstrip("\r\n")
        marker = re.match(r"^ *(`{3,}|~{3,})(.*)", line)
        if marker:
            token, rest = marker.groups()
            if not fence:
                fence = token
            elif token.startswith(fence) and not rest.strip():
                fence = ""
        if not fence:
            # Do not interpret hidden headings. Already delimited sections
            # before a folded history or comment remain useful locations.
            if re.search(r"<!--|</?details\b", line, re.I):
                hidden = True
                continue
            heading = re.match(r"^ {0,3}(#{1,2})[ \t]+(.+)", line)
            if heading:
                headings.append((number, len(heading[1]), heading[2].strip(), last))
        if line.strip():
            last = number
    if not headings or fence:
        return {}

    def span(key: str, start: int, after: int, level: int) -> dict[str, list[int]]:
        for _, depth, _, previous in headings[after:]:
            if depth <= level:
                return {key: [start, previous]}
        return {} if hidden else {key: [start, last]}

    # Keep the existing current_lines hint for conventional plans. For every
    # other heading style give the opening range without calling it current.
    current = re.compile(
        r"current (?:state|status)(?: and next (?:action|step)s?)?|"
        r"当前(?:状态|进度|工作|结论)(?:[与和及、]下一步)?|现状", re.I,
    )
    next_step = re.compile(r"next (?:action|step)s?|下一步(?:行动|动作)?", re.I)
    matches = [i for i, (_, _, label, _) in enumerate(headings) if current.fullmatch(label)]
    if len(matches) == 1:
        i = matches[0]
        start, level, _, _ = headings[i]
        after = i + 1
        if after < len(headings) and next_step.fullmatch(headings[after][2]):
            after += 1
        return span("current_lines", start, after, level)
    first = 1 if headings[0][1] == 1 and len(headings) > 1 else 0
    return span("opening_lines", 1, first + 1, 2)


def restore_plan(root: Path, host: str, session_id: str | None) -> dict[str, Any]:
    binding = selection_path(root, host, session_id)
    source = selected_source(binding)
    if source is None:
        return {"status": "unbound"}
    try:
        with open_plan(checked_path(root, source)) as text:
            preview = text.read(SELECTED_TEXT_CHARS + 1)
            if len(preview) <= SELECTED_TEXT_CHARS:
                locations = _plan_locations(io.StringIO(preview, newline=""))
            else:
                text.seek(0)
                locations = _plan_locations(text)
    except FileNotFoundError:
        return {"status": "missing", "source": source}
    except RecordError as exc:
        raise RecordError(exc.status, str(exc), source) from exc
    except OSError as exc:
        raise RecordError("read_failed", str(exc), source) from exc
    excerpt, omitted = plan_excerpt(preview)
    return {"status": "selected", "source": source, "excerpt_omitted": omitted,
            "excerpt": excerpt, "whole_plan": not omitted, **locations}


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
        with open_plan(path) as text:
            while text.read(io.DEFAULT_BUFFER_SIZE):
                pass  # Validate UTF-8 before changing the binding.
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
