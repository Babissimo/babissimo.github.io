# Landing backgrounds Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pick the landing page's background at random per load, from the filmed sea and a new field of power-diagram cells.

**Architecture:** A small blocking script in the landing page's head sets `data-backdrop` on `<html>` before paint and, once the DOM is ready, mounts the chosen background into `.backdrop`. The sea is built inline; the cells are an ES module loaded by dynamic `import()`, ported from the study, drawing a cells canvas under the chart and a lines canvas over it.

**Tech Stack:** Quarto, SCSS, plain browser JavaScript, WebGL2.

**Spec:** `docs/superpowers/specs/2026-12-17-landing-backgrounds-design.md` (with the study beside it)

## Global Constraints

- No colour restated outside `custom.scss` / `custom-dark.scss`, except the cells' effect ramps (spec §4.5).
- Fonts self-hosted, Latin subset woff2, OFL beside them in `assets/fonts/`.
- Theme is read from `body.quarto-dark` / `body.quarto-light`, never `data-theme`.
- Nothing fetched for a background that was not picked.
- The site has no JavaScript test harness; each task is verified in the browser preview (`quarto preview`), with the checks named in the task.

## Review Focus

- A theme switch mid-visit: the cells' paper, gaps and tints, and the lines canvas, all change together. Check in Task 2.
- A window resize, including a phone rotating: the canvases resize and the seeds keep their places relative to the viewport. Check in Task 2.
- A press on a navbar link: it navigates and does not charge. Check in Task 2.
- The cells fail to start (no WebGL2 context): the sea mounts instead, with no console error. Check in Task 2 by forcing a throw.
- Reduced motion switched on mid-visit: the cells freeze to a still frame; switched off, they resume. Check in Task 2.

---

### Task 1: Picker, sea backdrop and per-backdrop styles

**Files:**
- Create: `assets/backdrops/backdrop.js`
- Modify: `index.qmd` (front matter and the `.sea` block)
- Modify: `custom.scss` (landing block, about lines 505–535)

**Interfaces:**
- Produces: `<html data-backdrop="sea|cells">`; `<div class="backdrop" aria-hidden="true">` in `index.qmd`; cells modules export `mount(container: HTMLElement): void`, which throws if it cannot start.

- [ ] **Step 1:** `backdrop.js` runs blocking in the head. It reads `?backdrop=` and removes it from the address with `history.replaceState`, else picks at random from `["sea"]` plus `"cells"` when `"WebGL2RenderingContext" in window`, leaving out the one last remembered in `localStorage["backdrop"]`, and sets `data-backdrop`. Each background is remembered once it has mounted. On `DOMContentLoaded` it mounts: sea builds the `<video>` (today's markup and reduced-motion handling) into `.backdrop`; cells does `import("/assets/backdrops/cells.js")` then `mount(el)`, and on any rejection or throw sets `data-backdrop="sea"` and mounts the sea.
- [ ] **Step 2:** `index.qmd`: drop `filmed` from `body-classes`, load `backdrop.js` in `include-in-header` without `defer`, replace the `.sea` block with `.backdrop` plus a `<noscript>` holding the poster `<img>`.
- [ ] **Step 3:** `custom.scss`: `.sea` becomes `.backdrop` (fixed, inset 0, z-index −1, no pointer events); the paper wash applies under `[data-backdrop="sea"]` and to the `<noscript>` poster; the navbar and footer frost applies under any `[data-backdrop]`.
- [ ] **Step 4:** Verify with `?backdrop=sea`: looks as before in both themes, video plays, reduced motion shows the poster without fetching `sea.mp4`. With `?backdrop=cells` before Task 2 exists: the import fails and the sea mounts, with no uncaught error.
- [ ] **Step 5:** Commit.

### Task 2: Cells backdrop module

**Files:**
- Create: `assets/backdrops/cells.js`
- Modify: `custom.scss` (palette custom properties on `body.landing`; `touch-action` under cells)

**Interfaces:**
- Consumes: `mount(container)` from Task 1.
- Produces: two canvases in `.backdrop`, `.cells` and `.cells-lines`; `--paper`, `--rule`, `--ink`, `--oxblood`, `--buoy-green`, `--buoy-ochre`, `--buoy-blue` on `body.landing`.

- [ ] **Step 1:** Port the study's simulation, shader, pointer and blast into `cells.js`, with the controls replaced by the constants in spec §4.4. World aspect follows the viewport; resize rescales positions.
- [ ] **Step 2:** The lines canvas: a second WebGL2 context on the same shader with a `uLines` flag that outputs paper gaps, glow, shockwave and flash with alpha and transparent elsewhere, scissored to `h1.chart-mark`'s box. `.cells-lines` sits above the chart (`z-index` above `main`, `pointer-events: none`); both canvases take the shake transform.
- [ ] **Step 3:** Palette from the custom properties via `getComputedStyle(document.body)`, reread when a `MutationObserver` sees the body's class change. Effect ramps per theme as in the study.
- [ ] **Step 4:** Pointer listeners on `window`; a press whose target is inside `a, button, .navbar, .nav-footer` does not charge; `contextmenu` suppressed while charging.
- [ ] **Step 5:** Reduced motion: warm up, draw once, no listeners act; the change event starts and stops the loop. Pixel ratio steps 1.5 → 1 → 0.75 when the mean frame time over 60 frames exceeds 24 ms.
- [ ] **Step 6:** Verify with `?backdrop=cells`: the Review Focus checks, a full charge to the blast in both themes, and no `sea.mp4` request. Force `getContext` to return null and confirm the sea mounts.
- [ ] **Step 7:** Commit.

### Task 3: The name's face per background

**Files:**
- Create: `assets/fonts/CormorantGaramond-italic-latin.woff2`, `assets/fonts/OFL-cormorant.txt`
- Modify: `custom.scss` (`@font-face`, `.chart-name`)
- Modify: `assets/swell.js` (letter-spacing drift; level and still over the cells)

- [ ] **Step 1:** Fetch Cormorant Garamond italic 300, Latin subset, from Google Fonts' CSS with a woff2-capable user agent; save it and the OFL.
- [ ] **Step 2:** `.chart-name` takes `--track: 0.36em` and Fraunces; under `[data-backdrop="cells"]` it takes Cormorant Garamond, weight 300, `--track: 0.3em`, sized by eye to fill the arc as Fraunces does.
- [ ] **Step 3:** `swell.js` sets `letter-spacing: calc(var(--track) + <drift>em)` in place of its fixed 0.36.
- [ ] **Step 4:** Verify both backgrounds: over the sea the name swells on its arc in Fraunces; over the cells it sits level and still in Cormorant, centred, in both themes.
- [ ] **Step 5:** Commit.
