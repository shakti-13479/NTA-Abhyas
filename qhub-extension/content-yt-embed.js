(() => {
  // Only run inside embedded YouTube player iframes (e.g. Q-Hub Lectures)
  if (window === window.top) return;
  if (window.__qhubYtEmbedBridgeLoaded) return;
  window.__qhubYtEmbedBridgeLoaded = true;

  // Clean YouTube embed CSS + targeted aria-label/link sweep:
  // HIDE: title, channel avatar, CC, Share, Watch Later, Copy Link, "More videos" shelf & YouTube watermark
  // KEEP: Volume/Mute, Settings gear, complete seekbar section (time, chapter, progress bar, fullscreen), center Play
  function injectCleanEmbedCss() {
    if (document.getElementById("qhubYtCleanCss")) return;
    const style = document.createElement("style");
    style.id = "qhubYtCleanCss";
    style.textContent = [
      // Top-left title & channel avatar + top gradient
      ".ytp-title, .ytp-title-channel, .ytp-title-text, .ytp-title-link, .ytp-gradient-top,",
      ".ytp-show-cards-title, .ytp-paid-content-overlay, .ytp-fullscreen-metadata,",
      // CC / Subtitles button ONLY
      ".ytp-subtitles-button, button[aria-label*='Subtitles' i], button[aria-label*='Captions' i],",
      // Bottom row clutter: Share, Watch Later, Copy link, YouTube logo/watermark
      ".ytp-share-button, .ytp-watch-later-button, .ytp-copylink-button,",
      "button[aria-label*='Share' i], button[aria-label*='Watch later' i], button[aria-label*='Copy link' i],",
      "a[aria-label*='Watch on YouTube' i], a.ytp-youtube-button, .ytp-youtube-button, .ytp-watermark,",
      ".iv-branding, .annotation, .ytp-menuitem[aria-label*='Copy link' i],",
      // "More videos" shelf, paused overlay & endscreen cards
      ".ytp-pause-overlay, .ytp-pause-overlay-container, .ytp-scroll-min,",
      ".ytp-embed-related-videos, .ytp-endscreen-content, .ytp-ce-element,",
      ".ytp-cards-teaser, .ytp-cards-button, .ytp-suggested-action,",
      ".ytm-embed-related-videos, .ytp-related-on-error-overlay, [data-qhub-yt-hide='1']",
      "{ display: none !important; opacity: 0 !important; pointer-events: none !important; }",
      // Explicitly guarantee Volume, Settings gear, and seekbar stay visible
      ".ytp-mute-button, .ytp-volume-area, .ytp-volume-panel, .ytp-settings-button,",
      ".ytp-progress-bar-container, .ytp-time-display, .ytp-chapter-container, .ytp-fullscreen-button",
      "{ visibility: visible !important; }"
    ].join("\n");
    (document.head || document.documentElement)?.appendChild(style);
  }

  function sweepYtClutter() {
    // 1. Hide Share / Watch Later / Copy link / Watch on YouTube buttons regardless of class renaming
    document.querySelectorAll("button, a").forEach((el) => {
      if (el.dataset.qhubYtHide === "1") return;
      const aria = (el.getAttribute("aria-label") || el.getAttribute("title") || "").toLowerCase();
      const href = (el.getAttribute("href") || "").toLowerCase();
      if (
        aria.includes("share") ||
        aria.includes("watch later") ||
        aria.includes("copy link") ||
        aria.includes("watch on youtube") ||
        aria.includes("subtitles") ||
        aria.includes("captions") ||
        (el.tagName === "A" && href.includes("youtube.com/watch") && !el.closest(".ytp-settings-menu"))
      ) {
        el.dataset.qhubYtHide = "1";
      }
    });
    // 2. Hide "More videos" shelf container
    document.querySelectorAll("h2, .ytp-pause-overlay-controls-icon, [class*='pause-overlay'], [class*='more-videos']").forEach((el) => {
      const txt = (el.textContent || "").trim().toLowerCase();
      if (txt === "more videos" || (el.className && String(el.className).includes("pause-overlay"))) {
        const box = el.closest(".ytp-pause-overlay, .ytp-scroll-min, .ytp-embed-related-videos") || el;
        box.dataset.qhubYtHide = "1";
      }
    });
  }

  injectCleanEmbedCss();
  if (!document.head) {
    document.addEventListener("DOMContentLoaded", () => {
      injectCleanEmbedCss();
      sweepYtClutter();
    }, { once: true });
  } else {
    sweepYtClutter();
  }
  setTimeout(sweepYtClutter, 500);
  setTimeout(sweepYtClutter, 1500);
  setTimeout(sweepYtClutter, 3500);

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
