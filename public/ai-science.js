/*!
 * Q-Hub AI Science Visual Renderers (Zero-Lag, Zero Startup Dependencies)
 * - ```fbd { ... }```      -> Physics Free-Body, Vector, Ray Optics & Circuit SVG diagrams
 * - ```orbital { ... }```  -> Orbital Box (Hund's rule / μ BM) & Energy-Level Transition SVG diagrams
 * - ```punnett { ... }```  -> Interactive color-coded Punnett Square with exact Genotypic/Phenotypic ratios
 * - Lazy 3D Molecule Viewer -> Adds "🧊 3D" button to every .qhub-chem-card; loads 3Dmol.js ONLY on tap
 */
(function (global) {
  "use strict";

  const THREE_DMOL_CDN = "https://3Dmol.org/build/3Dmol-min.js";
  let threeDmolPromise = null;
  let stylesInjected = false;
  let uidCounter = 0;
  let chemObserver = null;

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }
  function escAttr(s) { return escHtml(s); }

  function isDark() {
    return document.documentElement.getAttribute("data-qhub-theme") === "dim-night";
  }

  function palette() {
    const t = document.documentElement.getAttribute("data-qhub-theme") || "classic-cream";
    if (t === "dim-night") {
      return {
        bg: "#18140f", surface: "#221d18", text: "#f2e9d8", muted: "#b7aa94",
        line: "#e8decb", accent: "#f5c35e", border: "#6b5739", grid: "rgba(255,255,255,0.09)",
        blockFill: "#2c241b", blockStroke: "#e0b24a", inclineFill: "rgba(224,178,74,0.12)",
        halo: "#18140f", boxBg: "#252019", up: "#60a5fa", down: "#f87171",
        ok: "#4ade80", blue: "#60a5fa", red: "#f87171", green: "#4ade80", amber: "#fbbf24", purple: "#c084fc"
      };
    }
    if (t === "soft-sepia") {
      return {
        bg: "#f3e6cc", surface: "#ecdcbe", text: "#2b2116", muted: "#6a5841",
        line: "#332619", accent: "#8a5a08", border: "#8a7250", grid: "rgba(43,33,22,0.10)",
        blockFill: "#e3cfa8", blockStroke: "#4b3822", inclineFill: "rgba(138,114,80,0.18)",
        halo: "#f3e6cc", boxBg: "#faf1df", up: "#1d4ed8", down: "#b91c1c",
        ok: "#15803d", blue: "#1d4ed8", red: "#b91c1c", green: "#15803d", amber: "#b45309", purple: "#7e22ce"
      };
    }
    if (t === "pure-paper") {
      return {
        bg: "#ffffff", surface: "#f8fafc", text: "#0f172a", muted: "#64748b",
        line: "#1e293b", accent: "#b45309", border: "#cbd5e1", grid: "rgba(15,23,42,0.08)",
        blockFill: "#f1f5f9", blockStroke: "#334155", inclineFill: "rgba(100,116,139,0.14)",
        halo: "#ffffff", boxBg: "#ffffff", up: "#2563eb", down: "#dc2626",
        ok: "#16a34a", blue: "#2563eb", red: "#dc2626", green: "#16a34a", amber: "#d97706", purple: "#7c3aed"
      };
    }
    return {
      bg: "#fffaf0", surface: "#f4eddc", text: "#1e1a17", muted: "#6b6254",
      line: "#1e1a17", accent: "#8a5a08", border: "#d49b35", grid: "rgba(30,26,23,0.09)",
      blockFill: "#f2e4c2", blockStroke: "#1e1a17", inclineFill: "rgba(212,155,53,0.15)",
      halo: "#fffaf0", boxBg: "#fffdf8", up: "#1d4ed8", down: "#b91c1c",
      ok: "#15803d", blue: "#1d4ed8", red: "#b91c1c", green: "#15803d", amber: "#b45309", purple: "#7e22ce"
    };
  }

  function ensureStyles() {
    if (stylesInjected) return;
    stylesInjected = true;
    const st = document.createElement("style");
    st.id = "qhubAiScienceStyles";
    st.textContent = `
      .qhub-sci-card{margin:8px 0;padding:10px 11px;border:1.5px solid #d49b35;border-radius:10px;background:#fffaf0;color:#1e1a17;font-family:"Space Mono",ui-monospace,monospace}
      html[data-qhub-theme="soft-sepia"] .qhub-sci-card{background:#f3e6cc;color:#2b2116;border-color:#8a7250}
      html[data-qhub-theme="pure-paper"] .qhub-sci-card{background:#ffffff;color:#111827;border-color:#cbd5e1}
      html[data-qhub-theme="dim-night"] .qhub-sci-card{background:#18140f;color:#e8decb;border-color:#6b5739}
      .qhub-sci-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:7px}
      .qhub-sci-title{font-size:11px;font-weight:800;color:#8a5a08;letter-spacing:.02em}
      html[data-qhub-theme="dim-night"] .qhub-sci-title{color:#f5c35e}
      .qhub-sci-btns{display:inline-flex;gap:5px;flex-wrap:wrap}
      .qhub-sci-btn{border:1px solid #b89a64;background:rgba(212,155,53,0.14);color:inherit;font:700 9px "Space Mono",ui-monospace,monospace;padding:3px 7px;border-radius:5px;cursor:pointer;box-shadow:none;text-transform:none}
      .qhub-sci-btn:hover{background:rgba(212,155,53,0.3)}
      .qhub-sci-stage{width:100%;overflow-x:auto;text-align:center}
      .qhub-sci-stage svg{max-width:100%;width:100%;height:auto;display:block;margin:0 auto}
      .qhub-sci-badges{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px;padding-top:6px;border-top:1px dashed rgba(138,90,8,0.28)}
      .qhub-sci-badge{font-size:9.5px;font-weight:700;padding:2px 7px;border-radius:999px;background:rgba(212,155,53,0.18);border:1px solid rgba(212,155,53,0.45)}
      .qhub-sci-badge.para{background:rgba(59,130,246,0.15);border-color:rgba(59,130,246,0.5)}
      .qhub-sci-badge.dia{background:rgba(22,163,74,0.15);border-color:rgba(22,163,74,0.5)}
      .qhub-sci-err{font-size:10px;opacity:.85;white-space:pre-wrap;word-break:break-word;padding:5px 0}

      /* Punnett square */
      .qhub-pun-wrap{overflow-x:auto;margin-top:4px}
      .qhub-pun-tbl{border-collapse:separate;border-spacing:3px;margin:0 auto;font-family:"Space Mono",ui-monospace,monospace}
      .qhub-pun-hdr{min-width:44px;padding:6px 8px;text-align:center;font-weight:800;font-size:12px;border-radius:6px;background:rgba(212,155,53,0.24);border:1px solid rgba(212,155,53,0.55)}
      .qhub-pun-corner{font-size:13px;background:transparent;border:0;opacity:.75}
      .qhub-pun-cell{min-width:54px;padding:8px 6px;text-align:center;border-radius:6px;border:1.5px solid rgba(30,26,23,0.2);cursor:pointer;transition:transform .12s,opacity .15s,box-shadow .15s;user-select:none}
      html[data-qhub-theme="dim-night"] .qhub-pun-cell{border-color:rgba(255,255,255,0.18)}
      .qhub-pun-cell b{display:block;font-size:12px;letter-spacing:.02em}
      .qhub-pun-cell small{display:block;font-size:8.5px;opacity:.82;margin-top:2px;line-height:1.15}
      .qhub-pun-cell.dim{opacity:.24}
      .qhub-pun-cell.hl{transform:scale(1.05);box-shadow:0 0 0 2px #d49b35,0 4px 12px rgba(0,0,0,.22);z-index:2;position:relative}
      .qhub-pun-status{margin-top:6px;font-size:10px;font-weight:700;text-align:center;min-height:14px;opacity:.9}
      .qhub-pun-ratios{display:grid;grid-template-columns:1fr;gap:4px;margin-top:7px;padding-top:6px;border-top:1px dashed rgba(138,90,8,0.28);font-size:10px;line-height:1.45}
      .qhub-pun-ratios b{color:#8a5a08}
      html[data-qhub-theme="dim-night"] .qhub-pun-ratios b{color:#f5c35e}

      /* 3D Button & Modal */
      .qhub-chem-3d-btn{border-color:#2563eb!important;background:rgba(37,99,235,0.14)!important;color:#1d4ed8!important}
      html[data-qhub-theme="dim-night"] .qhub-chem-3d-btn{border-color:#60a5fa!important;background:rgba(96,165,250,0.16)!important;color:#93c5fd!important}
      .qhub-chem-3d-btn:hover{background:#2563eb!important;color:#fff!important}
      #qhub3dModal{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(10,8,6,.76);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);font-family:"Space Mono",ui-monospace,monospace}
      .qhub-3d-box{width:100%;max-width:560px;background:#18140f;border:2px solid #d49b35;border-radius:12px;box-shadow:0 24px 64px rgba(0,0,0,.78);color:#f6efe2;overflow:hidden;display:flex;flex-direction:column}
      .qhub-3d-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 13px;border-bottom:1px solid rgba(212,155,53,.35)}
      .qhub-3d-title{font-size:12px;font-weight:800;color:#f5c35e;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .qhub-3d-sub{font-size:9px;color:#b7aa94;padding:0 13px 6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .qhub-3d-close{width:28px;height:28px;border:1px solid rgba(212,155,53,.55);background:#221d18;color:#f5c35e;font:700 14px "Space Mono",monospace;border-radius:6px;cursor:pointer;flex:none}
      .qhub-3d-viewport{position:relative;width:100%;height:340px;max-height:56vh;background:#0f0d0a;touch-action:none}
      .qhub-3d-msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;text-align:center;font-size:11px;color:#d6cbb8;pointer-events:none}
      .qhub-3d-bar{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;padding:9px 12px;border-top:1px solid rgba(212,155,53,.3);background:#201b16}
      .qhub-3d-bar button{padding:5px 9px;border:1px solid rgba(212,155,53,.45);background:#2a231b;color:#f2e9d8;font:700 9.5px "Space Mono",monospace;border-radius:5px;cursor:pointer;box-shadow:none}
      .qhub-3d-bar button.on{background:#d49b35;color:#18140f;border-color:#d49b35}
      .qhub-3d-hint{font-size:9px;color:#a89b84}

      /* Universal Pinch-to-Zoom Stage */
      .qhub-zoom-stage{position:relative;overflow:hidden;touch-action:pan-y}
      .qhub-zoom-stage.is-zoomed{touch-action:none;cursor:grab}
      .qhub-zoom-stage > *{transform-origin:center center;transition:transform .08s ease-out;will-change:transform}
      .qhub-zoom-badge{position:absolute;right:6px;bottom:6px;z-index:3;padding:2px 6px;border-radius:999px;background:rgba(24,20,15,.82);border:1px solid rgba(212,155,53,.65);color:#f5c35e;font:700 9px "Space Mono",monospace;cursor:pointer;display:none}
      .qhub-zoom-stage.is-zoomed .qhub-zoom-badge{display:inline-flex;align-items:center;gap:4px}
    `;
    document.head.appendChild(st);
  }

  // ===== Science Library (Synced via cloud-sync.js: qhubScienceLibraryV1) =====
  const SCI_LIB_KEY = "qhubScienceLibraryV1";
  const SCI_LIB_MAX = 120;

  function loadLibrary() {
    try {
      const a = JSON.parse(localStorage.getItem(SCI_LIB_KEY) || "[]");
      return Array.isArray(a) ? a : [];
    } catch { return []; }
  }
  function saveLibrary(list) {
    try { localStorage.setItem(SCI_LIB_KEY, JSON.stringify(list.slice(0, SCI_LIB_MAX))); } catch {}
  }
  function addToLibrary(type, raw, title) {
    if (!raw || !["fbd", "orbital", "punnett"].includes(type)) return;
    const body = String(raw).trim();
    const keyStr = `${type}|${body.replace(/\s+/g, " ").slice(0, 260)}`;
    const list = loadLibrary().filter(item => item.key !== keyStr);
    list.unshift({
      id: `sl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      key: keyStr,
      type,
      title: String(title || type.toUpperCase()).slice(0, 80),
      body,
      createdAt: Date.now()
    });
    saveLibrary(list);
  }
  function removeFromLibrary(id) {
    saveLibrary(loadLibrary().filter(item => String(item.id) !== String(id)));
  }
  function updateLibraryItem(id, patch) {
    const list = loadLibrary();
    const idx = list.findIndex(item => String(item.id) === String(id));
    if (idx < 0) return;
    if (patch.title != null) list[idx].title = String(patch.title).trim() || list[idx].title;
    if (patch.tag != null) list[idx].tag = String(patch.tag).trim();
    saveLibrary(list);
  }

  // ===== Universal StylusHub Bridge =====
  function sendSvgToStylusHub(title, svgEl, labels, btn) {
    if (!svgEl) return;
    const svgStr = new XMLSerializer().serializeToString(svgEl);
    const payload = {
      title: String(title || "Diagram"),
      smiles: "",
      reaction: null,
      arrow: "",
      labels: Array.isArray(labels) ? labels.map(String) : [],
      svgs: [svgStr],
      copiedAt: Date.now()
    };
    const old = btn ? btn.textContent : "";
    try {
      localStorage.setItem("qhubChemClipboardV1", JSON.stringify(payload));
      if (btn) {
        btn.textContent = "✓ Ready!";
        btn.classList.add("on");
        setTimeout(() => { btn.textContent = old || "↗ StylusHub"; btn.classList.remove("on"); }, 1600);
      }
    } catch {
      if (btn) {
        btn.textContent = "Too large";
        setTimeout(() => { btn.textContent = old || "↗ StylusHub"; }, 1400);
      }
    }
  }

  function punnettToSvgString(title, p1, p2, grid, phenoMap, genoSummary, phenoSummary) {
    const p = palette();
    const cellW = 74, cellH = 44, hdrW = 54, hdrH = 34, pad = 16;
    const cols = p2.length, rows = p1.length;
    const W = pad * 2 + hdrW + cols * cellW;
    const H = pad * 2 + 24 + hdrH + rows * cellH + 46;
    let s = `<rect x="0" y="0" width="${W}" height="${H}" fill="${p.bg}" rx="8"/>`;
    s += svgText(W / 2, pad + 10, title, { size: 12, fill: p.accent, halo: false });
    const ox = pad, oy = pad + 24;
    s += `<rect x="${ox}" y="${oy}" width="${hdrW}" height="${hdrH}" fill="${p.surface}" stroke="${p.border}"/>`;
    s += svgText(ox + hdrW / 2, oy + hdrH / 2, "×", { size: 13, halo: false });
    p2.forEach((g, ci) => {
      const x = ox + hdrW + ci * cellW;
      s += `<rect x="${x}" y="${oy}" width="${cellW}" height="${hdrH}" fill="${p.surface}" stroke="${p.border}"/>`;
      s += svgText(x + cellW / 2, oy + hdrH / 2, g, { size: 11, fill: p.accent, halo: false });
    });
    grid.forEach((row, ri) => {
      const y = oy + hdrH + ri * cellH;
      s += `<rect x="${ox}" y="${y}" width="${hdrW}" height="${cellH}" fill="${p.surface}" stroke="${p.border}"/>`;
      s += svgText(ox + hdrW / 2, y + cellH / 2, p1[ri], { size: 11, fill: p.accent, halo: false });
      row.forEach((c, ci) => {
        const x = ox + hdrW + ci * cellW;
        s += `<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" fill="${p.boxBg}" stroke="${p.border}"/>`;
        s += svgText(x + cellW / 2, y + (phenoMap ? 16 : cellH / 2), c.geno, { size: 11, halo: false });
        if (phenoMap) s += svgText(x + cellW / 2, y + 31, String(c.pk).slice(0, 12), { size: 8, fill: p.muted, halo: false });
      });
    });
    const ry = oy + hdrH + rows * cellH + 16;
    s += svgText(pad, ry, `Geno: ${genoSummary}`.slice(0, 74), { size: 9, anchor: "start", fill: p.text, halo: false });
    s += svgText(pad, ry + 16, `Pheno: ${phenoSummary}`.slice(0, 74), { size: 9, anchor: "start", fill: p.muted, halo: false });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
  }

  // ===== Universal Pinch-to-Zoom + Pan + Double-Tap Reset =====
  function attachPinchZoom(stage) {
    if (!stage || stage.dataset.qzBound === "1") return;
    ensureStyles();
    stage.dataset.qzBound = "1";
    stage.classList.add("qhub-zoom-stage");

    let scale = 1, tx = 0, ty = 0;
    let startDist = 0, startScale = 1, startX = 0, startY = 0, startTx = 0, startTy = 0;
    let lastTap = 0;

    let badge = stage.querySelector(".qhub-zoom-badge");
    if (!badge) {
      badge = document.createElement("button");
      badge.type = "button";
      badge.className = "qhub-zoom-badge";
      badge.title = "Tap to reset zoom";
      badge.textContent = "1.0× ↺";
      stage.appendChild(badge);
    }

    const targets = () => [...stage.children].filter(el => el !== badge);
    const apply = () => {
      const zoomed = scale > 1.04;
      if (!zoomed) { scale = 1; tx = 0; ty = 0; }
      stage.classList.toggle("is-zoomed", zoomed);
      targets().forEach(el => {
        el.style.transform = zoomed ? `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${scale.toFixed(3)})` : "";
      });
      badge.textContent = `${scale.toFixed(1)}× ↺`;
    };
    badge.addEventListener("click", e => { e.stopPropagation(); scale = 1; tx = 0; ty = 0; apply(); });

    const touchDist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

    stage.addEventListener("touchstart", e => {
      if (e.touches.length === 2) {
        startDist = touchDist(e.touches) || 1;
        startScale = scale;
      } else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTap < 280) {
          scale = scale > 1.2 ? 1 : 2.2;
          tx = 0; ty = 0;
          apply();
          lastTap = 0;
          return;
        }
        lastTap = now;
        if (scale > 1.04) {
          startX = e.touches[0].clientX;
          startY = e.touches[0].clientY;
          startTx = tx;
          startTy = ty;
        }
      }
    }, { passive: true });

    stage.addEventListener("touchmove", e => {
      if (e.touches.length === 2 && startDist > 0) {
        e.preventDefault();
        const d = touchDist(e.touches);
        scale = Math.max(1, Math.min(4.2, startScale * (d / startDist)));
        apply();
      } else if (e.touches.length === 1 && scale > 1.04) {
        e.preventDefault();
        tx = startTx + (e.touches[0].clientX - startX);
        ty = startTy + (e.touches[0].clientY - startY);
        apply();
      }
    }, { passive: false });

    stage.addEventListener("touchend", e => {
      if (e.touches.length < 2) startDist = 0;
    }, { passive: true });

    stage.addEventListener("wheel", e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      scale = Math.max(1, Math.min(4.2, scale + (e.deltaY < 0 ? 0.25 : -0.25)));
      apply();
    }, { passive: false });
  }

  // ===== Block Extraction / Restoration =====
  function extractBlocks(raw) {
    const blocks = [];
    const text = String(raw || "").replace(/```(fbd|orbital|punnett)\s*\r?\n([\s\S]*?)```/gi, (_, type, body) => {
      const idx = blocks.length;
      blocks.push({ type: type.toLowerCase(), body: String(body || "").trim() });
      return `@@QHUBSCI_${idx}@@`;
    });
    return { text, blocks };
  }

  function restoreBlocks(html, blocks) {
    if (!blocks || !blocks.length) return html;
    return String(html || "").replace(/@@QHUBSCI_(\d+)@@/g, (_, idxStr) => {
      const b = blocks[Number(idxStr)];
      if (!b) return "";
      return `<div class="qhub-sci-card" data-sci-type="${escAttr(b.type)}" data-sci="${escAttr(b.body)}"><div class="qhub-sci-err">Rendering ${escHtml(b.type)} diagram…</div></div>`;
    });
  }

  function parseJsonSafe(raw) {
    const cleaned = String(raw || "").trim()
      .replace(/,\s*([}\]])/g, "$1")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'");
    return JSON.parse(cleaned);
  }

  function downloadSvg(svgEl, filename) {
    if (!svgEl) return;
    const xml = new XMLSerializer().serializeToString(svgEl);
    const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = (filename || "diagram").replace(/[^a-z0-9_-]+/gi, "_").slice(0, 48) + ".svg";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 400);
  }

  function copyText(text, btn) {
    const old = btn.textContent;
    const done = () => { btn.textContent = "Copied!"; setTimeout(() => { btn.textContent = old; }, 1100); };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => done());
    } else { done(); }
  }

  function wireHeaderButtons(card, raw, title) {
    const copyBtn = card.querySelector("[data-sci-copy]");
    if (copyBtn) copyBtn.onclick = () => copyText(raw, copyBtn);
    const dlBtn = card.querySelector("[data-sci-dl]");
    if (dlBtn) dlBtn.onclick = () => downloadSvg(card.querySelector(".qhub-sci-stage svg"), title || "qhub-diagram");
  }

  function badgesHtml(labels, extra) {
    const all = [...(Array.isArray(extra) ? extra : []), ...(Array.isArray(labels) ? labels.map(l => ({ text: l })) : [])];
    if (!all.length) return "";
    return `<div class="qhub-sci-badges">${all.map(item =>
      `<span class="qhub-sci-badge${item.cls ? " " + item.cls : ""}">${escHtml(item.text)}</span>`
    ).join("")}</div>`;
  }

  function svgText(x, y, text, opts = {}) {
    const p = palette();
    const fill = opts.fill || p.text;
    const size = opts.size || 12;
    const anchor = opts.anchor || "middle";
    const weight = opts.weight || 700;
    const halo = opts.halo !== false ? ` paint-order="stroke" stroke="${p.halo}" stroke-width="3.5" stroke-linejoin="round"` : "";
    const rot = opts.rotate ? ` transform="rotate(${opts.rotate} ${x.toFixed(1)} ${y.toFixed(1)})"` : "";
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${fill}" font-family="Space Mono,ui-monospace,monospace" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" dominant-baseline="middle"${halo}${rot}>${escHtml(text)}</text>`;
  }

  // =========================================================================
  // 1) PHYSICS FBD / VECTOR / RAY OPTICS / CIRCUIT RENDERER
  // =========================================================================
  const DIR_ANGLE = {
    right: 0, east: 0, "+x": 0,
    up: 90, north: 90, "+y": 90,
    left: 180, west: 180, "-x": 180,
    down: -90, south: -90, "-y": -90
  };

  function resolveColor(c, p, fallback) {
    const map = { red: p.red, blue: p.blue, green: p.green, amber: p.amber, orange: p.amber, purple: p.purple, accent: p.accent, line: p.line };
    if (!c) return fallback || p.red;
    return map[String(c).toLowerCase()] || c;
  }

  function arrowSvg(x1, y1, x2, y2, color, id, opts = {}) {
    const sw = opts.width || 2.6;
    const dash = opts.dashed ? ` stroke-dasharray="5,4"` : "";
    const label = opts.label || "";
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    let out = `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"${dash} marker-end="url(#${id})"/>`;
    if (label) {
      const lx = x2 + ux * (opts.labelOffset || 18);
      const ly = y2 + uy * (opts.labelOffset || 18);
      out += svgText(lx, ly, label, { fill: color, size: opts.fontSize || 11.5 });
    }
    return out;
  }

  function renderFbdMechanics(spec, p, uid) {
    const W = 460, H = 290;
    const body = String(spec.body || spec.type || "block").toLowerCase();
    const angleDeg = Number(spec.angle != null ? spec.angle : (body === "incline" ? 30 : 0));
    const angleRad = (angleDeg * Math.PI) / 180;
    const vecs = Array.isArray(spec.vectors || spec.forces) ? (spec.vectors || spec.forces) : [];
    const defs = vecs.map((v, i) => {
      const col = resolveColor(v.color, p, [p.red, p.blue, p.green, p.amber, p.purple][i % 5]);
      return `<marker id="${uid}_m${i}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="${col}"/></marker>`;
    }).join("");

    let bodySvg = "";
    let cx = 230, cy = 148;

    if (body === "incline") {
      const xL = 70, yB = 242, baseW = 290;
      const clampAng = Math.max(10, Math.min(55, angleDeg || 30));
      const rad = (clampAng * Math.PI) / 180;
      const peakH = Math.min(185, Math.tan(rad) * baseW);
      const effW = peakH / Math.tan(rad);
      const xR = xL + effW, yT = yB - peakH;
      // ground + wedge
      bodySvg += `<line x1="36" y1="${yB}" x2="424" y2="${yB}" stroke="${p.line}" stroke-width="2"/>`;
      for (let hx = 46; hx < 420; hx += 16) {
        bodySvg += `<line x1="${hx}" y1="${yB}" x2="${hx - 7}" y2="${yB + 9}" stroke="${p.muted}" stroke-width="1.2"/>`;
      }
      bodySvg += `<polygon points="${xL},${yB} ${xR.toFixed(1)},${yB} ${xR.toFixed(1)},${yT.toFixed(1)}" fill="${p.inclineFill}" stroke="${p.line}" stroke-width="2.2" stroke-linejoin="round"/>`;
      // angle arc
      const rArc = 42;
      const ax = xL + rArc * Math.cos(rad), ay = yB - rArc * Math.sin(rad);
      bodySvg += `<path d="M ${xL + rArc} ${yB} A ${rArc} ${rArc} 0 0 0 ${ax.toFixed(1)} ${ay.toFixed(1)}" fill="none" stroke="${p.accent}" stroke-width="1.6"/>`;
      bodySvg += svgText(xL + rArc + 14, yB - 11, `${clampAng}°`, { fill: p.accent, size: 10.5 });

      // block centered at t=0.52 along hypotenuse
      const t = 0.52;
      const px = xL + effW * t, py = yB - peakH * t;
      const bw = 54, bh = 38;
      // center above surface along normal
      cx = px - Math.sin(rad) * (bh / 2);
      cy = py - Math.cos(rad) * (bh / 2);
      bodySvg += `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) rotate(${-clampAng})">
        <rect x="${-bw / 2}" y="${-bh / 2}" width="${bw}" height="${bh}" rx="3" fill="${p.blockFill}" stroke="${p.blockStroke}" stroke-width="2.2"/>
        ${spec.mass ? svgText(0, 1, String(spec.mass), { size: 11.5, halo: false }) : ""}
      </g>`;
      // optional pulley at top corner
      if (spec.pulley) {
        const pCx = xR + 6, pCy = yT - 12;
        bodySvg += `<line x1="${xR.toFixed(1)}" y1="${yT.toFixed(1)}" x2="${pCx}" y2="${pCy}" stroke="${p.line}" stroke-width="2.5"/>`;
        bodySvg += `<circle cx="${pCx}" cy="${pCy}" r="11" fill="${p.surface}" stroke="${p.line}" stroke-width="2"/>`;
        bodySvg += `<circle cx="${pCx}" cy="${pCy}" r="2.5" fill="${p.line}"/>`;
        // hanging mass
        const ropeLen = 82;
        bodySvg += `<line x1="${pCx + 11}" y1="${pCy}" x2="${pCx + 11}" y2="${pCy + ropeLen}" stroke="${p.accent}" stroke-width="1.8"/>`;
        bodySvg += `<rect x="${pCx - 4}" y="${pCy + ropeLen}" width="30" height="26" rx="3" fill="${p.blockFill}" stroke="${p.blockStroke}" stroke-width="2"/>`;
        if (spec.mass2) bodySvg += svgText(pCx + 11, pCy + ropeLen + 13, String(spec.mass2), { size: 10, halo: false });
      }
    } else if (body === "pulley") {
      // Atwood machine style
      cx = 230; cy = 62;
      bodySvg += `<line x1="150" y1="28" x2="310" y2="28" stroke="${p.line}" stroke-width="3"/>`;
      for (let hx = 158; hx < 306; hx += 16) bodySvg += `<line x1="${hx}" y1="28" x2="${hx + 6}" y2="18" stroke="${p.muted}" stroke-width="1.2"/>`;
      bodySvg += `<line x1="230" y1="28" x2="230" y2="68" stroke="${p.line}" stroke-width="3"/>`;
      bodySvg += `<circle cx="230" cy="72" r="24" fill="${p.surface}" stroke="${p.line}" stroke-width="2.5"/>`;
      bodySvg += `<circle cx="230" cy="72" r="4" fill="${p.line}"/>`;
      // left mass m1 & right mass m2
      const lX = 206, rX = 254, lY = 166, rY = 198;
      bodySvg += `<line x1="${lX}" y1="72" x2="${lX}" y2="${lY - 22}" stroke="${p.accent}" stroke-width="2"/>`;
      bodySvg += `<line x1="${rX}" y1="72" x2="${rX}" y2="${rY - 22}" stroke="${p.accent}" stroke-width="2"/>`;
      bodySvg += `<rect x="${lX - 22}" y="${lY - 22}" width="44" height="44" rx="4" fill="${p.blockFill}" stroke="${p.blockStroke}" stroke-width="2.2"/>`;
      bodySvg += svgText(lX, lY, String(spec.mass1 || spec.mass || "m₁"), { size: 12, halo: false });
      bodySvg += `<rect x="${rX - 22}" y="${rY - 22}" width="44" height="44" rx="4" fill="${p.blockFill}" stroke="${p.blockStroke}" stroke-width="2.2"/>`;
      bodySvg += svgText(rX, rY, String(spec.mass2 || "m₂"), { size: 12, halo: false });
      cx = lX; cy = lY;
    } else if (body === "circle" || body === "sphere" || body === "particle") {
      const r = body === "particle" ? 7 : 34;
      bodySvg += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${body === "particle" ? p.accent : p.blockFill}" stroke="${p.blockStroke}" stroke-width="2.4"/>`;
      if (spec.mass && body !== "particle") bodySvg += svgText(cx, cy, String(spec.mass), { size: 13, halo: false });
    } else {
      // flat surface + block
      if (spec.surface !== false) {
        const sy = cy + 28;
        bodySvg += `<line x1="70" y1="${sy}" x2="390" y2="${sy}" stroke="${p.line}" stroke-width="2"/>`;
        for (let hx = 80; hx < 386; hx += 16) bodySvg += `<line x1="${hx}" y1="${sy}" x2="${hx - 7}" y2="${sy + 9}" stroke="${p.muted}" stroke-width="1.2"/>`;
      }
      bodySvg += `<rect x="${cx - 38}" y="${cy - 28}" width="76" height="56" rx="4" fill="${p.blockFill}" stroke="${p.blockStroke}" stroke-width="2.4"/>`;
      bodySvg += svgText(cx, cy, String(spec.mass || "m"), { size: 13, halo: false });
    }

    // Subtle axes if requested
    if (spec.axes) {
      bodySvg += `<line x1="${cx - 120}" y1="${cy}" x2="${cx + 120}" y2="${cy}" stroke="${p.grid}" stroke-width="1.2" stroke-dasharray="4,4"/>`;
      bodySvg += `<line x1="${cx}" y1="${cy - 105}" x2="${cx}" y2="${cy + 105}" stroke="${p.grid}" stroke-width="1.2" stroke-dasharray="4,4"/>`;
    }

    let vecSvg = "";
    vecs.forEach((v, i) => {
      const col = resolveColor(v.color, p, [p.red, p.blue, p.green, p.amber, p.purple][i % 5]);
      let deg = 0;
      if (typeof v.angle === "number") deg = v.angle;
      else if (typeof v.angle === "string" && DIR_ANGLE[v.angle.toLowerCase()] != null) deg = DIR_ANGLE[v.angle.toLowerCase()];
      else if (typeof v.dir === "string" && DIR_ANGLE[v.dir.toLowerCase()] != null) deg = DIR_ANGLE[v.dir.toLowerCase()];
      const rad = (deg * Math.PI) / 180;
      const lenPx = Math.max(36, Math.min(115, Number(v.length || 1) * (Number(v.length || 1) > 10 ? 1 : 68)));
      let ox = cx, oy = cy;
      if (Array.isArray(v.origin) && v.origin.length === 2) { ox = cx + Number(v.origin[0]); oy = cy - Number(v.origin[1]); }
      else if (v.origin === "top") oy = cy - 28;
      else if (v.origin === "bottom") oy = cy + 28;
      else if (v.origin === "left") ox = cx - 34;
      else if (v.origin === "right") ox = cx + 34;
      const x2 = ox + Math.cos(rad) * lenPx;
      const y2 = oy - Math.sin(rad) * lenPx;
      vecSvg += arrowSvg(ox, oy, x2, y2, col, `${uid}_m${i}`, { label: v.label || "", dashed: !!v.dashed });
      if (v.showComponents && Math.abs(Math.cos(rad)) > 0.15 && Math.abs(Math.sin(rad)) > 0.15) {
        vecSvg += `<line x1="${ox.toFixed(1)}" y1="${oy.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${oy.toFixed(1)}" stroke="${col}" stroke-width="1.3" stroke-dasharray="4,3" opacity="0.65"/>`;
        vecSvg += `<line x1="${x2.toFixed(1)}" y1="${oy.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="1.3" stroke-dasharray="4,3" opacity="0.65"/>`;
      }
    });

    const noteSvg = angleDeg && body === "block" && spec.mass
      ? "" : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <defs>${defs}</defs>
      <rect x="0" y="0" width="${W}" height="${H}" fill="${p.bg}" rx="8"/>
      ${bodySvg}${vecSvg}${noteSvg}
    </svg>`;
  }

  function renderFbdOptics(spec, p, uid) {
    const W = 480, H = 250;
    const midX = 255, axisY = 132;
    const body = String(spec.body || spec.type || "convex_lens").toLowerCase();
    const isMirror = body.includes("mirror");
    const isConcave = body.includes("concave");
    // Sign convention: f > 0 converging (convex lens / concave mirror), f < 0 diverging
    const converging = isMirror ? isConcave : !isConcave;
    const fRaw = Math.abs(Number(spec.f || spec.focalLength || 10));
    const uRaw = Math.abs(Number(spec.u || spec.objectDist || (converging ? fRaw * 2.2 : fRaw * 1.5)));
    const maxPhys = Math.max(uRaw, fRaw * 2.2, 12);
    const scale = Math.min(180 / maxPhys, 12);
    const fPx = Math.max(38, Math.min(92, fRaw * scale));
    const uPx = Math.max(24, Math.min(195, uRaw * scale));
    const hObj = Math.max(28, Math.min(62, Number(spec.objectHeight || 46)));
    const objX = midX - uPx;

    // Thin lens / mirror equation in converging-positive coords: 1/v = 1/f_eff - 1/u
    const fEff = converging ? fPx : -fPx;
    const denom = (1 / fEff) - (1 / uPx);
    const vPx = Math.abs(denom) < 0.0008 ? 9999 : (1 / denom); // + real side (right for lens, left for mirror)
    const isVirtual = vPx < 0;
    const atInf = Math.abs(vPx) > 1000;
    const clampedV = Math.max(-210, Math.min(200, vPx));
    const imgX = isMirror ? (midX - clampedV) : (midX + clampedV);
    const m = atInf ? 0 : -(clampedV / uPx);
    const hImg = Math.max(-84, Math.min(84, m * hObj));

    let svg = `<defs>
      <marker id="${uid}_ao" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="${p.blue}"/></marker>
      <marker id="${uid}_ai" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="${p.green}"/></marker>
    </defs>
    <rect x="0" y="0" width="${W}" height="${H}" fill="${p.bg}" rx="8"/>
    <line x1="20" y1="${axisY}" x2="${W - 20}" y2="${axisY}" stroke="${p.muted}" stroke-width="1.5" stroke-dasharray="5,4"/>`;

    // Draw optical element
    if (isMirror) {
      const curve = isConcave ? -20 : 20;
      svg += `<path d="M ${midX} ${axisY - 82} Q ${midX - curve} ${axisY} ${midX} ${axisY + 82}" fill="none" stroke="${p.line}" stroke-width="3.2"/>`;
      for (let dy = -72; dy <= 72; dy += 16) {
        const t = (dy + 82) / 164;
        const bx = (1 - t) * (1 - t) * midX + 2 * (1 - t) * t * (midX - curve) + t * t * midX;
        svg += `<line x1="${bx.toFixed(1)}" y1="${axisY + dy}" x2="${(bx + 8).toFixed(1)}" y2="${axisY + dy - 6}" stroke="${p.muted}" stroke-width="1.2"/>`;
      }
      svg += `<circle cx="${midX}" cy="${axisY}" r="3" fill="${p.line}"/>`;
      svg += svgText(midX + 10, axisY + 14, "P", { size: 10, fill: p.muted });
    } else {
      svg += `<line x1="${midX}" y1="${axisY - 88}" x2="${midX}" y2="${axisY + 88}" stroke="${p.grid}" stroke-width="1.2"/>`;
      if (converging) {
        svg += `<path d="M ${midX} ${axisY - 78} Q ${midX + 20} ${axisY} ${midX} ${axisY + 78} Q ${midX - 20} ${axisY} ${midX} ${axisY - 78} Z" fill="rgba(96,165,250,0.18)" stroke="${p.blue}" stroke-width="2.4"/>`;
      } else {
        svg += `<path d="M ${midX - 16} ${axisY - 78} L ${midX + 16} ${axisY - 78} Q ${midX + 4} ${axisY} ${midX + 16} ${axisY + 78} L ${midX - 16} ${axisY + 78} Q ${midX - 4} ${axisY} ${midX - 16} ${axisY - 78} Z" fill="rgba(96,165,250,0.18)" stroke="${p.blue}" stroke-width="2.4"/>`;
      }
      svg += svgText(midX, axisY + 15, "O", { size: 10, fill: p.muted });
    }

    // Focal points
    const pts = isMirror
      ? [{ x: midX + (converging ? -fPx : fPx), l: "F" }, { x: midX + (converging ? -2 * fPx : 2 * fPx), l: "C" }]
      : [{ x: midX - fPx, l: "F₁" }, { x: midX - 2 * fPx, l: "2F₁" }, { x: midX + fPx, l: "F₂" }, { x: midX + 2 * fPx, l: "2F₂" }];
    pts.forEach(pt => {
      if (pt.x > 24 && pt.x < W - 24) {
        svg += `<circle cx="${pt.x.toFixed(1)}" cy="${axisY}" r="3.2" fill="${p.accent}"/>`;
        svg += svgText(pt.x, axisY + 16, pt.l, { size: 10, fill: p.accent });
      }
    });

    // Object arrow
    svg += `<line x1="${objX.toFixed(1)}" y1="${axisY}" x2="${objX.toFixed(1)}" y2="${(axisY - hObj).toFixed(1)}" stroke="${p.blue}" stroke-width="3" marker-end="url(#${uid}_ao)"/>`;
    svg += svgText(objX, axisY - hObj - 12, "Object", { size: 9.5, fill: p.blue });

    // Principal rays
    const topY = axisY - hObj;
    svg += `<line x1="${objX.toFixed(1)}" y1="${topY}" x2="${midX}" y2="${topY}" stroke="${p.amber}" stroke-width="1.8"/>`;
    if (!atInf && imgX > 18 && imgX < W - 18) {
      const imgTipY = axisY + hImg;
      // Ray 1 after element
      svg += `<line x1="${midX}" y1="${topY}" x2="${imgX.toFixed(1)}" y2="${imgTipY.toFixed(1)}" stroke="${p.amber}" stroke-width="1.8"${isVirtual ? ' stroke-dasharray="5,4"' : ""}/>`;
      // Ray 2 through optical center / pole
      svg += `<line x1="${objX.toFixed(1)}" y1="${topY}" x2="${midX}" y2="${axisY}" stroke="${p.red}" stroke-width="1.6"/>`;
      svg += `<line x1="${midX}" y1="${axisY}" x2="${imgX.toFixed(1)}" y2="${imgTipY.toFixed(1)}" stroke="${p.red}" stroke-width="1.6"${isVirtual ? ' stroke-dasharray="5,4"' : ""}/>`;
      // Image arrow
      svg += `<line x1="${imgX.toFixed(1)}" y1="${axisY}" x2="${imgX.toFixed(1)}" y2="${imgTipY.toFixed(1)}" stroke="${p.green}" stroke-width="3"${isVirtual ? ' stroke-dasharray="4,3"' : ""} marker-end="url(#${uid}_ai)"/>`;
      svg += svgText(imgX, imgTipY + (hImg >= 0 ? 13 : -13), isVirtual ? "Virtual Img" : "Real Img", { size: 9.5, fill: p.green });
    } else {
      svg += `<line x1="${midX}" y1="${topY}" x2="${midX + fPx}" y2="${axisY}" stroke="${p.amber}" stroke-width="1.8"/>`;
      svg += svgText(W - 88, 34, "Image at ∞", { size: 10, fill: p.green });
    }

    const summary = atInf ? "Image at infinity" : `${isVirtual ? "Virtual & Erect" : "Real & Inverted"} · |m| ≈ ${Math.abs(m).toFixed(2)}`;
    svg += svgText(W / 2, H - 16, summary, { size: 10.5, fill: p.muted, halo: false });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${svg}</svg>`;
  }

  function renderCircuitElement(el, x1, y1, x2, y2, p) {
    const type = String(el?.type || "resistor").toLowerCase();
    const label = el?.label || el?.value || "";
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    const halfSpan = Math.min(28, len * 0.34);
    const labelDy = Math.abs(dy) > Math.abs(dx) ? 0 : -20;
    const labelDx = Math.abs(dy) > Math.abs(dx) ? (x1 > 240 ? 32 : -32) : 0;

    let inner = "";
    if (type === "battery" || type === "cell" || type === "source") {
      inner = `
        <line x1="${-halfSpan}" y1="0" x2="-7" y2="0" stroke="${p.line}" stroke-width="2.2"/>
        <line x1="-7" y1="-15" x2="-7" y2="15" stroke="${p.accent}" stroke-width="3"/>
        <line x1="7" y1="-8" x2="7" y2="8" stroke="${p.accent}" stroke-width="3"/>
        <line x1="7" y1="0" x2="${halfSpan}" y2="0" stroke="${p.line}" stroke-width="2.2"/>
        ${svgText(-14, -18, "+", { size: 10, fill: p.red, halo: false })}
      `;
    } else if (type === "capacitor" || type === "c") {
      inner = `
        <line x1="${-halfSpan}" y1="0" x2="-6" y2="0" stroke="${p.line}" stroke-width="2.2"/>
        <line x1="-6" y1="-14" x2="-6" y2="14" stroke="${p.blue}" stroke-width="3"/>
        <line x1="6" y1="-14" x2="6" y2="14" stroke="${p.blue}" stroke-width="3"/>
        <line x1="6" y1="0" x2="${halfSpan}" y2="0" stroke="${p.line}" stroke-width="2.2"/>
      `;
    } else if (type === "ammeter" || type === "voltmeter") {
      const ch = type === "ammeter" ? "A" : "V";
      inner = `
        <line x1="${-halfSpan}" y1="0" x2="-14" y2="0" stroke="${p.line}" stroke-width="2.2"/>
        <circle cx="0" cy="0" r="14" fill="${p.surface}" stroke="${p.green}" stroke-width="2.2"/>
        ${svgText(0, 1, ch, { size: 12, fill: p.green, halo: false })}
        <line x1="14" y1="0" x2="${halfSpan}" y2="0" stroke="${p.line}" stroke-width="2.2"/>
      `;
    } else if (type === "switch") {
      inner = `
        <line x1="${-halfSpan}" y1="0" x2="-12" y2="0" stroke="${p.line}" stroke-width="2.2"/>
        <circle cx="-12" cy="0" r="3" fill="${p.line}"/>
        <circle cx="12" cy="0" r="3" fill="${p.line}"/>
        <line x1="-12" y1="0" x2="10" y2="-11" stroke="${p.amber}" stroke-width="2.4"/>
        <line x1="12" y1="0" x2="${halfSpan}" y2="0" stroke="${p.line}" stroke-width="2.2"/>
      `;
    } else {
      // Resistor zigzag
      const pts = [
        `${-halfSpan},0`, "-20,0", "-15,-9", "-8,9", "0,-9", "8,9", "15,-9", "20,0", `${halfSpan},0`
      ].join(" ");
      inner = `<polyline points="${pts}" fill="none" stroke="${p.red}" stroke-width="2.3" stroke-linejoin="round"/>`;
    }

    const wireBefore = `<line x1="${x1}" y1="${y1}" x2="${(mx - (dx / len) * halfSpan).toFixed(1)}" y2="${(my - (dy / len) * halfSpan).toFixed(1)}" stroke="${p.line}" stroke-width="2.2"/>`;
    const wireAfter = `<line x1="${(mx + (dx / len) * halfSpan).toFixed(1)}" y1="${(my + (dy / len) * halfSpan).toFixed(1)}" x2="${x2}" y2="${y2}" stroke="${p.line}" stroke-width="2.2"/>`;
    const lbl = label ? svgText(mx + labelDx, my + labelDy, label, { size: 11, fill: p.text }) : "";
    return `${wireBefore}${wireAfter}<g transform="translate(${mx.toFixed(1)},${my.toFixed(1)}) rotate(${ang.toFixed(1)})">${inner}</g>${lbl}`;
  }

  function renderFbdCircuit(spec, p) {
    const W = 460, H = 250;
    const els = Array.isArray(spec.elements) && spec.elements.length
      ? spec.elements
      : [{ type: "battery", label: "12V" }, { type: "resistor", label: "4Ω" }, { type: "resistor", label: "2Ω" }];
    const xL = 74, xR = 386, yT = 66, yB = 192;
    let svg = `<rect x="0" y="0" width="${W}" height="${H}" fill="${p.bg}" rx="8"/>`;
    const slots = [
      [xL, yB, xL, yT], // left
      [xL, yT, xR, yT], // top
      [xR, yT, xR, yB], // right
      [xR, yB, xL, yB]  // bottom
    ];
    // Place battery on left or bottom if present
    const ordered = [...els];
    for (let i = 0; i < 4; i++) {
      const [ax, ay, bx, by] = slots[i];
      if (i === 1 && ordered.length > 4) {
        const midX = (ax + bx) / 2;
        svg += renderCircuitElement(ordered[1], ax, ay, midX, ay, p);
        svg += renderCircuitElement(ordered[4], midX, ay, bx, by, p);
      } else if (ordered[i]) {
        svg += renderCircuitElement(ordered[i], ax, ay, bx, by, p);
      } else {
        svg += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${p.line}" stroke-width="2.2"/>`;
      }
    }
    if (spec.current) {
      svg += svgText((xL + xR) / 2, yT + 22, `→ I = ${spec.current}`, { size: 10.5, fill: p.accent, halo: false });
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${svg}</svg>`;
  }

  function renderFbdCard(card, raw) {
    let spec;
    try { spec = parseJsonSafe(raw); } catch (e) {
      card.innerHTML = `<div class="qhub-sci-err">Invalid FBD JSON: ${escHtml(e.message)}</div>`;
      return;
    }
    const p = palette();
    const uid = `qsfbd_${++uidCounter}`;
    const body = String(spec.body || spec.type || "block").toLowerCase();
    const title = spec.title || "Physics Diagram";
    let svg = "";
    if (body.includes("lens") || body.includes("mirror")) svg = renderFbdOptics(spec, p, uid);
    else if (body === "circuit") svg = renderFbdCircuit(spec, p);
    else svg = renderFbdMechanics(spec, p, uid);

    if (!card.hasAttribute("data-sci-nolib")) addToLibrary("fbd", raw, title);
    card.innerHTML = `
      <div class="qhub-sci-hd">
        <span class="qhub-sci-title">⚡ ${escHtml(title)}</span>
        <span class="qhub-sci-btns">
          <button type="button" class="qhub-sci-btn" data-sci-stylus title="Send diagram to StylusHub">↗ StylusHub</button>
          <button type="button" class="qhub-sci-btn" data-sci-copy>Copy JSON</button>
          <button type="button" class="qhub-sci-btn" data-sci-dl>↓ SVG</button>
        </span>
      </div>
      <div class="qhub-sci-stage">${svg}</div>
      ${badgesHtml(spec.labels)}
    `;
    wireHeaderButtons(card, raw, title);
    card.querySelector("[data-sci-stylus]")?.addEventListener("click", e => {
      sendSvgToStylusHub(title, card.querySelector(".qhub-sci-stage svg"), spec.labels, e.target);
    });
    attachPinchZoom(card.querySelector(".qhub-sci-stage"));
  }

  // =========================================================================
  // 2) ORBITAL BOX (Hund's Rule) & ENERGY-LEVEL TRANSITIONS RENDERER
  // =========================================================================
  const SUBSHELL_BOXES = { s: 1, p: 3, d: 5, f: 7 };
  const SUP_DIGITS = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  function toSup(n) { return String(n).replace(/\d/g, d => SUP_DIGITS[Number(d)] || d); }

  function parseConfigSubshells(configStr) {
    const out = [];
    const coreMatch = String(configStr || "").match(/^(\[[A-Za-z]{2}\])/);
    const core = coreMatch ? coreMatch[1] : "";
    const re = /([1-7][spdf])\s*\^?\s*(\d{1,2})/gi;
    let m;
    while ((m = re.exec(String(configStr || ""))) !== null) {
      const name = m[1].toLowerCase();
      const type = name.slice(-1);
      out.push({ name, electrons: Number(m[2]), boxCount: SUBSHELL_BOXES[type] || 1 });
    }
    return { core, subshells: out };
  }

  function fillHund(boxCount, electrons, lowSpin) {
    const boxes = Array.from({ length: boxCount }, () => []);
    let rem = Math.max(0, Math.min(boxCount * 2, Number(electrons || 0)));
    if (lowSpin && boxCount === 5 && rem <= 6) {
      // Crystal-field t2g first (first 3 boxes), Hund then pair within t2g
      for (let i = 0; i < 3 && rem > 0; i++, rem--) boxes[i].push(1);
      for (let i = 0; i < 3 && rem > 0; i++, rem--) boxes[i].push(-1);
      return boxes;
    }
    for (let i = 0; i < boxCount && rem > 0; i++, rem--) boxes[i].push(1);
    for (let i = 0; i < boxCount && rem > 0; i++, rem--) boxes[i].push(-1);
    return boxes;
  }

  function renderOrbitalBoxes(spec, p) {
    let core = spec.core || "";
    let subs = Array.isArray(spec.subshells) ? spec.subshells : [];
    if (!subs.length && spec.config) {
      const parsed = parseConfigSubshells(spec.config);
      if (!core) core = parsed.core;
      subs = parsed.subshells;
    }
    if (!subs.length) return { svg: "", badges: [], err: "No subshells or config provided." };

    const boxW = 34, boxH = 34, gap = 16;
    const normSubs = subs.map(s => {
      const name = String(s.name || "3d");
      const typeMatch = name.match(/[spdf]/i);
      const boxCount = Number(s.boxCount || s.boxes || (typeMatch ? SUBSHELL_BOXES[typeMatch[0].toLowerCase()] : 1));
      const filled = Array.isArray(s.custom)
        ? s.custom
        : fillHund(boxCount, s.electrons != null ? s.electrons : s.count || 0, s.pairing === "low-spin" || spec.pairing === "low-spin");
      return { name, boxCount, filled, electrons: filled.reduce((a, b) => a + b.length, 0), subLabels: s.subLabels || null };
    });

    const coreW = core ? 54 : 16;
    let totalW = coreW + normSubs.reduce((sum, s) => sum + s.boxCount * boxW + gap, 0) + 12;
    totalW = Math.max(totalW, 240);
    const hasSubLabels = normSubs.some(s => Array.isArray(s.subLabels));
    const H = hasSubLabels ? 112 : 96;
    const boxY = 34;

    let unpaired = 0;
    let svg = `<rect x="0" y="0" width="${totalW}" height="${H}" fill="${p.bg}" rx="8"/>`;
    if (core) {
      svg += svgText(30, boxY + boxH / 2, core, { size: 13.5, fill: p.accent, halo: false });
    }
    let curX = coreW;
    normSubs.forEach(s => {
      const groupW = s.boxCount * boxW;
      svg += svgText(curX + groupW / 2, 18, `${s.name}${toSup(s.electrons)}`, { size: 12, fill: p.text, halo: false });
      for (let i = 0; i < s.boxCount; i++) {
        const bx = curX + i * boxW;
        svg += `<rect x="${bx}" y="${boxY}" width="${boxW}" height="${boxH}" fill="${p.boxBg}" stroke="${p.border}" stroke-width="1.8"/>`;
        const spins = s.filled[i] || [];
        if (spins.length === 1) unpaired += 1;
        spins.forEach(sp => {
          const ax = spins.length === 1 ? bx + boxW / 2 : (sp > 0 ? bx + boxW * 0.34 : bx + boxW * 0.66);
          if (sp > 0) {
            svg += `<line x1="${ax}" y1="${boxY + 27}" x2="${ax}" y2="${boxY + 7}" stroke="${p.up}" stroke-width="2.2" stroke-linecap="round"/>`;
            svg += `<polyline points="${ax - 4},${boxY + 13} ${ax},${boxY + 7} ${ax + 4},${boxY + 13}" fill="none" stroke="${p.up}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
          } else {
            svg += `<line x1="${ax}" y1="${boxY + 7}" x2="${ax}" y2="${boxY + 27}" stroke="${p.down}" stroke-width="2.2" stroke-linecap="round"/>`;
            svg += `<polyline points="${ax - 4},${boxY + 21} ${ax},${boxY + 27} ${ax + 4},${boxY + 21}" fill="none" stroke="${p.down}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
          }
        });
        if (Array.isArray(s.subLabels) && s.subLabels[i]) {
          svg += svgText(bx + boxW / 2, boxY + boxH + 14, s.subLabels[i], { size: 8.5, fill: p.muted, halo: false });
        }
      }
      curX += groupW + gap;
    });

    const mu = Math.sqrt(unpaired * (unpaired + 2));
    const badges = [
      { text: `Unpaired e⁻: ${unpaired}` },
      { text: unpaired > 0 ? "Paramagnetic" : "Diamagnetic", cls: unpaired > 0 ? "para" : "dia" },
      { text: `μ = √[${unpaired}(${unpaired}+2)] = ${mu.toFixed(2)} BM` }
    ];
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${H}" width="${totalW}" height="${H}">${svg}</svg>`, badges };
  }

  function renderEnergyLadder(spec, p, uid) {
    const H_LEVELS = [
      { n: 1, energy: -13.6, label: "n = 1" },
      { n: 2, energy: -3.4, label: "n = 2" },
      { n: 3, energy: -1.51, label: "n = 3" },
      { n: 4, energy: -0.85, label: "n = 4" },
      { n: 5, energy: -0.54, label: "n = 5" },
      { n: 6, energy: -0.38, label: "n = 6" }
    ];
    const levels = Array.isArray(spec.levels) && spec.levels.length ? spec.levels : H_LEVELS;
    const transitions = Array.isArray(spec.transitions) ? spec.transitions : [];
    const W = 460, H = 260;
    const xL = 78, xR = 370;
    const yByN = {};
    // Clean compressed ladder spacing so n=1..6 are all legible
    const yTop = 34, yBot = 228;
    const sorted = [...levels].sort((a, b) => Number(a.n) - Number(b.n));
    const weights = sorted.map((_, i) => i === 0 ? 0 : Math.pow(i / (sorted.length - 1 || 1), 0.58));
    sorted.forEach((lv, i) => {
      yByN[lv.n] = yBot - weights[i] * (yBot - yTop);
    });

    const seriesColor = toN => {
      if (toN === 1) return p.purple;
      if (toN === 2) return p.red;
      if (toN === 3) return p.amber;
      return p.blue;
    };

    let defs = "";
    let svg = `<rect x="0" y="0" width="${W}" height="${H}" fill="${p.bg}" rx="8"/>`;
    sorted.forEach(lv => {
      const y = yByN[lv.n];
      svg += `<line x1="${xL}" y1="${y.toFixed(1)}" x2="${xR}" y2="${y.toFixed(1)}" stroke="${p.line}" stroke-width="1.8"/>`;
      svg += svgText(xL - 10, y, lv.label || `n=${lv.n}`, { size: 10.5, anchor: "end", fill: p.accent, halo: false });
      if (lv.energy != null) {
        svg += svgText(xR + 10, y, `${lv.energy} eV`, { size: 10, anchor: "start", fill: p.muted, halo: false });
      }
    });

    const count = transitions.length || 1;
    transitions.forEach((tr, i) => {
      const y1 = yByN[tr.from];
      const y2 = yByN[tr.to];
      if (y1 == null || y2 == null) return;
      const col = resolveColor(tr.color, p, seriesColor(Number(tr.to)));
      const tx = xL + 42 + (i * (xR - xL - 84)) / Math.max(1, count - 1 || 1);
      defs += `<marker id="${uid}_t${i}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="${col}"/></marker>`;
      svg += `<line x1="${tx.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${(y2 + (y2 > y1 ? -3 : 3)).toFixed(1)}" stroke="${col}" stroke-width="2.5" marker-end="url(#${uid}_t${i})"/>`;
      if (tr.label) {
        const ly = (y1 + y2) / 2;
        svg += svgText(tx, ly, tr.label, { size: 9.2, fill: col, rotate: -90 });
      }
    });

    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${defs}</defs>${svg}</svg>`,
      badges: []
    };
  }

  function renderOrbitalCard(card, raw) {
    let spec;
    try { spec = parseJsonSafe(raw); } catch (e) {
      card.innerHTML = `<div class="qhub-sci-err">Invalid Orbital JSON: ${escHtml(e.message)}</div>`;
      return;
    }
    const p = palette();
    const uid = `qsorb_${++uidCounter}`;
    const mode = String(spec.mode || (spec.transitions || spec.levels ? "energy" : "boxes")).toLowerCase();
    const title = spec.title || (mode === "energy" ? "Energy-Level Transitions" : "Orbital Box Diagram");
    const res = mode === "energy" ? renderEnergyLadder(spec, p, uid) : renderOrbitalBoxes(spec, p);
    if (res.err) {
      card.innerHTML = `<div class="qhub-sci-err">${escHtml(res.err)}</div>`;
      return;
    }
    if (!card.hasAttribute("data-sci-nolib")) addToLibrary("orbital", raw, title);
    card.innerHTML = `
      <div class="qhub-sci-hd">
        <span class="qhub-sci-title">⚛ ${escHtml(title)}</span>
        <span class="qhub-sci-btns">
          <button type="button" class="qhub-sci-btn" data-sci-stylus title="Send diagram to StylusHub">↗ StylusHub</button>
          <button type="button" class="qhub-sci-btn" data-sci-copy>Copy JSON</button>
          <button type="button" class="qhub-sci-btn" data-sci-dl>↓ SVG</button>
        </span>
      </div>
      <div class="qhub-sci-stage">${res.svg}</div>
      ${badgesHtml(spec.labels, res.badges)}
    `;
    wireHeaderButtons(card, raw, title);
    card.querySelector("[data-sci-stylus]")?.addEventListener("click", e => {
      sendSvgToStylusHub(title, card.querySelector(".qhub-sci-stage svg"), spec.labels, e.target);
    });
    attachPinchZoom(card.querySelector(".qhub-sci-stage"));
  }

  // =========================================================================
  // 3) INTERACTIVE PUNNETT SQUARE / HARDY-WEINBERG GRID
  // =========================================================================
  function parseGenotypeToLoci(geno) {
    const s = String(geno || "").replace(/\s+/g, "");
    const loci = [];
    for (let i = 0; i < s.length; i += 2) {
      const a = s[i], b = s[i + 1];
      if (!a || !b) break;
      loci.push([a, b]);
    }
    return loci;
  }

  function gametesFromParent(geno) {
    const loci = parseGenotypeToLoci(geno);
    if (!loci.length) return [];
    let out = [""];
    loci.forEach(([a, b]) => {
      const next = [];
      const alleles = a === b ? [a] : [a, b];
      out.forEach(prefix => alleles.forEach(al => next.push(prefix + al)));
      out = next;
    });
    return out;
  }

  function combineGametes(g1, g2) {
    const len = Math.max(g1.length, g2.length);
    let out = "";
    for (let i = 0; i < len; i++) {
      const a = g1[i] || "", b = g2[i] || "";
      if (!a || !b) { out += a + b; continue; }
      const aUpper = a === a.toUpperCase() && a !== a.toLowerCase();
      const bUpper = b === b.toUpperCase() && b !== b.toLowerCase();
      if (aUpper && !bUpper) out += a + b;
      else if (!aUpper && bUpper) out += b + a;
      else out += a <= b ? a + b : b + a;
    }
    return out;
  }

  function phenotypeKey(geno, phenoMap) {
    const loci = parseGenotypeToLoci(geno);
    if (phenoMap && phenoMap[geno]) return phenoMap[geno];
    const parts = loci.map(([a, b]) => {
      const isDom = (a === a.toUpperCase() && a !== a.toLowerCase()) || (b === b.toUpperCase() && b !== b.toLowerCase());
      const letter = isDom ? a.toUpperCase() : a.toLowerCase();
      if (phenoMap && phenoMap[letter]) return phenoMap[letter];
      return isDom ? `${letter}_` : `${letter}${letter}`;
    });
    return parts.join(" ");
  }

  function gcd(a, b) { return b ? gcd(b, a % b) : a; }

  function renderPunnettCard(card, raw) {
    let spec;
    try { spec = parseJsonSafe(raw); } catch (e) {
      card.innerHTML = `<div class="qhub-sci-err">Invalid Punnett JSON: ${escHtml(e.message)}</div>`;
      return;
    }
    let p1 = Array.isArray(spec.p1) ? spec.p1.map(String) : [];
    let p2 = Array.isArray(spec.p2) ? spec.p2.map(String) : [];
    let parent1 = spec.parent1 || "";
    let parent2 = spec.parent2 || "";
    if (spec.cross && (!parent1 || !parent2)) {
      const parts = String(spec.cross).split(/\s*[×xX*]\s*/);
      parent1 = parent1 || (parts[0] || "").trim();
      parent2 = parent2 || (parts[1] || "").trim();
    }
    if (!p1.length && parent1) p1 = gametesFromParent(parent1);
    if (!p2.length && parent2) p2 = gametesFromParent(parent2);
    if (!p1.length || !p2.length) {
      card.innerHTML = `<div class="qhub-sci-err">Provide "cross": "AaBb x AaBb" or "p1"/"p2" gamete arrays.</div>`;
      return;
    }
    // Cap grid at 8x8 to stay fast on mobile
    p1 = p1.slice(0, 8); p2 = p2.slice(0, 8);
    const phenoMap = spec.phenotypes || spec.traits || null;
    const total = p1.length * p2.length;

    const genoCounts = {};
    const phenoCounts = {};
    const grid = p1.map(g1 => p2.map(g2 => {
      const geno = combineGametes(g1, g2);
      const pk = phenotypeKey(geno, phenoMap);
      genoCounts[geno] = (genoCounts[geno] || 0) + 1;
      phenoCounts[pk] = (phenoCounts[pk] || 0) + 1;
      return { geno, pk };
    }));

    const dark = isDark();
    const cellColors = dark
      ? ["rgba(245,195,94,0.26)", "rgba(96,165,250,0.26)", "rgba(74,222,128,0.24)", "rgba(248,113,113,0.24)", "rgba(192,132,252,0.24)", "rgba(251,146,60,0.26)"]
      : ["rgba(245,158,11,0.24)", "rgba(59,130,246,0.20)", "rgba(34,197,94,0.20)", "rgba(239,68,68,0.18)", "rgba(168,85,247,0.18)", "rgba(234,88,12,0.20)"];
    const phenoColor = {};
    Object.keys(phenoCounts).forEach((k, i) => { phenoColor[k] = cellColors[i % cellColors.length]; });

    const simplify = obj => {
      const entries = Object.entries(obj).sort((a, b) => b[1] - a[1]);
      const g = entries.reduce((acc, [, v]) => gcd(acc, v), 0) || 1;
      return entries.map(([k, v]) => `${k} (${v / g})`).join(" : ");
    };

    const title = spec.title || (parent1 && parent2 ? `Punnett Square: ${parent1} × ${parent2}` : "Interactive Punnett Square");
    const tblHtml = `<table class="qhub-pun-tbl">
      <thead><tr><th class="qhub-pun-hdr qhub-pun-corner">×</th>${p2.map(g => `<th class="qhub-pun-hdr">${escHtml(g)}</th>`).join("")}</tr></thead>
      <tbody>${grid.map((row, ri) => `<tr><th class="qhub-pun-hdr">${escHtml(p1[ri])}</th>${row.map(c =>
        `<td class="qhub-pun-cell" data-geno="${escAttr(c.geno)}" data-pk="${escAttr(c.pk)}" style="background:${phenoColor[c.pk]}"><b>${escHtml(c.geno)}</b>${phenoMap ? `<small>${escHtml(c.pk)}</small>` : ""}</td>`
      ).join("")}</tr>`).join("")}</tbody>
    </table>`;

    const genoSummary = simplify(genoCounts);
    const phenoSummary = simplify(phenoCounts);
    if (!card.hasAttribute("data-sci-nolib")) addToLibrary("punnett", raw, title);
    card.innerHTML = `
      <div class="qhub-sci-hd">
        <span class="qhub-sci-title">🧬 ${escHtml(title)}</span>
        <span class="qhub-sci-btns">
          <button type="button" class="qhub-sci-btn" data-sci-stylus title="Send Punnett square to StylusHub">↗ StylusHub</button>
          <button type="button" class="qhub-sci-btn" data-sci-reset>Reset</button>
          <button type="button" class="qhub-sci-btn" data-sci-copy>Copy JSON</button>
        </span>
      </div>
      <div class="qhub-pun-wrap">${tblHtml}</div>
      <div class="qhub-pun-status">Tap any cell to highlight matching genotypes</div>
      <div class="qhub-pun-ratios">
        <div><b>Genotypic (${total}):</b> ${escHtml(genoSummary)}</div>
        <div><b>Phenotypic (${total}):</b> ${escHtml(phenoSummary)}</div>
      </div>
      ${badgesHtml(spec.labels)}
    `;
    wireHeaderButtons(card, raw, title);
    card.querySelector("[data-sci-stylus]")?.addEventListener("click", e => {
      const svgStr = punnettToSvgString(title, p1, p2, grid, phenoMap, genoSummary, phenoSummary);
      const tmp = document.createElement("div");
      tmp.innerHTML = svgStr;
      sendSvgToStylusHub(title, tmp.querySelector("svg"), spec.labels, e.target);
    });

    let selectedGeno = "";
    const statusEl = card.querySelector(".qhub-pun-status");
    const cells = [...card.querySelectorAll(".qhub-pun-cell")];
    const applyHighlight = g => {
      selectedGeno = g;
      if (!g) {
        cells.forEach(td => td.classList.remove("dim", "hl"));
        statusEl.textContent = "Tap any cell to highlight matching genotypes";
        return;
      }
      const cnt = genoCounts[g] || 0;
      cells.forEach(td => {
        const hit = td.dataset.geno === g;
        td.classList.toggle("hl", hit);
        td.classList.toggle("dim", !hit);
      });
      const pct = ((cnt / total) * 100).toFixed(1).replace(/\.0$/, "");
      statusEl.textContent = `${g}: ${cnt}/${total} (${pct}%) — ${phenotypeKey(g, phenoMap)}`;
    };
    cells.forEach(td => {
      td.onclick = () => applyHighlight(selectedGeno === td.dataset.geno ? "" : td.dataset.geno);
    });
    const resetBtn = card.querySelector("[data-sci-reset]");
    if (resetBtn) resetBtn.onclick = () => applyHighlight("");
  }

  // =========================================================================
  // 4) LAZY ROTATABLE 3D MOLECULE VIEWER (3Dmol.js loaded ONLY on tap)
  // =========================================================================
  function load3Dmol() {
    if (global.$3Dmol) return Promise.resolve(global.$3Dmol);
    if (threeDmolPromise) return threeDmolPromise;
    threeDmolPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = THREE_DMOL_CDN;
      s.async = true;
      s.onload = () => global.$3Dmol ? resolve(global.$3Dmol) : reject(new Error("3Dmol.js missing"));
      s.onerror = () => { threeDmolPromise = null; reject(new Error("Could not load 3Dmol.js (check internet)")); };
      document.head.appendChild(s);
    });
    return threeDmolPromise;
  }

  async function fetchSdfForMolecule(smiles, title) {
    const enc = encodeURIComponent(smiles);
    const urls = [
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${enc}/SDF?record_type=3d`,
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${enc}/SDF?record_type=2d`
    ];
    if (title) {
      urls.push(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(title)}/SDF?record_type=3d`);
    }
    for (const u of urls) {
      try {
        const r = await fetch(u, { signal: AbortSignal.timeout(12000) });
        if (!r.ok) continue;
        const txt = await r.text();
        if (txt && txt.includes("V2000")) return { sdf: txt, is2d: u.includes("record_type=2d") };
      } catch {}
    }
    throw new Error("PubChem could not build a 3D conformer for this SMILES.");
  }

  function apply3dStyle(viewer, style) {
    if (!viewer) return;
    if (style === "stick") {
      viewer.setStyle({}, { stick: { radius: 0.16, colorscheme: "Jmol" } });
    } else if (style === "sphere") {
      viewer.setStyle({}, { sphere: { colorscheme: "Jmol" } });
    } else {
      viewer.setStyle({}, { stick: { radius: 0.14, colorscheme: "Jmol" }, sphere: { scale: 0.28, colorscheme: "Jmol" } });
    }
    viewer.render();
  }

  async function open3dViewer(opts) {
    ensureStyles();
    const smiles = String(opts?.smiles || "").trim();
    const title = String(opts?.title || "3D Molecule Viewer");
    if (!smiles) return;

    document.getElementById("qhub3dModal")?.remove();
    const modal = document.createElement("div");
    modal.id = "qhub3dModal";
    modal.innerHTML = `
      <div class="qhub-3d-box" role="dialog" aria-modal="true">
        <div class="qhub-3d-hd">
          <span class="qhub-3d-title">🧊 ${escHtml(title)}</span>
          <button type="button" class="qhub-3d-close" aria-label="Close">×</button>
        </div>
        <div class="qhub-3d-sub">SMILES: ${escHtml(smiles)}</div>
        <div class="qhub-3d-viewport" id="qhub3dViewport">
          <div class="qhub-3d-msg" id="qhub3dMsg">Loading 3Dmol.js & PubChem conformer…</div>
        </div>
        <div class="qhub-3d-bar">
          <span style="display:inline-flex;gap:4px;flex-wrap:wrap">
            <button type="button" data-3d-style="ballstick" class="on">Ball & Stick</button>
            <button type="button" data-3d-style="stick">Stick</button>
            <button type="button" data-3d-style="sphere">Sphere</button>
            <button type="button" data-3d-spin>Spin</button>
            <button type="button" data-3d-reset>Reset</button>
          </span>
          <span class="qhub-3d-hint">Drag to rotate · Pinch/scroll to zoom</span>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    let viewer = null, spinning = false;
    const close = () => {
      try { if (viewer && spinning) viewer.spin(false); } catch {}
      modal.remove();
    };
    modal.querySelector(".qhub-3d-close").onclick = close;
    modal.addEventListener("click", e => { if (e.target === modal) close(); });

    const msgEl = modal.querySelector("#qhub3dMsg");
    const vp = modal.querySelector("#qhub3dViewport");
    try {
      const [$3Dmol, data] = await Promise.all([load3Dmol(), fetchSdfForMolecule(smiles, title)]);
      if (!document.body.contains(modal)) return;
      viewer = $3Dmol.createViewer(vp, { backgroundColor: "#0f0d0a" });
      viewer.addModel(data.sdf, "sdf");
      apply3dStyle(viewer, "ballstick");
      viewer.zoomTo();
      viewer.render();
      msgEl.style.display = data.is2d ? "flex" : "none";
      if (data.is2d) {
        msgEl.style.alignItems = "flex-end";
        msgEl.textContent = "Showing PubChem 2D conformer (3D unavailable for this SMILES)";
      }
      modal.querySelectorAll("[data-3d-style]").forEach(btn => {
        btn.onclick = () => {
          modal.querySelectorAll("[data-3d-style]").forEach(b => b.classList.remove("on"));
          btn.classList.add("on");
          apply3dStyle(viewer, btn.dataset["3dStyle"]);
        };
      });
      const spinBtn = modal.querySelector("[data-3d-spin]");
      spinBtn.onclick = () => {
        spinning = !spinning;
        spinBtn.classList.toggle("on", spinning);
        viewer.spin(spinning ? "y" : false);
      };
      modal.querySelector("[data-3d-reset]").onclick = () => { viewer.zoomTo(); viewer.render(); };
    } catch (e) {
      if (msgEl) msgEl.textContent = e?.message || "Failed to load 3D view.";
    }
  }

  function enhanceChem3d(container) {
    if (!container || !container.querySelectorAll) return;
    ensureStyles();
    container.querySelectorAll(".qhub-chem-card[data-chem]").forEach(card => {
      if (card.querySelector("[data-chem-3d]")) return;
      const btnBar = card.querySelector(".qhub-chem-btns");
      if (!btnBar) return;
      let spec;
      try { spec = parseJsonSafe(card.getAttribute("data-chem") || ""); } catch { return; }
      const smiles = spec?.smiles || (Array.isArray(spec?.reaction) ? spec.reaction[0] : "");
      if (!smiles) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "qhub-chem-btn qhub-chem-3d-btn";
      btn.setAttribute("data-chem-3d", "1");
      btn.title = "Open interactive 3D rotatable model (loads only on tap)";
      btn.textContent = "🧊 3D";
      btn.onclick = e => {
        e.stopPropagation();
        open3dViewer({ smiles, title: spec.title || "3D Molecule" });
      };
      btnBar.insertBefore(btn, btnBar.firstChild);
    });

    if (!chemObserver && global.MutationObserver) {
      chemObserver = new MutationObserver(muts => {
        for (const m of muts) {
          for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            if (n.matches?.(".qhub-chem-btns") || n.querySelector?.(".qhub-chem-btns")) {
              enhanceChem3d(n.closest?.(".qhub-chem-card") || n.parentElement || document);
            }
          }
        }
      });
      if (document.body) chemObserver.observe(document.body, { childList: true, subtree: true });
    }
  }

  function hydrate(container) {
    if (!container || !container.querySelectorAll) return;
    ensureStyles();
    container.querySelectorAll(".qhub-sci-card[data-sci]:not([data-sci-rendered])").forEach(card => {
      card.setAttribute("data-sci-rendered", "1");
      const type = String(card.getAttribute("data-sci-type") || "").toLowerCase();
      const raw = card.getAttribute("data-sci") || "";
      if (type === "fbd") renderFbdCard(card, raw);
      else if (type === "orbital") renderOrbitalCard(card, raw);
      else if (type === "punnett") renderPunnettCard(card, raw);
    });
    enhanceChem3d(container);
  }

  global.QHubScience = {
    extractBlocks,
    restoreBlocks,
    hydrate,
    enhanceChem3d,
    open3dViewer,
    attachPinchZoom,
    sendSvgToStylusHub,
    SCI_LIB_KEY,
    loadLibrary,
    addToLibrary,
    removeFromLibrary,
    updateLibraryItem,
    _gametesFromParent: gametesFromParent,
    _combineGametes: combineGametes
  };
})(window);
