"""Behaviour of `atlas check` and `atlas index`, per plan p33 slice 0."""

import json
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path

import pytest

from atlas import core
from atlas.cli import main
from tests.conftest import CATALOG, LEARNING, LEARNING_BODY, Repo, render_learning, render_yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
LLMS_LIMIT = 8192


def problem_lines(output: str) -> list[str]:
    """Return the non-empty lines of CLI output."""
    return [line for line in output.splitlines() if line.strip()]


def assert_names(output: str, *rel_paths: str) -> None:
    """Assert some output line mentions each of the given repo-relative paths."""
    lines = problem_lines(output)
    for rel in rel_paths:
        assert any(rel in line for line in lines), f"no line names {rel}:\n{output}"


class TestValidRepo:
    def test_valid_repo_passes(self, valid_repo: Repo) -> None:
        code, output = valid_repo.check()
        assert code == 0, output

    def test_valid_repo_without_references_or_learnings_passes(self, empty_repo: Repo) -> None:
        empty_repo.catalog()
        empty_repo.index()
        code, output = empty_repo.check()
        assert code == 0, output

    def test_same_id_in_different_kinds_is_not_a_duplicate(self, empty_repo: Repo) -> None:
        empty_repo.catalog("shared")
        empty_repo.reference("shared")
        empty_repo.index()
        code, output = empty_repo.check()
        assert code == 0, output

    def test_reference_with_optional_fields_passes(self, empty_repo: Repo) -> None:
        empty_repo.reference("old-thing", lifecycle="dormant", license="MIT")
        empty_repo.reference("new-thing", superseded_by=None)
        empty_repo.index()
        code, output = empty_repo.check()
        assert code == 0, output

    def test_learning_without_checked_date_passes(self, empty_repo: Repo) -> None:
        empty_repo.learning("no-date", checked=None)
        empty_repo.index()
        code, output = empty_repo.check()
        assert code == 0, output


class TestSchemaFailures:
    def test_catalog_missing_required_field(self, valid_repo: Repo) -> None:
        bad = valid_repo.catalog("broken", summary=None)
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_catalog_bad_lifecycle_enum(self, valid_repo: Repo) -> None:
        bad = valid_repo.catalog("maybe-entry", lifecycle="maybe")
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_reference_bad_status_enum(self, valid_repo: Repo) -> None:
        bad = valid_repo.reference("odd", status="loved")
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_reference_missing_take(self, valid_repo: Repo) -> None:
        bad = valid_repo.reference("no-take", take=None)
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_reference_with_no_topics(self, valid_repo: Repo) -> None:
        bad = valid_repo.reference("no-topics", folder="agents", topics=[])
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_learning_bad_status(self, valid_repo: Repo) -> None:
        bad = valid_repo.learning("bad-status", status="maybe")
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_learning_missing_title(self, valid_repo: Repo) -> None:
        bad = valid_repo.learning("no-title", title=None)
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    @pytest.mark.parametrize("tags", [None, [], ["Two Words"], ["same", "same"]])
    def test_learning_bad_tags(self, valid_repo: Repo, tags: list[str] | None) -> None:
        bad = valid_repo.learning("bad-tags", tags=tags)
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.name)

    def test_learning_without_frontmatter(self, valid_repo: Repo) -> None:
        bad = valid_repo.write("learnings/plain.md", "Just prose, no frontmatter.\n")
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_each_problem_gets_its_own_line(self, valid_repo: Repo) -> None:
        first = valid_repo.catalog("bad-one", lifecycle="maybe")
        second = valid_repo.learning("bad-two", status="maybe")
        code, output = valid_repo.check()
        assert code == 1
        for path in (first, second):
            rel = path.relative_to(valid_repo.root).as_posix()
            assert sum(rel in line for line in problem_lines(output)) >= 1
        assert not any(
            "catalog/bad-one.yml" in line and "learnings/bad-two.md" in line
            for line in problem_lines(output)
        )


