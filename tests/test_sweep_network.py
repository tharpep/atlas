"""The network paths of `atlas sweep`, with `urllib.request.urlopen` faked."""

import base64
import http.client
import json
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date
from email.message import Message
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import pytest

from atlas import core, sweep
from atlas.cli import _exempt
from tests.conftest import Repo

TODAY = date(2026, 12, 21)
TOKEN = "tok-secret-123"
ATLAS_COMMITS = "/repos/tharpep/atlas/commits"


class FakeResponse:
    """What `urlopen` returns: a context manager with a status and a body."""

    def __init__(self, status: int = 200, body: bytes = b"") -> None:
        self.status = status
        self.code = status
        self.body = body

    def __enter__(self) -> "FakeResponse":
        return self

    def __exit__(self, *exc: object) -> None:
        return None

    def read(self, size: int = -1) -> bytes:
        return self.body

    def getcode(self) -> int:
        return self.status

    def close(self) -> None:
        return None


@dataclass
class Net:
    """A fake network: every request is recorded and answered by `handler`.

    The handler returns an int (an HTTP status), an exception to raise, or JSON data for a 200.
    """

    handler: Callable[[urllib.request.Request], object] = lambda request: 200
    requests: list[urllib.request.Request] = field(default_factory=list)

    @property
    def urls(self) -> list[str]:
        return [r.full_url for r in self.requests]

    @property
    def methods(self) -> list[str]:
        return [r.get_method() for r in self.requests]

    def sent_token(self, request: urllib.request.Request) -> bool:
        return any(TOKEN in value for _, value in request.header_items())

    def urlopen(self, request: object, *args: object, **kwargs: object) -> FakeResponse:
        if isinstance(request, str):
            request = urllib.request.Request(request)
        assert isinstance(request, urllib.request.Request)
        self.requests.append(request)
        outcome = self.handler(request)
        if isinstance(outcome, BaseException):
            raise outcome
        if isinstance(outcome, int):
            if outcome >= 400:
                raise http_error(request.full_url, outcome)
            return FakeResponse(outcome)
        return FakeResponse(200, json.dumps(outcome).encode())


def http_error(url: str, code: int) -> urllib.error.HTTPError:
    """Build the error `urlopen` raises for an HTTP error status."""
    return urllib.error.HTTPError(url, code, "error", Message(), None)


@pytest.fixture
def net(monkeypatch: pytest.MonkeyPatch) -> Net:
    """Replace `urlopen` with a fake that records requests."""
    fake = Net()
    monkeypatch.setattr(urllib.request, "urlopen", fake.urlopen)
    monkeypatch.delenv("GITHUB_TOKEN", raising=False)
    return fake


@pytest.fixture
def sleeps(monkeypatch: pytest.MonkeyPatch) -> list[float]:
    """Replace `time.sleep` so retries cost no time; return the recorded delays."""
    delays: list[float] = []
    monkeypatch.setattr(time, "sleep", delays.append)
    return delays


@pytest.fixture
def token(monkeypatch: pytest.MonkeyPatch) -> str:
    """Put a GitHub token in the environment."""
    monkeypatch.setenv("GITHUB_TOKEN", TOKEN)
    return TOKEN


def load(repo: Repo) -> list[core.Entry]:
    entries, problems = core.load_entries(repo.root)
    assert not problems, problems
    return entries


