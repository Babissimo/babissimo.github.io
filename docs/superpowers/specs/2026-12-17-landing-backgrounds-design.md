# Landing backgrounds: design

**Date:** 2026-12-17
**Status:** Approved

## Intent

The landing page always plays the same filmed sea. Each load, a refresh
included, should instead show a different background from a small set that
can grow. The sea stays in
the set. The first new one is a field of rounded cells: a power diagram whose
seeds drift, repel one another and swell and shrink, with the visitor's pointer
as one of the seeds. Holding the pointer down draws every cell in, heats the
pointer's cell and ends in a blast.

The behaviour was settled in a throwaway study, kept beside this document as
`2026-12-17-landing-backgrounds-study.html` (open it straight from disk). Its
controls are for tuning only; the defaults it now opens with are the agreed
look and feel, and §4.4 lists them.

## Goals

- A different background on every load, a refresh included, from a registry
  that takes new entries without touching the others.
- The cells background as the study has it, filling the viewport behind the
  landing chart.
- The name drawn over the cells' colour but under the lines between them.
- Both backgrounds follow the site's light and dark themes, including a switch
  made while the page is open.
- A page that costs nothing for a background it did not pick: no video download
  when the cells are chosen, no cells script when the sea is.

## Non-goals

- Backgrounds on any page but the landing page. The 404 page shares the
  landing styles but keeps its plain paper.
- Letting the visitor choose or pin a background, beyond the test override in
  §3.
- Any of the study's controls on the site.

## Anti-goals

- A background that makes the name hard to read.
- A page that runs hot on a phone or drains a laptop battery while it sits in a
  background tab.
- Motion for a visitor who has asked for reduced motion.

## Constraints

- The site is Quarto, published to GitHub Pages: static files only.
- Light and dark are two compiled stylesheets. Quarto swaps them and marks the
  body `quarto-light` or `quarto-dark`; there is no `data-theme`.
- Palette values live in `custom.scss` and `custom-dark.scss` (mirroring
  `_brand.yml`). Nothing outside them may restate a site colour.
- Fonts are self-hosted as Latin-subset woff2 with their OFL text in
  `assets/fonts/`; nothing is fetched from Google.
- The name is the SVG chart in `index.qmd`, laid on a curve that
  `assets/swell.js` moves. It stays SVG, so it keeps its label, and over the
  sea its swell (§5).

## 1. Approaches

### 1.1 Putting the name between the cells and their lines

The study drew the name into the cells shader as a texture. On the site the
name is a moving SVG, which no shader can sit around.

- **Name drawn into the shader** from a canvas texture, as the study did. One
  draw call, but the name would be laid out twice, in canvas over the cells
  and in SVG over the sea, and the two would drift apart.
- **Lines drawn twice** (chosen). The cells canvas sits below the chart and
  draws everything. A second canvas, the same size and position, sits above the
  chart and draws only the gaps and the light effects (glow, shockwave, flash)
  as transparent paper over it, clipped with a scissor test to the chart's
  box. The SVG is untouched, and the extra cost is a strip of the screen.
- **SVG mask over the name** cut from the cell edges: needs the cell geometry
  on the CPU each frame, which the per-pixel shader exists to avoid.

### 1.2 Choosing the background

- **Server-side or build-time choice**: impossible on a static host, and a
  build-time pick would be the same for everyone until the next render.
- **Script in the page** (chosen): a short inline script picks before first
  paint and loads only the chosen background's assets.

## 2. Layout and layering

From back to front:

1. The background layer: a fixed, viewport-sized `.backdrop` holding either
   the sea (video plus its paper wash, as now) or the cells canvas.
2. The landing chart (name and anchor), unchanged.
3. For the cells only, the lines canvas: fixed, viewport-sized, and
   `pointer-events: none`, so it registers with the cells canvas pixel for
   pixel and shares its screen-shake transform.
4. Navbar and footer, frosted as they are over the sea today. The paper wash
   (`.sea::after`) belongs to the sea alone; the cells have none.

The `filmed` body class comes off the front matter. The picker sets
`data-backdrop="sea"` or `data-backdrop="cells"` on `<html>`, and the styles
for the frost and each background key off that.

## 3. Picker

- A script in the head of `index.qmd`, run before the body paints, sets
  `data-backdrop`. It chooses at random among the backgrounds other than the
  one shown last, which it keeps in `localStorage`, so every load changes the
  background; with two, they alternate. Where storage is refused, the choice
  is simply random.
- `?backdrop=sea` or `?backdrop=cells` forces one for that load, for testing
  and for sending someone a particular look. It is removed from the address
  at once, so a refresh moves on as usual. An unknown value is ignored.
- The cells enter the draw only when the browser has `WebGL2RenderingContext`.
  If the cells module then cannot get a context, it hands over to the sea, as
  if the sea had been picked.
- The sea's `<video>` is built by script only once the sea is chosen, keeping
  today's reduced-motion handling (no autoplay, no preload, poster only).
- The cells module (`assets/backdrops/cells.js`) is loaded with a dynamic
  `import()` only once the cells are chosen.
- Without script, the page shows the sea's poster still under its wash.

