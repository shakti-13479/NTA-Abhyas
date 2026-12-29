(() => {
  // Only run inside embedded YouTube player iframes (e.g. Q-Hub Lectures)
  if (window === window.top) return;
  if (window.__qhubYtEmbedBridgeLoaded) return;
  window.__qhubYtEmbedBridgeLoaded = true;

  // Clean YouTube embed CSS: hide title, channel avatar, CC, Share, Watch Later, "More videos" shelf & watermark
  // Keep ONLY: Volume, Settings gear, and the complete seekbar section (time, chapter, progress bar, fullscreen)
  function injectCleanEmbedCss() {
    if (document.getElementById("qhubYtCleanCss")) return;
    const style = document.createElement("style");
    style.id = "qhubYtCleanCss";
    style.textContent = [
      ".ytp-title, .ytp-title-channel, .ytp-title-text, .ytp-title-link, .ytp-gradient-top,",
      ".ytp-subtitles-button, .ytp-share-button, .ytp-watch-later-button, .ytp-copylink-button,",
      ".ytp-youtube-button, .ytp-watermark, .iv-branding, .annotation,",
      ".ytp-pause-overlay, .ytp-pause-overlay-container, .ytp-scroll-min,",
      ".ytp-embed-related-videos, .ytp-endscreen-content, .ytp-ce-element,",
      ".ytp-cards-teaser, .ytp-cards-button, .ytp-suggested-action,",
      ".ytp-show-cards-title, .ytp-paid-content-overlay, .ytp-chrome-top .ytp-chrome-top-buttons > :not(.ytp-mute-button):not(.ytp-volume-area):not(.ytp-settings-button):not(.ytp-overflow-button),",
      ".ytp-chrome-bottom .ytp-youtube-button, .ytp-chrome-bottom .ytp-share-button, .ytp-chrome-bottom .ytp-watch-later-button,",
      ".ytm-embed-related-videos, .ytp-fullscreen-metadata, .ytp-related-on-error-overlay,",
      ".ytp-overflow-panel-close, .ytp-menuitem[aria-label*='Copy link'],",
      "ytm-custom-control .player-controls-top > *:not(.volume-button):not(.settings-button)",
      "{ display: none !important; opacity: 0 !important; pointer-events: none !important; }"
    ].join("\n");
    (document.head || document.documentElement)?.appendChild(style);
  }
  injectCleanEmbedCss();
  if (!document.head) {
    document.addEventListener("DOMContentLoaded", injectCleanEmbedCss, { once: true });
  }

  let desiredRate = 0; // 0 = let YouTube manage rate; >0 = enforce extension speed (up to 4x)
  let applyingRate = false;
  let boundVideo = null;
  let penActive = false;
  let penPointerId = null;

  function notifyReady() {
    try {
      const v = document.querySelector("video");
      window.parent.postMessage({
        type: "QHUB_YT_EXT_READY",
        hasVideo: Boolean(v),
        rate: v ? v.playbackRate : null
      }, "*");
    } catch {}
  }

  function applyRateToVideo(v, rate) {
    if (!v || !Number.isFinite(rate) || rate < 0.25 || rate > 4) return;
    try {
      v.preservesPitch = true;
      v.mozPreservesPitch = true;
      v.webkitPreservesPitch = true;
    } catch {}
    if (Math.abs(v.playbackRate - rate) > 0.01) {
      applyingRate = true;
      try { v.playbackRate = rate; } catch {}
      setTimeout(() => { applyingRate = false; }, 40);
    }
    try {
      window.parent.postMessage({
        type: "QHUB_YT_RATE_APPLIED",
        rate: v.playbackRate
      }, "*");
    } catch {}
  }

  function bindVideo(v) {
    if (!v || v === boundVideo) return;
    boundVideo = v;
    const enforce = () => {
      if (applyingRate || desiredRate <= 0) return;
      if (Math.abs(v.playbackRate - desiredRate) > 0.02) {
        applyRateToVideo(v, desiredRate);
      }
    };
    v.addEventListener("ratechange", enforce);
    v.addEventListener("play", enforce);
    v.addEventListener("playing", enforce);
    v.addEventListener("loadedmetadata", () => {
      notifyReady();
      enforce();
    });
    notifyReady();
    if (desiredRate > 0) applyRateToVideo(v, desiredRate);
  }

  // Watch for YouTube's <video> element appearing/swapping (lightweight, disconnects once stable)
  const ensureVideo = () => {
    const v = document.querySelector("video");
    if (v) bindVideo(v);
  };
  ensureVideo();
  const mo = new MutationObserver(ensureVideo);
  if (document.documentElement) {
    mo.observe(document.documentElement, { childList: true, subtree: true });
  } else {
    document.addEventListener("DOMContentLoaded", () => {
      ensureVideo();
      mo.observe(document.documentElement, { childList: true, subtree: true });
    }, { once: true });
  }

  // Receive commands from Q-Hub Lectures parent page
  window.addEventListener("message", (ev) => {
    const d = ev.data;
    if (!d || typeof d !== "object") return;
    if (d.type === "QHUB_YT_PING") {
      ensureVideo();
      notifyReady();
      return;
    }
    if (d.type === "QHUB_YT_SET_RATE") {
      const r = Number(d.rate);
      if (!Number.isFinite(r) || r < 0.25 || r > 4) return;
      desiredRate = r;
      ensureVideo();
      if (boundVideo) applyRateToVideo(boundVideo, r);
    }
  });

  // Forward ONLY active-stylus ("pen") events to parent Q-Hub Lectures canvas;
  // finger ("touch") events pass 100% untouched to YouTube's native player controls!
  function forwardPen(phase, e) {
    if (e.pointerType !== "pen") return;
    if (phase === "pointerdown") {
      penActive = true;
      penPointerId = e.pointerId;
    } else if (phase === "pointerup" || phase === "pointercancel") {
      if (penPointerId === null || e.pointerId === penPointerId) {
        penActive = false;
        penPointerId = null;
      }
    }
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    try {
      window.parent.postMessage({
        type: "QHUB_YT_PEN_EVENT",
        phase,
        x: e.clientX,
        y: e.clientY,
        pressure: typeof e.pressure === "number" ? e.pressure : 0.5,
        button: e.button || 0,
        buttons: e.buttons || 0,
        pointerId: e.pointerId || 1,
        tiltX: e.tiltX || 0,
        tiltY: e.tiltY || 0
      }, "*");
    } catch {}
  }

  for (const evName of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) {
    window.addEventListener(evName, (e) => forwardPen(evName, e), { capture: true, passive: false });
  }

  // Prevent Chromium touch scrolling/synthetic clicks when an active stylus stroke is in progress
  function blockStylusTouch(e) {
    if (!penActive) {
      const t = e.touches && e.touches[0];
      if (!t || t.touchType !== "stylus") return;
      penActive = true;
    }
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (e.type === "touchend" || e.type === "touchcancel") {
      penActive = false;
    }
  }
  for (const evName of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
    window.addEventListener(evName, blockStylusTouch, { capture: true, passive: false });
  }
})();
