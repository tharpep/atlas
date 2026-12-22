"""Load, validate and index Atlas entries."""

import json
import re
from dataclasses import dataclass
from datetime import date
from itertools import groupby
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator

REPO = Path(__file__).resolve().parent.parent
LLMS_LIMIT = 8192
KINDS = ("catalog", "reference", "learning")
HIDDEN_LIFECYCLES = ("dormant", "retired")
LLMS_HIDDEN_STATUSES = ("bookmark", "skip")
SUMMARY_MAX = 200
LLMS_CAPS = (SUMMARY_MAX, 120, 80, 40, 0)
LLMS_SUMMARY = "My own tools, other people's work worth borrowing from, and what I learned."
LLMS_PATHS = "Files: catalog/<id>.yml, learnings/<id>.md, else references/<heading>/<id>.yml."
LLMS_MORE = (
    "A learning's name states its finding. "
    "Bookmarked and skipped references are only in index.json."
)
TIMESTAMP_TAG = "tag:yaml.org,2002:timestamp"
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
FINAL_DOT_RE = re.compile(r"(?<!\.)\.$")


class _Loader(yaml.SafeLoader):
    """Safe loader that leaves dates as strings so the schema can check them."""


_Loader.yaml_implicit_resolvers = {
    first: [(tag, rx) for tag, rx in resolvers if tag != TIMESTAMP_TAG]
    for first, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
}


@dataclass(frozen=True)
class Entry:
    """One catalog, reference or learning entry."""

    kind: str
    id: str
    path: str
    data: dict
    body: str = ""

    @property
    def title(self) -> str:
        """Display title."""
        return self.data["title"]

    @property
    def lifecycle(self) -> str:
        """Lifecycle, active unless the entry says otherwise."""
        return self.data.get("lifecycle", "active")

    @property
    def summary(self) -> str:
        """One-line summary for the index."""
        if self.kind == "catalog":
            return " ".join(self.data["summary"].split())
        if self.kind == "reference":
            return shorten(first_sentence(self.data["take"]), SUMMARY_MAX)
        return shorten(first_sentence(_first_paragraph(self.body)), SUMMARY_MAX)


def _validator(kind: str) -> Draft202012Validator:
    schema = json.loads((REPO / "schemas" / f"{kind}.json").read_text(encoding="utf-8"))
    return Draft202012Validator(schema)


def first_sentence(text: str) -> str:
    """Return the first sentence of text with whitespace collapsed."""
    text = " ".join(text.split())
    match = re.match(r".+?[.!?](?=\s|$)", text)
    return match.group(0) if match else text


def shorten(text: str, cap: int) -> str:
    """Cut text to at most cap characters at a word boundary."""
    if len(text) <= cap:
        return text
    return text[: max(cap - 3, 0)].rsplit(" ", 1)[0].rstrip(",;:") + "..."


def _first_paragraph(body: str) -> str:
    for block in re.split(r"\n\s*\n", body.strip()):
        if block and not block.startswith(("#", "|", "```", "-", ">", "<", "!")):
            return block
    return ""


def split_frontmatter(text: str) -> tuple[str | None, str]:
    """Split a Markdown file into its YAML frontmatter and body."""
    match = re.match(r"---\n(.*?)\n---\n?(.*)\Z", text, re.DOTALL)
    return (match.group(1), match.group(2)) if match else (None, text)


def _rel(root: Path, path: Path) -> str:
    return path.relative_to(root).as_posix()


def _files(root: Path, kind_dir: str, depth: int, problems: list[str]) -> list[Path]:
    base = root / kind_dir
    if not base.is_dir():
        return []
    found = sorted(p for p in base.rglob("*") if p.is_file() and p.name != ".gitkeep")
    for path in found:
        if len(path.relative_to(base).parts) != depth:
            problems.append(f"{_rel(root, path)}: wrong folder depth for {kind_dir}/")
    return [p for p in found if len(p.relative_to(base).parts) == depth]