## 4. Cells background

### 4.1 Rendering

As the study: WebGL2, one full-screen triangle, a fragment shader that finds
each pixel's power-diagram cell (nearest seed by `|p − x|² − w`), rounds the
corners with a smooth minimum over the distances to the cell's edges, and
insets each cell by half the gap, anti-aliased over ±0.75 px. Device pixel
ratio capped at 1.5. `powerPreference: "low-power"`.

The lines canvas (§1.1) runs the same shader with a flag that outputs paper,
glow, shockwave and flash with their alpha, and transparent elsewhere.

### 4.2 Simulation

As the study, on the CPU: fixed 1/120 s steps with an accumulator, pairwise
repulsion `G·m_j/r³` with softening, walls that repel like a row of seeds,
exponential drag and a soft tanh speed cap. The world takes the viewport's
aspect ratio; a resize rescales positions rather than reseeding.

Each seed's mass is `1 + a·f(t)`, with `f` drawn per seed from sine, sum and
product (the study's mixed population).

### 4.3 Pointer

- Mouse: the pointer's cell follows the pointer on a critically damped spring.
- Touch: a tap draws the cell towards the tap point on the same spring.
- Press and hold (mouse or touch) charges: the pull, the white-hot or, in
  light mode, black-hot ramp, the shake, then the blast and the burnt-out
  cell, exactly as the study. Nothing further happens until release.
- A press that starts on a link, button or the navbar does not charge.
  `contextmenu` is suppressed only while a charge is running, so a long press
  on a phone does not open a menu mid-charge.
- Over the cells, `main.content` takes `touch-action: none` and no text
  selection or callout, so a hold does not turn into a pan or a selection and
  cancel. The navbar and footer keep the default, and on a phone, where the
  stacked footer runs past the viewport, they are what scrolls the page.
- With no pointer on the page, the cell rests at the centre.

### 4.4 Settled values

From the study's defaults:

| | |
|---|---|
| Seeds | 24 |
| Gap / corner radius | 6 / 14 CSS px |
| Size from mass | 0.6 |
| Tint | 2.5× |
| Colours | ink and ochre, two shades each; oxblood is the pointer's cell |
| Mass swing `a` | 0.6 |
| Periods | 6–16 s, tempo 1× |
| Push / drag | 1× / 1.6 per s |
| Follow | spring, τ ≈ 0.35 s |
| Cursor room / pull | 0.16 / 1.5× |
| Charge / shake / blast | 4 s / 1× / 1.5× |
| Endings | all seven on: implode, kick, shockwave, flash, shards, quake, ash |

The gap and corner radius were tuned on a panel about 1000 px wide; the
builder checks them full-screen at desktop and phone widths and scales them
with the viewport if they look thin.

### 4.5 Colour

- `custom.scss` exposes the palette the module needs as custom properties on
  `body.landing` (`--paper`, `--rule`, `--ink`, `--oxblood`, `--buoy-ochre`,
  and the other buoys for later sets). Each theme's stylesheet compiles its own
  values, so the module reads them with `getComputedStyle` and never restates
  a colour.
- The heat, glow, flash and ash ramps are effect colours rather than site
  palette, and live in the module, one set per theme. Light runs dark (charge
  to black, shadow glow, dark flash, bleached ash); dark runs light.
- A `MutationObserver` on the body's class list rereads the palette when
  Quarto switches theme.

### 4.6 Motion and cost

- Under `prefers-reduced-motion` the cells hold a single still frame (seeded,
  then warmed up off-screen), with the pointer's cell at rest and no pointer
  response. A change to the setting mid-visit starts or stops the motion, as
  `swell.js` does.
- The loop runs on `requestAnimationFrame`, so it stops in a background tab;
  frame time is capped as in `swell.js`, so the field resumes where it left off.
- If the frame time stays above budget, the module drops its pixel ratio (1.5,
  then 1, then 0.75) and keeps the lower one.

## 5. Lettering

Each background carries its own face for the name. Over the sea it stays
Fraunces italic on its swelling curve, as now. Over the cells it is Cormorant
Garamond light italic, lettered on a level line and still: the cells have no
water to swell. The face follows `data-backdrop`, and `swell.js` rereads it,
so a fallback from the cells to the sea brings the curve and swell back.
Cormorant is self-hosted like the others (Latin subset, italic 300, with its
OFL), and only the cells background asks for it. It is set at 0.3 em tracking
against Fraunces' 0.36 em. The 404 numeral stays Fraunces.

## Left to the builder

- Module and file structure within `assets/backdrops/`, and how the registry
  is written down.
- Sizing the Cormorant name and placing its level line within the 1000-unit
  viewBox.
- The frame-time budget and how many frames it must miss before the pixel
  ratio drops.
- Whether the gap and corner radius scale with the viewport (§4.4).

## Checks

In the browser preview, for each background forced by `?backdrop=`: both
themes, a theme switch mid-visit, reduced motion on and off, a phone-sized
viewport with touch, a full charge to the blast, no console errors, and in the
network log no request for `sea.mp4` when the cells are showing, nor for
`cells.js` when the sea is.