class TestHttpStatus:
    URL = "https://example.com/page"

    def test_live_url_takes_one_head_request(self, net: Net, sleeps: list[float]) -> None:
        assert sweep.http_status(self.URL) == 200
        assert net.methods == ["HEAD"]
        assert sleeps == []

    @pytest.mark.parametrize("head", [405, 404, 501])
    def test_head_status_falls_back_to_get(self, net: Net, sleeps: list[float], head: int) -> None:
        net.handler = lambda request: head if request.get_method() == "HEAD" else 200
        assert sweep.http_status(self.URL) == 200
        assert net.methods[:2] == ["HEAD", "GET"]

    def test_head_that_raises_falls_back_to_get(self, net: Net, sleeps: list[float]) -> None:
        def handler(request: urllib.request.Request) -> object:
            if request.get_method() == "HEAD":
                return urllib.error.URLError("refused")
            return 200

        net.handler = handler
        assert sweep.http_status(self.URL) == 200
        assert net.methods == ["HEAD", "GET"]

    def test_get_answer_wins_over_head_answer(self, net: Net, sleeps: list[float]) -> None:
        net.handler = lambda request: 405 if request.get_method() == "HEAD" else 403
        assert sweep.http_status(self.URL) == 403

    @pytest.mark.parametrize("first", [500, 404, urllib.error.URLError("down")])
    def test_dead_first_result_is_retried_once_after_a_sleep(
        self, net: Net, sleeps: list[float], first: object
    ) -> None:

        def handler(request: urllib.request.Request) -> object:
            return first if not sleeps else 200

        net.handler = handler
        assert sweep.http_status(self.URL) == 200
        assert len(sleeps) == 1

    def test_dead_twice_stays_dead_after_one_retry(self, net: Net, sleeps: list[float]) -> None:
        net.handler = lambda request: 503
        assert sweep.http_status(self.URL) == 503
        assert len(sleeps) == 1

    def test_connection_failure_twice_is_none(self, net: Net, sleeps: list[float]) -> None:
        net.handler = lambda request: urllib.error.URLError("down")
        assert sweep.http_status(self.URL) is None
        assert len(sleeps) == 1

    def test_http_exception_maps_to_none(self, net: Net, sleeps: list[float]) -> None:
        net.handler = lambda request: http.client.BadStatusLine("garbage")
        assert sweep.http_status(self.URL) is None

    def test_incomplete_read_maps_to_none(self, net: Net, sleeps: list[float]) -> None:
        net.handler = lambda request: http.client.IncompleteRead(b"par")
        assert sweep.http_status(self.URL) is None

    def test_live_status_is_not_retried(self, net: Net, sleeps: list[float]) -> None:
        net.handler = lambda request: 403
        assert sweep.http_status(self.URL) == 403
        assert sleeps == []


class TestDeadLinksStatuses:
    @staticmethod
    def check(repo: Repo, status: int) -> list[sweep.Finding]:
        repo.catalog("tool", repo="https://example.com/tool")
        return sweep.dead_links(load(repo), lambda url: status)

    @pytest.mark.parametrize("status", [520, 521, 522, 523, 524, 525, 526, 527, 999])
    def test_cdn_and_bot_wall_statuses_are_not_dead(self, empty_repo: Repo, status: int) -> None:
        assert self.check(empty_repo, status) == []

    @pytest.mark.parametrize("status", [500, 502, 503, 504, 599])
    def test_other_server_errors_are_still_dead(self, empty_repo: Repo, status: int) -> None:
        assert [f.check for f in self.check(empty_repo, status)] == ["dead-link"]

    def test_retired_entries_are_not_checked(self, empty_repo: Repo) -> None:
        empty_repo.catalog("gone", lifecycle="retired", repo="https://example.com/gone")
        empty_repo.reference("gone-ref", lifecycle="retired", url="https://example.com/gone-ref")
        calls: list[str] = []

        def status_of(url: str) -> int:
            calls.append(url)
            return 404

        assert sweep.dead_links(load(empty_repo), status_of) == []
        assert calls == []

    def test_superseded_references_are_not_checked(self, empty_repo: Repo) -> None:
        empty_repo.reference("new", url="https://example.com/new")
        empty_repo.reference(
            "old", url="https://example.com/old", superseded_by="new", topics=["agents"]
        )
        calls: list[str] = []

        def status_of(url: str) -> int:
            calls.append(url)
            return 404

        found = sweep.dead_links(load(empty_repo), status_of)
        assert calls == ["https://example.com/new"]
        assert len(found) == 1
        assert "https://example.com/old" not in f"{found[0].subject} {found[0].detail}"

    def test_dormant_entries_are_still_checked(self, empty_repo: Repo) -> None:
        empty_repo.catalog("asleep", lifecycle="dormant", repo="https://example.com/asleep")
        found = sweep.dead_links(load(empty_repo), lambda url: 404)
        assert [f.check for f in found] == ["dead-link"]


