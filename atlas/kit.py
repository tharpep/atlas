"""Compare the kit's components with their twins in the apps that use it."""

import hashlib
import io
import re
import tarfile
from collections.abc import Callable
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
    r"^\s*(\{\s*)?/\*(?:(?!\*/).)*\*/(\s*\})?[ \t]*$", re.MULTILINE | re.DOTALL
)
LINE_COMMENT_RE = re.compile(r"^\s*//.*$", re.MULTILINE)
IMPORT_RE = re.compile(r"""(\bfrom\s+["'])([^"']+)(["'])""")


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
        rows = unified_diff(normal_lines(kit[path]), normal_lines(twin), lineterm="", n=0)
        changed = [row for row in list(rows)[2:] if row[0] in "+-"]
        if changed:
            digest = hashlib.sha256("\n".join(changed).encode()).hexdigest()[:12]
            found.append(Drift(app, path, len(changed), digest))
    return found


def load_accepted(root: Path) -> set[tuple[str, str, str]]:
    """Read the differences a person has accepted, each tied to the exact diff they saw."""
    path = root / ACCEPTED_FILE
    if not path.exists():
        return set()
    rows = yaml.safe_load(path.read_text(encoding="utf-8")) or []
    if not isinstance(rows, list):
        raise ValueError(f"{ACCEPTED_FILE} must be a list")
    for row in rows:
        if not isinstance(row, dict) or set(row) != ACCEPTED_KEYS or not all(row.values()):
            raise ValueError(f"{ACCEPTED_FILE}: each row needs app, file, diff and reason")
        if not isinstance(row["diff"], str):
            raise ValueError(f"{ACCEPTED_FILE}: quote the diff id {row['diff']}")
    return {(row["app"], row["file"], row["diff"]) for row in rows}


def kit_files(root: Path) -> dict[str, str]:
    """Read the kit's sources, keyed by the path they land on under an app's src/."""
    base = root / KIT_SRC
    return {
        path.relative_to(base).as_posix(): path.read_text(encoding="utf-8")
        for path in sorted(base.rglob("*"))
        if path.name.endswith(SUFFIXES) and not path.name.endswith(TEST_SUFFIXES)
    }


def archive_files(archive: bytes) -> dict[str, str]:
    """Read src/ from a GitHub tarball, whose paths start with one folder named for the commit."""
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


def find_drift(root: Path, apps: list[str], fetch: Callable[[str], bytes]) -> list[Drift]:
    """Compare every app with the kit and drop the differences already accepted."""
    kit = kit_files(root)
    accepted = load_accepted(root)
    found = [d for app in sorted(apps) for d in drift(app, kit, archive_files(fetch(app)))]
    return [d for d in found if (d.app, d.file, d.diff) not in accepted]
