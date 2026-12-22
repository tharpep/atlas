"""Behaviour of `atlas sweep`, per plan p33 slice 5a."""

from datetime import date, timedelta

import pytest

from atlas import core, sweep
from tests.conftest import Repo

TODAY = date(2026, 12, 21)
OWNER_URL = "https://github.com/tharpep/"


def days_ago(days: int) -> date:
    """Return the date this many days before TODAY."""
    return TODAY - timedelta(days=days)


def load(repo: Repo) -> list[core.Entry]:
    """Load the repo's entries, failing the test on any problem."""
    entries, problems = core.load_entries(repo.root)
    assert not problems, problems
    return entries


def finding(check: str, subject: str, detail: str = "detail") -> sweep.Finding:
    """Build a finding."""
    return sweep.Finding(check=check, subject=subject, detail=detail)


def mentions(found: list[sweep.Finding], text: str) -> bool:
    """Whether some finding names text in its subject or detail."""
    return any(text in f"{f.subject} {f.detail}" for f in found)


class TestStale:
    def test_exactly_max_age_is_not_stale(self, empty_repo: Repo) -> None:
        empty_repo.catalog("edge", checked=days_ago(180).isoformat())
        assert sweep.stale(load(empty_repo), TODAY) == []

    def test_one_day_past_max_age_is_stale(self, empty_repo: Repo) -> None:
        empty_repo.catalog("edge", checked=days_ago(181).isoformat())
        found = sweep.stale(load(empty_repo), TODAY)
        assert [f.check for f in found] == ["stale"]
        assert mentions(found, "edge")

    def test_max_age_days_is_a_parameter(self, empty_repo: Repo) -> None:
        empty_repo.catalog("edge", checked=days_ago(31).isoformat())
        entries = load(empty_repo)
        assert sweep.stale(entries, TODAY, max_age_days=30) != []
        assert sweep.stale(entries, TODAY, max_age_days=31) == []

    def test_fresh_entries_are_not_flagged(self, valid_repo: Repo) -> None:
        assert sweep.stale(load(valid_repo), TODAY) == []

    def test_each_kind_can_go_stale(self, empty_repo: Repo) -> None:
        old = days_ago(400).isoformat()
        empty_repo.catalog("old-tool", checked=old)
        empty_repo.reference("old-ref", checked=old)
        empty_repo.learning("old-lesson", checked=old)
        found = sweep.stale(load(empty_repo), TODAY)
        assert {f.check for f in found} == {"stale"}
        assert len(found) == 3
        for name in ("old-tool", "old-ref", "old-lesson"):
            assert mentions(found, name)

    def test_entry_without_checked_is_skipped(self, empty_repo: Repo) -> None:
        empty_repo.learning("undated", checked=None)
        assert sweep.stale(load(empty_repo), TODAY) == []

    def test_retired_entry_is_skipped(self, empty_repo: Repo) -> None:
        empty_repo.catalog("gone", lifecycle="retired", checked=days_ago(400).isoformat())
        assert sweep.stale(load(empty_repo), TODAY) == []

    def test_dormant_entry_is_still_swept(self, empty_repo: Repo) -> None:
        empty_repo.catalog("asleep", lifecycle="dormant", checked=days_ago(400).isoformat())
        assert mentions(sweep.stale(load(empty_repo), TODAY), "asleep")

    def test_only_the_stale_entry_is_named(self, empty_repo: Repo) -> None:
        empty_repo.catalog("fresh-one", checked=days_ago(5).isoformat())
        empty_repo.catalog("stale-one", checked=days_ago(300).isoformat())
        found = sweep.stale(load(empty_repo), TODAY)
        assert len(found) == 1
        assert mentions(found, "stale-one")
        assert not mentions(found, "fresh-one")


