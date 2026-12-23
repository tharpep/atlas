"""Sweep the catalog for stale entries, dead links, repos with no entry and starter drift."""

import base64
import http.client
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from urllib.parse import urlparse

import yaml

from atlas import kit
from atlas.core import Entry

OWNER = "tharpep"
ATLAS = f"{OWNER}/atlas"
API = "https://api.github.com"
ARCHIVES = "https://codeload.github.com"
USER_AGENT = "atlas-sweep"
TIMEOUT = 10
ARCHIVE_TIMEOUT = 60
RETRY_DELAY = 2
REPO_PAGE = 100
MAX_PAGES = 5
COMPARE_CAP = MAX_PAGES * 100
NOT_FOUND = (404, 409, 422)
STARTERS = ("app", "service")
DEAD_STATUSES = (404, 410)
BOT_BLOCK_STATUSES = (*range(520, 528), 999)
CHECKS = (
    ("stale", "Stale entries", "Last checked too long ago."),
    ("dead-link", "Dead links", "The URL did not answer, or answered not found."),
    ("no-entry", "Repos with no catalog entry", "Public, active and not in the catalog."),
    ("behind-starter", "Behind the starter", "Atlas starter changes the project has not taken."),
    ("kit-drift", "Kit drift", "A shared component differs between an app and the kit."),
)
DESCRIBE_RE = re.compile(r"-g([0-9a-f]{7,40})$")
SRC_RE = re.compile(
    rf"(?:gh:|https://github\.com/|git@github\.com:)?{re.escape(ATLAS)}(?:\.git)?/?",
    re.IGNORECASE,
)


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
    if entry.lifecycle == "retired" or entry.data.get("superseded_by"):
        return []
    if entry.kind == "catalog":
        return [entry.data["repo"]]
    if entry.kind == "reference":
        return [entry.data["url"]]
    return []


def _is_dead(status: int | None) -> bool:
    if status is None:
        return True
    return status in DEAD_STATUSES or (status >= 500 and status not in BOT_BLOCK_STATUSES)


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
    skipped = {name.lower() for name in exempt}
    found = []
    for repo in sorted(repos, key=lambda r: r.name):
        if not repo.public or repo.archived or repo.pushed < cutoff or repo.name.lower() in skipped:
            continue
        if _normal_repo_url(f"https://github.com/{OWNER}/{repo.name}") in cataloged:
            continue
        found.append(
            Finding("no-entry", repo.name, f"pushed {repo.pushed.isoformat()}, no catalog entry")
        )
    return found


def behind_starter(
    adopters: list[Adopter], commits_since: Callable[[str, str], int | None]
) -> list[Finding]:
    """Flag projects whose starter has changed in Atlas since their last copier update."""
    found = []
    for adopter in sorted(adopters, key=lambda a: a.repo):
        count = commits_since(adopter.commit, adopter.starter)
        if count is None:
            found.append(
                Finding("behind-starter", adopter.repo, f"cannot resolve _commit {adopter.commit}")
            )
        elif count > COMPARE_CAP:
            found.append(
                Finding(
                    "behind-starter", adopter.repo, f"{COMPARE_CAP}+ commits behind, check by hand"
                )
            )
        elif count > 0:
            found.append(
                Finding(
                    "behind-starter",
                    adopter.repo,
                    f"{count} Atlas commits to the {adopter.starter} starter since "
                    f"{adopter.commit}; run `copier update`",
                )
            )
    return found


def kit_drift(drifts: list[kit.Drift]) -> list[Finding]:
    """Report each drifted component with the diff id that would accept it."""
    return [
        Finding(
            "kit-drift",
            f"{d.app}: {d.file}",
            f"{d.lines} lines differ from the kit; match them, or accept diff {d.diff} "
            f"in {kit.ACCEPTED_FILE}",
        )
        for d in drifts
    ]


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


def _plain_request(url: str, method: str) -> urllib.request.Request:
    return urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT})


def _api_request(url: str) -> urllib.request.Request:
    request = urllib.request.Request(
        url, headers={"User-Agent": USER_AGENT, "Accept": "application/vnd.github+json"}
    )
    token = os.environ.get("GITHUB_TOKEN")
    if token and urlparse(url).hostname == "api.github.com":
        request.add_unredirected_header("Authorization", f"Bearer {token}")
    return request


def _status(url: str, method: str) -> int | None:
    try:
        with urllib.request.urlopen(_plain_request(url, method), timeout=TIMEOUT) as response:
            return response.status
    except urllib.error.HTTPError as exc:
        return exc.code
    except (urllib.error.URLError, http.client.HTTPException, OSError, ValueError):
        return None


def http_status(url: str) -> int | None:
    """Return the HTTP status of url, or None on a connection failure; a dead result is retried."""
    status = _status(url, "HEAD")
    if status == 405:
        status = _status(url, "GET")
    if _is_dead(status):
        time.sleep(RETRY_DELAY)
        status = _status(url, "GET")
    return status