class TestTokenScope:
    @pytest.mark.parametrize(
        "url",
        [
            "https://api.github.com.example.net/repos/x",
            "https://api.github.com@evil.example/repos/x",
            "https://example.net/?next=https://api.github.com/",
            "https://notapi.github.com/repos/x",
            "https://example.net/api.github.com/repos/x",
        ],
    )
    def test_token_is_not_sent_to_a_lookalike_host(self, net: Net, token: str, url: str) -> None:
        net.handler = lambda request: {}
        sweep._api_json(url)
        assert net.requests
        assert not any(net.sent_token(r) for r in net.requests)

    def test_token_is_sent_to_api_github_com(self, net: Net, token: str) -> None:
        net.handler = lambda request: {}
        sweep._api_json("https://api.github.com/repos/tharpep/atlas")
        assert all(net.sent_token(r) for r in net.requests)
        assert net.requests

    def test_token_is_sent_on_relative_api_paths(self, net: Net, token: str) -> None:
        net.handler = lambda request: {}
        sweep._api_json("/repos/tharpep/atlas")
        assert net.urls[0].startswith("https://api.github.com/")
        assert net.sent_token(net.requests[0])

    def test_no_token_means_no_authorization_header(self, net: Net) -> None:
        net.handler = lambda request: {}
        sweep._api_json("/repos/tharpep/atlas")
        assert net.requests[0].get_header("Authorization") is None

    @pytest.mark.parametrize(
        "url",
        ["https://example.com/page", "https://api.github.com/repos/tharpep/atlas"],
    )
    def test_http_status_never_sends_the_token(self, net: Net, token: str, url: str) -> None:
        net.handler = lambda request: 405 if request.get_method() == "HEAD" else 200
        sweep.http_status(url)
        assert len(net.requests) == 2
        assert not any(net.sent_token(r) for r in net.requests)

    def test_reference_url_check_never_sends_the_token(
        self, net: Net, token: str, sleeps: list[float], empty_repo: Repo
    ) -> None:
        empty_repo.reference("gadget", url="https://example.com/gadget")
        sweep.dead_links(load(empty_repo), sweep.http_status)
        assert net.requests
        assert not any(net.sent_token(r) for r in net.requests)


def pushed_row(name: str = "widget", **overrides: object) -> dict:
    row = {
        "name": name,
        "private": False,
        "archived": False,
        "fork": False,
        "pushed_at": "2026-12-01T10:20:30Z",
    }
    return row | overrides


class TestListPublicRepos:
    def test_parses_a_z_suffixed_timestamp(self, net: Net) -> None:
        net.handler = lambda request: [pushed_row("widget", pushed_at="2026-12-01T23:59:59Z")]
        repos = sweep.list_public_repos("tharpep")
        assert repos == [sweep.Repo("widget", date(2026, 12, 1), True, False)]

    def test_private_and_archived_flags_carry_over(self, net: Net) -> None:
        net.handler = lambda request: [pushed_row("hidden", private=True, archived=True)]
        (repo,) = sweep.list_public_repos("tharpep")
        assert (repo.public, repo.archived) == (False, True)

    def test_null_pushed_at_does_not_break_the_listing(self, net: Net) -> None:
        net.handler = lambda request: [
            pushed_row("empty", pushed_at=None),
            pushed_row("normal"),
        ]
        repos = sweep.list_public_repos("tharpep")
        assert "normal" in [r.name for r in repos]
        assert all(isinstance(r.pushed, date) for r in repos)

    def test_forks_are_skipped(self, net: Net) -> None:
        net.handler = lambda request: [pushed_row("mine"), pushed_row("theirs", fork=True)]
        assert [r.name for r in sweep.list_public_repos("tharpep")] == ["mine"]

    def test_request_sorts_by_push_date_for_the_owner(self, net: Net) -> None:
        net.handler = lambda request: [pushed_row()]
        sweep.list_public_repos("tharpep")
        url = net.urls[0]
        assert "sort=pushed" in url
        assert urlsplit(url).netloc == "api.github.com"
        assert "tharpep" in url

    @staticmethod
    def rows(count: int) -> list[dict]:
        return [pushed_row(f"repo-{i}") for i in range(count)]

    def test_full_page_warns_on_stderr(self, net: Net, capsys: pytest.CaptureFixture[str]) -> None:
        net.handler = lambda request: (
            self.rows(100) if len(net.requests) <= 3 else AssertionError("paginated")
        )
        sweep.list_public_repos("tharpep")
        captured = capsys.readouterr()
        assert captured.err.strip()
        assert not captured.out.strip()

    def test_short_page_does_not_warn(self, net: Net, capsys: pytest.CaptureFixture[str]) -> None:
        net.handler = lambda request: self.rows(99)
        sweep.list_public_repos("tharpep")
        assert capsys.readouterr().err == ""


