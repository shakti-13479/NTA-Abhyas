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

  function bind(root) {
    if (!root) return;
    root.querySelectorAll("[data-mn-fc]").forEach(bindFlashcard);
    root.querySelectorAll("[data-mn-mp]").forEach(bindMatch);
  }

  global.QHubMemoWidgets = { isMemoFlashcard, isMemoMatch, renderFlashcardHtml, renderMatchHtml, bind };
})(window);
