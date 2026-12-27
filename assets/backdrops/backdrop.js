// The landing page's background, a different one on every load. This runs in
// the head, before the body paints, so the page's styles already know which
// background they are dressing; the background itself is built once the DOM
// is ready, and only the chosen one fetches anything.
(() => {
  const root = document.documentElement;
  const known = ["sea", "cells", "lissajous"];
  // Storage can be refused (private windows, blocked cookies); the draw then
  // just has no memory.
  const recall = () => { try { return localStorage.getItem("backdrop"); } catch { return null; } };
  const remember = (name) => { try { localStorage.setItem("backdrop", name); } catch {} };

  // ?backdrop= forces one for this load only. It comes off the address at once,
  // so a refresh moves on like any other.
  const url = new URL(location.href);
  const asked = url.searchParams.get("backdrop");
  if (asked !== null) {
    url.searchParams.delete("backdrop");
    history.replaceState(history.state, "", url);
  }

  // The cells and the Lissajous need WebGL2; without it they never enter the draw. Whatever showed
  // last sits this one out, so every load changes the background.
  const offered = "WebGL2RenderingContext" in window ? known : ["sea"];
  const fresh = offered.filter((name) => name !== recall());
  const pool = fresh.length ? fresh : offered;
  root.dataset.backdrop = known.includes(asked)
    ? asked
    : pool[Math.floor(Math.random() * pool.length)];

  const sea = (el) => {
    root.dataset.backdrop = "sea";
    remember("sea");
    const video = document.createElement("video");
    // Safari's autoplay looks for the muted attribute, which defaultMuted sets.
    video.defaultMuted = true;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.disablePictureInPicture = true;
    video.disableRemotePlayback = true;
    video.poster = "/assets/landing/sea-poster.webp";
    // Under prefers-reduced-motion the sea holds still on its first frame,
    // which is the poster, and the clip is never downloaded.
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    video.autoplay = !still.matches;
    video.preload = still.matches ? "none" : "auto";
    still.addEventListener("change", () => {
      if (!still.matches) return video.play().catch(() => {});
      video.pause();
      video.currentTime = 0;
    });
    const source = document.createElement("source");
    source.src = "/assets/landing/sea.mp4";
    source.type = "video/mp4";
    video.append(source);
    el.append(video);
  };

  const mount = () => {
    const el = document.querySelector(".backdrop");
    if (!el) return;
    const name = root.dataset.backdrop;
    if (name === "sea") return sea(el);
    // Any failure to start another background, from the fetch to the GL
    // context, falls back to the sea.
    import(`/assets/backdrops/${name}.js`)
      .then((background) => { background.mount(el); remember(name); })
      .catch(() => { el.replaceChildren(); sea(el); });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
