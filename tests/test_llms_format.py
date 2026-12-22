"""The format of llms.txt and index.json that agents read, per plan p33 slice 1a."""

import json
import re
from pathlib import Path

import pytest

from atlas import core
from tests.conftest import Repo

REPO_ROOT = Path(__file__).resolve().parent.parent
LIMIT = 8192
ENTRY_LINE = re.compile(r"^[a-z0-9][a-z0-9-]*(: .+)?$")
FIVE_FIELDS = {"kind", "id", "title", "summary", "path"}
INDEX_FIELDS = FIVE_FIELDS | {"tags"}
ELLIPSIS = "..."
CAP_STEPS = (200, 120, 80, 40)
RESERVED_TOPICS = ["catalog", "learnings", "learning"]


def parse_llms(text: str) -> tuple[list[str], list[tuple[str, str, str | None]]]:
    """Return the preamble lines and one (heading, id, summary) row per entry line."""
    preamble: list[str] = []
    rows: list[tuple[str, str, str | None]] = []
    heading = ""
    for line in text.splitlines():
        if line.startswith("## "):
            heading = line[3:]
        elif heading:
            ident, sep, summary = line.partition(": ")
            rows.append((heading, ident, summary if sep else None))
        else:
            preamble.append(line)
    return preamble, rows


def headings(text: str) -> list[str]:
    """Return the `## ` headings of an llms.txt in order."""
    return [line[3:] for line in text.splitlines() if line.startswith("## ")]


def path_by_legend(heading: str, ident: str) -> str:
    """Rebuild an entry path the way the llms.txt legend tells an agent to."""
    if heading == "catalog":
        return f"catalog/{ident}.yml"
    if heading == "learnings":
        return f"learnings/{ident}.md"
    return f"references/{heading}/{ident}.yml"


def strip_final_dot(summary: str) -> str:
    """Drop one final period, as llms.txt does, but not the end of an ellipsis."""
    return summary[:-1] if summary.endswith(".") and not summary.endswith(ELLIPSIS) else summary


def load_clean(root: Path) -> list[core.Entry]:
    """Load entries and fail if any entry is invalid."""
    entries, problems = core.load_entries(root)
    assert not problems, problems
    return entries


def index_rows(text: str) -> list[dict]:
    """Return the entries of an index.json."""
    return json.loads(text)["entries"]


@pytest.fixture
def mixed_repo(empty_repo: Repo) -> Repo:
    """Two catalog entries, two learnings, and references that share and split topics."""
    empty_repo.catalog("zeta-tool", title="Zeta Quartz Tool", summary="Zeta does one thing.")
    empty_repo.catalog("alpha-tool", title="Alpha Quartz Tool", summary="Alpha does another.")
    empty_repo.learning("second-lesson", title="Second Quartz Lesson")
    empty_repo.learning("first-lesson", title="First Quartz Lesson")
    empty_repo.reference("zed", topics=["zebra", "apple"], take="Zed is striped.")
    empty_repo.reference("bee", topics=["apple", "zebra"], take="Bee is first. Bee is more.")
    empty_repo.reference("ant", topics=["apple"], take="Ant is small.")
    empty_repo.reference("moth", topics=["mango", "apple"], take="Moth flies at night.")
    return empty_repo


def in_llms(entry: core.Entry) -> bool:
    """Whether llms.txt should list an entry: active, and not a bookmark or skip reference."""
    if entry.lifecycle in core.HIDDEN_LIFECYCLES:
        return False
    return entry.kind != "reference" or entry.data["status"] not in ("bookmark", "skip")


def llms_index_rows() -> list[dict]:
    """Return the real index.json rows that llms.txt should also list."""
    listed = {(e.kind, e.id) for e in load_clean(REPO_ROOT) if in_llms(e)}
    rows = index_rows((REPO_ROOT / "index.json").read_text(encoding="utf-8"))
    return [row for row in rows if (row["kind"], row["id"]) in listed]