def answers(
    src: str = "gh:tharpep/atlas", starter: object = "app", commit: object = "v1.0-2-gabc1234"
) -> str:
    lines = [f"_src_path: {src}", f"_commit: {commit}"]
    if starter is not None:
        lines.append(f"starter: {starter}")
    return "\n".join(lines) + "\n"


def contents(text: str, wrapped: bool = False) -> dict:
    raw = text.encode("utf-8")
    encoded = base64.encodebytes(raw) if wrapped else base64.b64encode(raw)
    return {"content": encoded.decode("ascii"), "encoding": "base64"}


def repo_named(name: str) -> sweep.Repo:
    return sweep.Repo(name, date(2026, 12, 1), True, False)


def serve_answers(net: Net, by_repo: dict[str, object]) -> None:
    """Answer each repo's `.copier-answers.yml` request from `by_repo`; others are 404."""

    def handler(request: urllib.request.Request) -> object:
        for name, outcome in by_repo.items():
            if f"/repos/tharpep/{name}/contents/.copier-answers.yml" in request.full_url:
                return outcome
        return 404

    net.handler = handler


class TestFindAdopters:
    def test_decodes_base64_content(self, net: Net) -> None:
        serve_answers(net, {"app-one": contents(answers(commit="v1.0-2-gabc1234"))})
        found = sweep.find_adopters("tharpep", [repo_named("app-one")])
        assert found == [sweep.Adopter("app-one", "app", "v1.0-2-gabc1234")]

    def test_decodes_line_wrapped_base64(self, net: Net) -> None:
        padding = "# " + "x" * 200 + "\n"
        serve_answers(net, {"app-one": contents(padding + answers(), wrapped=True)})
        found = sweep.find_adopters("tharpep", [repo_named("app-one")])
        assert [a.repo for a in found] == ["app-one"]

    @pytest.mark.parametrize("starter", ["app", "service"])
    def test_app_and_service_starters_are_found(self, net: Net, starter: str) -> None:
        serve_answers(net, {"r": contents(answers(starter=starter))})
        found = sweep.find_adopters("tharpep", [repo_named("r")])
        assert [a.starter for a in found] == [starter]

    @pytest.mark.parametrize(
        "src",
        [
            "gh:tharpep/atlas",
            "gh:tharpep/atlas.git",
            "gh:TharpEP/Atlas",
            "gh:tharpep/ATLAS.git",
            "https://github.com/tharpep/atlas",
            "https://github.com/tharpep/atlas.git",
            "https://github.com/Tharpep/Atlas",
            "https://GitHub.com/THARPEP/ATLAS.git",
        ],
    )
    def test_src_path_matches_exactly_and_ignoring_case(self, net: Net, src: str) -> None:
        serve_answers(net, {"r": contents(answers(src=src))})
        assert [a.repo for a in sweep.find_adopters("tharpep", [repo_named("r")])] == ["r"]

    @pytest.mark.parametrize(
        "src",
        [
            "gh:tharpep/atlas-other",
            "gh:tharpep/atlas-other.git",
            "https://github.com/tharpep/atlas-other",
            "https://github.com/tharpep/atlas-other.git",
            "gh:tharpep/atlas2",
            "gh:someone/atlas",
            "https://github.com/someone/atlas",
        ],
    )
    def test_src_path_of_another_template_does_not_match(self, net: Net, src: str) -> None:
        serve_answers(net, {"r": contents(answers(src=src))})
        assert sweep.find_adopters("tharpep", [repo_named("r")]) == []

    @pytest.mark.parametrize("starter", ["library", "tool", "", None])
    def test_other_starters_are_skipped(self, net: Net, starter: object) -> None:
        serve_answers(net, {"r": contents(answers(starter=starter))})
        assert sweep.find_adopters("tharpep", [repo_named("r")]) == []

    def test_repo_without_answers_file_is_skipped(self, net: Net) -> None:
        serve_answers(net, {"has": contents(answers())})
        found = sweep.find_adopters("tharpep", [repo_named("none"), repo_named("has")])
        assert [a.repo for a in found] == ["has"]

    def test_forbidden_repo_is_skipped_without_raising(self, net: Net) -> None:
        serve_answers(net, {"locked": 403, "open": contents(answers())})
        found = sweep.find_adopters("tharpep", [repo_named("locked"), repo_named("open")])
        assert [a.repo for a in found] == ["open"]

    @pytest.mark.parametrize("text", ["_src_path: [unclosed\n  - : :\n", "- just\n- a list\n", ""])
    def test_unreadable_answers_skip_the_repo_without_raising(self, net: Net, text: str) -> None:
        serve_answers(net, {"broken": contents(text), "open": contents(answers())})
        found = sweep.find_adopters("tharpep", [repo_named("broken"), repo_named("open")])
        assert [a.repo for a in found] == ["open"]

    def test_requests_name_the_owner_and_repo(self, net: Net) -> None:
        serve_answers(net, {"r": contents(answers())})
        sweep.find_adopters("tharpep", [repo_named("r")])
        assert net.urls == ["https://api.github.com/repos/tharpep/r/contents/.copier-answers.yml"]


