/*!
 * Q-Hub MemoNEET Interactive Widgets (ONLY for MemoNEET Match & Flashcard)
 * - Used ONLY inside StylusHub Test View & CBT Mode (never in Open Test View or Print/PDF)
 * - Flashcard: tap card to flip & reveal answer + full explanation + diagram (no extra Explain button)
 * - Match: tap item in either column to select (tap again to unselect), tap other column to pair with color coding, auto-reveals full result & explanation when all pairs are matched
 */
(function (global) {
  "use strict";

  const PAIR_COLORS = [
    { bg: "#dbeafe", bd: "#2563eb", fg: "#1e3a8a" }, // blue
    { bg: "#f3e8ff", bd: "#9333ea", fg: "#581c87" }, // purple
    { bg: "#ccfbf1", bd: "#0d9488", fg: "#115e59" }, // teal
    { bg: "#ffedd5", bd: "#ea580c", fg: "#7c2d12" }, // orange
    { bg: "#fce7f3", bd: "#db2777", fg: "#831843" }, // pink
    { bg: "#fef9c3", bd: "#ca8a04", fg: "#713f12" }  // yellow
  ];

  let stylesInjected = false;
  function ensureStyles() {
    if (stylesInjected) return;
    stylesInjected = true;
    const st = document.createElement("style");
    st.id = "qhubMemoWidgetStyles";
    st.textContent = `
      /* ===== Interactive MemoNEET Flashcard ===== */
      .mn-fc-wrap{margin:6px 0 8px;perspective:1200px}
      .mn-fc-card{position:relative;border:2.5px solid #1e1a17;border-radius:10px;background:linear-gradient(155deg,#27201c 0%,#1a1612 100%);color:#f5ebd7;padding:16px 16px 14px;cursor:pointer;box-shadow:4px 4px 0 #dcc58f;transition:transform .22s ease,border-color .2s ease;user-select:none;-webkit-tap-highlight-color:transparent}
      .mn-fc-card:active{transform:scale(.99)}
      .mn-fc-card.flipped{background:#fffdf6;color:#1e1a17;border-color:#2e8b4a;box-shadow:4px 4px 0 #b7e1c4}
      .mn-fc-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
      .mn-fc-pill{padding:2px 9px;border-radius:999px;font:800 9.5px "Space Mono",monospace;letter-spacing:.06em;background:#e0b24a;color:#1e1a17;border:1px solid #1e1a17}
      .mn-fc-card.flipped .mn-fc-pill{background:#2e8b4a;color:#fff;border-color:#14532d}
      .mn-fc-hint{font:700 10px "Space Mono",monospace;color:#f5c35e;background:rgba(224,178,74,.14);border:1px solid rgba(224,178,74,.45);padding:3px 9px;border-radius:999px}
      .mn-fc-card.flipped .mn-fc-hint{color:#166534;background:#dcfce7;border-color:#2e8b4a}
      .mn-fc-stem{font:700 14.5px/1.5 "Inter",sans-serif;text-align:center;margin:4px 0 8px}
      .mn-fc-stem img{max-width:100%;max-height:260px;border-radius:6px;margin-top:8px;background:#fff;padding:4px}
      .mn-fc-back{display:none;margin-top:8px;padding-top:10px;border-top:2px dashed #2e8b4a}
      .mn-fc-card.flipped .mn-fc-front-only{display:none}
      .mn-fc-card.flipped .mn-fc-back{display:block}
      .mn-fc-ans{padding:10px 12px;margin-bottom:10px;background:#dcfce7;border:2px solid #2e8b4a;border-radius:6px;color:#14532d;font:800 16px/1.35 "Inter",sans-serif;text-align:center}
      .mn-fc-expl{font:500 13px/1.55 "Inter",sans-serif;color:#1e1a17;background:#fefce8;border-left:4px solid #e0b24a;padding:9px 11px;border-radius:4px}
      .mn-fc-expl img{max-width:100%;margin-top:8px;border-radius:4px;border:1px solid #cbd5e1}

      /* ===== Interactive MemoNEET Match-the-Pair ===== */
      .mn-mp-wrap{margin:6px 0 8px}
      .mn-mp-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;flex-wrap:wrap}
      .mn-mp-tip{font:700 10px "Space Mono",monospace;color:#5a4d3c}
      .mn-mp-reset{padding:2px 8px;border:1.5px solid #1e1a17;background:#fffaf0;color:#1e1a17;font:800 9.5px "Space Mono",monospace;cursor:pointer;box-shadow:1.5px 1.5px 0 #dcc58f}
      .mn-mp-reset:hover{background:#e0b24a}
      .mn-mp-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      @media(max-width:520px){.mn-mp-grid{gap:6px}}
      .mn-mp-col{display:flex;flex-direction:column;gap:7px}
      .mn-mp-item{position:relative;appearance:none;width:100%;text-align:left;padding:9px 10px;border:2px solid #1e1a17;border-radius:6px;background:#fffaf0;color:#1e1a17;font:700 12.5px/1.35 "Inter",sans-serif;cursor:pointer;box-shadow:2px 2px 0 #dcc58f;transition:transform .1s,background .15s,border-color .15s,box-shadow .15s;display:flex;align-items:flex-start;gap:7px}
      .mn-mp-item:active{transform:translate(1px,1px)}
      .mn-mp-item.sel{background:#fef3c7;border-color:#d97706;box-shadow:0 0 0 2.5px #f59e0b,0 0 14px rgba(245,158,11,.55)}
      .mn-mp-item.ok-lock{background:#dcfce7!important;border-color:#2e8b4a!important;color:#14532d!important;box-shadow:0 0 0 2px #2e8b4a!important}
      .mn-mp-item.bad-lock{background:#fee2e2!important;border-color:#b3261e!important;color:#7f1d1d!important;box-shadow:0 0 0 2px #dc2626!important}
      .mn-mp-lbl{flex:none;display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 4px;border-radius:4px;background:#27201c;color:#e0b24a;font:800 10px "Space Mono",monospace}
      .mn-mp-badge{position:absolute;top:-7px;right:6px;padding:0 6px;border-radius:999px;font:800 9px/1.55 "Space Mono",monospace;border:1.5px solid #1e1a17;color:#fff;background:#1e1a17}
      .mn-mp-result{margin-top:10px;padding:10px 12px;border:2px solid #2e8b4a;border-radius:6px;background:#f0fdf4;color:#14532d;font:600 12.5px/1.45 "Inter",sans-serif}
      .mn-mp-result.has-wrong{border-color:#b3261e;background:#fef2f2;color:#7f1d1d}
      .mn-mp-result ul{margin:6px 0 0 18px;padding:0}
      .mn-mp-result .mn-mp-exp{margin-top:8px;padding-top:8px;border-top:1px dashed rgba(0,0,0,.2);color:#1e1a17;font-weight:500}

      /* ===== Clickable NCERT Page Badge + Textbook Modal ===== */
      .mn-ncert-btn{position:relative;z-index:8;display:inline-flex;align-items:center;gap:4px;padding:2px 8px;margin-right:5px;margin-bottom:4px;background:#fef3c7;color:#92400e;border:1.5px solid #d97706;border-radius:4px;font:800 10px "Space Mono",monospace;cursor:pointer;box-shadow:1.5px 1.5px 0 #e5c07b;transition:transform .08s,background .12s;vertical-align:middle;touch-action:manipulation;pointer-events:auto}
      .mn-ncert-btn:hover{background:#e0b24a;color:#1e1a17;border-color:#1e1a17}
      .mn-ncert-btn:active{transform:translate(1px,1px);box-shadow:none}
      #mnNcertModalOv{position:fixed;inset:0;z-index:5200;display:grid;place-items:center;padding:12px;background:rgba(10,8,6,.78);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px)}
      #mnNcertModalCard{width:100%;max-width:880px;max-height:90dvh;display:flex;flex-direction:column;background:#18140f;border:2px solid #e0b24a;box-shadow:0 24px 64px rgba(0,0,0,.85);overflow:hidden;border-radius:6px}
      .mn-ncm-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 14px;background:#27201c;border-bottom:2px solid #e0b24a;color:#e0b24a;font:800 11.5px "Space Mono",monospace}
      .mn-ncm-body{flex:1;overflow-y:auto;padding:14px;background:#f5ebd7}
      .mn-ncm-book{background:#fffdf6;border:2px solid #1e1a17;box-shadow:5px 5px 0 #dcc58f,inset 14px 0 24px -18px rgba(0,0,0,.35);padding:16px 20px 18px;font-family:Georgia,"Lora",serif;color:#1f2937}
      .mn-ncm-run{display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:2px solid #1e40af;padding-bottom:6px;margin-bottom:10px;font:700 10.5px "Inter",sans-serif;letter-spacing:.07em;color:#1e40af;text-transform:uppercase;flex-wrap:wrap}
      .mn-ncm-pg{background:#1e40af;color:#fff;padding:2px 8px;border-radius:999px;font:800 10.5px "Space Mono",monospace}
      .mn-ncm-title{font:800 18px/1.2 "Inter",sans-serif;color:#7f1d1d;margin:0 0 10px;padding-left:10px;border-left:5px solid #e0b24a}
      .mn-ncm-cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}
      @media(max-width:700px){.mn-ncm-cols{grid-template-columns:1fr}.mn-ncm-book{padding:12px 13px 15px}}
      .mn-ncm-sh{font:800 11px "Inter",sans-serif;color:#1e40af;text-transform:uppercase;letter-spacing:.05em;margin:6px 0 5px;border-bottom:1px solid #bfdbfe;padding-bottom:2px}
      .mn-ncm-hl{margin:0 0 8px;padding:7px 9px;background:linear-gradient(120deg,#fef08a 0%,#fef9c3 100%);border-left:3.5px solid #ca8a04;border-radius:2px;font-size:12.5px;line-height:1.5;color:#1c1917}
      .mn-ncm-hl small{display:block;font:700 9px "Space Mono",monospace;color:#854d0e;margin-bottom:2px}
      .mn-ncm-fig{margin:8px 0;padding:8px;background:#f8fafc;border:1px solid #cbd5e1;text-align:center}
      .mn-ncm-fig img{max-width:100%;max-height:240px;object-fit:contain}
      .mn-ncm-fig figcaption{margin-top:4px;font:700 10px "Inter",sans-serif;color:#475569}
      .mn-ncm-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;background:#27201c;border-top:1px solid rgba(224,178,74,.4);color:#f5ebd7;font:700 10px "Space Mono",monospace}
      .mn-ncm-btn{padding:4px 10px;border:1.5px solid #e0b24a;background:#15120e;color:#f5c35e;font:800 10px "Space Mono",monospace;cursor:pointer}
      .mn-ncm-btn:hover{background:#e0b24a;color:#18140f}
      .mn-ncm-btn:disabled{opacity:.4;cursor:not-allowed}
      .mn-ncm-ai{float:right;margin:0 0 2px 6px;padding:1px 6px;border:1px solid #8a6418;background:#fffaf0;color:#1e1a17;border-radius:4px;font:700 10px "Space Mono",monospace;cursor:pointer;line-height:1.4}
      .mn-ncm-ai:hover{background:#e0b24a}

      /* ===== Interactive MemoNEET Fill-up ===== */
      .mn-fu-wrap{margin:6px 0 8px}
      .mn-fu-stem{font:600 14px/1.5 "Inter",sans-serif;color:#1e1a17;margin-bottom:8px}
      .mn-fu-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      .mn-fu-input{flex:1;min-width:170px;height:36px;padding:0 10px;border:2px solid #1e1a17;border-radius:6px;background:#fffdf6;color:#1e1a17;font:700 13px "Inter",sans-serif;outline:none;box-shadow:2px 2px 0 #dcc58f}
      .mn-fu-input:focus{border-color:#2563eb;box-shadow:0 0 0 2px rgba(37,99,235,.25)}
      .mn-fu-input.ok{border-color:#2e8b4a;background:#dcfce7;color:#14532d}
      .mn-fu-input.bad{border-color:#b3261e;background:#fee2e2;color:#7f1d1d}
      .mn-fu-btn{height:36px;padding:0 12px;border:2px solid #1e1a17;border-radius:6px;background:#27201c;color:#e0b24a;font:800 10.5px "Space Mono",monospace;cursor:pointer;box-shadow:2px 2px 0 #dcc58f;white-space:nowrap}
      .mn-fu-btn.sec{background:#fffaf0;color:#1e1a17}
      .mn-fu-btn:active{transform:translate(1px,1px);box-shadow:none}
      .mn-fu-res{margin-top:8px;padding:9px 11px;border-radius:6px;border:2px solid #2e8b4a;background:#f0fdf4;color:#14532d;font:600 12.5px/1.45 "Inter",sans-serif}
      .mn-fu-res.bad{border-color:#b3261e;background:#fef2f2;color:#7f1d1d}
      .mn-fu-res .mn-fu-exp{margin-top:6px;padding-top:6px;border-top:1px dashed rgba(0,0,0,.2);color:#1e1a17;font-weight:500}

      /* ===== Interactive MemoNEET Order / Sequence ===== */
      .mn-or-wrap{margin:6px 0 8px}
      .mn-or-stem{font:600 14px/1.45 "Inter",sans-serif;color:#1e1a17;margin-bottom:7px}
      .mn-or-tray{min-height:40px;display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:7px 9px;border:2px dashed #8a6418;border-radius:6px;background:#fefce8;margin-bottom:8px;font:700 11px "Space Mono",monospace;color:#854d0e}
      .mn-or-slot{display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border:2px solid #1e1a17;border-radius:5px;background:#e0b24a;color:#1e1a17;font:700 12px "Inter",sans-serif;cursor:pointer}
      .mn-or-chips{display:flex;flex-wrap:wrap;gap:6px}
      .mn-or-chip{padding:7px 11px;border:2px solid #1e1a17;border-radius:6px;background:#fffaf0;color:#1e1a17;font:700 12.5px "Inter",sans-serif;cursor:pointer;box-shadow:2px 2px 0 #dcc58f;transition:opacity .12s,transform .1s}
      .mn-or-chip:active{transform:translate(1px,1px)}
      .mn-or-chip.used{opacity:.3;pointer-events:none}
      .mn-or-reset{padding:2px 8px;border:1.5px solid #1e1a17;background:#fffaf0;color:#1e1a17;font:800 9.5px "Space Mono",monospace;cursor:pointer;box-shadow:1.5px 1.5px 0 #dcc58f}
      .mn-or-res{margin-top:8px;padding:9px 11px;border-radius:6px;border:2px solid #2e8b4a;background:#f0fdf4;color:#14532d;font:600 12.5px/1.45 "Inter",sans-serif}
      .mn-or-res.bad{border-color:#b3261e;background:#fef2f2;color:#7f1d1d}
      .mn-or-res .mn-or-exp{margin-top:6px;padding-top:6px;border-top:1px dashed rgba(0,0,0,.2);color:#1e1a17;font-weight:500}
    `;
    document.head.appendChild(st);
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function isMemoFlashcard(q) {
    return Boolean(q && q.quizType === "flashcard" && String(q.question_code || "").startsWith("MN-") && !(q.answers && q.answers.length));
  }

  function isMemoMatch(q) {
    return Boolean(q && q.quizType === "match" && String(q.question_code || "").startsWith("MN-") && Array.isArray(q.matchPairs) && q.matchPairs.length >= 2);
  }

  function extractExpectedAnswer(q) {
    if (q.answerText && String(q.answerText).trim()) return String(q.answerText).trim();
    const m = String(q.explanation_html || "").match(/(?:Answer|Correct\s+Order|Key\s+Answer)\s*:\s*([^<]+)/i);
    return m ? m[1].trim() : "";
  }

  function isMemoFillup(q) {
    return Boolean(q && q.quizType === "fillup" && String(q.question_code || "").startsWith("MN-") && !(q.answers && q.answers.length) && extractExpectedAnswer(q));
  }

  function extractOrderItems(q) {
    const tmp = document.createElement("div");
    tmp.innerHTML = String(q?.body || "");
    const spans = [...tmp.querySelectorAll("span")].map(s => (s.textContent || "").replace(/^\s*\d+\s*\.\s*/, "").trim()).filter(Boolean);
    if (spans.length >= 2) return spans;
    const ans = extractExpectedAnswer(q);
    if (ans && ans.includes(">")) return ans.split(/\s*>\s*/).map(x => x.trim()).filter(Boolean);
    return [];
  }

  function isMemoOrder(q) {
    return Boolean(q && q.quizType === "order" && String(q.question_code || "").startsWith("MN-") && !(q.answers && q.answers.length) && extractOrderItems(q).length >= 2);
  }

  function normFuzzy(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  function emitWidgetGrade(wrap, qid, correct) {
    try {
      wrap.dispatchEvent(new CustomEvent("qhub:memoneet-widget-graded", {
        bubbles: true,
        detail: { qid: String(qid || ""), correct: Boolean(correct) }
      }));
    } catch {}
  }

  function renderFillupHtml(q) {
    ensureStyles();
    const ans = extractExpectedAnswer(q);
    const payload = encodeURIComponent(JSON.stringify({ qid: q.favoriteKey || q.id || "", ans, expl: q.explanation_html || "" }));
    const img = String(q.mediaHtml || "").trim();
    return `<div class="mn-fu-wrap" data-mn-fu data-fu-json="${payload}">
      <div class="mn-fu-stem">${q.body || ""}${img ? `<div style="margin-top:8px">${img}</div>` : ""}</div>
      <div class="mn-fu-row">
        <input type="text" class="mn-fu-input" data-fu-in placeholder="Type your answer…" autocomplete="off" spellcheck="false">
        <button type="button" class="mn-fu-btn" data-fu-check>Check</button>
        <button type="button" class="mn-fu-btn sec" data-fu-show>Show</button>
      </div>
      <div class="mn-fu-res-mount"></div>
    </div>`;
  }

  function bindFillup(wrap) {
    if (wrap.dataset.bound) return;
    wrap.dataset.bound = "1";
    let meta = { ans: "", expl: "" };
    try { meta = JSON.parse(decodeURIComponent(wrap.dataset.fuJson || "%7B%7D")); } catch {}
    const inp = wrap.querySelector("[data-fu-in]");
    const mount = wrap.querySelector(".mn-fu-res-mount");
    const reveal = (userVal, forceShow = false) => {
      const nUser = normFuzzy(userVal);
      const nAns = normFuzzy(meta.ans);
      const isOk = !forceShow && Boolean(nUser && nAns && (nUser === nAns || nAns.includes(nUser) && nUser.length >= Math.max(3, Math.floor(nAns.length * 0.7))));
      inp.classList.remove("ok", "bad");
      if (!forceShow) inp.classList.add(isOk ? "ok" : "bad");
      mount.innerHTML = `<div class="mn-fu-res${!forceShow && !isOk ? " bad" : ""}">
        <b>${forceShow ? `Answer: ${esc(meta.ans)}` : (isOk ? `✅ Correct! ${esc(meta.ans)}` : `❌ Expected: ${esc(meta.ans)}`)}</b>
        ${meta.expl ? `<div class="mn-fu-exp">${meta.expl}</div>` : ""}
      </div>`;
      if (!forceShow) emitWidgetGrade(wrap, meta.qid, isOk);
      try { global.MathJax?.typesetPromise?.([mount])?.catch(() => {}); } catch {}
    };
    wrap.querySelector("[data-fu-check]")?.addEventListener("click", e => { e.stopPropagation(); reveal(inp.value, false); });
    wrap.querySelector("[data-fu-show]")?.addEventListener("click", e => { e.stopPropagation(); reveal("", true); });
    inp?.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); reveal(inp.value, false); } });
  }

  function renderOrderHtml(q) {
    ensureStyles();
    const items = extractOrderItems(q);
    const ans = extractExpectedAnswer(q);
    const tmp = document.createElement("div");
    tmp.innerHTML = String(q.body || "");
    const div = tmp.querySelector("div");
    if (div) div.remove();
    const stem = tmp.innerHTML;
    const payload = encodeURIComponent(JSON.stringify({ qid: q.favoriteKey || q.id || "", items, ans, expl: q.explanation_html || "" }));
    const img = String(q.mediaHtml || "").trim();
    return `<div class="mn-or-wrap" data-mn-or data-or-json="${payload}">
      <div class="mn-mp-head">
        <span class="mn-mp-tip">Tap items in the correct order (1 → 2 → 3…)</span>
        <button type="button" class="mn-or-reset" data-or-reset>↺ Reset</button>
      </div>
      <div class="mn-or-stem">${stem}${img ? `<div style="margin-top:8px">${img}</div>` : ""}</div>
      <div class="mn-or-tray" data-or-tray>Tap items below to build sequence…</div>
      <div class="mn-or-chips" data-or-chips>
        ${items.map((it, i) => `<button type="button" class="mn-or-chip" data-or-idx="${i}">${esc(it)}</button>`).join("")}
      </div>
      <div class="mn-or-res-mount"></div>
    </div>`;
  }

  function bindOrder(wrap) {
    if (wrap.dataset.bound) return;
    wrap.dataset.bound = "1";
    let meta = { items: [], ans: "", expl: "" };
    try { meta = JSON.parse(decodeURIComponent(wrap.dataset.orJson || "%7B%7D")); } catch {}
    const tray = wrap.querySelector("[data-or-tray]");
    const mount = wrap.querySelector(".mn-or-res-mount");
    const chosen = [];
    const expectedParts = meta.ans.split(/\s*(?:>|→|,)\s*/).map(normFuzzy).filter(Boolean);

    const renderTray = () => {
      wrap.querySelectorAll("[data-or-idx]").forEach(b => b.classList.toggle("used", chosen.includes(Number(b.dataset.orIdx))));
      if (!chosen.length) { tray.innerHTML = "Tap items below to build sequence…"; return; }
      tray.innerHTML = chosen.map((idx, pos) => `<button type="button" class="mn-or-slot" data-or-rm="${pos}"><b>${pos + 1}.</b> ${esc(meta.items[idx])}${pos < chosen.length - 1 ? " →" : ""}</button>`).join("");
      tray.querySelectorAll("[data-or-rm]").forEach(b => b.onclick = e => {
        e.stopPropagation();
        chosen.splice(Number(b.dataset.orRm), 1);
        mount.innerHTML = "";
        renderTray();
      });
    };

    const grade = () => {
      const userParts = chosen.map(i => normFuzzy(meta.items[i]));
      const ok = expectedParts.length === userParts.length && expectedParts.every((p, i) => p === userParts[i]);
      mount.innerHTML = `<div class="mn-or-res${ok ? "" : " bad"}">
        <b>${ok ? "🎉 Perfect sequence!" : `❌ Correct Order: ${esc(meta.ans)}`}</b>
        ${meta.expl ? `<div class="mn-or-exp">${meta.expl}</div>` : ""}
      </div>`;
      emitWidgetGrade(wrap, meta.qid, ok);
      try { global.MathJax?.typesetPromise?.([mount])?.catch(() => {}); } catch {}
    };

    wrap.querySelectorAll("[data-or-idx]").forEach(b => b.onclick = e => {
      e.stopPropagation();
      const idx = Number(b.dataset.orIdx);
      if (chosen.includes(idx)) return;
      chosen.push(idx);
      renderTray();
      if (chosen.length === meta.items.length) grade();
    });
    wrap.querySelector("[data-or-reset]")?.addEventListener("click", e => {
      e.stopPropagation();
      chosen.length = 0;
      mount.innerHTML = "";
      renderTray();
    });
  }

  function renderFlashcardHtml(q) {
    ensureStyles();
    const ans = String(q.flashAnswer || q.answerText || "").trim();
    const expl = String(q.explanation_html || q.aakashSolution || "").trim();
    const img = String(q.mediaHtml || "").trim();
    return `<div class="mn-fc-wrap" data-mn-fc>
      <div class="mn-fc-card" role="button" tabindex="0" aria-label="Tap to flip flashcard">
        <div class="mn-fc-top">
          <span class="mn-fc-pill">FLASHCARD</span>
          <span class="mn-fc-hint">↻ Tap card to flip</span>
        </div>
        <div class="mn-fc-stem">${q.body || ""}${img ? `<div style="margin-top:8px">${img}</div>` : ""}</div>
        <div class="mn-fc-front-only" style="text-align:center;margin-top:6px;font:700 10px 'Space Mono',monospace;color:#f5c35e;opacity:.85">Tap anywhere to see Answer &amp; Explanation</div>
        <div class="mn-fc-back">
          ${ans ? `<div class="mn-fc-ans">${esc(ans)}</div>` : ""}
          ${expl ? `<div class="mn-fc-expl">${expl}</div>` : (!ans ? `<div class="mn-fc-expl">No answer text provided.</div>` : "")}
        </div>
      </div>
    </div>`;
  }

  function renderMatchHtml(q) {
    ensureStyles();
    const pairs = q.matchPairs || [];
    const letters = ["A", "B", "C", "D", "E", "F"];
    const rightShuf = q.matchRight || pairs.map((p, i) => ({ text: p.right, origIdx: i }));
    const payload = encodeURIComponent(JSON.stringify({
      qid: q.favoriteKey || q.id || "",
      pairs: pairs.map(p => ({ left: p.left, right: p.right })),
      rightOrder: rightShuf.map(r => r.origIdx),
      expl: q.explanation_html || ""
    }));
    return `<div class="mn-mp-wrap" data-mn-mp data-mp-json="${payload}">
      <div class="mn-mp-head">
        <span class="mn-mp-tip">Tap one from Left &amp; one from Right to pair · Tap same to unselect</span>
        <button type="button" class="mn-mp-reset" data-mp-reset>↺ Reset</button>
      </div>
      <div class="mn-mp-grid">
        <div class="mn-mp-col">
          ${pairs.map((p, i) => `<button type="button" class="mn-mp-item" data-mp-side="L" data-mp-idx="${i}"><span class="mn-mp-lbl">${i + 1}</span><span>${esc(p.left)}</span></button>`).join("")}
        </div>
        <div class="mn-mp-col">
          ${rightShuf.map((r, i) => `<button type="button" class="mn-mp-item" data-mp-side="R" data-mp-idx="${i}" data-mp-orig="${r.origIdx}"><span class="mn-mp-lbl">${letters[i] || i + 1}</span><span>${esc(r.text)}</span></button>`).join("")}
        </div>
      </div>
      <div class="mn-mp-result-mount"></div>
    </div>`;
  }

  function bindFlashcard(wrap) {
    const card = wrap.querySelector(".mn-fc-card");
    if (!card || card.dataset.bound) return;
    card.dataset.bound = "1";
    const toggle = e => {
      e.stopPropagation();
      const flipped = card.classList.toggle("flipped");
      const pill = card.querySelector(".mn-fc-pill");
      const hint = card.querySelector(".mn-fc-hint");
      if (pill) pill.textContent = flipped ? "ANSWER" : "FLASHCARD";
      if (hint) hint.textContent = flipped ? "↻ Tap to see Question" : "↻ Tap card to flip";
      try { global.MathJax?.typesetPromise?.([card])?.catch(() => {}); } catch {}
    };
    card.addEventListener("click", toggle);
    card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(e); } });
  }

  function bindMatch(wrap) {
    if (wrap.dataset.bound) return;
    wrap.dataset.bound = "1";
    let meta = { pairs: [], rightOrder: [], expl: "" };
    try { meta = JSON.parse(decodeURIComponent(wrap.dataset.mpJson || "%7B%7D")); } catch {}
    const total = meta.pairs.length;
    let selL = null, selR = null;
    const pairedL = new Map(); // leftIdx -> { rIdx, rOrig, colorIdx }
    const pairedR = new Map(); // rightDisplayIdx -> leftIdx
    let finished = false;

    const clearStyles = () => {
      wrap.querySelectorAll(".mn-mp-item").forEach(btn => {
        btn.classList.remove("sel", "ok-lock", "bad-lock");
        btn.style.background = "";
        btn.style.borderColor = "";
        btn.style.color = "";
        btn.style.boxShadow = "";
        btn.querySelector(".mn-mp-badge")?.remove();
      });
    };

    const paint = () => {
      clearStyles();
      const applyPairColor = (btn, colorIdx, label) => {
        const c = PAIR_COLORS[colorIdx % PAIR_COLORS.length];
        btn.style.background = c.bg;
        btn.style.borderColor = c.bd;
        btn.style.color = c.fg;
        btn.style.boxShadow = `0 0 0 2px ${c.bd}`;
        const bd = document.createElement("span");
        bd.className = "mn-mp-badge";
        bd.style.background = c.bd;
        bd.style.borderColor = c.fg;
        bd.textContent = label;
        btn.appendChild(bd);
      };
      let k = 0;
      for (const [lIdx, info] of pairedL.entries()) {
        const lBtn = wrap.querySelector(`[data-mp-side="L"][data-mp-idx="${lIdx}"]`);
        const rBtn = wrap.querySelector(`[data-mp-side="R"][data-mp-idx="${info.rIdx}"]`);
        const badgeText = `Pair ${k + 1}`;
        if (lBtn) {
          if (finished) lBtn.classList.add(lIdx === info.rOrig ? "ok-lock" : "bad-lock");
          else applyPairColor(lBtn, info.colorIdx, badgeText);
        }
        if (rBtn) {
          if (finished) rBtn.classList.add(lIdx === info.rOrig ? "ok-lock" : "bad-lock");
          else applyPairColor(rBtn, info.colorIdx, badgeText);
        }
        k++;
      }
      if (!finished) {
        if (selL !== null) wrap.querySelector(`[data-mp-side="L"][data-mp-idx="${selL}"]`)?.classList.add("sel");
        if (selR !== null) wrap.querySelector(`[data-mp-side="R"][data-mp-idx="${selR}"]`)?.classList.add("sel");
      }
    };

    const showResult = () => {
      finished = true;
      let correctCnt = 0;
      for (const [lIdx, info] of pairedL.entries()) if (lIdx === info.rOrig) correctCnt++;
      paint();
      const letters = ["A", "B", "C", "D", "E", "F"];
      const mount = wrap.querySelector(".mn-mp-result-mount");
      const allGood = correctCnt === total;
      const listHtml = meta.pairs.map((p, i) => {
        const rDisp = meta.rightOrder.indexOf(i);
        const userInfo = pairedL.get(i);
        const ok = userInfo && userInfo.rOrig === i;
        return `<li>${ok ? "✅" : "❌"} <b>${i + 1}.</b> ${esc(p.left)} → <b>${letters[rDisp] || rDisp + 1}.</b> ${esc(p.right)}</li>`;
      }).join("");
      mount.innerHTML = `<div class="mn-mp-result${allGood ? "" : " has-wrong"}">
        <b>${allGood ? `🎉 Perfect! ${correctCnt}/${total} matched correctly` : `${correctCnt}/${total} correct — review pairs below:`}</b>
        <ul>${listHtml}</ul>
        ${meta.expl ? `<div class="mn-mp-exp">${meta.expl}</div>` : ""}
      </div>`;
      emitWidgetGrade(wrap, meta.qid, allGood);
      try { global.MathJax?.typesetPromise?.([mount])?.catch(() => {}); } catch {}
    };

    wrap.querySelector("[data-mp-reset]")?.addEventListener("click", e => {
      e.stopPropagation();
      selL = null; selR = null; finished = false;
      pairedL.clear(); pairedR.clear();
      wrap.querySelector(".mn-mp-result-mount").innerHTML = "";
      paint();
    });

    wrap.querySelectorAll(".mn-mp-item").forEach(btn => {
      btn.addEventListener("click", e => {
        e.stopPropagation();
        if (finished) return;
        const side = btn.dataset.mpSide;
        const idx = Number(btn.dataset.mpIdx);
        // Clicking an already-paired item unpairs it so user can easily change their mind
        if (side === "L" && pairedL.has(idx)) {
          const oldR = pairedL.get(idx).rIdx;
          pairedL.delete(idx);
          pairedR.delete(oldR);
          paint();
          return;
        }
        if (side === "R" && pairedR.has(idx)) {
          const oldL = pairedR.get(idx);
          pairedR.delete(idx);
          pairedL.delete(oldL);
          paint();
          return;
        }
        // Toggle same selection to unselect
        if (side === "L") selL = (selL === idx) ? null : idx;
        else selR = (selR === idx) ? null : idx;

        // If both sides selected -> make a pair!
        if (selL !== null && selR !== null) {
          const rBtn = wrap.querySelector(`[data-mp-side="R"][data-mp-idx="${selR}"]`);
          const rOrig = Number(rBtn?.dataset.mpOrig);
          const colorIdx = pairedL.size;
          pairedL.set(selL, { rIdx: selR, rOrig, colorIdx });
          pairedR.set(selR, selL);
          selL = null; selR = null;
          if (pairedL.size === total) { showResult(); return; }
        }
        paint();
      });
    });
  }

  // ===== NCERT Textbook Page Modal (works via /api/memoneet OR static .json.gz fallback) =====
  const gzCache = new Map();
  async function loadGz(url) {
    if (gzCache.has(url)) return gzCache.get(url);
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const enc = String(r.headers.get("content-encoding") || "").toLowerCase();
    const data = (enc.includes("gzip") || typeof DecompressionStream !== "function")
      ? await r.json()
      : JSON.parse(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).text());
    gzCache.set(url, data);
    return data;
  }

  async function fetchNcertPage(subject, edition, pageKey) {
    try {
      const r = await fetch(`/api/memoneet?action=page&subject=${encodeURIComponent(subject)}&edition=${encodeURIComponent(edition)}&page=${encodeURIComponent(pageKey)}`);
      const j = await r.json().catch(() => null);
      if (r.ok && j?.ok) return j;
    } catch {}
    const tree = await loadGz(`/data/memoneet/tree-${subject}.json.gz`);
    const pagesD = await loadGz(`/data/memoneet/pages-${subject}-${edition}.json.gz`);
    const pgMeta = (pagesD.pages || []).find(x => x.page === pageKey);
    const chObj = pgMeta?.chapterName ? (tree.chapters || []).find(c => c.name === pgMeta.chapterName) : null;
    const targets = chObj ? [chObj] : (tree.chapters || []).slice(0, 6);
    const pgNum = String(Number(pageKey.split("-")[1] || pageKey));
    const matched = [];
    for (const ch of targets) {
      const arr = await loadGz(`/data/memoneet/${subject}/${String(ch.uid).replace(/[^a-zA-Z0-9_-]/g, "_")}.json.gz`);
      for (const q of arr) {
        const raw = edition === "22" ? q.p2 : q.p3;
        if (raw && (raw === pageKey || raw.includes(pgNum))) {
          matched.push({ id: q.i, topic: q.tn || q.cn, chapter: q.cn, difficulty: q.d, qImage: q.qi, explanation_html: q.e });
        }
      }
    }
    const keyLines = [], seen = new Set();
    for (const qi of matched) {
      const plain = String(qi.explanation_html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      const s = plain.split(/(?<=[.!?])\s+/)[0] || "";
      if (s.length >= 25 && s.length <= 240 && !seen.has(s.toLowerCase())) {
        seen.add(s.toLowerCase());
        keyLines.push({ topic: qi.topic || qi.chapter, text: s, difficulty: qi.difficulty });
      }
    }
    return { ok: true, subject, edition, page: pageKey, chapterName: pgMeta?.chapterName || subject, questions: matched, keyLines: keyLines.slice(0, 24) };
  }

  function normPageKey(raw) {
    const s = String(raw || "").trim();
    const m = s.match(/^(11|12)\s*-\s*(\d+)/);
    if (m) return `${m[1]}-${String(Number(m[2])).padStart(3, "0")}`;
    return s;
  }

  async function openNcertPageModal(subject, edition, rawPage) {
    ensureStyles();
    document.getElementById("mnNcertModalOv")?.remove();
    const subj = (subject || "biology").toLowerCase();
    const ed = String(edition || "23") === "22" ? "22" : "23";
    let curPage = normPageKey(rawPage);
    let pagesList = [];

    const ov = document.createElement("div");
    ov.id = "mnNcertModalOv";
    ov.innerHTML = `<div id="mnNcertModalCard" role="dialog" aria-modal="true" aria-label="NCERT Page Viewer">
      <div class="mn-ncm-head"><span id="mnNcmTitle">📖 NCERT '${ed} · ${esc(subj.toUpperCase())}</span><button type="button" class="mn-ncm-btn" id="mnNcmClose">✕ Close</button></div>
      <div class="mn-ncm-body" id="mnNcmBody"><div style="text-align:center;padding:36px;font:700 12px 'Space Mono',monospace;color:#5a4d3c">Loading NCERT page…</div></div>
      <div class="mn-ncm-foot">
        <button type="button" class="mn-ncm-btn" id="mnNcmPrev" disabled>◀ Prev Page</button>
        <span id="mnNcmInfo">Page ${esc(curPage)}</span>
        <button type="button" class="mn-ncm-btn" id="mnNcmNext" disabled>Next Page ▶</button>
      </div>
    </div>`;
    document.body.appendChild(ov);
    ov.addEventListener("click", e => { if (e.target === ov) ov.remove(); });
    ov.querySelector("#mnNcmClose").onclick = () => ov.remove();

    const showPage = async pk => {
      curPage = pk;
      const body = ov.querySelector("#mnNcmBody");
      const info = ov.querySelector("#mnNcmInfo");
      const prevBtn = ov.querySelector("#mnNcmPrev");
      const nextBtn = ov.querySelector("#mnNcmNext");
      if (body) body.innerHTML = `<div style="text-align:center;padding:36px;font:700 12px 'Space Mono',monospace;color:#5a4d3c">Loading page ${esc(pk)}…</div>`;
      try {
        const pd = await fetchNcertPage(subj, ed, pk);
        const pgNum = Number(String(pd.page || pk).split("-")[1] || pd.page || pk);
        const clsRoman = String(pd.page || pk).startsWith("12-") ? "CLASS XII" : "CLASS XI";
        const lines = pd.keyLines || [];
        const half = Math.ceil(lines.length / 2);
        const figs = (pd.questions || []).filter(x => x.qImage).slice(0, 4);
        const renderCol = arr => arr.map(ln => `<p class="mn-ncm-hl"><button type="button" class="mn-ncm-ai" data-ncm-ai="${esc(ln.text)}" data-ncm-topic="${esc(ln.topic || pd.chapterName || subj)}" title="Explain this NCERT line with diagram / flowchart / mnemonic">🤖</button><small>${esc(ln.topic || "NCERT KEY LINE")}${ln.difficulty ? ` · L${ln.difficulty}` : ""}</small>${esc(ln.text)}</p>`).join("") || `<p style="color:#6b7280;font-style:italic;font-size:12px">Mapped questions available for this page.</p>`;
        body.innerHTML = `<article class="mn-ncm-book">
          <div class="mn-ncm-run"><span>${esc(subj.toUpperCase())} · ${clsRoman} · ${ed === "23" ? "NEW NCERT ('23)" : "OLD NCERT ('22)"}</span><span class="mn-ncm-pg">PAGE ${pgNum}</span></div>
          <h2 class="mn-ncm-title">${esc(pd.chapterName || subj)}</h2>
          <div class="mn-ncm-cols">
            <div><div class="mn-ncm-sh">Highlighted NCERT Lines</div>${renderCol(lines.slice(0, half))}</div>
            <div><div class="mn-ncm-sh">Key Facts &amp; Concepts (${(pd.questions || []).length} Qs)</div>${renderCol(lines.slice(half))}${figs.map((f, i) => `<figure class="mn-ncm-fig"><img src="${esc(f.qImage)}" alt="NCERT figure ${i + 1}" loading="lazy"><figcaption>Fig ${pgNum}.${i + 1} — ${esc((f.topic || f.chapter || "").slice(0, 48))}</figcaption></figure>`).join("")}</div>
          </div>
        </article>`;
        body.querySelectorAll("[data-ncm-ai]").forEach(btn => btn.onclick = e => {
          e.stopPropagation();
          const line = btn.dataset.ncmAi || "";
          const topic = btn.dataset.ncmTopic || subj;
          const prompt = `Explain this NCERT ${subj} (${topic}, Page ${pgNum}) line clearly for NEET with a helpful diagram, chemical structure, or flowchart and a quick memory trick:\n\n"${line}"`;
          ov.remove();
          if (typeof global.openAskAiFloat === "function") {
            global.openAskAiFloat({ question: prompt });
          } else {
            try { navigator.clipboard?.writeText(prompt); } catch {}
            alert("Prompt copied! Open AI Guru to paste and explain.");
          }
        });
        body.scrollTop = 0;
        const idx = pagesList.findIndex(x => x.page === pk);
        info.textContent = `Page ${pgNum} · ${(pd.questions || []).length} Qs`;
        prevBtn.disabled = idx <= 0;
        nextBtn.disabled = idx < 0 || idx >= pagesList.length - 1;
        prevBtn.onclick = () => { if (idx > 0) showPage(pagesList[idx - 1].page); };
        nextBtn.onclick = () => { if (idx >= 0 && idx < pagesList.length - 1) showPage(pagesList[idx + 1].page); };
      } catch (err) {
        body.innerHTML = `<div style="text-align:center;padding:28px;color:#b3261e;font-weight:700">Failed to load NCERT page: ${esc(err.message)}</div>`;
      }
    };

    try {
      const r = await fetch(`/api/memoneet?action=pages&subject=${encodeURIComponent(subj)}&edition=${encodeURIComponent(ed)}`);
      const j = await r.json().catch(() => null);
      if (r.ok && j?.ok) pagesList = j.pages || [];
      else { const d = await loadGz(`/data/memoneet/pages-${subj}-${ed}.json.gz`); pagesList = d.pages || []; }
    } catch {}
    showPage(curPage);
  }

  function enhanceNcertBadges(root) {
    if (!root) return;
    ensureStyles();
    root.querySelectorAll(".exam-directive").forEach(dir => {
      if (dir.dataset.mnNcertEnhanced) return;
      const spans = dir.querySelectorAll("span");
      for (const sp of spans) {
        const txt = (sp.textContent || "").trim();
        if (!/NCERT\s*['’](22|23)\s*:/i.test(txt)) continue;
        // Infer subject from parent question card's MN-BIO/MN-CHE/MN-PHY code badge
        const qCard = dir.closest(".q, .exam-question-body, article");
        const codeText = qCard?.querySelector(".badge.code")?.textContent || "";
        const subj = /MN-CHE/i.test(codeText) ? "chemistry" : /MN-PHY/i.test(codeText) ? "physics" : "biology";
        const parts = txt.split(/\s*·\s*/).filter(Boolean);
        const btnWrap = document.createDocumentFragment();
        let made = false;
        for (const part of parts) {
          const m = part.match(/NCERT\s*['’](22|23)\s*:\s*([0-9,\s-]+)/i);
          if (!m) continue;
          const ed = m[1];
          const pgRaw = m[2].trim();
          const b = document.createElement("button");
          b.type = "button";
          b.className = "mn-ncert-btn";
          b.dataset.mnNcertSubj = subj;
          b.dataset.mnNcertEd = ed;
          b.dataset.mnNcertPg = pgRaw;
          b.title = `Open NCERT '${ed} page ${pgRaw} in textbook reader`;
          b.textContent = `📖 NCERT '${ed}: ${pgRaw}`;
          btnWrap.appendChild(b);
          made = true;
        }
        if (made) {
          sp.replaceWith(btnWrap);
          dir.dataset.mnNcertEnhanced = "1";
        }
      }
    });
  }

  if (!global.__mnNcertClickBound) {
    global.__mnNcertClickBound = true;
    document.addEventListener("click", e => {
      const b = e.target?.closest?.("[data-mn-ncert-pg]");
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      openNcertPageModal(b.dataset.mnNcertSubj, b.dataset.mnNcertEd, b.dataset.mnNcertPg);
    }, true);
  }

  function bind(root) {
    if (!root) return;
    root.querySelectorAll("[data-mn-fc]").forEach(bindFlashcard);
    root.querySelectorAll("[data-mn-mp]").forEach(bindMatch);
    root.querySelectorAll("[data-mn-fu]").forEach(bindFillup);
    root.querySelectorAll("[data-mn-or]").forEach(bindOrder);
    enhanceNcertBadges(root);
  }

  global.QHubMemoWidgets = {
    isMemoFlashcard,
    isMemoMatch,
    isMemoFillup,
    isMemoOrder,
    renderFlashcardHtml,
    renderMatchHtml,
    renderFillupHtml,
    renderOrderHtml,
    openNcertPageModal,
    bind
  };
})(window);