class TestRepoItself:
    """The property agents rely on, checked against the real entries."""

    def test_every_listed_entry_path_rebuilds_from_its_heading_and_id(self) -> None:
        _, rows = parse_llms((REPO_ROOT / "llms.txt").read_text(encoding="utf-8"))
        index = llms_index_rows()
        assert rows
        assert len(rows) == len(index)
        rebuilt = sorted(path_by_legend(heading, ident) for heading, ident, _ in rows)
        assert rebuilt == sorted(row["path"] for row in index)

    def test_every_rebuilt_path_exists(self) -> None:
        _, rows = parse_llms((REPO_ROOT / "llms.txt").read_text(encoding="utf-8"))
        for heading, ident, _ in rows:
            rel = path_by_legend(heading, ident)
            assert (REPO_ROOT / rel).is_file(), rel

    def test_each_reference_sits_under_the_heading_of_its_first_topic(self) -> None:
        entries = load_clean(REPO_ROOT)
        _, rows = parse_llms(core.render_llms(entries))
        under = {ident: heading for heading, ident, _ in rows}
        for entry in entries:
            if entry.kind == "reference" and in_llms(entry):
                assert under[entry.id] == entry.data["topics"][0], entry.path
                assert entry.path == f"references/{entry.data['topics'][0]}/{entry.id}.yml"

    def test_no_summary_is_shortened(self) -> None:
        text = (REPO_ROOT / "llms.txt").read_text(encoding="utf-8")
        assert ELLIPSIS not in text
        want = [r["summary"] for r in llms_index_rows() if r["kind"] != "learning"]
        found = [s for heading, _, s in parse_llms(text)[1] if heading != "learnings"]
        assert None not in found
        assert sorted(strip_final_dot(s) for s in want) == sorted(s for s in found if s)

    def test_headings_are_catalog_then_learnings_then_each_topic_once_in_order(self) -> None:
        found = headings((REPO_ROOT / "llms.txt").read_text(encoding="utf-8"))
        fixed = [h for h in ("catalog", "learnings") if h in found]
        assert found[: len(fixed)] == fixed
        topics = found[len(fixed) :]
        assert "catalog" not in topics
        assert "learnings" not in topics
        assert topics == sorted(set(topics))

    def test_ids_within_a_heading_are_sorted(self) -> None:
        _, rows = parse_llms((REPO_ROOT / "llms.txt").read_text(encoding="utf-8"))
        for heading in {h for h, _, _ in rows}:
            ids = [i for h, i, _ in rows if h == heading]
            assert ids == sorted(ids), heading

    def test_files_on_disk_are_what_the_code_renders(self) -> None:
        entries = load_clean(REPO_ROOT)
        assert (REPO_ROOT / "llms.txt").read_bytes() == core.render_llms(entries).encode("utf-8")
        assert (REPO_ROOT / "index.json").read_bytes() == core.render_index(entries).encode("utf-8")


class TestEntryLines:
    def test_a_line_is_id_colon_summary_without_final_period(self, mixed_repo: Repo) -> None:
        text = core.render_llms(load_clean(mixed_repo.root))
        _, rows = parse_llms(text)
        found = {ident: summary for _, ident, summary in rows}
        assert found["zeta-tool"] == "Zeta does one thing"
        assert found["bee"] == "Bee is first"
        assert "zeta-tool: Zeta does one thing\n" in text

    def test_a_learning_line_is_its_id_and_the_index_keeps_its_summary(
        self, mixed_repo: Repo
    ) -> None:
        entries = load_clean(mixed_repo.root)
        text = core.render_llms(entries)
        assert "## learnings\nfirst-lesson\nsecond-lesson\n## apple\n" in text
        summaries = {r["id"]: r["summary"] for r in index_rows(core.render_index(entries))}
        assert summaries["first-lesson"] == "Measure before you tune."

    def test_only_the_final_period_is_stripped(self, empty_repo: Repo) -> None:
        empty_repo.catalog("versions", summary="Pins v1.2.3 of the tool.")
        text = core.render_llms(load_clean(empty_repo.root))
        assert "versions: Pins v1.2.3 of the tool\n" in text

    def test_a_line_has_no_bullet_link_or_title(self, mixed_repo: Repo) -> None:
        text = core.render_llms(load_clean(mixed_repo.root))
        _, rows = parse_llms(text)
        assert len(rows) == 8
        for line in text.splitlines()[2:]:
            if line.startswith("## "):
                continue
            assert ENTRY_LINE.match(line), line
            assert "](" not in line
        assert "Quartz" not in text

    def test_the_legend_states_the_three_path_rules(self, mixed_repo: Repo) -> None:
        text = core.render_llms(load_clean(mixed_repo.root))
        lines = text.splitlines()
        assert lines[0] == "# Atlas"
        assert lines[1].startswith("> ")
        for rule in ("catalog/<id>.yml", "learnings/<id>.md", "references/<heading>/<id>.yml"):
            assert rule in lines[1]

    def test_the_real_legend_states_the_three_path_rules(self) -> None:
        legend = (REPO_ROOT / "llms.txt").read_text(encoding="utf-8").splitlines()[1]
        for rule in ("catalog/<id>.yml", "learnings/<id>.md", "references/<heading>/<id>.yml"):
            assert rule in legend