class TestDeadLinks:
    @staticmethod
    def sweep_status(repo: Repo, status: int | None) -> list[sweep.Finding]:
        repo.catalog("tool", repo="https://example.com/tool")
        return sweep.dead_links(load(repo), lambda url: status)

    @pytest.mark.parametrize("status", [None, 404, 410, 500, 502, 503, 599])
    def test_dead_statuses_are_flagged(self, empty_repo: Repo, status: int | None) -> None:
        found = self.sweep_status(empty_repo, status)
        assert [f.check for f in found] == ["dead-link"]
        assert mentions(found, "https://example.com/tool")

    @pytest.mark.parametrize("status", [200, 204, 301, 302, 400, 401, 403, 429, 499])
    def test_live_statuses_are_not_flagged(self, empty_repo: Repo, status: int) -> None:
        assert self.sweep_status(empty_repo, status) == []

    def test_reference_url_is_checked(self, empty_repo: Repo) -> None:
        empty_repo.reference("gone", url="https://example.com/gone")
        found = sweep.dead_links(load(empty_repo), lambda url: 404)
        assert [f.check for f in found] == ["dead-link"]
        assert mentions(found, "https://example.com/gone")

    def test_catalog_repo_url_is_checked(self, empty_repo: Repo) -> None:
        empty_repo.catalog("moved", repo="https://github.com/tharpep/moved")
        seen: list[str] = []

        def status_of(url: str) -> int:
            seen.append(url)
            return 404

        found = sweep.dead_links(load(empty_repo), status_of)
        assert seen == ["https://github.com/tharpep/moved"]
        assert [f.check for f in found] == ["dead-link"]

    def test_only_dead_urls_are_named(self, empty_repo: Repo) -> None:
        empty_repo.catalog("alive", repo="https://example.com/alive")
        empty_repo.reference("dead", url="https://example.com/dead")
        found = sweep.dead_links(
            load(empty_repo), lambda url: 404 if url.endswith("/dead") else 200
        )
        assert len(found) == 1
        assert mentions(found, "https://example.com/dead")
        assert not mentions(found, "https://example.com/alive")

    def test_shared_url_is_checked_once(self, empty_repo: Repo) -> None:
        shared = "https://example.com/shared"
        empty_repo.catalog("mine", repo=shared)
        empty_repo.reference("theirs", url=shared)
        empty_repo.reference("also-theirs", url=shared, topics=["agents"])
        calls: list[str] = []

        def status_of(url: str) -> int:
            calls.append(url)
            return 200

        sweep.dead_links(load(empty_repo), status_of)
        assert calls == [shared]

    def test_shared_dead_url_is_reported_once(self, empty_repo: Repo) -> None:
        shared = "https://example.com/shared"
        empty_repo.catalog("mine", repo=shared)
        empty_repo.reference("theirs", url=shared)
        found = sweep.dead_links(load(empty_repo), lambda url: 404)
        assert len(found) == 1

    def test_learnings_have_no_links_to_check(self, empty_repo: Repo) -> None:
        empty_repo.learning("lesson")

        def status_of(url: str) -> int:
            raise AssertionError(f"unexpected check of {url}")

        assert sweep.dead_links(load(empty_repo), status_of) == []