def serve_atlas(
    net: Net,
    known: dict[str, str],
    history: list[tuple[str, set[str]]] | None = None,
    unknown: int = 422,
    total: int | None = None,
) -> None:
    """Serve Atlas as GitHub would: ref lookups from `known`, and a commit history.

    `history` lists (sha, files touched) oldest first. The compare endpoint answers with the
    commits after the base, and a path listing with every commit touching that path. A `total`
    sets the compare answer's `total_commits`.
    """
    history = history or []

    def touching(files: set[str], path: str) -> bool:
        return any(f == path or f.startswith(path + "/") for f in files)

    def handler(request: urllib.request.Request) -> object:
        parts = urlsplit(request.full_url)
        query = parse_qs(parts.query)
        page = int(query.get("page", ["1"])[0])
        shas = [sha for sha, _ in history]
        if parts.path == ATLAS_COMMITS:
            rows = [{"sha": sha} for sha, files in history if touching(files, query["path"][0])]
            return rows if page == 1 else []
        if parts.path.startswith(ATLAS_COMMITS + "/"):
            ref = parts.path.removeprefix(ATLAS_COMMITS + "/")
            if ref not in known:
                return unknown
            return {"sha": known[ref], "commit": {"committer": {"date": "2026-06-01T00:00:00Z"}}}
        if parts.path.startswith("/repos/tharpep/atlas/compare/"):
            base = parts.path.removeprefix("/repos/tharpep/atlas/compare/").split("...")[0]
            if base not in shas:
                return 404
            newer = [{"sha": sha} for sha in shas[shas.index(base) + 1 :]]
            body: dict[str, object] = {"commits": newer if page == 1 else []}
            if total is not None:
                body["total_commits"] = total
            return body
        raise AssertionError(f"unexpected request {request.full_url}")

    net.handler = handler


def lookups(net: Net) -> list[str]:
    """The refs the sweep asked Atlas to resolve, in order."""
    return [
        urlsplit(u).path.removeprefix(ATLAS_COMMITS + "/")
        for u in net.urls
        if urlsplit(u).path.startswith(ATLAS_COMMITS + "/")
    ]


BASE = "b" * 40
OLD, N1, N2, N3, N4 = "0" * 40, "1" * 40, "2" * 40, "3" * 40, "4" * 40
HISTORY = [
    (OLD, {"starters/app/pyproject.toml", "starters/service/main.py"}),
    (BASE, {"starters/app/pyproject.toml", "copier.yml"}),
    (N1, {"starters/app/src/main.py"}),
    (N2, {"copier.yml"}),
    (N3, {"README.md"}),
    (N4, {"starters/service/main.py", "copier.yml"}),
    ("5" * 40, {"starters/app/a.py", "copier.yml"}),
]