class TestHeadings:
    def test_catalog_then_learnings_then_topics_alphabetically(self, mixed_repo: Repo) -> None:
        text = core.render_llms(load_clean(mixed_repo.root))
        assert headings(text) == ["catalog", "learnings", "apple", "mango", "zebra"]

    def test_references_group_by_first_topic_and_sort_by_id(self, mixed_repo: Repo) -> None:
        _, rows = parse_llms(core.render_llms(load_clean(mixed_repo.root)))
        assert [(h, i) for h, i, _ in rows] == [
            ("catalog", "alpha-tool"),
            ("catalog", "zeta-tool"),
            ("learnings", "first-lesson"),
            ("learnings", "second-lesson"),
            ("apple", "ant"),
            ("apple", "bee"),
            ("mango", "moth"),
            ("zebra", "zed"),
        ]

    def test_a_multi_topic_reference_is_listed_once(self, mixed_repo: Repo) -> None:
        _, rows = parse_llms(core.render_llms(load_clean(mixed_repo.root)))
        ids = [i for _, i, _ in rows]
        assert len(ids) == len(set(ids))

    def test_no_learnings_heading_without_learnings(self, empty_repo: Repo) -> None:
        empty_repo.catalog()
        empty_repo.reference()
        assert headings(core.render_llms(load_clean(empty_repo.root))) == [
            "catalog",
            "agents",
        ]

    def test_no_catalog_heading_without_catalog_entries(self, empty_repo: Repo) -> None:
        empty_repo.reference()
        empty_repo.learning()
        assert headings(core.render_llms(load_clean(empty_repo.root))) == ["learnings", "agents"]

    def test_rebuilt_paths_equal_index_paths_for_a_fixture(self, mixed_repo: Repo) -> None:
        entries = load_clean(mixed_repo.root)
        _, rows = parse_llms(core.render_llms(entries))
        index = index_rows(core.render_index(entries))
        assert sorted(path_by_legend(h, i) for h, i, _ in rows) == sorted(r["path"] for r in index)
        for heading, ident, _ in rows:
            assert (mixed_repo.root / path_by_legend(heading, ident)).is_file()

    def test_a_reference_in_the_wrong_folder_is_rejected_not_listed(self, empty_repo: Repo) -> None:
        empty_repo.reference("stray", topics=["agents", "evals"], folder="evals")
        entries, problems = core.load_entries(empty_repo.root)
        assert any("first topic" in p for p in problems)
        assert "stray" not in core.render_llms(entries)
        code, _ = empty_repo.check()
        assert code == 1


