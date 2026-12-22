"""Sweep the catalog for stale entries, dead links, repos with no entry and starter drift."""

import base64
import json
import os
import re
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, timedelta

import yaml

from atlas.core import Entry

OWNER = "tharpep"
ATLAS = f"{OWNER}/atlas"
API = "https://api.github.com"
USER_AGENT = "atlas-sweep"
TIMEOUT = 10
STARTERS = ("app", "service")
DEAD_STATUSES = (404, 410)
CHECKS = (
    ("stale", "Stale entries", "Last checked too long ago."),
    ("dead-link", "Dead links", "The URL did not answer, or answered not found."),
    ("no-entry", "Repos with no catalog entry", "Public, active and not in the catalog."),
    ("behind-starter", "Behind the starter", "Atlas starter changes the project has not taken."),
)
SHORT_COMMIT_RE = re.compile(r"-g([0-9a-f]{7,40})$")


@dataclass(frozen=True)
class Finding:
    """One thing the sweep wants a person to look at."""

    check: str
    subject: str
    detail: str


@dataclass(frozen=True)
class Repo:
    """A repository as GitHub lists it."""

    name: str
    pushed: date
    public: bool
    archived: bool


@dataclass(frozen=True)
class Adopter:
    """A repository generated from an Atlas starter."""

    repo: str
    starter: str
    commit: str


def stale(entries: list[Entry], today: date, max_age_days: int = 180) -> list[Finding]:
    """Flag entries whose `checked` date is older than max_age_days, skipping retired ones."""
    found = []
    for entry in sorted(entries, key=lambda e: e.path):
        checked = entry.data.get("checked")
        if not checked or entry.lifecycle == "retired":
            continue
        age = (today - date.fromisoformat(checked)).days
        if age > max_age_days:
            found.append(Finding("stale", entry.path, f"checked {checked}, {age} days ago"))
    return found


def _links(entry: Entry) -> list[str]:
    if entry.kind == "catalog":
        return [entry.data["repo"]]
    if entry.kind == "reference":
        return [entry.data["url"]]
    return []


def _is_dead(status: int | None) -> bool:
    return status is None or status in DEAD_STATUSES or status >= 500


def dead_links(entries: list[Entry], status_of: Callable[[str], int | None]) -> list[Finding]:
    """Flag each catalog repo and reference url that does not answer."""
    owners: dict[str, list[str]] = {}
    for entry in sorted(entries, key=lambda e: e.path):
        for url in _links(entry):
            owners.setdefault(url, []).append(entry.path)
    found = []
    for url, paths in owners.items():
        status = status_of(url)
        if _is_dead(status):
            reason = "no connection" if status is None else f"HTTP {status}"
            found.append(Finding("dead-link", url, f"{reason}; in {', '.join(paths)}"))
    return found


def _normal_repo_url(url: str) -> str:
    url = url.strip().lower().rstrip("/")
    return url.removesuffix(".git").rstrip("/")


def missing_entries(
    repos: list[Repo],
    entries: list[Entry],
    exempt: set[str],
    today: date,
    window_days: int = 60,
) -> list[Finding]:
    """Flag public, active, recently pushed repos that no catalog entry points to."""
    cataloged = {_normal_repo_url(e.data["repo"]) for e in entries if e.kind == "catalog"}
    cutoff = today - timedelta(days=window_days)
    found = []
    for repo in sorted(repos, key=lambda r: r.name):
        if not repo.public or repo.archived or repo.pushed < cutoff or repo.name in exempt:
            continue
        if _normal_repo_url(f"https://github.com/{OWNER}/{repo.name}") in cataloged:
            continue
        found.append(
            Finding("no-entry", repo.name, f"pushed {repo.pushed.isoformat()}, no catalog entry")
        )
    return found


