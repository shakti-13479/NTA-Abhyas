(() => {
  // Only run inside embedded YouTube player iframes (e.g. Q-Hub Lectures)
  if (window === window.top) return;
  if (window.__qhubYtEmbedBridgeLoaded) return;
  window.__qhubYtEmbedBridgeLoaded = true;

  // Default hidden map (user can toggle ANY element live from Q-Hub Extension -> YT UI tab)
  const DEFAULT_YT_UI_HIDDEN = {
    title: true,
    cc: true,
    volume: false,
    settings: false,
    share: true,
    watchLater: true,
    moreVideos: true,
    ytLogo: true,
    chapter: false,
    centerPlay: false
  };

  let uiHidden = { ...DEFAULT_YT_UI_HIDDEN };

  function loadUiPrefs(cb) {
    try {
      chrome.storage?.local?.get(["ytUiHidden"], (res) => {
        if (res && res.ytUiHidden && typeof res.ytUiHidden === "object") {
          uiHidden = { ...DEFAULT_YT_UI_HIDDEN, ...res.ytUiHidden };
        } else {
          uiHidden = { ...DEFAULT_YT_UI_HIDDEN };
        }
        applyUiPrefs();
        if (cb) cb(uiHidden);
      });
    } catch {
      applyUiPrefs();
    }
  }

  function applyUiPrefs() {
    let style = document.getElementById("qhubYtCleanCss");
    if (!style) {
      style = document.createElement("style");
      style.id = "qhubYtCleanCss";
      (document.head || document.documentElement)?.appendChild(style);
    }
    const rules = [];
    if (uiHidden.title) {
      rules.push(
        ".ytp-title, .ytp-title-channel, .ytp-title-channel-logo, .ytp-title-channel-name,",
        ".ytp-title-text, .ytp-title-link, .ytp-title-beacon, .ytp-channel-link,",
        ".ytp-title-expanded-overlay, .ytp-title-expanded-heading, .ytp-title-expanded-content,",
        ".ytp-title-expanded-title, .ytp-title-expanded-subtitle, .ytp-cued-title,",
        ".ytp-gradient-top, .ytp-show-cards-title, .ytp-paid-content-overlay, .ytp-fullscreen-metadata,",
        "[data-qhub-el='title'] { display: none !important; opacity: 0 !important; pointer-events: none !important; }"
      );
    }
    if (uiHidden.cc) {
      rules.push(
        ".ytp-subtitles-button, button[aria-label*='Subtitles' i], button[aria-label*='Captions' i],",
        "[data-qhub-el='cc'] { display: none !important; opacity: 0 !important; pointer-events: none !important; }"
      );
    }
    if (uiHidden.volume) {
      rules.push(
        ".ytp-mute-button, .ytp-volume-area, .ytp-volume-panel,",
        "[data-qhub-el='volume'] { display: none !important; opacity: 0 !important; pointer-events: none !important; }"
      );
    }
    if (uiHidden.settings) {
      rules.push(
        ".ytp-settings-button,",
        "[data-qhub-el='settings'] { display: none !important; opacity: 0 !important; pointer-events: none !important; }"
      );
    }
    if (uiHidden.share) {
      rules.push(
        ".ytp-share-button, .ytp-copylink-button, button[aria-label*='Share' i], button[aria-label*='Copy link' i],",
        "[data-qhub-el='share'] { display: none !important; opacity: 0 !important; pointer-events: none !important; }"
      );
    }
    if (uiHidden.watchLater) {
      rules.push(
        ".ytp-watch-later-button, button[aria-label*='Watch later' i],",
        "[data-qhub-el='watchLater'] { display: none !important; opacity: 0 !important; pointer-events: none !important; }"
      );
    }
    if (uiHidden.moreVideos) {
      rules.push(
        ".ytp-pause-overlay, .ytp-pause-overlay-container, .ytp-scroll-min,",
        ".ytp-embed-related-videos, .ytp-endscreen-content, .ytp-ce-element,",
        ".ytp-cards-teaser, .ytp-cards-button, .ytp-suggested-action,",
        ".ytm-embed-related-videos, .ytp-related-on-error-overlay,",
        "[data-qhub-el='moreVideos'] { display: none !important; opacity: 0 !important; pointer-events: none !important; }"
      );
    }
    if (uiHidden.ytLogo) {
      rules.push(
        "a[aria-label*='Watch on YouTube' i], a.ytp-youtube-button, .ytp-youtube-button,",
        ".ytp-watermark, .iv-branding, .annotation,",
        "[data-qhub-el='ytLogo'] { display: none !important; opacity: 0 !important; pointer-events: none !important; }"
      );
    }
    if (uiHidden.chapter) {
      rules.push(
        ".ytp-time-display, .ytp-chapter-container,",
        "[data-qhub-el='chapter'] { display: none !important; opacity: 0 !important; pointer-events: none !important; }"
      );
    }
    if (uiHidden.centerPlay) {
      rules.push(
        ".ytp-large-play-button, .ytp-cued-thumbnail-overlay,",
        "[data-qhub-el='centerPlay'] { display: none !important; opacity: 0 !important; pointer-events: none !important; }"
      );
    }
    style.textContent = rules.join("\n");
    tagYtElements();
  }

  // Smart DOM tagger: finds YouTube elements even when YouTube renames CSS classes
  function tagYtElements() {
    // 1. Recursive top-bar walker (100% immune to wrapper nesting & YouTube class renames!)
    // Walks INSIDE .ytp-chrome-top (and any header ancestor of Volume/Settings), hiding every sibling
    // branch that does NOT contain Volume/Mute/Settings/Seekbar/Fullscreen.
    const PROTECTED_SEL = ".ytp-mute-button, .ytp-volume-area, .ytp-volume-panel, .ytp-settings-button, .ytp-settings-menu, .ytp-progress-bar-container, .ytp-chrome-bottom, .ytp-fullscreen-button, button[aria-label*='Mute' i], button[aria-label*='Unmute' i], button[aria-label*='Volume' i], button[aria-label*='Settings' i]";
    const isProtectedOrAncestor = (el) => {
      if (!el || el.nodeType !== 1) return false;
      if (el.matches(PROTECTED_SEL)) return true;
      if (el.closest(".ytp-settings-menu, .ytp-chrome-bottom")) return true;
      if (el.querySelector(PROTECTED_SEL)) return true;
      return false;
    };
    const hideNonProtectedSiblings = (root, depth = 0) => {
      if (!root || depth > 6) return;
      Array.from(root.children).forEach((child) => {
        if (child.tagName === "STYLE" || child.tagName === "SCRIPT" || child.tagName === "VIDEO") return;
        if (child.matches(PROTECTED_SEL)) return;
        if (child.querySelector(PROTECTED_SEL)) {
          // This wrapper contains Volume or Settings — recurse INTO it to hide its title/avatar siblings!
          hideNonProtectedSiblings(child, depth + 1);
          return;
        }
        // Safe to tag as title/channel ONLY if it's in the top header area
        const r = child.getBoundingClientRect();
        if (r.height === 0 || (r.top < 90 && r.height <= 96)) {
          child.dataset.qhubEl = "title";
        }
      });
    };
    const topBar = document.querySelector(".ytp-chrome-top");
    if (topBar) hideNonProtectedSiblings(topBar, 0);

    // Also find Volume/Settings directly and walk UP to hide any non-protected sibling branches at every level
    const anchorBtn = document.querySelector(".ytp-mute-button, .ytp-settings-button, button[aria-label*='Mute' i], button[aria-label*='Unmute' i], button[aria-label*='Settings' i]");
    if (anchorBtn) {
      let cur = anchorBtn.parentElement;
      for (let i = 0; i < 6 && cur && cur !== document.body; i++) {
        if (cur.classList.contains("html5-video-player") || cur.querySelector("video")) break;
        const cr = cur.getBoundingClientRect();
        if (cr.top < 90 && cr.height <= 120) {
          Array.from(cur.children).forEach((sib) => {
            if (sib.tagName === "STYLE" || sib.tagName === "SCRIPT" || sib.dataset.qhubEl) return;
            if (isProtectedOrAncestor(sib)) return;
            const sr = sib.getBoundingClientRect();
            if (sr.width > 0 && sr.height > 8 && sr.top < 90) {
              sib.dataset.qhubEl = "title";
            }
          });
        }
        cur = cur.parentElement;
      }
    }

    // Catch newer mobile/modern embed title bars & channel avatars anywhere outside protected areas
    document.querySelectorAll("a[href*='youtube.com/channel/'], a[href*='youtube.com/@'], [class*='title-channel'], [class*='title-text'], [class*='title-expanded'], [class*='cued-title']").forEach((el) => {
      if (!isProtectedOrAncestor(el)) el.dataset.qhubEl = "title";
    });

    // 2. Tag buttons & links by aria-label / title / href
    document.querySelectorAll("button, a").forEach((el) => {
      if (el.closest(".ytp-settings-menu")) return;
      const aria = (el.getAttribute("aria-label") || el.getAttribute("title") || "").toLowerCase();
      const href = (el.getAttribute("href") || "").toLowerCase();
      if (aria.includes("subtitles") || aria.includes("captions")) el.dataset.qhubEl = "cc";
      else if (aria.includes("mute") || aria.includes("unmute") || aria.includes("volume")) el.dataset.qhubEl = "volume";
      else if (aria.includes("settings")) el.dataset.qhubEl = "settings";
      else if (aria.includes("share") || aria.includes("copy link")) el.dataset.qhubEl = "share";
      else if (aria.includes("watch later")) el.dataset.qhubEl = "watchLater";
      else if (aria.includes("watch on youtube") || (el.tagName === "A" && href.includes("youtube.com/watch") && el.closest(".ytp-chrome-bottom"))) el.dataset.qhubEl = "ytLogo";
    });

    // 3. Tag "More videos" shelf container (matches div, span, h2, anything with exact text)
    document.querySelectorAll("div, span, h2, h3, button, a").forEach((el) => {
      if (el.children.length > 0) return;
      const txt = (el.textContent || "").trim().toLowerCase();
      if (txt === "more videos") {
        const shelf =
          el.closest(".ytp-pause-overlay, .ytp-scroll-min, .ytp-embed-related-videos, [class*='pause-overlay'], [class*='more-videos'], [class*='related']") ||
          el.parentElement?.parentElement ||
          el.parentElement;
        if (shelf && !shelf.classList.contains("html5-video-player") && !shelf.classList.contains("ytp-chrome-bottom")) {
          shelf.dataset.qhubEl = "moreVideos";
        }
      }
    });
  }

  function getDetectedElements() {
    tagYtElements();
    const found = {};
    document.querySelectorAll("[data-qhub-el]").forEach((el) => {
      found[el.dataset.qhubEl] = true;
    });
    if (document.querySelector(".ytp-mute-button, .ytp-volume-area")) found.volume = true;
    if (document.querySelector(".ytp-settings-button")) found.settings = true;
    if (document.querySelector(".ytp-time-display, .ytp-chapter-container")) found.chapter = true;
    if (document.querySelector(".ytp-large-play-button")) found.centerPlay = true;
    return found;
  }

  // Live instant sync whenever user toggles any eye icon in Q-Hub Extension popup
  try {
    chrome.storage?.onChanged?.addListener((changes, area) => {
      if (area === "local" && changes.ytUiHidden) {
        uiHidden = { ...DEFAULT_YT_UI_HIDDEN, ...(changes.ytUiHidden.newValue || {}) };
        applyUiPrefs();
      }
    });
    chrome.runtime?.onMessage?.addListener((msg, _sender, sendResponse) => {
      if (msg && msg.type === "QHUB_YT_SCAN_UI") {
        sendResponse({ ok: true, detected: getDetectedElements(), hidden: uiHidden });
        return true;
      }
      if (msg && msg.type === "QHUB_YT_DEBUG_TOP") {
        const items = [];
        document.querySelectorAll(".ytp-chrome-top, .ytp-chrome-top *").forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && items.length < 40) {
            items.push({
              tag: el.tagName,
              cls: String(el.className || "").slice(0, 80),
              aria: el.getAttribute("aria-label") || "",
              hiddenBy: el.dataset.qhubEl || "",
              txt: (el.textContent || "").trim().slice(0, 40),
              rect: `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`
            });
          }
        });
        sendResponse({ ok: true, count: items.length, topFound: Boolean(document.querySelector(".ytp-chrome-top")), items });
        return true;
      }
    });
  } catch {}

  loadUiPrefs();
  if (!document.head) {
    document.addEventListener("DOMContentLoaded", () => {
      applyUiPrefs();
      tagYtElements();
    }, { once: true });
  }
  setTimeout(tagYtElements, 500);
  setTimeout(tagYtElements, 1500);
  setTimeout(tagYtElements, 3500);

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
    v.addEventListener("playing", () => { enforce(); tagYtElements(); });
    v.addEventListener("pause", () => { setTimeout(tagYtElements, 120); });
    v.addEventListener("loadedmetadata", () => {
      notifyReady();
      enforce();
      tagYtElements();
    });
    notifyReady();
    if (desiredRate > 0) applyRateToVideo(v, desiredRate);
  }

  // Watch for YouTube's <video> element appearing/swapping
  const ensureVideo = () => {
    const v = document.querySelector("video");
    if (v) bindVideo(v);
  };
  ensureVideo();
  const mo = new MutationObserver(() => {
    ensureVideo();
  });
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
      tagYtElements();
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
