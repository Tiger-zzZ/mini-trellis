#!/usr/bin/env python3
"""
Initialize developer for workflow.

Usage:
    python3 init_developer.py <developer-name>

This creates:
    - .trellis/.developer file with developer info
    - .trellis/workspace/<name>/ directory structure
"""

from __future__ import annotations

import sys

from common.paths import (
    DIR_WORKFLOW,
    FILE_DEVELOPER,
    get_developer,
    get_repo_root,
)
from common.developer import init_developer


def main() -> None:
    """CLI entry point."""
    if len(sys.argv) < 2:
        print(f"Usage: {sys.argv[0]} <developer-name>")
        print()
        print("Example:")
        print(f"  {sys.argv[0]} john")
        sys.exit(1)

    name = sys.argv[1]

    # Check if already initialized
    root = get_repo_root()
    existing = get_developer(root)
    local_identity = root / DIR_WORKFLOW / FILE_DEVELOPER
    if local_identity.exists() and not existing:
        sys.exit(f"Cannot initialize: {local_identity} has no readable developer name.")
    if existing and (existing != name or not local_identity.is_file()):
        print(f"Developer already initialized: {existing}")
        print()
        print(f"To reinitialize, remove {DIR_WORKFLOW}/{FILE_DEVELOPER} first")
        sys.exit(0)

    if init_developer(name, root):
        sys.exit(0)
    else:
        sys.exit(1)


if __name__ == "__main__":
    main()
