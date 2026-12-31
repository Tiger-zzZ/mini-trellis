"""Render the same bounded project knowledge entry for shell and JS hosts."""
from __future__ import annotations

import re
import sys
from collections.abc import Iterator
from pathlib import Path
from urllib.parse import unquote

INDEX = ".trellis/index.md"
MAX_CHARS = 1200
SKIP_DIRS = {"node_modules", "vendor", "dist", "build", "coverage", "out", "venv", "__pycache__"}


def _valid_target(root: Path, target: str) -> bool:
    path = Path(target)
    if path.is_absolute() or ".." in path.parts or path.suffix.lower() not in {".md", ".mdx"}:
        return False
    try:
        real = (root / path).resolve(strict=True)
        parts = real.relative_to(root).parts
        if real.suffix.lower() not in {".md", ".mdx"} or not real.is_file():
            return False
        if len(parts) > 2 and parts[0].lower() == ".trellis" and parts[1].lower() in {"spec", "research"}:
            return True
        # Explicit navigation may point into a child checkout or workspace package.
        for i, name in enumerate(parts):
            lower = name.lower()
            if lower in {"doc", "docs"} or (i == len(parts) - 1 and lower.startswith("readme")):
                owner = root.joinpath(*parts[:i])
                if owner == root or (owner / ".git").exists() or (owner / "package.json").is_file():
                    return True
            if name.startswith(".") or lower in SKIP_DIRS:
                break
        return False
    except (OSError, RuntimeError, ValueError):
        return False


def _parse_entry(text: str) -> tuple[str, str]:
    link = re.fullmatch(r"\[([^\]]+)\]\((.+?)\)(?:\s+[—-]\s+(.+))?", text)
    if link:
        title, target, description = link.groups()
        if target.startswith("<") and target.endswith(">"):
            target = target[1:-1]
        raw = re.split(r"[?#]", target, maxsplit=1)[0]
        if re.search(r"%(?![0-9a-fA-F]{2})", raw):
            return "", ""
        try:
            target = unquote(raw, errors="strict")
        except UnicodeDecodeError:
            return "", ""
        if re.search(r"[\x00-\x1f\x7f\\]|^[a-zA-Z][a-zA-Z0-9+.-]*:", target):
            return "", ""
        reason = title.strip()
        if reason and description:
            reason += f" — {description.strip()}"
        return target, reason
    pair = re.fullmatch(r"`?(.+?\.mdx?)`?\s+[—-]\s+(.+)", text, re.IGNORECASE)
    return (pair[1], pair[2]) if pair else ("", "")


def _catalog_bullets(content: str) -> Iterator[tuple[int, str]]:
    """Read visible top-level Markdown bullets, preserving source line numbers."""
    fence = ""
    comment = False
    for number, line in enumerate(content.splitlines(), 1):
        marker = re.match(r"^ {0,3}(~{3,}|`{3,})(.*)", line)
        if fence:
            if marker and marker[1].startswith(fence) and not marker[2].strip():
                fence = ""
            continue
        if not comment and marker:
            fence = marker[1]
            continue
        if comment or "<!--" in line:
            visible = []
            start = 0
            for tag in re.finditer(r"<!--|-->", line):
                if tag[0] == "<!--" and not comment:
                    visible.append(line[start:tag.start()])
                    comment = True
                elif tag[0] == "-->" and comment:
                    start = tag.end()
                    comment = False
            if not comment:
                visible.append(line[start:])
            line = "".join(visible)
        bullet = re.fullmatch(r" {0,3}[-*+](?:\s+(.*))?", line.rstrip())
        if bullet:
            yield number, bullet[1] or ""


def knowledge_catalog(root: Path, spec_indexes: list[str]) -> str:
    root = root.resolve()
    index = root / INDEX
    rows: list[str] = []
    listed: set[str] = set()
    seen: set[str] = set()
    notices: list[str] = []
    partial = False
    if index.exists() or index.is_symlink():
        try:
            if not index.resolve().is_relative_to(root) or not index.is_file():
                raise ValueError("invalid index")
            # A malformed or accidentally pasted long document must not stall a hook.
            with index.open(encoding="utf-8-sig") as src:
                content = src.read(65537)
            partial = len(content) > 65536
            if partial:
                content = content[:65536].rpartition("\n")[0]
            invalid: list[int] = []
            for line_no, entry in _catalog_bullets(content):
                target, reason = _parse_entry(entry)
                if not reason or not _valid_target(root, target):
                    invalid.append(line_no)
                    continue
                row = f"- {target} — {reason}"
                if row not in seen:
                    seen.add(row)
                    rows.append(row)
                    listed.add(target)
            if invalid:
                noun = "entry" if len(invalid) == 1 else "entries"
                lines = ", ".join(str(n) for n in invalid[:3])
                if len(invalid) > 3:
                    lines += ", …"
                notices.append(f"Skipped {len(invalid)} invalid catalog {noun}. See {INDEX} (lines {lines}).")
        except (OSError, RuntimeError, UnicodeError, ValueError):
            notices.append(f"Could not read {INDEX}.")
    # A short curated catalog must not hide unrelated, in-scope module rules.
    # Give existing project documentation priority over the bundled usage guide.
    if not rows and _valid_target(root, "README.md"):
        rows.append("- README.md")
    before_specs = len(rows)
    for path in spec_indexes:
        if path == ".trellis/spec/guides/index.md" and listed:
            continue
        if path not in listed and _valid_target(root, path):
            rows.append(f"- {path}")
    full = "\n".join(rows + notices)
    if not partial and len(full) <= MAX_CHARS:
        return full
    if listed or partial:
        notices.append(f"More entries: open {INDEX}" + (" or .trellis/spec/" if len(rows) > before_specs else ""))
    else:
        notices.append("More spec indexes: .trellis/spec/")
    used = len("\n".join(notices))
    visible: list[str] = []
    for row in rows:
        if used + len(row) + 1 <= MAX_CHARS:
            visible.append(row)
            used += len(row) + 1
    return "\n".join(visible + notices)


if __name__ == "__main__":
    print(knowledge_catalog(Path.cwd(), sys.stdin.read().splitlines()))