class TestLifecycle:
    @pytest.mark.parametrize("lifecycle", ["dormant", "retired"])
    def test_hidden_entries_are_absent_from_both_files(
        self, mixed_repo: Repo, lifecycle: str
    ) -> None:
        mixed_repo.catalog("hidden-tool", title="Hidden Tool", lifecycle=lifecycle)
        mixed_repo.reference("hidden-ref", topics=["ghost"], lifecycle=lifecycle)
        entries = load_clean(mixed_repo.root)
        llms = core.render_llms(entries)
        index = core.render_index(entries)
        for text in (llms, index):
            assert "hidden-tool" not in text
            assert "hidden-ref" not in text
        assert "ghost" not in headings(llms)

    @pytest.mark.parametrize("status", ["bookmark", "skip"])
    def test_bookmark_and_skip_references_are_in_index_json_only(
        self, mixed_repo: Repo, status: str
    ) -> None:
        mixed_repo.reference("parked-ref", topics=["ghost"], status=status)
        entries = load_clean(mixed_repo.root)
        llms = core.render_llms(entries)
        assert "parked-ref" not in llms
        assert "ghost" not in headings(llms)
        assert "parked-ref" in [r["id"] for r in index_rows(core.render_index(entries))]

    @pytest.mark.parametrize("status", ["borrowing", "reference"])
    def test_borrowing_and_reference_references_stay_in_llms(
        self, mixed_repo: Repo, status: str
    ) -> None:
        mixed_repo.reference("kept-ref", topics=["ghost"], status=status)
        llms = core.render_llms(load_clean(mixed_repo.root))
        assert "kept-ref" in llms
        assert "ghost" in headings(llms)

    def test_a_topic_with_only_dormant_entries_has_no_heading(self, empty_repo: Repo) -> None:
        empty_repo.reference("asleep", topics=["sleepy"], lifecycle="dormant")
        empty_repo.reference("awake", topics=["busy"])
        assert headings(core.render_llms(load_clean(empty_repo.root))) == ["busy"]


class TestDeterminism:
    def test_the_same_entries_render_the_same_bytes(self, mixed_repo: Repo) -> None:
        entries = load_clean(mixed_repo.root)
        assert core.render_llms(entries) == core.render_llms(entries)
        assert core.render_index(entries) == core.render_index(entries)

    def test_the_order_entries_are_loaded_in_does_not_matter(self, mixed_repo: Repo) -> None:
        entries = load_clean(mixed_repo.root)
        shuffled = entries[3:] + entries[:3][::-1]
        assert shuffled != entries
        assert core.render_llms(shuffled) == core.render_llms(entries)
        assert core.render_index(shuffled) == core.render_index(entries)

    def test_writing_twice_leaves_identical_files(self, mixed_repo: Repo) -> None:
        mixed_repo.index()
        first = {n: (mixed_repo.root / n).read_bytes() for n in ("index.json", "llms.txt")}
        mixed_repo.index()
        second = {n: (mixed_repo.root / n).read_bytes() for n in ("index.json", "llms.txt")}
        assert first == second


def big_entries(count: int) -> list[core.Entry]:
    """Build count entries, spread over the three kinds, each with a 300-character summary."""
    words = " ".join(f"w{i:03d}" for i in range(60))
    entries: list[core.Entry] = []
    for i in range(count):
        ident = f"e{i:04d}"
        kind = ("catalog", "reference", "learning")[i % 3]
        if kind == "catalog":
            data = {"title": f"Title {i}", "summary": f"{words}.", "tags": []}
            path = f"catalog/{ident}.yml"
        elif kind == "reference":
            data = {"title": f"Title {i}", "topics": [f"t{i % 4}"], "take": f"{words}."}
            path = f"references/t{i % 4}/{ident}.yml"
        else:
            data = {"title": f"Title {i}", "tags": []}
            path = f"learnings/{ident}.md"
        entries.append(core.Entry(kind, ident, path, data, f"{words}.\n"))
    return entries


def level_of(length: int) -> int:
    """Return the cap step a longest summary of this length belongs to."""
    if length == 0:
        return 0
    return next(step for step in reversed(CAP_STEPS) if length <= step)


def longest_by_kind(text: str, entries: list[core.Entry]) -> dict[str, int]:
    """Return the longest summary in text per entry kind, 0 for an id-only line."""
    kinds = {e.id: e.kind for e in entries}
    longest: dict[str, int] = {}
    for _, ident, summary in parse_llms(text)[1]:
        kind = kinds[ident]
        longest[kind] = max(longest.get(kind, 0), len(summary or ""))
    return longest