class TestMissingEntries:
    @staticmethod
    def repo(
        name: str = "widget",
        pushed_days_ago: int = 1,
        public: bool = True,
        archived: bool = False,
    ) -> sweep.Repo:
        return sweep.Repo(
            name=name, pushed=days_ago(pushed_days_ago), public=public, archived=archived
        )

    @staticmethod
    def run(
        repos: list[sweep.Repo], entries: list[core.Entry], **kwargs: object
    ) -> list[sweep.Finding]:
        kwargs.setdefault("exempt", set())
        return sweep.missing_entries(repos, entries, today=TODAY, **kwargs)

    def test_public_active_repo_without_entry_is_flagged(self, empty_repo: Repo) -> None:
        found = self.run([self.repo("widget")], load(empty_repo))
        assert [f.check for f in found] == ["no-entry"]
        assert mentions(found, "widget")

    def test_repo_with_matching_entry_is_not_flagged(self, empty_repo: Repo) -> None:
        empty_repo.catalog("widget", repo=f"{OWNER_URL}widget")
        assert self.run([self.repo("widget")], load(empty_repo)) == []

    @pytest.mark.parametrize(
        "entry_url",
        [
            f"{OWNER_URL}widget/",
            f"{OWNER_URL}widget.git",
            "https://github.com/TharpEP/Widget",
            "https://GitHub.com/tharpep/WIDGET.git",
        ],
    )
    def test_entry_url_matches_despite_case_git_or_slash(
        self, empty_repo: Repo, entry_url: str
    ) -> None:
        empty_repo.catalog("widget", repo=entry_url)
        assert self.run([self.repo("widget")], load(empty_repo)) == []

    def test_repo_name_case_does_not_matter(self, empty_repo: Repo) -> None:
        empty_repo.catalog("widget", repo=f"{OWNER_URL}widget")
        assert self.run([self.repo("Widget")], load(empty_repo)) == []

    def test_entry_for_a_longer_name_does_not_match(self, empty_repo: Repo) -> None:
        empty_repo.catalog("widget-extra", repo=f"{OWNER_URL}widget-extra")
        found = self.run([self.repo("widget")], load(empty_repo))
        assert mentions(found, "widget")

    def test_entry_under_another_owner_does_not_match(self, empty_repo: Repo) -> None:
        empty_repo.catalog("widget", repo="https://github.com/someone-else/widget")
        found = self.run([self.repo("widget")], load(empty_repo))
        assert [f.check for f in found] == ["no-entry"]

    def test_reference_entry_does_not_count_as_a_catalog_entry(self, empty_repo: Repo) -> None:
        empty_repo.reference("widget", url=f"{OWNER_URL}widget")
        found = self.run([self.repo("widget")], load(empty_repo))
        assert [f.check for f in found] == ["no-entry"]

    def test_exempt_repo_is_not_flagged(self, empty_repo: Repo) -> None:
        assert self.run([self.repo("widget")], load(empty_repo), exempt={"widget"}) == []

    def test_exemption_covers_only_the_named_repo(self, empty_repo: Repo) -> None:
        found = self.run(
            [self.repo("widget"), self.repo("gadget")], load(empty_repo), exempt={"widget"}
        )
        assert len(found) == 1
        assert mentions(found, "gadget")

    def test_private_repo_is_not_flagged(self, empty_repo: Repo) -> None:
        assert self.run([self.repo(public=False)], load(empty_repo)) == []

    def test_archived_repo_is_not_flagged(self, empty_repo: Repo) -> None:
        assert self.run([self.repo(archived=True)], load(empty_repo)) == []

    def test_repo_pushed_inside_the_window_is_flagged(self, empty_repo: Repo) -> None:
        found = self.run([self.repo(pushed_days_ago=59)], load(empty_repo))
        assert [f.check for f in found] == ["no-entry"]

    def test_repo_pushed_exactly_window_days_ago_is_inside(self, empty_repo: Repo) -> None:
        found = self.run([self.repo(pushed_days_ago=60)], load(empty_repo))
        assert [f.check for f in found] == ["no-entry"]

    def test_repo_pushed_a_day_past_the_window_is_not_flagged(self, empty_repo: Repo) -> None:
        assert self.run([self.repo(pushed_days_ago=61)], load(empty_repo)) == []

    def test_window_days_is_a_parameter(self, empty_repo: Repo) -> None:
        repos = [self.repo(pushed_days_ago=20)]
        assert self.run(repos, load(empty_repo), window_days=10) == []
        assert self.run(repos, load(empty_repo), window_days=20) != []

    def test_each_unlisted_repo_gets_its_own_finding(self, empty_repo: Repo) -> None:
        repos = [self.repo("one"), self.repo("two"), self.repo("three", public=False)]
        found = self.run(repos, load(empty_repo))
        assert len(found) == 2
        assert mentions(found, "one")
        assert mentions(found, "two")
        assert not mentions(found, "three")


class TestBehindStarter:
    @staticmethod
    def adopter(
        repo: str = "app", starter: str = "starter", commit: str = "abc123"
    ) -> sweep.Adopter:
        return sweep.Adopter(repo=repo, starter=starter, commit=commit)

    def test_zero_commits_behind_is_not_flagged(self) -> None:
        assert sweep.behind_starter([self.adopter()], lambda commit, starter: 0) == []

    def test_commits_behind_is_flagged_with_the_count(self) -> None:
        found = sweep.behind_starter([self.adopter("app")], lambda commit, starter: 3)
        assert [f.check for f in found] == ["behind-starter"]
        assert mentions(found, "app")
        assert "3" in found[0].detail

    def test_one_commit_behind_is_flagged(self) -> None:
        found = sweep.behind_starter([self.adopter()], lambda commit, starter: 1)
        assert len(found) == 1

    def test_counter_is_asked_with_commit_then_starter(self) -> None:
        asked: list[tuple[str, str]] = []

        def commits_since(commit: str, starter: str) -> int:
            asked.append((commit, starter))
            return 0

        sweep.behind_starter([self.adopter(starter="kit", commit="deadbee")], commits_since)
        assert asked == [("deadbee", "kit")]

    def test_only_the_adopter_that_is_behind_is_named(self) -> None:
        adopters = [
            self.adopter("current", commit="aaa"),
            self.adopter("lagging", commit="bbb"),
        ]
        found = sweep.behind_starter(adopters, lambda commit, starter: 5 if commit == "bbb" else 0)
        assert len(found) == 1
        assert mentions(found, "lagging")
        assert not mentions(found, "current")

    def test_no_adopters_gives_no_findings(self) -> None:
        assert sweep.behind_starter([], lambda commit, starter: 9) == []