class TestCommitsSince:
    def test_counts_newer_commits_touching_the_starter_or_copier(self, net: Net) -> None:
        serve_atlas(net, {"abc1234": BASE}, HISTORY)
        assert sweep.commits_since("abc1234", "app") == 4

    def test_each_starter_counts_its_own_changes(self, net: Net) -> None:
        serve_atlas(net, {"abc1234": BASE}, HISTORY)
        assert sweep.commits_since("abc1234", "service") == 3

    def test_older_unrelated_and_base_commits_are_not_counted(self, net: Net) -> None:
        serve_atlas(net, {"abc1234": BASE}, [*HISTORY[:2], (N3, {"README.md"})])
        assert sweep.commits_since("abc1234", "app") == 0

    def test_commit_touching_starter_and_copier_counts_once(self, net: Net) -> None:
        both = (N1, {"starters/app/a.py", "copier.yml"})
        serve_atlas(net, {"abc1234": BASE}, [*HISTORY[:2], both])
        assert sweep.commits_since("abc1234", "app") == 1

    def test_unprocessable_raw_ref_falls_back_to_the_g_suffix(self, net: Net) -> None:
        serve_atlas(net, {"abcdef1": BASE}, HISTORY)
        assert sweep.commits_since("v0.3.0-5-gabcdef1", "app") == 4
        assert lookups(net)[:2] == ["v0.3.0-5-gabcdef1", "abcdef1"]

    def test_dirty_suffix_is_handled(self, net: Net) -> None:
        serve_atlas(net, {"abcdef1": BASE}, HISTORY)
        assert sweep.commits_since("v0.3.0-5-gabcdef1-dirty", "app") == 4
        assert "abcdef1" in lookups(net)

    def test_dirty_suffix_on_a_plain_sha_is_handled(self, net: Net) -> None:
        serve_atlas(net, {"abcdef1": BASE}, HISTORY)
        assert sweep.commits_since("abcdef1-dirty", "app") == 4

    def test_exact_ref_is_tried_first(self, net: Net) -> None:
        serve_atlas(net, {"v0.3.0": BASE}, HISTORY)
        assert sweep.commits_since("v0.3.0", "app") == 4
        assert lookups(net)[0] == "v0.3.0"

    @pytest.mark.parametrize("total", [501, 640, 5000])
    def test_total_past_the_cap_is_returned_without_listing_paths(
        self, net: Net, total: int
    ) -> None:
        serve_atlas(net, {"abc1234": BASE}, HISTORY, total=total)
        assert sweep.commits_since("abc1234", "app") == total
        assert not [u for u in net.urls if urlsplit(u).path == ATLAS_COMMITS]

    def test_total_at_the_cap_is_still_counted_by_path(self, net: Net) -> None:
        serve_atlas(net, {"abc1234": BASE}, HISTORY, total=500)
        assert sweep.commits_since("abc1234", "app") == 4
        assert [u for u in net.urls if urlsplit(u).path == ATLAS_COMMITS]

    def test_small_total_is_still_counted_by_path(self, net: Net) -> None:
        serve_atlas(net, {"abc1234": BASE}, HISTORY, total=len(HISTORY) - 2)
        assert sweep.commits_since("abc1234", "app") == 4

    @pytest.mark.parametrize("status", [404, 422])
    @pytest.mark.parametrize("ref", ["v0.3.0-5-gabcdef1", "gone", "v0.3.0-5-gabcdef1-dirty"])
    def test_unresolvable_ref_is_none(self, net: Net, ref: str, status: int) -> None:
        serve_atlas(net, {}, HISTORY, unknown=status)
        assert sweep.commits_since(ref, "app") is None

    def test_server_error_is_not_swallowed(self, net: Net) -> None:
        serve_atlas(net, {}, HISTORY, unknown=500)
        with pytest.raises(urllib.error.HTTPError):
            sweep.commits_since("abc1234", "app")


