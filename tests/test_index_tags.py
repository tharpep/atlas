"""The tags field of index.json rows, which Atlas search reads; llms.txt stays as it was."""

import json
from pathlib import Path

import pytest

from atlas import core
from tests.conftest import Repo

REPO_ROOT = Path(__file__).resolve().parent.parent
UNIQUE_TAG = "zzqtag"


def load_clean(root: Path) -> list[core.Entry]:
    """Load entries and fail if any entry is invalid."""
    entries, problems = core.load_entries(root)
    assert not problems, problems
    return entries


def rows_by_key(root: Path) -> dict[tuple[str, str], dict]:
    """Return the rendered index rows keyed by (kind, id)."""
    rows = json.loads(core.render_index(load_clean(root)))["entries"]
    return {(row["kind"], row["id"]): row for row in rows}


@pytest.fixture
def tagged_repo(empty_repo: Repo) -> Repo:
    """One entry of each kind, with tags, topics and applies_to that all differ."""
    empty_repo.catalog("alpha", tags=["web", "ui"])
    empty_repo.catalog("bare", tags=[])
    empty_repo.reference("beta", topics=["agents", "tracing"], applies_to=["alpha"])
    empty_repo.learning("first-lesson")
    return empty_repo


class TestRowTags:
    def test_a_catalog_row_carries_the_catalog_tags(self, tagged_repo: Repo) -> None:
        assert rows_by_key(tagged_repo.root)[("catalog", "alpha")]["tags"] == ["web", "ui"]

    def test_a_catalog_entry_with_no_tags_gets_an_empty_list(self, tagged_repo: Repo) -> None:
        assert rows_by_key(tagged_repo.root)[("catalog", "bare")]["tags"] == []

    def test_a_reference_row_carries_its_topics_as_tags(self, tagged_repo: Repo) -> None:
        assert rows_by_key(tagged_repo.root)[("reference", "beta")]["tags"] == [
            "agents",
            "tracing",
        ]

    def test_a_reference_row_does_not_carry_applies_to(self, tagged_repo: Repo) -> None:
        tags = rows_by_key(tagged_repo.root)[("reference", "beta")]["tags"]
        assert "alpha" not in tags

    def test_a_learning_row_has_a_tags_key_holding_an_empty_list(self, tagged_repo: Repo) -> None:
        row = rows_by_key(tagged_repo.root)[("learning", "first-lesson")]
        assert "tags" in row
        assert row["tags"] == []

    def test_every_row_has_tags_as_a_list_of_strings(self, tagged_repo: Repo) -> None:
        tagged_repo.index()
        text = (tagged_repo.root / "index.json").read_text(encoding="utf-8")
        rows = json.loads(text)["entries"]
        assert len(rows) == 4
        for row in rows:
            assert isinstance(row["tags"], list)
            assert all(isinstance(tag, str) for tag in row["tags"])

    def test_each_row_stays_on_its_own_line_with_tags(self, tagged_repo: Repo) -> None:
        tagged_repo.index()
        lines = (tagged_repo.root / "index.json").read_text(encoding="utf-8").splitlines()
        body = lines[1:-1]
        assert len(body) == 4
        for line in body:
            assert "tags" in json.loads(line.removesuffix(","))

    def test_a_hidden_entrys_tags_are_not_listed(self, tagged_repo: Repo) -> None:
        tagged_repo.catalog("asleep", lifecycle="dormant", tags=[UNIQUE_TAG])
        assert UNIQUE_TAG not in core.render_index(load_clean(tagged_repo.root))


class TestRealIndex:
    def test_every_real_row_has_the_tags_of_its_entry(self) -> None:
        entries = load_clean(REPO_ROOT)
        rows = json.loads((REPO_ROOT / "index.json").read_text(encoding="utf-8"))["entries"]
        by_key = {(row["kind"], row["id"]): row for row in rows}
        assert by_key
        for entry in entries:
            if entry.lifecycle in core.HIDDEN_LIFECYCLES:
                continue
            want = {"catalog": entry.data.get("tags"), "reference": entry.data.get("topics")}
            assert by_key[(entry.kind, entry.id)]["tags"] == want.get(entry.kind, []), entry.path


class TestLlmsTxtIgnoresTags:
    def test_changing_catalog_tags_leaves_llms_txt_byte_identical(self, empty_repo: Repo) -> None:
        empty_repo.catalog("alpha", tags=["web"])
        before = core.render_llms(load_clean(empty_repo.root))
        empty_repo.catalog("alpha", tags=["web", UNIQUE_TAG, "extra"])
        after_entries = load_clean(empty_repo.root)
        assert core.render_llms(after_entries) == before
        assert UNIQUE_TAG in core.render_index(after_entries)

    def test_a_catalog_tag_never_appears_in_llms_txt(self, tagged_repo: Repo) -> None:
        tagged_repo.catalog("alpha", tags=[UNIQUE_TAG])
        tagged_repo.index()
        assert UNIQUE_TAG not in (tagged_repo.root / "llms.txt").read_text(encoding="utf-8")
        assert UNIQUE_TAG in (tagged_repo.root / "index.json").read_text(encoding="utf-8")

    def test_the_llms_lines_are_the_same_for_tagged_and_untagged_entries(
        self, empty_repo: Repo
    ) -> None:
        empty_repo.catalog("alpha", tags=[])
        empty_repo.catalog("beta", tags=["one", "two", "three"])
        lines = core.render_llms(load_clean(empty_repo.root)).splitlines()
        assert lines[2:] == [
            "## catalog",
            "alpha: A small widget that does one thing",
            "beta: A small widget that does one thing",
        ]


class TestTagsAreChecked:
    def test_editing_only_a_tag_makes_the_index_stale(self, tagged_repo: Repo) -> None:
        tagged_repo.index()
        code, output = tagged_repo.check()
        assert code == 0, output
        tagged_repo.catalog("alpha", tags=["web", "ui", UNIQUE_TAG])
        code, output = tagged_repo.check()
        assert code == 1
        assert "index.json" in output
        assert "llms.txt" not in output

    def test_reindexing_after_a_tag_edit_clears_staleness(self, tagged_repo: Repo) -> None:
        tagged_repo.index()
        tagged_repo.catalog("alpha", tags=["web", "ui", UNIQUE_TAG])
        tagged_repo.index()
        code, output = tagged_repo.check()
        assert code == 0, output
