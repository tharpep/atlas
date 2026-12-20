"""The `atlas` command: check and index."""

import argparse
import sys
from pathlib import Path

from atlas import core


def main(argv: list[str] | None = None) -> int:
    """Run `atlas check` or `atlas index`; return the exit code."""
    parser = argparse.ArgumentParser(prog="atlas", description="Validate and index Atlas entries.")
    parser.add_argument(
        "--root", type=Path, default=core.REPO, help="repo root (default: this repo)"
    )
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("check", help="validate entries and confirm the index is current")
    sub.add_parser("index", help="write index.json and llms.txt")
    args = parser.parse_args(argv)
    root = args.root.resolve()
    if args.command == "check":
        problems = core.check(root)
        for line in problems:
            print(line, file=sys.stderr)
        if not problems:
            print("atlas check: ok")
        return 1 if problems else 0
    entries, problems = core.load_entries(root)
    for line in problems:
        print(line, file=sys.stderr)
    if problems:
        return 1
    core.write_index(root, entries)
    print(f"atlas index: wrote {len(entries)} entries")
    return 0


if __name__ == "__main__":
    sys.exit(main())