class TestBehindStarterUnresolved:
    def test_unresolvable_commit_is_a_finding(self) -> None:
        adopter = sweep.Adopter("app", "app", "deadbee")
        found = sweep.behind_starter([adopter], lambda commit, starter: None)
        assert [f.check for f in found] == ["behind-starter"]
        assert "app" in found[0].subject
        assert "cannot resolve" in found[0].detail

    def test_unresolved_is_reported_beside_counted_findings(self) -> None:
        adopters = [
            sweep.Adopter("lost", "app", "aaa"),
            sweep.Adopter("late", "app", "bbb"),
            sweep.Adopter("current", "app", "ccc"),
        ]
        counts = {"aaa": None, "bbb": 4, "ccc": 0}
        found = sweep.behind_starter(adopters, lambda commit, starter: counts[commit])
        by_subject = {f.subject: f.detail for f in found}
        assert set(by_subject) == {"lost", "late"}
        assert "cannot resolve" in by_subject["lost"]
        assert "4" in by_subject["late"]
        assert "cannot resolve" not in by_subject["late"]


class TestBehindStarterCap:
    CAP_DETAIL = "500+ commits behind, check by hand"

    @staticmethod
    def detail(count: int) -> str:
        adopter = sweep.Adopter("app", "app", "abc1234")
        (found,) = sweep.behind_starter([adopter], lambda commit, starter: count)
        assert found.check == "behind-starter"
        return found.detail

    def test_the_cap_is_500(self) -> None:
        assert sweep.COMPARE_CAP == 500

    @pytest.mark.parametrize("count", [501, 640, 5000])
    def test_count_above_the_cap_says_to_check_by_hand(self, count: int) -> None:
        assert self.detail(count) == self.CAP_DETAIL

    def test_count_at_the_cap_is_reported_as_a_count(self) -> None:
        detail = self.detail(500)
        assert detail != self.CAP_DETAIL
        assert "500" in detail


class TestSrcRe:
    @pytest.mark.parametrize(
        "src",
        [
            "git@github.com:tharpep/atlas",
            "git@github.com:tharpep/atlas.git",
            "git@github.com:Tharpep/Atlas.git",
        ],
    )
    def test_ssh_form_matches(self, src: str) -> None:
        assert sweep.SRC_RE.fullmatch(src)

    @pytest.mark.parametrize(
        "src",
        [
            "git@github.com:tharpep/atlas-x",
            "git@github.com:tharpep/atlas-x.git",
            "git@github.com:someone/atlas",
            "git@evil.example:tharpep/atlas",
        ],
    )
    def test_ssh_form_of_another_template_does_not_match(self, src: str) -> None:
        assert not sweep.SRC_RE.fullmatch(src)

    def test_find_adopters_accepts_an_ssh_source(self, net: Net) -> None:
        serve_answers(net, {"r": contents(answers(src="git@github.com:tharpep/atlas.git"))})
        assert [a.repo for a in sweep.find_adopters("tharpep", [repo_named("r")])] == ["r"]


class TestExempt:
    @staticmethod
    def write(repo: Repo, text: str) -> Path:
        return repo.write("exempt.yml", text)

    def test_missing_file_exempts_nothing(self, empty_repo: Repo) -> None:
        assert not _exempt(empty_repo.root)

    def test_row_without_repo_is_a_clear_error(self, empty_repo: Repo) -> None:
        self.write(empty_repo, "- reason: no repo here\n")
        with pytest.raises((ValueError, SystemExit)) as raised:
            _exempt(empty_repo.root)
        assert "repo" in str(raised.value)

    def test_valid_rows_exempt_their_repos(self, empty_repo: Repo) -> None:
        self.write(empty_repo, "- repo: widget\n  reason: scratch\n")
        found = sweep.missing_entries([repo_named("widget")], [], _exempt(empty_repo.root), TODAY)
        assert found == []

    @pytest.mark.parametrize(("listed", "actual"), [("WIDGET", "widget"), ("widget", "Widget")])
    def test_matching_ignores_case(self, empty_repo: Repo, listed: str, actual: str) -> None:
        self.write(empty_repo, f"- repo: {listed}\n")
        found = sweep.missing_entries([repo_named(actual)], [], _exempt(empty_repo.root), TODAY)
        assert found == []

    def test_other_repos_are_still_flagged(self, empty_repo: Repo) -> None:
        self.write(empty_repo, "- repo: widget\n")
        found = sweep.missing_entries([repo_named("gadget")], [], _exempt(empty_repo.root), TODAY)
        assert [f.check for f in found] == ["no-entry"]