def behind_starter(
    adopters: list[Adopter], commits_since: Callable[[str, str], int]
) -> list[Finding]:
    """Flag projects whose starter has changed in Atlas since their last copier update."""
    found = []
    for adopter in sorted(adopters, key=lambda a: a.repo):
        count = commits_since(adopter.commit, adopter.starter)
        if count > 0:
            found.append(
                Finding(
                    "behind-starter",
                    adopter.repo,
                    f"{count} Atlas commits to the {adopter.starter} starter since "
                    f"{adopter.commit}; run `copier update`",
                )
            )
    return found


def render_report(findings: list[Finding]) -> str:
    """Render findings as Markdown, one section per check that has any."""
    if not findings:
        return "No findings.\n"
    lines = ["# Atlas sweep", ""]
    for check, title, blurb in CHECKS:
        rows = [f for f in findings if f.check == check]
        if rows:
            lines += [f"## {title} ({check})", "", blurb, ""]
            lines += [f"- `{f.subject}`: {f.detail}" for f in rows]
            lines.append("")
    return "\n".join(lines)


def _request(url: str, method: str, accept: str | None = None) -> urllib.request.Request:
    headers = {"User-Agent": USER_AGENT}
    if accept:
        headers["Accept"] = accept
    token = os.environ.get("GITHUB_TOKEN")
    if token and url.startswith(API):
        headers["Authorization"] = f"Bearer {token}"
    return urllib.request.Request(url, method=method, headers=headers)


def _status(url: str, method: str) -> int | None:
    try:
        with urllib.request.urlopen(_request(url, method), timeout=TIMEOUT) as response:
            return response.status
    except urllib.error.HTTPError as exc:
        return exc.code
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        return None


def http_status(url: str) -> int | None:
    """Return the HTTP status of url, or None when the connection fails."""
    status = _status(url, "HEAD")
    return _status(url, "GET") if status == 405 else status


def _api_json(path: str) -> object | None:
    url = path if path.startswith("http") else f"{API}{path}"
    try:
        request = _request(url, "GET", "application/vnd.github+json")
        with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
            return json.load(response)
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return None
        raise


def list_public_repos(owner: str) -> list[Repo]:
    """List the owner's public repositories."""
    rows = _api_json(f"/users/{owner}/repos?per_page=100&type=owner") or []
    return [
        Repo(
            name=row["name"],
            pushed=datetime.fromisoformat(row["pushed_at"].replace("Z", "+00:00")).date(),
            public=not row["private"],
            archived=row["archived"],
        )
        for row in rows
        if row.get("pushed_at")
    ]


def find_adopters(owner: str, repos: list[Repo]) -> list[Adopter]:
    """Return the repos whose `.copier-answers.yml` names an Atlas starter."""
    found = []
    for repo in repos:
        blob = _api_json(f"/repos/{owner}/{repo.name}/contents/.copier-answers.yml")
        if not isinstance(blob, dict) or "content" not in blob:
            continue
        answers = yaml.safe_load(base64.b64decode(blob["content"]).decode("utf-8")) or {}
        if not isinstance(answers, dict) or ATLAS not in str(answers.get("_src_path", "")):
            continue
        starter, commit = answers.get("starter"), answers.get("_commit")
        if starter in STARTERS and commit:
            found.append(Adopter(repo.name, starter, str(commit)))
    return found


def _resolve_commit(ref: str) -> tuple[str, datetime] | None:
    for candidate in (ref, *SHORT_COMMIT_RE.findall(ref)):
        row = _api_json(f"/repos/{ATLAS}/commits/{candidate}")
        if isinstance(row, dict):
            when = row["commit"]["committer"]["date"].replace("Z", "+00:00")
            return row["sha"], datetime.fromisoformat(when)
    return None


def commits_since(sha: str, starter: str) -> int:
    """Count Atlas commits after sha that touched the starter or the root copier.yml."""
    resolved = _resolve_commit(sha)
    if resolved is None:
        return 0
    base, when = resolved
    newer: set[str] = set()
    for path in (f"starters/{starter}", "copier.yml"):
        since = when.isoformat().replace("+00:00", "Z")
        rows = _api_json(f"/repos/{ATLAS}/commits?path={path}&since={since}&per_page=100")
        newer.update(row["sha"] for row in rows or [])
    newer.discard(base)
    return len(newer)
