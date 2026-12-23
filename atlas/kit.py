"""Compare the kit's components with their twins in the apps that use it."""

import hashlib
import io
import re
import tarfile
import zlib
from dataclasses import dataclass
from difflib import unified_diff
from pathlib import Path, PurePosixPath

import yaml

KIT_ENTRY = "pryce-registry"
KIT_SRC = "starters/registry/src"
APP_SRC = "src"
ACCEPTED_FILE = "kit-accepted.yml"
SUFFIXES = (".ts", ".tsx")
TEST_SUFFIXES = (".test.ts", ".test.tsx")
ACCEPTED_KEYS = {"app", "file", "diff", "reason"}
BLOCK_COMMENT_RE = re.compile(
    r"^[ \t]*(?:\{\s*/\*(?:(?!\*/).)*\*/\s*\}|/\*(?:(?!\*/).)*\*/)[ \t]*$",
    re.MULTILINE | re.DOTALL,
)
LINE_COMMENT_RE = re.compile(r"^\s*//.*$", re.MULTILINE)
IMPORT_RE = re.compile(r"""(\b(?:from\s+|import\(\s*)["'])([^"']+)(["'])""")


@dataclass(frozen=True)
class Drift:
    """A kit file whose twin in an app no longer matches it."""

    app: str
    file: str
    lines: int
    diff: str


def twin_key(path: str) -> str:
    """Name a file the same way in both trees: StatusPill.tsx and status-pill.tsx share a key."""
    pure = PurePosixPath(path)
    return (pure.parent / pure.name.replace("-", "")).as_posix().lower()


def _import_path(match: re.Match) -> str:
    head, path, tail = match.groups()
    return head + (twin_key(path) if path.startswith(("@/", ".")) else path) + tail


def normal_lines(source: str) -> list[str]:
    """Return the lines that matter: no whole-line comments, blanks or file-name style."""
    source = "\n".join(source.splitlines())
    source = LINE_COMMENT_RE.sub("", BLOCK_COMMENT_RE.sub("", source))
    source = IMPORT_RE.sub(_import_path, source)
    return [" ".join(line.split()) for line in source.splitlines() if line.strip()]


def drift(app: str, kit: dict[str, str], twins: dict[str, str]) -> list[Drift]:
    """List the kit files whose twin differs; a file the app does not have is no drift."""
    by_key = {twin_key(path): text for path, text in twins.items()}
    found = []
    for path in sorted(kit):
        twin = by_key.get(twin_key(path))
        if twin is None:
            continue
        rows = unified_diff(normal_lines(kit[path]), normal_lines(twin), lineterm="", n=1)
        shown = [row for row in list(rows)[2:] if not row.startswith("@@")]
        if shown:
            digest = hashlib.sha256("\n".join(shown).encode()).hexdigest()[:12]
            found.append(Drift(app, path, sum(row[0] in "+-" for row in shown), digest))
    return found


def load_accepted(root: Path) -> set[tuple[str, str, str]]:
    """Read the differences a person has accepted, each tied to the exact diff they saw."""
    path = root / ACCEPTED_FILE
    if not path.exists():
        return set()
    try:
        rows = yaml.safe_load(path.read_text(encoding="utf-8")) or []
    except yaml.YAMLError as exc:
        raise ValueError(f"{ACCEPTED_FILE}: {exc}") from exc
    if not isinstance(rows, list):
        raise ValueError(f"{ACCEPTED_FILE} must be a list")
    for row in rows:
        if not isinstance(row, dict) or set(row) != ACCEPTED_KEYS or not all(row.values()):
            raise ValueError(f"{ACCEPTED_FILE}: each row needs app, file, diff and reason")
        for key, value in row.items():
            if not isinstance(value, str):
                raise ValueError(f"{ACCEPTED_FILE}: quote the {key} {value}")
    return {(row["app"], row["file"], row["diff"]) for row in rows}


def kit_files(root: Path) -> dict[str, str]:
    """Read the kit's sources, keyed by the path they land on under an app's src/."""
    base = root / KIT_SRC
    return {
        path.relative_to(base).as_posix(): path.read_text(encoding="utf-8")
        for path in sorted(base.rglob("*"))
        if path.name.endswith(SUFFIXES) and not path.name.endswith(TEST_SUFFIXES)
    }


def _read_archive(archive: bytes) -> dict[str, str]:
    files = {}
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as tar:
        for member in tar:
            _, _, path = member.name.partition("/")
            if not member.isfile() or not path.startswith(f"{APP_SRC}/"):
                continue
            if path.endswith(SUFFIXES) and not path.endswith(TEST_SUFFIXES):
                text = tar.extractfile(member).read().decode("utf-8", "replace")
                files[path.removeprefix(f"{APP_SRC}/")] = text
    return files


def app_drift(
    app: str, archive: bytes, kit: dict[str, str], accepted: set[tuple[str, str, str]]
) -> list[Drift]:
    """Compare one app's tarball with the kit, minus the differences already accepted."""
    try:
        files = _read_archive(archive)
    except (tarfile.TarError, EOFError, zlib.error) as exc:
        raise ValueError(f"{app}: its download is not a readable archive: {exc}") from exc
    if not {twin_key(path) for path in files} & {twin_key(path) for path in kit}:
        raise ValueError(
            f"{app}: no file under {APP_SRC}/ matches the kit, so nothing was compared"
        )
    found = drift(app, kit, files)
    return [d for d in found if (d.app, d.file, d.diff) not in accepted]
