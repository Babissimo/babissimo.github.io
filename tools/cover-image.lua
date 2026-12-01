-- Show a post's `image:` as a cover picture at the top of the post, under the
-- title block. Switched on for blog posts by `cover-image: true` in
-- blog/posts/_metadata.yml; a post sets `cover-image: false` to go without.
--
-- `image: "[[cover.jpg]]"`, as Obsidian writes a link property, becomes an
-- `![[cover.jpg]]` embed, which tools/obsidian.lua then resolves, so this runs
-- just before it. `image-alt:` is the picture's alt text.

local function target(image)
  local text = pandoc.utils.stringify(image)
  local link = text:match("^!?%[%[(.-)%]%]$")
  if link then return (link:match("^[^|#]*")), true end
  return text, false
end

function Pandoc(doc)
  local meta = doc.meta
  if not meta.image or meta["cover-image"] ~= true then return nil end
  local src, wiki = target(meta.image)
  if src == "" then return nil end
  local alt = meta["image-alt"] and pandoc.utils.stringify(meta["image-alt"]) or ""
  local image
  if wiki then
    -- An embed's label is its alt text, which obsidian.lua sets from it.
    image = pandoc.Image(pandoc.Inlines(alt), src, "", pandoc.Attr("", { "cover-image", "wikilink" }))
  else
    image = pandoc.Image({}, src, "", pandoc.Attr("", { "cover-image" }, alt ~= "" and { alt = alt } or {}))
  end
  doc.blocks:insert(1, pandoc.Para { image })
  return doc
end