def download_archive(repo: str) -> bytes:
    """Download the tarball of the owner's repository at its default branch."""
    request = _plain_request(f"{ARCHIVES}/{OWNER}/{repo}/tar.gz/HEAD", "GET")
    with urllib.request.urlopen(request, timeout=ARCHIVE_TIMEOUT) as response:
        return response.read()


def _api_json(path: str, missing: tuple[int, ...] = (404,)) -> object | None:
    url = path if path.startswith("http") else f"{API}{path}"
    try:
        with urllib.request.urlopen(_api_request(url), timeout=TIMEOUT) as response:
            return json.load(response)
    except urllib.error.HTTPError as exc:
        if exc.code in missing:
            return None
        raise


def list_public_repos(owner: str) -> list[Repo]:
    """List the owner's newest 100 public, non-fork repositories."""
    query = "per_page=100&type=owner&sort=pushed&direction=desc"
    rows = _api_json(f"/users/{owner}/repos?{query}") or []
    if len(rows) >= REPO_PAGE:
        print(f"atlas sweep: only the newest {REPO_PAGE} repos were listed", file=sys.stderr)
    return [
        Repo(
            name=row["name"],
            pushed=datetime.fromisoformat(row["pushed_at"].replace("Z", "+00:00")).date(),
            public=not row["private"],
            archived=row["archived"],
        )
        for row in rows
        if row.get("pushed_at") and not row.get("fork")
    ]


def _skippable(exc: Exception) -> bool:
    if isinstance(exc, urllib.error.HTTPError):
        limited = (exc.headers or {}).get("X-RateLimit-Remaining") == "0"
        return (exc.code in (403, 451) and not limited) or exc.code >= 500
    return isinstance(
        exc, (OSError, http.client.HTTPException, ValueError, KeyError, TypeError, yaml.YAMLError)
    )


def _is_atlas(src_path: object) -> bool:
    return bool(SRC_RE.fullmatch(str(src_path).strip()))


def _adopter(owner: str, repo: Repo) -> Adopter | None:
    blob = _api_json(f"/repos/{owner}/{repo.name}/contents/.copier-answers.yml")
    if not isinstance(blob, dict) or "content" not in blob:
        return None
    answers = yaml.safe_load(base64.b64decode(blob["content"]).decode("utf-8"))
    if not isinstance(answers, dict) or not _is_atlas(answers.get("_src_path", "")):
        return None
    starter, commit = answers.get("starter"), answers.get("_commit")
    if starter in STARTERS and commit:
        return Adopter(repo.name, starter, str(commit))
    return None


def find_adopters(owner: str, repos: list[Repo]) -> list[Adopter]:
    """Return the repos whose `.copier-answers.yml` names an Atlas starter."""
    found = []
    for repo in repos:
        try:
            adopter = _adopter(owner, repo)
        except Exception as exc:
            if not _skippable(exc):
                raise
            print(f"atlas sweep: skipped {repo.name}: {exc}", file=sys.stderr)
            continue
        if adopter:
            found.append(adopter)
    return found


def _resolve_commit(ref: str) -> str | None:
    ref = ref.strip().removesuffix("-dirty")
    for candidate in (ref, *DESCRIBE_RE.findall(ref)):
        row = _api_json(f"/repos/{ATLAS}/commits/{candidate}", missing=NOT_FOUND)
        if isinstance(row, dict) and "sha" in row:
            return row["sha"]
    return None


def _commit_shas(path: str, key: str | None) -> tuple[set[str], int | None] | None:
    shas: set[str] = set()
    total = None
    for page in range(1, MAX_PAGES + 1):
        sep = "&" if "?" in path else "?"
        data = _api_json(f"{path}{sep}per_page=100&page={page}", missing=NOT_FOUND)
        rows = data.get(key) if key and isinstance(data, dict) else data
        if not isinstance(rows, list):
            return None if page == 1 else (shas, total)
        if page == 1 and isinstance(data, dict):
            total = data.get("total_commits")
        shas.update(row["sha"] for row in rows)
        if len(rows) < 100:
            break
    return shas, total


def commits_since(sha: str, starter: str) -> int | None:
    """Count Atlas starter commits since sha; None if unresolved, the total past the cap."""
    base = _resolve_commit(sha)
    if base is None:
        return None
    compared = _commit_shas(f"/repos/{ATLAS}/compare/{base}...HEAD", "commits")
    if compared is None:
        return None
    newer, total = compared
    if isinstance(total, int) and total > COMPARE_CAP:
        return total
    touched: set[str] = set()
    for path in (f"starters/{starter}", "copier.yml"):
        listed = _commit_shas(f"/repos/{ATLAS}/commits?path={path}", None)
        touched |= listed[0] if listed else set()
    return len(newer & touched)
