"""The kit file map in the app starter matches the registry."""

import json
import re
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
KIT = REPO_ROOT / "starters/app/template/scripts/kit.mjs.jinja"
REGISTRY = REPO_ROOT / "starters/registry/registry.json"

JINJA_BLOCK = re.compile(r"^\s*\{%.*%\}\s*$", re.MULTILINE)
ENTRY = re.compile(r'^\s*(?:"([\w-]+)"|([\w-]+)):\s*(.+?),?\s*$', re.MULTILINE)


def kit_source() -> str:
    """Return kit.mjs.jinja with its `{% %}` lines dropped, so every optional item counts."""
    return JINJA_BLOCK.sub("", KIT.read_text(encoding="utf-8"))


def block(source: str, opener: str) -> str:
    """Return the text between `opener` and the closing `];` or `};` at line start."""
    start = source.index(opener) + len(opener)
    end = re.compile(r"^[\]}];", re.MULTILINE).search(source, start)
    assert end, f"no closing line after {opener!r}"
    return source[start : end.start()]


def parse_items(source: str) -> list[str]:
    """Return the names in the `items` array, in order."""
    return [m.group(1) for m in re.finditer(r'"([^"]+)"', block(source, "const items = ["))]


def parse_files(source: str) -> dict[str, list[str]]:
    """Return the `files` map, a plain object literal of string arrays."""
    parsed: dict[str, list[str]] = {}
    for key_quoted, key_bare, value in ENTRY.findall(block(source, "const files = {")):
        key = key_quoted or key_bare
        assert key not in parsed, f"{key} appears twice in the files map"
        assert value.startswith("[") and value.endswith("]"), f"{key}: unreadable value {value!r}"
        parsed[key] = re.findall(r'"([^"]*)"', value)
    return parsed


def installed_paths(item: dict) -> set[str]:
    """Return where shadcn writes an item's files in an app.

    A file with a `target` such as `@components/system/tone.ts` lands in `src/` under
    the alias, as `src/components/system/tone.ts`. A file without one lands at its own
    registry path, which already starts with `src/`.
    """
    paths = set()
    for file in item.get("files", []):
        target = file.get("target")
        paths.add(f"src/{target.removeprefix('@')}" if target else file["path"])
    return paths


def registry_items() -> dict[str, dict]:
    return {
        item["name"]: item for item in json.loads(REGISTRY.read_text(encoding="utf-8"))["items"]
    }


def test_parser_reads_the_kit() -> None:
    source = kit_source()
    items, files = parse_items(source), parse_files(source)
    assert len(items) > 1
    assert len(files) > 1
    assert all(path.startswith("src/") for paths in files.values() for path in paths)


def test_every_item_is_in_the_registry() -> None:
    unknown = set(parse_items(kit_source())) - set(registry_items())
    assert not unknown, f"kit.mjs lists items the registry lacks: {sorted(unknown)}"


def test_every_item_has_a_file_entry() -> None:
    source = kit_source()
    missing = set(parse_items(source)) - set(parse_files(source))
    assert not missing, f"kit.mjs lists items with no files entry: {sorted(missing)}"


def test_every_file_entry_is_an_item() -> None:
    source = kit_source()
    extra = set(parse_files(source)) - set(parse_items(source))
    assert not extra, f"kit.mjs has files entries for items it never installs: {sorted(extra)}"


def test_items_have_no_duplicates() -> None:
    items = parse_items(kit_source())
    assert len(items) == len(set(items))


def test_file_lists_match_the_registry() -> None:
    source = kit_source()
    registry = registry_items()
    files = parse_files(source)
    drift = {
        name: {"kit": sorted(files[name]), "registry": sorted(installed_paths(registry[name]))}
        for name in parse_items(source)
        if name in files
        and name in registry
        and set(files[name]) != installed_paths(registry[name])
    }
    assert not drift, f"kit.mjs file map differs from registry.json: {drift}"
