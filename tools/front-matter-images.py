#!/usr/bin/env python3
"""Let `image:` in a page's front matter be an Obsidian wikilink.

Obsidian writes a property that links to a file as `image: "[[cover.jpg]]"`.
Quarto reads `image:` before any filter runs, so tools/obsidian.lua cannot
resolve it there: Quarto takes the brackets as part of the file name, writes
`<page's folder>/[[cover.jpg]]` into the page's og:image, the listing's
thumbnail and the feed, and leaves the file out of _site because it found none
by that name.

This resolves the link as obsidian.lua resolves `![[embeds]]` (beside the
note, then from the project root, then the one file whose path ends with it),
rewrites those URLs to the file, and copies the file into _site. A link that
resolves to nothing, to several files or to a page fails the render, as a
published post would otherwise share a broken picture.

Wired up via `post-render` in _quarto.yml, before clean-urls.py.
"""

import pathlib
import re
import shutil
import sys
from urllib.parse import quote

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = ROOT / "_site"
PAGES = {".md", ".qmd"}
TEXT = {".html", ".xml", ".json"}

# `image: "[[cover.jpg]]"`, quoted or not, with an optional `|alias`; the link
# as written, which Quarto copies into its URLs, then its target
IMAGE = re.compile(r"""^image:[ \t]*(["']?)(!?\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\])\1[ \t]*$""", re.M)
FRONT = re.compile(r"\A---[ \t]*\r?\n(.*?)\r?\n---[ \t]*$", re.S | re.M)

files: list[str] | None = None


def index_files() -> list[str]:
    """Every file in the project, as obsidian.lua sees them: no dot folders,
    and no top-level `_` folders, which are Quarto's own (`_site`, `_freeze`)."""
    found = []

    def walk(rel: pathlib.Path) -> None:
        for path in sorted((ROOT / rel).iterdir()):
            name = path.name
            if path.is_dir():
                if not name.startswith(".") and not (rel == pathlib.Path() and name.startswith("_")):
                    walk(rel / name)
            else:
                found.append((rel / name).as_posix())

    walk(pathlib.Path())
    return found


def resolve(here: str, target: str) -> str | None:
    """Obsidian's order: beside the note, from the root, then the one file
    whose path ends with the target."""
    global files
    if files is None:
        files = index_files()
    known = set(files)
    near = pathlib.PurePosixPath(here, target).as_posix()
    for candidate in (near, target):
        if candidate in known:
            return candidate
    tail = "/" + target
    matches = [f for f in files if f.endswith(tail)]
    return matches[0] if len(matches) == 1 else None


def pages() -> list[pathlib.Path]:
    return [p for p in ROOT.rglob("*")
            if p.suffix in PAGES and p.is_file()
            and not any(part.startswith((".", "_")) for part in p.relative_to(ROOT).parts)]


def main() -> int:
    if not SITE.is_dir():
        print(f"front-matter-images: no {SITE}, nothing to do", file=sys.stderr)
        return 0

    # Each page's `<folder>/[[target]]`, as Quarto writes it, and the file it means.
    links: dict[str, str] = {}
    broken = []
    for page in pages():
        front = FRONT.match(page.read_text(encoding="utf-8"))
        image = front and IMAGE.search(front.group(1))
        if not image:
            continue
        here = page.parent.relative_to(ROOT).as_posix()
        target = image.group(3).strip()
        path = resolve(here, target)
        if path is None or pathlib.PurePosixPath(path).suffix in PAGES:
            broken.append(f"{page.relative_to(ROOT)}: image [[{target}]]")
            continue
        # A page at the root has its link at the root too.
        links[("" if here == "." else here + "/") + image.group(2)] = path

    if not links and not broken:
        print("front-matter-images: no wikilinked images")
        return 0

    pattern = re.compile("|".join(re.escape(k) for k in sorted(links, key=len, reverse=True))) if links else None
    used: set[str] = set()
    changed = 0
    for out in SITE.rglob("*"):
        if out.suffix not in TEXT or "site_libs" in out.parts or not out.is_file() or pattern is None:
            continue
        original = out.read_text(encoding="utf-8")

        def swap(m: re.Match) -> str:
            used.add(links[m.group(0)])
            return quote(links[m.group(0)], safe="/")

        rewritten = pattern.sub(swap, original)
        if rewritten != original:
            out.write_text(rewritten, encoding="utf-8")
            changed += 1

    # A draft renders no image, so only the files a page now points at are copied.
    for path in sorted(used):
        dest = SITE / path
        if not dest.exists():
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / path, dest)

    print(f"front-matter-images: rewrote {changed} file(s), copied in {len(used)} image(s)")
    if broken:
        print("front-matter-images: these resolve to no file, or to several; "
              "name the file, or its path from the post's folder:\n  " + "\n  ".join(broken),
              file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