def _schema_problems(kind: str, rel: str, data: object) -> list[str]:
    errors = sorted(_validator(kind).iter_errors(data), key=lambda e: list(map(str, e.path)))
    return [f"{rel}: {'.'.join(map(str, e.path)) or '(entry)'}: {e.message}" for e in errors]


def _date_problems(rel: str, data: dict) -> list[str]:
    value = data.get("checked")
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        return []
    try:
        date.fromisoformat(value)
    except ValueError:
        return [f"{rel}: checked: {value!r} is not a real date"]
    return []


def _load_yaml(path: Path) -> tuple[object, str | None]:
    try:
        return yaml.load(path.read_text(encoding="utf-8-sig"), Loader=_Loader), None
    except (yaml.YAMLError, UnicodeDecodeError) as exc:
        return None, f"cannot parse: {' '.join(str(exc).split())}"


def _yaml_entry(root: Path, path: Path, kind: str, problems: list[str]) -> Entry | None:
    rel = _rel(root, path)
    if path.suffix != ".yml":
        problems.append(f"{rel}: expected a .yml file")
        return None
    data, error = _load_yaml(path)
    if error:
        problems.append(f"{rel}: {error}")
        return None
    found = _schema_problems(kind, rel, data)
    if found:
        problems.extend(found)
        return None
    found = _date_problems(rel, data)
    if data["id"] != path.stem:
        found.append(f"{rel}: id {data['id']!r} does not match file name {path.stem!r}")
    if kind == "reference" and path.parent.name != data["topics"][0]:
        found.append(
            f"{rel}: folder {path.parent.name!r} is not the first topic {data['topics'][0]!r}"
        )
    problems.extend(found)
    return None if found else Entry(kind, data["id"], rel, data)


def _learning_entry(root: Path, path: Path, problems: list[str]) -> Entry | None:
    rel = _rel(root, path)
    if path.suffix != ".md":
        problems.append(f"{rel}: expected a .md file")
        return None
    if not ID_RE.match(path.stem):
        problems.append(f"{rel}: file name {path.stem!r} is not a valid id")
        return None
    try:
        text = path.read_text(encoding="utf-8-sig")
    except UnicodeDecodeError as exc:
        problems.append(f"{rel}: cannot read: {exc}")
        return None
    head, body = split_frontmatter(text)
    if head is None:
        problems.append(f"{rel}: no YAML frontmatter")
        return None
    try:
        data = yaml.load(head, Loader=_Loader)
    except yaml.YAMLError as exc:
        problems.append(f"{rel}: cannot parse frontmatter: {' '.join(str(exc).split())}")
        return None
    found = _schema_problems("learning", rel, data)
    if not found:
        found = _date_problems(rel, data)
    problems.extend(found)
    if found:
        return None
    return Entry("learning", path.stem, rel, data, body)


def load_entries(root: Path) -> tuple[list[Entry], list[str]]:
    """Return every valid entry under root and one line per problem found."""
    problems: list[str] = []
    entries: list[Entry] = []
    for path in _files(root, "catalog", 1, problems):
        entries.append(_yaml_entry(root, path, "catalog", problems))
    for path in _files(root, "references", 2, problems):
        entries.append(_yaml_entry(root, path, "reference", problems))
    for path in _files(root, "learnings", 1, problems):
        entries.append(_learning_entry(root, path, problems))
    entries = [e for e in entries if e is not None]
    problems.extend(_integrity_problems(entries))
    return entries, sorted(problems)


def _integrity_problems(entries: list[Entry]) -> list[str]:
    problems: list[str] = []
    seen: dict[tuple[str, str], str] = {}
    for entry in entries:
        key = (entry.kind, entry.id)
        if key in seen:
            problems.append(
                f"{entry.path}: duplicate {entry.kind} id {entry.id!r} (also {seen[key]})"
            )
        seen[key] = seen.get(key, entry.path)
    ref_ids = {e.id for e in entries if e.kind == "reference"}
    for entry in entries:
        target = entry.data.get("superseded_by")
        if target and target not in ref_ids:
            problems.append(f"{entry.path}: superseded_by {target!r} is not a reference id")
    return problems