class TestShorteningLadder:
    def test_the_caps_step_down_across_summarised_kinds_at_once(self) -> None:
        seen: list[int] = []
        for count in range(3, 600, 3):
            entries = big_entries(count)
            text = core.render_llms(entries)
            assert len(text.encode("utf-8")) < LIMIT, count
            longest = longest_by_kind(text, entries)
            assert longest.pop("learning") == 0
            levels = {kind: level_of(n) for kind, n in longest.items()}
            assert len(set(levels.values())) == 1, (count, levels)
            seen.append(levels["catalog"])
        assert seen == sorted(seen, reverse=True)
        assert sorted(set(seen), reverse=True) == [200, 120, 80, 40, 0]

    def test_a_step_is_only_taken_when_the_one_above_does_not_fit(self) -> None:
        for count in range(3, 600, 3):
            entries = big_entries(count)
            level = level_of(max(longest_by_kind(core.render_llms(entries), entries).values()))
            if level == 200:
                continue
            above = CAP_STEPS[CAP_STEPS.index(level) - 1] if level else 40
            assert len(core._llms(entries, above).encode("utf-8")) >= LIMIT, (count, level)

    def test_id_only_lines_have_no_summary_and_no_separator(self) -> None:
        entries = big_entries(450)
        text = core.render_llms(entries)
        _, rows = parse_llms(text)
        assert len(rows) == 450
        assert all(summary is None for _, _, summary in rows)
        assert ": " not in text.split("\n", 2)[2]

    def test_a_shortened_summary_ends_at_a_word_and_an_ellipsis(self) -> None:
        text = core.render_llms(big_entries(60))
        summaries = [s for _, _, s in parse_llms(text)[1] if s]
        assert summaries
        for summary in summaries:
            assert summary.endswith(ELLIPSIS)
            assert not summary.removesuffix(ELLIPSIS).endswith((" ", ","))

    def test_a_small_repo_is_not_shortened(self, mixed_repo: Repo) -> None:
        text = core.render_llms(load_clean(mixed_repo.root))
        assert ELLIPSIS not in text

    def test_the_index_keeps_full_summaries_when_llms_is_shortened(self) -> None:
        entries = big_entries(450)
        full = {e.id: e.summary for e in entries if e.kind == "catalog"}
        rows = index_rows(core.render_index(entries))
        got = {r["id"]: r["summary"] for r in rows if r["kind"] == "catalog"}
        assert got == full
        assert all(len(s) > 200 for s in got.values())


class TestIndexJson:
    def test_it_is_valid_json_with_five_text_fields_and_tags_per_entry(
        self, mixed_repo: Repo
    ) -> None:
        mixed_repo.index()
        rows = index_rows((mixed_repo.root / "index.json").read_text(encoding="utf-8"))
        assert len(rows) == 8
        for row in rows:
            assert set(row) == INDEX_FIELDS
            assert all(isinstance(row[name], str) and row[name] for name in FIVE_FIELDS)
            assert isinstance(row["tags"], list)

    def test_each_entry_is_on_its_own_line(self, mixed_repo: Repo) -> None:
        mixed_repo.index()
        lines = (mixed_repo.root / "index.json").read_text(encoding="utf-8").splitlines()
        assert lines[0] == '{"entries":['
        assert lines[-1] == "]}"
        body = lines[1:-1]
        assert len(body) == 8
        for line in body:
            assert set(json.loads(line.removesuffix(","))) == INDEX_FIELDS
        assert all(line.endswith(",") for line in body[:-1])
        assert not body[-1].endswith(",")

    def test_titles_are_kept(self, mixed_repo: Repo) -> None:
        mixed_repo.index()
        rows = index_rows((mixed_repo.root / "index.json").read_text(encoding="utf-8"))
        titles = {(r["kind"], r["id"]): r["title"] for r in rows}
        assert titles[("catalog", "zeta-tool")] == "Zeta Quartz Tool"
        assert titles[("learning", "first-lesson")] == "First Quartz Lesson"
        assert titles[("reference", "bee")] == "Bee"

    def test_the_real_index_keeps_every_title(self) -> None:
        entries = load_clean(REPO_ROOT)
        rows = index_rows((REPO_ROOT / "index.json").read_text(encoding="utf-8"))
        titles = {(r["kind"], r["id"]): r["title"] for r in rows}
        for entry in entries:
            if entry.lifecycle not in core.HIDDEN_LIFECYCLES:
                assert titles[(entry.kind, entry.id)] == entry.title

    def test_the_real_index_has_one_entry_per_line(self) -> None:
        lines = (REPO_ROOT / "index.json").read_text(encoding="utf-8").splitlines()
        rows = index_rows("\n".join(lines))
        assert len(lines) == len(rows) + 2
        for line in lines[1:-1]:
            assert set(json.loads(line.removesuffix(","))) == INDEX_FIELDS

    def test_with_no_entries_it_is_an_empty_list(self, empty_repo: Repo) -> None:
        empty_repo.index()
        text = (empty_repo.root / "index.json").read_text(encoding="utf-8")
        assert json.loads(text) == {"entries": []}


