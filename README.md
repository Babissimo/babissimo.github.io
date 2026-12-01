# babissimo.net

The Quarto source for [babissimo.net](https://babissimo.net). Every push to `main` runs `.github/workflows/publish.yml`, which renders the site into the `gh-pages` branch, and GitHub Pages serves that branch.

## Writing from Obsidian

Posts are written in Al's Obsidian notes, and `blog/posts/` here is the notes' `blog/posts/`. babapi, the home server, keeps a clone whose `blog/posts/` is that folder, and commits and pushes whatever changes in it, as `babapi`, straight to `main` (the homeserver repository's README, §Blog). Before pushing it renders what it is about to commit, with the Quarto version `publish.yml` pins, and holds back anything that wouldn't build. It also pulls changes made here into the notes, so a post can be edited in a PR too; while one is edited both here and in the notes, babapi stops and says so in the notes. Rough drafts stay in the notes' `blog/_drafts/`, which babapi's preview (below) shows as posts and nothing else builds. `Blog guide.md` beside them in the notes is the writer's guide.

### A post

A post is a folder named for its URL, holding one note, named as Obsidian likes, and its images: `why-i-created-a-website/Why I created a website.md`, with the images in `attachments/` beside it, is published at `/blog/posts/why-i-created-a-website/` by `blog/posts/_metadata.yml`. Renaming the folder moves the post and breaks links to it. `tools/check-posts.py` runs before every render, and on babapi before it commits, and stops when a folder holds two pages, a page sits directly in `blog/posts/`, or a folder isn't named in lowercase letters, digits and hyphens.

`draft: true` in the front matter keeps a post in `blog/posts/` off the site and out of this repository: babapi never commits it, and shows it on its preview instead, a render with `--profile preview` (`_quarto-preview.yml`, `_environment-preview`) that it serves to Al's devices alone. In the preview, drafts appear as if live, links to them work, and the blog is linked from the rest of the site. Deleting the line publishes the post. A draft that reaches this repository some other way renders as an empty page, out of the listing, feed and search, and links to it print as text.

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
| `image: "[[cover.jpg]]"` in the front matter | the picture shown when the post is shared, resolved like `![[embeds]]`; one that finds no file fails the render. Quarto reads `image:` before filters run, so `tools/front-matter-images.py` fixes it after the render |

### The title block

A post's `image:` is also its cover, shown under the title block by `tools/cover-image.lua`; `image-alt:` describes it, and `cover-image: false` leaves it out. Its `description:` is what shared links and search results show, and is hidden on the page, where the opening paragraph does that job; without one, `tools/share-descriptions.py` uses the opening paragraph, cut to about 200 characters. A page that isn't a post and has no description of its own shares with the site's, `website: open-graph: description:` in `_quarto.yml`. `subtitle:` is an optional tagline under the title, on the page alone. An empty `subtitle:` or `description:` fails the render, so leave the line out instead.

The repository is public: `%%comments%%` stay off the site but can be read on GitHub.