def _listed(entries: list[Entry]) -> list[Entry]:
    shown = [e for e in entries if e.lifecycle not in HIDDEN_LIFECYCLES]
    return sorted(shown, key=lambda e: (KINDS.index(e.kind), e.id))


def _tags(entry: Entry) -> list[str]:
    return entry.data["topics" if entry.kind == "reference" else "tags"]


def render_index(entries: list[Entry]) -> str:
    """Return the text of index.json for these entries, one entry per line."""
    rows = [
        json.dumps(
            {
                "kind": e.kind,
                "id": e.id,
                "title": e.title,
                "summary": e.summary,
                "path": e.path,
                "tags": _tags(e),
            },
            sort_keys=True,
            ensure_ascii=False,
            separators=(",", ":"),
        )
        for e in _listed(entries)
    ]
    return '{"entries":[\n' + ",\n".join(rows) + "\n]}\n" if rows else '{"entries":[]}\n'


def _topic(entry: Entry) -> str:
    return entry.data["topics"][0]


def _llms_line(entry: Entry, cap: int) -> str:
    if not cap or entry.kind == "learning":
        return entry.id
    return f"{entry.id}: {FINAL_DOT_RE.sub('', shorten(entry.summary, cap))}"


def _in_llms(entry: Entry) -> bool:
    return entry.kind != "reference" or entry.data.get("status") not in LLMS_HIDDEN_STATUSES


def _llms(entries: list[Entry], cap: int) -> str:
    listed = [e for e in _listed(entries) if _in_llms(e)]
    groups = [
        ("catalog", [e for e in listed if e.kind == "catalog"]),
        ("learnings", [e for e in listed if e.kind == "learning"]),
    ]
    refs = sorted((e for e in listed if e.kind == "reference"), key=lambda e: (_topic(e), e.id))
    groups += [(t, list(g)) for t, g in groupby(refs, key=_topic)]
    lines = ["# Atlas", f"> {LLMS_SUMMARY} {LLMS_PATHS} {LLMS_MORE}"]
    for heading, rows in groups:
        if rows:
            lines += [f"## {heading}", *(_llms_line(e, cap) for e in rows)]
    return "\n".join(lines) + "\n"


def render_llms(entries: list[Entry]) -> str:
    """Return the text of llms.txt, keeping the longest summaries that fit the size limit."""
    for cap in LLMS_CAPS:
        text = _llms(entries, cap)
        if len(text.encode("utf-8")) < LLMS_LIMIT:
            return text
    return text


def _generated_problems(root: Path, name: str, expected: str) -> list[str]:
    path = root / name
    if not path.is_file():
        return [f"{name}: missing; run `python -m atlas.cli index`"]
    if path.read_bytes() != expected.encode("utf-8"):
        return [f"{name}: stale; run `python -m atlas.cli index`"]
    return []


def check(root: Path) -> list[str]:
    """Return one line per problem in the entries, index.json and llms.txt."""
    entries, problems = load_entries(root)
    if problems:
        return problems
    problems += _generated_problems(root, "index.json", render_index(entries))
    problems += _generated_problems(root, "llms.txt", render_llms(entries))
    llms = root / "llms.txt"
    if llms.is_file() and llms.stat().st_size >= LLMS_LIMIT:
        problems.append(f"llms.txt: {llms.stat().st_size} bytes, limit is under {LLMS_LIMIT}")
    return problems


def write_index(root: Path, entries: list[Entry]) -> None:
    """Write index.json and llms.txt under root."""
    (root / "index.json").write_bytes(render_index(entries).encode("utf-8"))
    (root / "llms.txt").write_bytes(render_llms(entries).encode("utf-8"))
