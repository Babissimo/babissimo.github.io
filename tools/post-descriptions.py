#!/usr/bin/env python3
"""Give a post with no `description:` its opening paragraph as one.

The description is what a shared link and a search result show under the
title; on the post page itself custom.scss hides it, as the opening paragraph
already introduces the post. Without one, Quarto gives a post the site's own
description, so this puts the first paragraph of the post's text, as plain
text and cut to about 200 characters, in its description, og:description and
twitter:description instead.

A filter cannot do this: Quarto writes og:description from the front matter
before filters run. Wired up via `post-render` in _quarto.yml.
"""

import html
import pathlib
import re
import sys
from html.parser import HTMLParser

SITE = pathlib.Path(__file__).resolve().parent.parent / "_site"
LIMIT = 200

POST = re.compile(r'<body\b[^>]*\bclass="[^"]*\bpost\b')
GIVEN = re.compile(r'<div class="description">')
META = re.compile(r'(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*(")')
HEAD_END = "</head>"
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


class Opening(HTMLParser):
    """The text of the first paragraph of the post's own text: one in the
    document's content, after the title block, inside nothing but Quarto's
    heading sections, so not a callout, quote, figure or footnote."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.stack: list[tuple[str, bool]] = []  # (tag, is a footnote reference)
        self.content = None  # depth of <main id="quarto-document-content">
        self.after_header = False
        self.para = None  # depth of the paragraph being read
        self.text: list[str] = []
        self.found: str | None = None

    def handle_starttag(self, tag, attrs):
        if self.found is not None or tag in VOID:
            return
        a = dict(attrs)
        self.stack.append((tag, "footnote-ref" in (a.get("class") or "")))
        depth = len(self.stack)
        if tag == "main" and a.get("id") == "quarto-document-content":
            self.content = depth
        elif (tag == "p" and self.content and self.after_header and self.para is None
              and all(t == "section" for t, _ in self.stack[self.content:-1])):
            self.para, self.text = depth, []

    def handle_endtag(self, tag):
        if self.found is not None or tag in VOID or tag not in (t for t, _ in self.stack):
            return  # a stray end tag closes nothing
        while self.stack[-1][0] != tag:
            self.stack.pop()  # elements left open, as HTML allows
        depth = len(self.stack)
        self.stack.pop()
        if tag == "header" and self.content and depth == self.content + 1:
            self.after_header = True
        if self.para == depth:
            self.para = None
            text = " ".join("".join(self.text).split())
            if text:
                self.found = text

    def handle_data(self, data):
        if self.para is not None and not any(note for _, note in self.stack):
            self.text.append(data)


def opening(page: str) -> str | None:
    parser = Opening()
    parser.feed(page)
    return parser.found


def shorten(text: str) -> str:
    if len(text) <= LIMIT:
        return text
    cut = text[:LIMIT].rsplit(" ", 1)[0].rstrip(" ,;:—–-")
    return cut + "…"


def main() -> int:
    if not SITE.is_dir():
        print(f"post-descriptions: no {SITE}, nothing to do", file=sys.stderr)
        return 0

    changed = 0
    for path in sorted(SITE.rglob("*.html")):
        if "site_libs" in path.parts:
            continue
        page = path.read_text(encoding="utf-8")
        if not POST.search(page) or GIVEN.search(page):
            continue
        text = opening(page)
        if not text:
            continue  # a draft outside the preview renders empty
        value = html.escape(shorten(text), quote=True)
        page, n = META.subn(lambda m: m.group(1) + value + m.group(2), page)
        if 'name="description"' not in page:
            page = page.replace(HEAD_END, f'<meta name="description" content="{value}">\n{HEAD_END}', 1)
        path.write_text(page, encoding="utf-8")
        changed += 1

    print(f"post-descriptions: described {changed} post(s) by their opening paragraph")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