class TestCliGithubFailure:
    @staticmethod
    def sweep_online(repo: Repo) -> tuple[int, str]:
        return repo.run("sweep", "--today", "2026-12-21")

    def test_failure_listing_repos_prints_earlier_findings_and_exits_2(
        self, net: Net, sleeps: list[float], empty_repo: Repo
    ) -> None:
        empty_repo.catalog("old-tool", repo="https://example.com/old-tool", checked="2026-01-01")
        empty_repo.index()

        def handler(request: urllib.request.Request) -> object:
            if request.full_url.startswith("https://api.github.com/"):
                return 403
            return 404

        net.handler = handler
        code, output = self.sweep_online(empty_repo)
        assert code == 2, output
        assert "old-tool" in output
        assert "https://example.com/old-tool" in output

    def test_failure_after_repo_checks_keeps_the_no_entry_finding(
        self, net: Net, sleeps: list[float], empty_repo: Repo
    ) -> None:
        empty_repo.catalog("kept", repo="https://example.com/kept", checked="2026-12-01")
        empty_repo.index()

        def handler(request: urllib.request.Request) -> object:
            parts = urlsplit(request.full_url)
            if parts.netloc != "api.github.com":
                return 200
            if parts.path.startswith("/users/"):
                return [pushed_row("unlisted", pushed_at="2026-12-15T00:00:00Z")]
            if parts.path.endswith("/contents/.copier-answers.yml"):
                return contents(answers())
            return 500

        net.handler = handler
        code, output = self.sweep_online(empty_repo)
        assert code == 2, output
        assert "unlisted" in output

    def test_clean_online_sweep_exits_0(
        self, net: Net, sleeps: list[float], empty_repo: Repo
    ) -> None:
        empty_repo.catalog("fine", repo="https://github.com/tharpep/fine", checked="2026-12-01")
        empty_repo.index()

        def handler(request: urllib.request.Request) -> object:
            parts = urlsplit(request.full_url)
            if parts.netloc == "api.github.com" and parts.path.startswith("/users/"):
                return [pushed_row("fine", pushed_at="2026-12-15T00:00:00Z")]
            return 200 if parts.netloc != "api.github.com" else 404

        net.handler = handler
        code, output = self.sweep_online(empty_repo)
        assert code == 0, output
        assert "No findings." in output


class TestCliBadExempt:
    @staticmethod
    def sweep_with(net: Net, repo: Repo, exempt_text: str) -> tuple[int, str]:
        repo.catalog("old-tool", repo="https://example.com/old-tool", checked="2026-01-01")
        repo.index()
        repo.write("exempt.yml", exempt_text)
        net.handler = lambda request: 404
        return repo.run("sweep", "--today", "2026-12-21")

    @pytest.mark.parametrize("text", ["- reason: no repo here\n", "repo: not-a-list\n"])
    def test_malformed_exempt_file_prints_the_stale_report_then_names_the_file_and_exits_2(
        self, net: Net, sleeps: list[float], empty_repo: Repo, text: str
    ) -> None:
        code, output = self.sweep_with(net, empty_repo, text)
        assert code == 2, output
        assert output.startswith("# Atlas sweep")
        assert "old-tool" in output
        assert "exempt.yml" in output
        assert output.index("old-tool") < output.index("exempt.yml")

    def test_unparseable_exempt_file_prints_the_stale_report_then_exits_2(
        self, net: Net, sleeps: list[float], empty_repo: Repo
    ) -> None:
        code, output = self.sweep_with(net, empty_repo, "- repo: [unclosed\n  - : :\n")
        assert code == 2, output
        assert output.startswith("# Atlas sweep")
        assert "old-tool" in output