class TestIdentity:
    def test_duplicate_reference_id_in_two_folders(self, valid_repo: Repo) -> None:
        valid_repo.reference("twin", topics=["agents"])
        second = valid_repo.reference("twin", topics=["evals"])
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, second.relative_to(valid_repo.root).as_posix())

    def test_file_name_differs_from_id_in_catalog(self, valid_repo: Repo) -> None:
        bad = valid_repo.write(
            "catalog/other-name.yml",
            (valid_repo.root / "catalog" / "widget.yml")
            .read_text(encoding="utf-8")
            .replace('"widget"', '"different-id"', 1),
        )
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_file_name_differs_from_id_in_reference(self, valid_repo: Repo) -> None:
        good = valid_repo.reference("mismatch")
        text = good.read_text(encoding="utf-8").replace('"mismatch"', '"another"', 1)
        good.write_text(text, encoding="utf-8", newline="\n")
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, good.relative_to(valid_repo.root).as_posix())

    def test_reference_in_wrong_topic_folder(self, valid_repo: Repo) -> None:
        bad = valid_repo.reference("misfiled", folder="evals", topics=["agents"])
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_reference_in_second_topic_folder_fails(self, valid_repo: Repo) -> None:
        bad = valid_repo.reference("second-topic", folder="tracing", topics=["agents", "tracing"])
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())


class TestDates:
    @pytest.mark.parametrize("value", ["2026-02-30", "2026-13-01", "2026-00-10", "2025-02-29"])
    def test_catalog_unparseable_date(self, valid_repo: Repo, value: str) -> None:
        bad = valid_repo.catalog("dated", checked=value)
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_reference_unparseable_date(self, valid_repo: Repo) -> None:
        bad = valid_repo.reference("dated", checked="2026-02-30")
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_learning_unparseable_date(self, valid_repo: Repo) -> None:
        bad = valid_repo.learning("dated", checked="2026-02-30")
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_leap_day_is_a_real_date(self, empty_repo: Repo) -> None:
        empty_repo.catalog("leap", checked="2028-02-29")
        empty_repo.index()
        code, output = empty_repo.check()
        assert code == 0, output


class TestStaleIndex:
    def test_new_entry_after_index_is_stale(self, valid_repo: Repo) -> None:
        valid_repo.catalog("late-arrival")
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, "index.json")

    def test_edited_entry_after_index_is_stale(self, valid_repo: Repo) -> None:
        path = valid_repo.catalog("widget", summary="A different summary entirely.")
        assert path.exists()
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, "index.json")

    def test_hand_edited_index_json_is_stale(self, valid_repo: Repo) -> None:
        index = valid_repo.root / "index.json"
        index.write_text(index.read_text(encoding="utf-8") + " ", encoding="utf-8")
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, "index.json")

    def test_hand_edited_llms_txt_is_stale(self, valid_repo: Repo) -> None:
        llms = valid_repo.root / "llms.txt"
        llms.write_text(llms.read_text(encoding="utf-8") + "extra line\n", encoding="utf-8")
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, "llms.txt")

    def test_missing_index_json_fails(self, valid_repo: Repo) -> None:
        (valid_repo.root / "index.json").unlink()
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, "index.json")

    def test_missing_llms_txt_fails(self, valid_repo: Repo) -> None:
        (valid_repo.root / "llms.txt").unlink()
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, "llms.txt")

    def test_reindexing_clears_staleness(self, valid_repo: Repo) -> None:
        valid_repo.catalog("late-arrival")
        assert valid_repo.check()[0] == 1
        valid_repo.index()
        code, output = valid_repo.check()
        assert code == 0, output


class TestLlmsSize:
    @pytest.mark.parametrize("size", [LLMS_LIMIT, LLMS_LIMIT + 1, 20000])
    def test_llms_txt_at_or_over_limit_fails(self, valid_repo: Repo, size: int) -> None:
        llms = valid_repo.root / "llms.txt"
        text = llms.read_text(encoding="utf-8")
        llms.write_bytes((text + "x" * (size - len(text.encode("utf-8")))).encode("utf-8"))
        assert llms.stat().st_size == size
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, "llms.txt")

    def test_generated_llms_txt_stays_under_limit_for_a_large_repo(self, empty_repo: Repo) -> None:
        long_text = "word " * 36
        for i in range(60):
            empty_repo.catalog(f"tool-{i:03d}", summary=long_text.strip())
            empty_repo.reference(f"ref-{i:03d}", take=f"{long_text}done.")
            empty_repo.learning(f"lesson-{i:03d}")
        empty_repo.index()
        assert (empty_repo.root / "llms.txt").stat().st_size < LLMS_LIMIT
        code, output = empty_repo.check()
        assert code == 0, output


