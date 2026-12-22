"""The `atlas` command: check, index and sweep."""

import argparse
import sys
import urllib.error
from datetime import date
from pathlib import Path

import yaml

from atlas import core, sweep


def _exempt(root: Path) -> set[str]:
    path = root / "exempt.yml"
    rows = yaml.safe_load(path.read_text(encoding="utf-8")) if path.is_file() else None
    return {row["repo"] for row in rows or []}


def _sweep(root: Path, today: date, offline: bool) -> int:
    entries, problems = core.load_entries(root)
    for line in problems:
        print(line, file=sys.stderr)
    if problems:
        return 1
    findings = sweep.stale(entries, today)
    if not offline:
        try:
            findings += sweep.dead_links(entries, sweep.http_status)
            repos = sweep.list_public_repos(sweep.OWNER)
            findings += sweep.missing_entries(repos, entries, _exempt(root), today)
            adopters = sweep.find_adopters(sweep.OWNER, repos)
            findings += sweep.behind_starter(adopters, sweep.commits_since)
        except urllib.error.HTTPError as exc:
            print(f"atlas sweep: GitHub answered {exc.code} for {exc.url}", file=sys.stderr)
            return 2
    print(sweep.render_report(findings), end="")
    return 1 if findings else 0


def main(argv: list[str] | None = None) -> int:
    """Run `atlas check`, `atlas index` or `atlas sweep`; return the exit code."""
    parser = argparse.ArgumentParser(prog="atlas", description="Validate and index Atlas entries.")
    parser.add_argument(
        "--root", type=Path, default=core.REPO, help="repo root (default: this repo)"
    )
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("check", help="validate entries and confirm the index is current")
    sub.add_parser("index", help="write index.json and llms.txt")
    sweeping = sub.add_parser("sweep", help="report stale entries, dead links and drift")
    sweeping.add_argument("--offline", action="store_true", help="run only the stale check")
    sweeping.add_argument("--today", type=date.fromisoformat, default=None, metavar="YYYY-MM-DD")
    args = parser.parse_args(argv)
    root = args.root.resolve()
    if args.command == "sweep":
        return _sweep(root, args.today or date.today(), args.offline)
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
