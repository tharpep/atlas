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
    return kit.app_drift(
        APP, archive(twins), kit.kit_files(repo.root), kit.load_accepted(repo.root)
    )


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
        kit_repo.write(f"{kit.KIT_SRC}/lib/color.ts", "export {};\n")
        assert drifted(kit_repo, {"src/lib/color.ts": "export {};\n"}) == []

    def test_app_with_no_twin_at_all_is_refused(self, kit_repo: Repo) -> None:
        with pytest.raises(ValueError, match="nothing was compared"):
            drifted(kit_repo, {"src/features/StatusChip.tsx": "other\n"})

    @pytest.mark.parametrize(
        "twin",
        [
            f"// why\n{CHIP}",
            f"/** One line. */\n{CHIP}",
            f"/*\n * Two\n * lines.\n */\n{CHIP}",
            f"{{/* jsx */}}\n{CHIP}",
            CHIP.replace("\n", "\r\n"),
            CHIP.replace("export", "\n\n  export"),
        ],
        ids=["line comment", "doc comment", "block comment", "jsx comment", "crlf", "whitespace"],
    )
    def test_comments_and_layout_do_not_count(self, kit_repo: Repo, twin: str) -> None:
        assert drifted(kit_repo, {"src/components/system/StatusChip.tsx": twin}) == []

    def test_code_between_two_comments_still_counts(self) -> None:
        source = "/* a */\nconst kept = 1;\n/* b */\n"
        assert kit.normal_lines(source) == ["const kept = 1;"]

    def test_comment_beside_a_brace_leaves_the_brace(self) -> None:
        source = "if (a) {\n  /* first */\n  x();\n  /* last */\n}\ny();\n"
        assert kit.normal_lines(source) == ["if (a) {", "x();", "}", "y();"]

    def test_url_in_code_is_not_a_comment(self) -> None:
        assert kit.normal_lines('const u = "https://x.dev";\n') == ['const u = "https://x.dev";']

    def test_import_of_a_renamed_file_matches_but_another_package_does_not(self) -> None:
        kebab = kit.normal_lines('import { T } from "@/theme/theme-provider";')
        assert kebab == kit.normal_lines('import { T } from "@/theme/ThemeProvider";')
        lazy = kit.normal_lines('lazy(() => import("@/theme/theme-provider"));')
        assert lazy == kit.normal_lines('lazy(() => import("@/theme/ThemeProvider"));')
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
        kit_repo.write(
            f"{kit.KIT_SRC}/components/system/status-chip.tsx", CHIP.replace("text-ink", "text-ok")
        )
        assert len(drifted(kit_repo, twin)) == 1

    def test_accepted_line_that_moves_is_reported_again(self, kit_repo: Repo) -> None:
        name = "src/components/system/StatusChip.tsx"
        kit_repo.write(f"{kit.KIT_SRC}/components/system/status-chip.tsx", "a\nb\nc\nd\n")
        self.accept(kit_repo, drifted(kit_repo, {name: "a\nnew\nb\nc\nd\n"})[0].diff)
        assert len(drifted(kit_repo, {name: "a\nb\nc\nnew\nd\n"})) == 1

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
        same = archive({"src/components/system/StatusChip.tsx": CHIP})
        monkeypatch.setattr(sweep, "download_archive", lambda app: asked.append(app) or same)
        found: list[sweep.Finding] = []
        _gather(kit_repo.root, entries, set(), set(), date(2026, 12, 23), found)
        assert asked == [APP]
        assert found == []


class TestSweepFailures:
    @pytest.fixture
    def sweep_apps(self, kit_repo: Repo, monkeypatch: pytest.MonkeyPatch) -> Repo:
        """Set up a sweep with one stale entry and two apps, the first of which has drifted."""
        kit_repo.catalog("old-tool", checked="2026-01-01")
        kit_repo.catalog(kit.KIT_ENTRY, used_by=["a-app", "b-app"])
        kit_repo.index()
        monkeypatch.setattr(sweep, "dead_links", lambda *_: [])
        monkeypatch.setattr(sweep, "list_public_repos", lambda _: [])
        return kit_repo

    @pytest.mark.parametrize("second", [b"<html>", b"", archive({"src/a.ts": "a"})[:40], None])
    def test_unreadable_app_exits_2_after_the_findings_before_it(
        self, sweep_apps: Repo, monkeypatch: pytest.MonkeyPatch, second: bytes | None
    ) -> None:
        def download(app: str) -> bytes:
            if app == "a-app":
                return archive({"src/components/system/StatusChip.tsx": "other\n"})
            if second is None:
                raise OSError("unreachable")
            return second

        monkeypatch.setattr(sweep, "download_archive", download)
        code, output = sweep_apps.run("sweep", "--today", "2026-12-23")
        assert code == 2, output
        assert "old-tool" in output
        assert "a-app: components/system/status-chip.tsx" in output

    @pytest.mark.parametrize(
        "text", ["- app: [unclosed\n", "- {app: [a], file: b, diff: c, reason: d}\n", "app: a\n"]
    )
    def test_malformed_accepted_file_exits_2_after_the_stale_report(
        self, sweep_apps: Repo, text: str
    ) -> None:
        sweep_apps.write(kit.ACCEPTED_FILE, text)
        code, output = sweep_apps.run("sweep", "--today", "2026-12-23")
        assert code == 2, output
        assert "old-tool" in output
        assert kit.ACCEPTED_FILE in output
