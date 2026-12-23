"""Behaviour of the kit drift check, per plan p33 story s9."""

import io
import tarfile
from datetime import date

import pytest

from atlas import core, kit, sweep
from atlas.cli import _gather
from tests.conftest import Repo

CHIP = (
    'import { cn } from "@/lib/utils";\n\nexport const Chip = () => <b className="text-ink" />;\n'
)
APP = "console"


def archive(files: dict[str, str]) -> bytes:
    """Build a tarball laid out as GitHub serves one."""
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w:gz") as tar:
        for path, text in files.items():
            data = text.encode()
            info = tarfile.TarInfo(f"console-abc123/{path}")
            info.size = len(data)
            tar.addfile(info, io.BytesIO(data))
    return buffer.getvalue()


def drifted(repo: Repo, twins: dict[str, str]) -> list[kit.Drift]:
    """Run the check for one app whose src/ holds these files."""
    return kit.find_drift(repo.root, [APP], lambda _: archive(twins))


@pytest.fixture
def kit_repo(empty_repo: Repo) -> Repo:
    """Build an Atlas repo whose kit holds one component."""
    empty_repo.write(f"{kit.KIT_SRC}/components/system/status-chip.tsx", CHIP)
    return empty_repo


class TestDrift:
    def test_identical_twin_under_its_own_file_name_style_matches(self, kit_repo: Repo) -> None:
        assert drifted(kit_repo, {"src/components/system/StatusChip.tsx": CHIP}) == []

    def test_changed_class_is_drift(self, kit_repo: Repo) -> None:
        twin = CHIP.replace("text-ink", "text-muted")
        found = drifted(kit_repo, {"src/components/system/StatusChip.tsx": twin})
        assert [(d.app, d.file, d.lines) for d in found] == [
            (APP, "components/system/status-chip.tsx", 2)
        ]

    def test_component_the_app_lacks_is_not_drift(self, kit_repo: Repo) -> None:
        assert drifted(kit_repo, {"src/App.tsx": "export {}\n"}) == []

    def test_same_name_in_another_folder_is_not_a_twin(self, kit_repo: Repo) -> None:
        assert drifted(kit_repo, {"src/features/StatusChip.tsx": "other\n"}) == []

    @pytest.mark.parametrize(
        "twin",
        [
            f"// why\n{CHIP}",
            f"/** One line. */\n{CHIP}",
            f"/*\n * Two\n * lines.\n */\n{CHIP}",
            CHIP.replace("\n", "\r\n"),
            CHIP.replace("export", "\n\n  export"),
        ],
        ids=["line comment", "doc comment", "block comment", "crlf", "whitespace"],
    )
    def test_comments_and_layout_do_not_count(self, kit_repo: Repo, twin: str) -> None:
        assert drifted(kit_repo, {"src/components/system/StatusChip.tsx": twin}) == []

    def test_code_between_two_comments_still_counts(self) -> None:
        source = "/* a */\nconst kept = 1;\n/* b */\n"
        assert kit.normal_lines(source) == ["const kept = 1;"]

    def test_url_in_code_is_not_a_comment(self) -> None:
        assert kit.normal_lines('const u = "https://x.dev";\n') == ['const u = "https://x.dev";']

    def test_import_of_a_renamed_file_matches_but_another_package_does_not(self) -> None:
        kebab = kit.normal_lines('import { T } from "@/theme/theme-provider";')
        assert kebab == kit.normal_lines('import { T } from "@/theme/ThemeProvider";')
        assert kit.normal_lines('import a from "a-b";') != kit.normal_lines('import a from "ab";')


class TestAccepted:
    def accept(self, repo: Repo, diff: str) -> None:
        repo.write(
            kit.ACCEPTED_FILE,
            f"- app: {APP}\n  file: components/system/status-chip.tsx\n"
            f'  diff: "{diff}"\n  reason: Its own colour.\n',
        )

    def test_accepted_diff_is_silent_until_either_side_changes(self, kit_repo: Repo) -> None:
        twin = {"src/components/system/StatusChip.tsx": CHIP.replace("text-ink", "text-warn")}
        self.accept(kit_repo, drifted(kit_repo, twin)[0].diff)
        assert drifted(kit_repo, twin) == []
        later = {"src/components/system/StatusChip.tsx": CHIP.replace("text-ink", "text-err")}
        assert len(drifted(kit_repo, later)) == 1

    @pytest.mark.parametrize(
        "text", ["app: console\n", "- app: console\n", "- {app: a, file: b, diff: c, reason: ''}\n"]
    )
    def test_malformed_file_is_refused(self, kit_repo: Repo, text: str) -> None:
        kit_repo.write(kit.ACCEPTED_FILE, text)
        with pytest.raises(ValueError, match=kit.ACCEPTED_FILE):
            drifted(kit_repo, {})

    def test_unquoted_digits_are_refused(self, kit_repo: Repo) -> None:
        kit_repo.write(kit.ACCEPTED_FILE, "- {app: a, file: b, diff: 123456789012, reason: r}\n")
        with pytest.raises(ValueError, match="quote"):
            drifted(kit_repo, {})


class TestSweep:
    def test_report_names_the_component_and_how_to_accept_it(self) -> None:
        found = sweep.kit_drift([kit.Drift(APP, "lib/utils.ts", 2, "abc123")])
        report = sweep.render_report(found)
        assert "kit-drift" in report
        assert "`console: lib/utils.ts`" in report
        assert "accept diff abc123 in kit-accepted.yml" in report

    def test_apps_come_from_the_kits_used_by(
        self, kit_repo: Repo, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        kit_repo.catalog(kit.KIT_ENTRY, used_by=[APP])
        kit_repo.catalog("other", used_by=["not-an-app"])
        entries, _ = core.load_entries(kit_repo.root)
        asked = []
        monkeypatch.setattr(sweep, "dead_links", lambda *_: [])
        monkeypatch.setattr(sweep, "list_public_repos", lambda _: [])
        monkeypatch.setattr(sweep, "download_archive", lambda app: asked.append(app) or archive({}))
        found: list[sweep.Finding] = []
        _gather(kit_repo.root, entries, set(), date(2026, 12, 23), found)
        assert asked == [APP]
        assert found == []
