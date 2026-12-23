"""The `atlas` command: check, index and sweep."""

import argparse
import http.client
import sys
from datetime import date
from pathlib import Path
from urllib.error import HTTPError

import yaml

from atlas import core, kit, sweep


def _exempt(root: Path) -> set[str]:
    path = root / "exempt.yml"
    if not path.is_file():
        return set()
    rows = yaml.safe_load(path.read_text(encoding="utf-8")) or []
    if not isinstance(rows, list):
        raise ValueError("exempt.yml: expected a list of {repo, reason}")
    for number, row in enumerate(rows, 1):
        if not isinstance(row, dict) or not isinstance(row.get("repo"), str) or not row["repo"]:
            raise ValueError(f"exempt.yml: row {number} needs a repo")
    return {row["repo"].lower() for row in rows}


def _gather(
    root: Path,
    entries: list[core.Entry],
    exempt: set[str],
    accepted: set[tuple[str, str, str]],
    today: date,
    found: list[sweep.Finding],
) -> None:
    found += sweep.dead_links(entries, sweep.http_status)
    repos = sweep.list_public_repos(sweep.OWNER)
    found += sweep.missing_entries(repos, entries, exempt, today)
    adopters = sweep.find_adopters(sweep.OWNER, repos)
    found += sweep.behind_starter(adopters, sweep.commits_since)
    apps = [app for e in entries if e.id == kit.KIT_ENTRY for app in e.data["used_by"]]
    files = kit.kit_files(root)
    for app in sorted(apps):
        archive = sweep.download_archive(app)
        found += sweep.kit_drift(kit.app_drift(app, archive, files, accepted))


def _sweep(root: Path, today: date, offline: bool) -> int:
    entries, problems = core.load_entries(root)
    for line in problems:
        print(line, file=sys.stderr)
    if problems:
        return 1
    findings = sweep.stale(entries, today)
    if offline:
        print(sweep.render_report(findings), end="")
        return 1 if findings else 0
    try:
        exempt = _exempt(root)
        accepted = kit.load_accepted(root)
    except (ValueError, yaml.YAMLError) as exc:
        print(sweep.render_report(findings), end="")
        print(f"atlas sweep: {exc}", file=sys.stderr)
        return 2
    try:
        _gather(root, entries, exempt, accepted, today, findings)
    except (OSError, http.client.HTTPException, ValueError) as exc:
        print(sweep.render_report(findings), end="")
        reason = f"GitHub answered {exc.code} for {exc.url}" if isinstance(exc, HTTPError) else exc
        print(f"atlas sweep: stopped early: {reason}", file=sys.stderr)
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