class TestReservedTopicNames:
    @pytest.mark.parametrize("name", RESERVED_TOPICS)
    def test_a_first_topic_that_is_a_heading_name_is_rejected(
        self, valid_repo: Repo, name: str
    ) -> None:
        bad = valid_repo.reference("clash", topics=[name, "agents"])
        code, output = valid_repo.check()
        assert code == 1
        assert f"references/{name}/{bad.name}: topics.0: " in output.replace("\\", "/")

    @pytest.mark.parametrize("name", RESERVED_TOPICS)
    def test_a_secondary_topic_that_is_a_heading_name_is_rejected(
        self, valid_repo: Repo, name: str
    ) -> None:
        bad = valid_repo.reference("clash", topics=["agents", name])
        code, output = valid_repo.check()
        assert code == 1
        assert f"references/agents/{bad.name}: topics.1: " in output.replace("\\", "/")

    def test_a_topic_that_only_contains_a_heading_name_passes(self, valid_repo: Repo) -> None:
        valid_repo.reference("fine", topics=["catalogs", "learnings-notes", "my-catalog"])
        valid_repo.index()
        code, output = valid_repo.check()
        assert code == 0, output


class TestSummaryWhitespace:
    @staticmethod
    def _block_summary(repo: Repo, name: str, summary_yaml: str) -> None:
        repo.write(
            f"catalog/{name}.yml",
            f"id: {name}\ntitle: Block\nkind: tool\n{summary_yaml}"
            "repo: https://example.com/block\ndocs: README.md\nlifecycle: active\n"
            "checked: 2026-12-01\nused_by: []\ntags: []\n",
        )

    @pytest.mark.parametrize(
        "summary_yaml",
        [
            "summary: |\n  A block summary.\n",
            "summary: >\n  A block\n  summary.\n",
        ],
        ids=["literal-trailing-newline", "folded-trailing-newline"],
    )
    def test_a_summary_with_only_a_trailing_newline_is_one_line_in_both_files(
        self, empty_repo: Repo, summary_yaml: str
    ) -> None:
        self._block_summary(empty_repo, "block", summary_yaml)
        empty_repo.index()
        code, output = empty_repo.check()
        assert code == 0, output
        llms = (empty_repo.root / "llms.txt").read_text(encoding="utf-8")
        lines = [line for line in llms.splitlines() if line.startswith("block: ")]
        assert len(lines) == 1
        assert lines[0] == "block: A block summary"
        index = (empty_repo.root / "index.json").read_text(encoding="utf-8")
        (row,) = index_rows(index)
        assert row["summary"] == "A block summary."
        assert "\n" not in row["summary"]
        assert len(index.splitlines()) == 3

    def test_a_summary_with_an_embedded_newline_is_rejected(self, empty_repo: Repo) -> None:
        self._block_summary(empty_repo, "block", "summary: |\n  A block\n  summary.\n")
        code, output = empty_repo.check()
        assert code == 1
        assert "catalog/block.yml: summary: " in output.replace("\\", "/")
        assert "does not match" in output

    def test_the_real_summaries_are_single_lines_without_edge_whitespace(self) -> None:
        index = index_rows((REPO_ROOT / "index.json").read_text(encoding="utf-8"))
        for row in index:
            assert row["summary"] == " ".join(row["summary"].split()), row["id"]