class TestEncoding:
    def test_catalog_yml_with_utf8_bom_passes(self, empty_repo: Repo) -> None:
        path = empty_repo.catalog("bommed")
        path.write_bytes(render_yaml({**CATALOG, "id": "bommed"}).encode("utf-8-sig"))
        assert path.read_bytes().startswith(b"\xef\xbb\xbf")
        empty_repo.index()
        code, output = empty_repo.check()
        assert code == 0, output

    def test_learning_with_utf8_bom_passes(self, empty_repo: Repo) -> None:
        path = empty_repo.learning("bommed")
        path.write_bytes(render_learning(LEARNING, LEARNING_BODY).encode("utf-8-sig"))
        assert path.read_bytes().startswith(b"\xef\xbb\xbf")
        empty_repo.index()
        code, output = empty_repo.check()
        assert code == 0, output
        assert "bommed" in (empty_repo.root / "index.json").read_text(encoding="utf-8")

    def test_learning_that_is_not_utf8_fails_without_a_traceback(self, valid_repo: Repo) -> None:
        bad = valid_repo.write("learnings/binary.md", "")
        bad.write_bytes(b"\xff\xfe---\ntitle: x\n---\nbody\n")
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, "learnings/binary.md")
        assert "Traceback" not in output


class TestLearningFileNames:
    @pytest.mark.parametrize("name", ["My Note", "UPPER", "under_score", "-leading-dash"])
    def test_learning_file_name_that_is_not_an_id_fails(self, valid_repo: Repo, name: str) -> None:
        bad = valid_repo.learning(name)
        code, output = valid_repo.check()
        assert code == 1
        assert_names(output, bad.relative_to(valid_repo.root).as_posix())

    def test_learning_file_name_that_is_an_id_passes(self, empty_repo: Repo) -> None:
        empty_repo.learning("a-valid-id-2")
        empty_repo.index()
        code, output = empty_repo.check()
        assert code == 0, output