class TestRenderReport:
    def test_empty_report_is_exactly_no_findings(self) -> None:
        assert sweep.render_report([]) == "No findings.\n"

    def test_findings_are_not_reported_as_empty(self) -> None:
        report = sweep.render_report([finding("stale", "old-entry", "checked long ago")])
        assert "No findings." not in report
        assert "old-entry" in report
        assert "checked long ago" in report
        assert report.endswith("\n")

    def test_sections_run_stale_dead_link_no_entry_behind_starter(self) -> None:
        shuffled = [
            finding("behind-starter", "subject-behind"),
            finding("no-entry", "subject-noentry"),
            finding("stale", "subject-stale"),
            finding("dead-link", "subject-dead"),
        ]
        report = sweep.render_report(shuffled)
        order = [
            report.index(name)
            for name in ("subject-stale", "subject-dead", "subject-noentry", "subject-behind")
        ]
        assert order == sorted(order)

    def test_report_is_markdown_with_headings(self) -> None:
        report = sweep.render_report([finding("stale", "old-entry")])
        assert any(line.startswith("#") for line in report.splitlines())

    def test_every_finding_appears(self) -> None:
        report = sweep.render_report(
            [finding("stale", "first"), finding("stale", "second"), finding("dead-link", "third")]
        )
        for subject in ("first", "second", "third"):
            assert subject in report


class TestPlanFixture:
    """Plan p33's done-when: one stale entry and one dead link give exactly two findings."""

    def test_one_stale_entry_and_one_dead_link(self, empty_repo: Repo) -> None:
        empty_repo.catalog(
            "old-tool", repo="https://example.com/old-tool", checked=days_ago(300).isoformat()
        )
        empty_repo.reference(
            "broken-ref", url="https://example.com/broken", checked=days_ago(10).isoformat()
        )
        entries = load(empty_repo)

        found = sweep.stale(entries, TODAY) + sweep.dead_links(
            entries, lambda url: 404 if url == "https://example.com/broken" else 200
        )

        assert sorted(f.check for f in found) == ["dead-link", "stale"]
        stale_finding = next(f for f in found if f.check == "stale")
        dead_finding = next(f for f in found if f.check == "dead-link")
        assert mentions([stale_finding], "old-tool")
        assert mentions([dead_finding], "https://example.com/broken")

    def test_the_report_carries_both_findings(self, empty_repo: Repo) -> None:
        empty_repo.catalog("old-tool", checked=days_ago(300).isoformat())
        empty_repo.reference("broken-ref", url="https://example.com/broken")
        entries = load(empty_repo)
        found = sweep.stale(entries, TODAY) + sweep.dead_links(entries, lambda url: 404)
        report = sweep.render_report(found)
        assert "old-tool" in report
        assert "https://example.com/broken" in report


class TestCli:
    def test_offline_sweep_with_a_stale_entry_exits_1(self, empty_repo: Repo) -> None:
        empty_repo.catalog("old-tool", checked="2026-01-01")
        empty_repo.index()
        code, output = empty_repo.run("sweep", "--offline", "--today", "2026-12-21")
        assert code == 1, output
        assert "old-tool" in output
        assert "No findings." not in output

    def test_offline_sweep_with_fresh_entries_exits_0(self, valid_repo: Repo) -> None:
        code, output = valid_repo.run("sweep", "--offline", "--today", "2026-12-21")
        assert code == 0, output
        assert "No findings." in output

    def test_today_decides_staleness(self, valid_repo: Repo) -> None:
        code, output = valid_repo.run("sweep", "--offline", "--today", "2027-12-21")
        assert code == 1, output
        assert "widget" in output

    def test_offline_sweep_on_an_empty_repo_exits_0(self, empty_repo: Repo) -> None:
        code, output = empty_repo.run("sweep", "--offline", "--today", "2026-12-21")
        assert code == 0, output
        assert "No findings." in output
