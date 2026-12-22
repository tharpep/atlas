"""Fixtures that build throwaway Atlas repos under tmp_path."""

import json
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

import pytest

from atlas.cli import main

CATALOG = {
    "id": "widget",
    "title": "Widget",
    "kind": "tool",
    "summary": "A small widget that does one thing.",
    "repo": "https://example.com/widget",
    "docs": "README.md",
    "lifecycle": "active",
    "checked": "2026-12-01",
    "used_by": [],
    "tags": ["demo"],
}
REFERENCE = {
    "id": "gadget",
    "title": "Gadget",
    "url": "https://example.com/gadget",
    "kind": "service",
    "topics": ["agents", "tracing"],
    "status": "reference",
    "checked": "2026-11-20",
    "take": "A gadget worth a look. It has a second sentence.",
    "applies_to": ["demo"],
}
LEARNING = {
    "title": "Measure first",
    "status": "adopted",
    "checked": "2026-11-30",
    "tags": ["method"],
}
LEARNING_BODY = "Measure before you tune. A second sentence follows.\n"


def render_yaml(data: dict) -> str:
    """Render a flat entry as YAML, one key per line, values as JSON-style flow."""
    return "".join(f"{key}: {json.dumps(value)}\n" for key, value in data.items())


def render_learning(data: dict, body: str = LEARNING_BODY) -> str:
    """Render a learning with YAML frontmatter."""
    return f"---\n{render_yaml(data)}---\n\n{body}"


@dataclass
class Repo:
    """A temporary Atlas repo with helpers to add entries and run the CLI."""

    root: Path
    capsys: pytest.CaptureFixture[str]

    def write(self, rel: str, text: str) -> Path:
        """Write text to a repo-relative path, creating folders."""
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="\n")
        return path

    def catalog(self, name: str = "widget", **overrides: object) -> Path:
        """Add a catalog entry; the id defaults to the file name."""
        data = {**CATALOG, "id": name, "title": name.title(), **overrides}
        data = {k: v for k, v in data.items() if v is not None}
        return self.write(f"catalog/{name}.yml", render_yaml(data))

    def reference(
        self, name: str = "gadget", folder: str | None = None, **overrides: object
    ) -> Path:
        """Add a reference entry in the folder named after its first topic."""
        data = {**REFERENCE, "id": name, "title": name.title(), **overrides}
        data = {k: v for k, v in data.items() if v is not None}
        folder = folder or data["topics"][0]
        return self.write(f"references/{folder}/{name}.yml", render_yaml(data))

    def learning(self, name: str = "measure-first", **overrides: object) -> Path:
        """Add a learning with frontmatter."""
        data = {**LEARNING, **overrides}
        data = {k: v for k, v in data.items() if v is not None}
        return self.write(f"learnings/{name}.md", render_learning(data))

    def run(self, *args: str) -> tuple[int, str]:
        """Run the CLI against this repo; return the exit code and stdout plus stderr."""
        self.capsys.readouterr()
        code = main(["--root", str(self.root), *args])
        captured = self.capsys.readouterr()
        return code, captured.out + captured.err

    def index(self) -> None:
        """Generate index.json and llms.txt, failing the test if that does not exit 0."""
        code, output = self.run("index")
        assert code == 0, output

    def check(self) -> tuple[int, str]:
        """Run `atlas check`."""
        return self.run("check")


@pytest.fixture
def make_repo(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> Callable[[], Repo]:
    """Return a factory for an empty repo."""

    def build() -> Repo:
        return Repo(tmp_path, capsys)

    return build


@pytest.fixture
def empty_repo(make_repo: Callable[[], Repo]) -> Repo:
    """A repo with no entries."""
    return make_repo()


@pytest.fixture
def valid_repo(empty_repo: Repo) -> Repo:
    """A repo with one entry of each kind and a current index."""
    empty_repo.catalog()
    empty_repo.reference()
    empty_repo.learning()
    empty_repo.index()
    return empty_repo