class TestLlmsLimitIsStrict:
    @staticmethod
    def _wide_repo(repo: Repo) -> int:
        """Add entries with long summaries; return the byte size of the fullest llms.txt."""
        for i in range(8):
            repo.catalog(f"tool-{i}", summary="catalog words " * 12)
            repo.reference(f"ref-{i}", take="reference words " * 12 + "end.")
            repo.learning(f"lesson-{i}")
        entries, problems = core.load_entries(repo.root)
        assert not problems
        return len(core.render_llms(entries).encode("utf-8"))

    def test_render_keeps_only_a_render_strictly_below_the_limit(
        self, empty_repo: Repo, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        fullest = self._wide_repo(empty_repo)
        entries, _ = core.load_entries(empty_repo.root)
        monkeypatch.setattr(core, "LLMS_LIMIT", fullest)
        text = core.render_llms(entries)
        assert len(text.encode("utf-8")) < fullest

    def test_render_keeps_the_fullest_render_when_it_is_strictly_below(
        self, empty_repo: Repo, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        fullest = self._wide_repo(empty_repo)
        entries, _ = core.load_entries(empty_repo.root)
        monkeypatch.setattr(core, "LLMS_LIMIT", fullest + 1)
        assert len(core.render_llms(entries).encode("utf-8")) == fullest

    def test_index_at_a_tight_limit_passes_check(
        self, empty_repo: Repo, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        fullest = self._wide_repo(empty_repo)
        monkeypatch.setattr(core, "LLMS_LIMIT", fullest)
        empty_repo.index()
        assert (empty_repo.root / "llms.txt").stat().st_size < fullest
        code, output = empty_repo.check()
        assert code == 0, output

    def test_llms_txt_of_exactly_the_limit_is_reported_on_its_own(
        self, valid_repo: Repo, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        limit = 100
        monkeypatch.setattr(core, "LLMS_LIMIT", limit)
        monkeypatch.setattr(core, "render_llms", lambda entries: "x" * limit)
        entries, _ = core.load_entries(valid_repo.root)
        core.write_index(valid_repo.root, entries)
        assert (valid_repo.root / "llms.txt").stat().st_size == limit
        problems = core.check(valid_repo.root)
        assert len(problems) == 1
        assert "llms.txt" in problems[0]

    def test_llms_txt_one_byte_under_the_limit_is_not_reported(
        self, valid_repo: Repo, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        limit = 100
        monkeypatch.setattr(core, "LLMS_LIMIT", limit)
        monkeypatch.setattr(core, "render_llms", lambda entries: "x" * (limit - 1))
        entries, _ = core.load_entries(valid_repo.root)
        core.write_index(valid_repo.root, entries)
        assert core.check(valid_repo.root) == []


class TestIndex:
    def test_index_writes_both_files_and_exits_zero(self, empty_repo: Repo) -> None:
        empty_repo.catalog()
        code, output = empty_repo.run("index")
        assert code == 0, output
        assert (empty_repo.root / "index.json").is_file()
        assert (empty_repo.root / "llms.txt").is_file()

    def test_index_json_is_valid_json_listing_active_entries(self, valid_repo: Repo) -> None:
        text = (valid_repo.root / "index.json").read_text(encoding="utf-8")
        json.loads(text)
        for entry_id in ("widget", "gadget", "measure-first"):
            assert entry_id in text
        llms = (valid_repo.root / "llms.txt").read_text(encoding="utf-8")
        for entry_id in ("widget", "gadget", "measure-first"):
            assert entry_id in llms

    @pytest.mark.parametrize("lifecycle", ["dormant", "retired"])
    def test_catalog_entry_with_hidden_lifecycle_is_left_out(
        self, empty_repo: Repo, lifecycle: str
    ) -> None:
        empty_repo.catalog("visible-tool")
        empty_repo.catalog("hidden-tool", lifecycle=lifecycle)
        empty_repo.index()
        for name in ("index.json", "llms.txt"):
            text = (empty_repo.root / name).read_text(encoding="utf-8")
            assert "visible-tool" in text
            assert "hidden-tool" not in text
        code, output = empty_repo.check()
        assert code == 0, output

    @pytest.mark.parametrize("lifecycle", ["dormant", "retired"])
    def test_reference_entry_with_hidden_lifecycle_is_left_out(
        self, empty_repo: Repo, lifecycle: str
    ) -> None:
        empty_repo.reference("visible-ref")
        empty_repo.reference("hidden-ref", lifecycle=lifecycle)
        empty_repo.index()
        for name in ("index.json", "llms.txt"):
            text = (empty_repo.root / name).read_text(encoding="utf-8")
            assert "visible-ref" in text
            assert "hidden-ref" not in text

    def test_active_lifecycle_is_listed(self, empty_repo: Repo) -> None:
        empty_repo.reference("explicit-active", lifecycle="active")
        empty_repo.index()
        assert "explicit-active" in (empty_repo.root / "index.json").read_text(encoding="utf-8")

    def test_index_is_byte_identical_across_runs(self, valid_repo: Repo) -> None:
        first = {n: (valid_repo.root / n).read_bytes() for n in ("index.json", "llms.txt")}
        valid_repo.index()
        valid_repo.index()
        second = {n: (valid_repo.root / n).read_bytes() for n in ("index.json", "llms.txt")}
        assert first == second

    def test_index_does_not_depend_on_file_creation_order(
        self, make_repo: Callable[[], Repo], tmp_path: Path, capsys: pytest.CaptureFixture[str]
    ) -> None:
        forward = make_repo()
        for name in ("alpha", "bravo", "charlie"):
            forward.catalog(name)
            forward.reference(name)
            forward.learning(name)
        forward.index()

        other_root = tmp_path / "other"
        other_root.mkdir()
        backward = Repo(other_root, capsys)
        for name in ("charlie", "bravo", "alpha"):
            backward.learning(name)
            backward.reference(name)
            backward.catalog(name)
        backward.index()

        for name in ("index.json", "llms.txt"):
            assert (forward.root / name).read_bytes() == (backward.root / name).read_bytes()

    def test_index_is_valid_utf8_without_carriage_returns(self, valid_repo: Repo) -> None:
        for name in ("index.json", "llms.txt"):
            data = (valid_repo.root / name).read_bytes()
            data.decode("utf-8")
            assert b"\r" not in data


class TestRepoItself:
    def test_repo_root_passes_check(self, capsys: pytest.CaptureFixture[str]) -> None:
        code = main(["--root", str(REPO_ROOT), "check"])
        captured = capsys.readouterr()
        assert code == 0, captured.out + captured.err

    def test_repo_llms_txt_is_under_limit(self) -> None:
        assert (REPO_ROOT / "llms.txt").stat().st_size < LLMS_LIMIT

    def test_cli_process_exit_codes(self, valid_repo: Repo) -> None:
        def run(root: Path) -> subprocess.CompletedProcess[str]:
            return subprocess.run(
                [sys.executable, "-m", "atlas.cli", "--root", str(root), "check"],
                capture_output=True,
                text=True,
                cwd=REPO_ROOT,
                check=False,
            )

        assert run(valid_repo.root).returncode == 0
        bad = valid_repo.catalog("maybe-entry", lifecycle="maybe")
        result = run(valid_repo.root)
        assert result.returncode == 1
        assert bad.name in result.stdout + result.stderr
