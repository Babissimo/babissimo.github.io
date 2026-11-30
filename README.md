# babissimo.net

The Quarto source for [babissimo.net](https://babissimo.net). Every push to `main` runs `.github/workflows/publish.yml`, which renders the site into the `gh-pages` branch, and GitHub Pages serves that branch.

## Writing from Obsidian

Posts are written in Al's Obsidian notes, and `blog/posts/` here is the notes' `blog/posts/`. babapi, the home server, keeps a clone whose `blog/posts/` is that folder, and commits and pushes whatever changes in it, as `babapi`, straight to `main` (the homeserver repository's README, §Blog). It also pulls changes made here into the notes, so a post can be edited in a PR too; while one is edited both here and in the notes, babapi stops and says so in the notes. Drafts stay in the notes' `blog/_drafts/` and never reach this repository. `Blog guide.md` beside them in the notes is the writer's guide.

### A post

A post is a folder named for its URL, holding one note, named as Obsidian likes, and its images: `why-i-created-a-website/Why I created a website.md`, with the images in `attachments/` beside it, is published at `/blog/posts/why-i-created-a-website/` by `blog/posts/_metadata.yml`. Renaming the folder moves the post and breaks links to it. `tools/check-posts.py` runs before every render, and on babapi before it commits, and stops when a folder holds two pages, a page sits directly in `blog/posts/`, or a folder isn't named in lowercase letters, digits and hyphens.

`draft: true` in the front matter keeps a post in `blog/posts/` off the site: Quarto renders it as an empty page and leaves it out of the listing, feed and search.

### What carries over

`tools/obsidian.lua` translates the Obsidian syntax that Pandoc would otherwise print verbatim:

| Obsidian | On the site |
|---|---|
| `> [!note] Title` callouts, folding included | Quarto callouts, with Obsidian's other types mapped onto note, tip, important and warning |
| `%%comments%%`, inline or across paragraphs | removed; outside a draft, one the filter cannot reach, such as in a table cell, fails the render |
| `==highlights==` | highlighted text |
| `[[wikilinks]]`, with aliases and `#headings` | links to the page, showing its title when there is no alias; one to nothing, or to a draft, is plain text |
| `![[image.png]]`, sized with `\|200` | images; an embedded note becomes a link to it |
| ` ```mermaid ` blocks | diagrams in the site's colours |

The repository is public: `%%comments%%` stay off the site but can be read on GitHub.
