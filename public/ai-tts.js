/*!
 * Q-Hub Dedicated Human-Like Read-Aloud (TTS) Engine
 * - Built specifically for NEET Physics, Chemistry & Biology explanations
 * - Never reads brackets, semicolons, markdown symbols, URLs, emojis, or raw LaTeX
 * - Converts chemical formulas, Greek letters, fractions, arrows & equations to natural speech
 * - Splits long replies into sentence chunks so Android Chrome never stops mid-explanation
 * - Auto-selects the most natural available neural/enhanced voice with speed & pause controls
 */
(function (global) {
  "use strict";

  let activeId = null;
  let activeBtn = null;
  let chunks = [];
  let chunkIdx = 0;
  let isPaused = false;
  let speed = 1.0;
  let barEl = null;
  let stylesInjected = false;
  const SPEEDS = [0.85, 1.0, 1.2, 1.4];

  function ensureStyles() {
    if (stylesInjected) return;
    stylesInjected = true;
    const st = document.createElement("style");
    st.id = "qhubTtsStyles";
    st.textContent = `
      .qhub-tts-btn{display:inline-flex;align-items:center;gap:3px;padding:2px 7px;font:700 10.5px "Space Mono",ui-monospace,monospace;background:rgba(212,155,53,.14);color:inherit;border:1px solid rgba(138,90,8,.5);border-radius:4px;cursor:pointer;box-shadow:none;text-transform:none}
      .qhub-tts-btn:hover{background:#d49b35;color:#18140f}
      .qhub-tts-btn.on{background:#d49b35;color:#18140f;border-color:#18140f}
      #qhubTtsBar{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:3400;display:flex;align-items:center;gap:8px;padding:7px 12px;background:#18140f;color:#f6efe2;border:2px solid #d49b35;box-shadow:0 12px 32px rgba(0,0,0,.65);font:700 10.5px "Space Mono",ui-monospace,monospace;max-width:calc(100vw - 24px)}
      #qhubTtsBar button{padding:4px 8px;border:1px solid #d49b35;background:#221d18;color:#f5c35e;font:700 10px "Space Mono",monospace;cursor:pointer;box-shadow:none;text-transform:none}
      #qhubTtsBar button:hover{background:#d49b35;color:#18140f}
      #qhubTtsBar .tts-prog{font-size:9.5px;color:#d6cbb8;white-space:nowrap}
    `;
    document.head.appendChild(st);
  }

  function cleanLatex(expr) {
    let s = String(expr || "");
    s = s.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "$1 over $2");
    s = s.replace(/\\sqrt\s*\{([^{}]+)\}/g, "square root of $1");
    s = s.replace(/\\text\s*\{([^{}]+)\}/g, "$1");
    s = s.replace(/\\mathrm\s*\{([^{}]+)\}/g, "$1");
    s = s.replace(/\\mathbf\s*\{([^{}]+)\}/g, "$1");
    s = s.replace(/\\vec\s*\{([^{}]+)\}/g, "$1");
    s = s.replace(/\\rightleftharpoons/g, " is in equilibrium with ");
    s = s.replace(/\\rightarrow|\\to/g, " gives ");
    s = s.replace(/\\leftarrow/g, " from ");
    s = s.replace(/\\leftrightarrow/g, " resonates with ");
    s = s.replace(/\\approx/g, " approximately ");
    s = s.replace(/\\times|\\cdot/g, " times ");
    s = s.replace(/\\div/g, " divided by ");
    s = s.replace(/\\pm/g, " plus or minus ");
    s = s.replace(/\\leq|\\le/g, " less than or equal to ");
    s = s.replace(/\\geq|\\ge/g, " greater than or equal to ");
    s = s.replace(/\\neq|\\ne/g, " not equal to ");
    s = s.replace(/\\infty/g, " infinity ");
    s = s.replace(/\\propto/g, " is proportional to ");
    s = s.replace(/\\degree|\^\\circ/g, " degrees ");
    s = s.replace(/\\Delta/g, " delta ")
      .replace(/\\alpha/g, " alpha ")
      .replace(/\\beta/g, " beta ")
      .replace(/\\gamma/g, " gamma ")
      .replace(/\\Gamma/g, " gamma ")
      .replace(/\\delta/g, " delta ")
      .replace(/\\epsilon|\\varepsilon/g, " epsilon ")
      .replace(/\\zeta/g, " zeta ")
      .replace(/\\eta/g, " eta ")
      .replace(/\\theta|\\Theta/g, " theta ")
      .replace(/\\kappa/g, " kappa ")
      .replace(/\\lambda|\\Lambda/g, " lambda ")
      .replace(/\\mu/g, " mu ")
      .replace(/\\nu/g, " nu ")
      .replace(/\\pi|\\Pi/g, " pi ")
      .replace(/\\rho/g, " rho ")
      .replace(/\\sigma|\\Sigma/g, " sigma ")
      .replace(/\\tau/g, " tau ")
      .replace(/\\phi|\\varphi|\\Phi/g, " phi ")
      .replace(/\\chi/g, " chi ")
      .replace(/\\psi|\\Psi/g, " psi ")
      .replace(/\\omega|\\Omega/g, " omega ");
    s = s.replace(/\\%/g, " percent ");
    s = s.replace(/=/g, " equals ");
    s = s.replace(/\^\{?2\}?/g, " squared ");
    s = s.replace(/\^\{?3\}?/g, " cubed ");
    s = s.replace(/\^\+/g, " plus ");
    s = s.replace(/\^-/g, " minus ");
    s = s.replace(/\^\{?([^{}\s]+)\}?/g, " to the power $1 ");
    s = s.replace(/_\{?([^{}\s_]+)\}?/g, " $1 ");
    s = s.replace(/\\[a-zA-Z]+/g, " ");
    s = s.replace(/[\\{}]/g, " ");
    return s;
  }

  function cleanForSpeech(raw) {
    let s = String(raw || "");
    // Replace visual blocks with natural spoken cues
    s = s.replace(/```chem[\s\S]*?```/gi, ". See the chemical structure diagram on screen. ");
    s = s.replace(/```mermaid[\s\S]*?```/gi, ". See the pathway flowchart on screen. ");
    s = s.replace(/```plot[\s\S]*?```/gi, ". See the interactive graph on screen. ");
    s = s.replace(/```[\s\S]*?```/g, " ");
    // Strip markdown links keeping only label text
    s = s.replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/g, "$1");
    s = s.replace(/https?:\/\/\S+/g, "");
    // Decode common HTML entities
    s = s.replace(/&rarr;/gi, " gives ")
      .replace(/&larr;/gi, " from ")
      .replace(/&harr;|&rightleftharpoons;/gi, " is in equilibrium with ")
      .replace(/&times;/gi, " times ")
      .replace(/&deg;/gi, " degrees ")
      .replace(/&plusmn;/gi, " plus or minus ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&[a-zA-Z0-9#]+;/g, " ");
    // Convert LaTeX blocks
    s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => ` ${cleanLatex(m)} `);
    s = s.replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => ` ${cleanLatex(m)} `);
    s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => ` ${cleanLatex(m)} `);
    s = s.replace(/\$([^$\n]+)\$/g, (_, m) => ` ${cleanLatex(m)} `);
    // Convert unicode math/chem symbols to natural speech
    s = s.replace(/°C/g, " degrees Celsius ")
      .replace(/°F/g, " degrees Fahrenheit ")
      .replace(/°K/g, " Kelvin ")
      .replace(/→/g, " gives ")
      .replace(/←/g, " from ")
      .replace(/⇌|↔/g, " is in equilibrium with ")
      .replace(/×/g, " times ")
      .replace(/÷/g, " divided by ")
      .replace(/±/g, " plus or minus ")
      .replace(/≈/g, " approximately ")
      .replace(/≤/g, " less than or equal to ")
      .replace(/≥/g, " greater than or equal to ")
      .replace(/≠/g, " not equal to ");
    // Drop markdown table separator rows and read cells smoothly
    s = s.replace(/^\s*\|[\s:|-]+\|\s*$/gm, "");
    s = s.replace(/\|/g, ", ");
    // Remove markdown headings, bullets, blockquotes, horizontal rules, emphasis, inline code
    s = s.replace(/^#{1,6}\s*/gm, "");
    s = s.replace(/^\s*>\s*/gm, "");
    s = s.replace(/^\s*[-*•]\s+/gm, ". ");
    s = s.replace(/---+/g, ". ");
    s = s.replace(/[*_`~]/g, "");
    // Remove emojis & pictographs so TTS never reads emoji names
    s = s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ");
    // Remove spoken punctuation noise (brackets, braces, semicolons, slashes, quotes)
    s = s.replace(/[(){}\[\]<>]/g, ", ");
    s = s.replace(/[;:]+/g, ". ");
    s = s.replace(/["'“”‘’]/g, "");
    // Turn line breaks into gentle pauses
    s = s.replace(/\r?\n+/g, ". ");
    // Convert lone % to percent and collapse spaces before punctuation
    s = s.replace(/%/g, " percent ");
    // Tidy whitespace and repeated punctuation
    s = s.replace(/\s+/g, " ")
      .replace(/,\s*,+/g, ", ")
      .replace(/\.\s*\.+/g, ". ")
      .replace(/,\s*\./g, ".")
      .replace(/\.\s*,/g, ".")
      .replace(/\s+([.,!?])/g, "$1")
      .replace(/([.,!?])([^\s.,!?])/g, "$1 $2")
      .replace(/\.\s*\./g, ".")
      .replace(/^[\s.,]+/, "")
      .trim();
    return s;
  }

  function splitIntoChunks(text, maxLen = 190) {
    const parts = text.match(/[^.!?]+[.!?]*/g) || [text];
    const out = [];
    let cur = "";
    for (const raw of parts) {
      const p = raw.trim();
      if (!p) continue;
      if ((cur + " " + p).trim().length <= maxLen) {
        cur = (cur ? cur + " " : "") + p;
      } else {
        if (cur) out.push(cur);
        if (p.length <= maxLen) cur = p;
        else {
          // Split long clauses on commas
          const subs = p.split(/,\s*/);
          let sc = "";
          for (const sb of subs) {
            if ((sc + ", " + sb).trim().length <= maxLen) sc = sc ? `${sc}, ${sb}` : sb;
            else { if (sc) out.push(sc); sc = sb; }
          }
          cur = sc;
        }
      }
    }
    if (cur) out.push(cur);
    return out;
  }

  function pickBestVoice() {
    const voices = global.speechSynthesis?.getVoices?.() || [];
    if (!voices.length) return null;
    const score = v => {
      const n = String(v.name || "").toLowerCase();
      const l = String(v.lang || "").toLowerCase();
      let pts = 0;
      if (/^en-in/.test(l)) pts += 40;
      else if (/^en-gb/.test(l)) pts += 34;
      else if (/^en-us/.test(l)) pts += 30;
      else if (/^en/.test(l)) pts += 20;
      if (/natural|neural|online|enhanced|premium/.test(n)) pts += 25;
      if (/google/.test(n)) pts += 18;
      if (/neerja|prabhat|aria|jenny|sonia|libby|samantha|karen/.test(n)) pts += 15;
      return pts;
    };
    return [...voices].sort((a, b) => score(b) - score(a))[0];
  }

  function updateBar() {
    if (!barEl) return;
    const pauseBtn = barEl.querySelector("[data-tts-pause]");
    const spdBtn = barEl.querySelector("[data-tts-spd]");
    const progEl = barEl.querySelector(".tts-prog");
    if (pauseBtn) pauseBtn.textContent = isPaused ? "▶ Resume" : "⏸ Pause";
    if (spdBtn) spdBtn.textContent = `${speed.toFixed(speed === 1 ? 0 : 2).replace(/\.00$/, "")}×`;
    if (progEl) progEl.textContent = `🔊 ${Math.min(chunkIdx + 1, chunks.length)}/${chunks.length}`;
  }

  function mountBar() {
    ensureStyles();
    if (!barEl) {
      barEl = document.createElement("div");
      barEl.id = "qhubTtsBar";
      barEl.innerHTML = `<span class="tts-prog">🔊</span>
        <button type="button" data-tts-pause>⏸ Pause</button>
        <button type="button" data-tts-spd>1×</button>
        <button type="button" data-tts-stop>■ Stop</button>`;
      barEl.querySelector("[data-tts-pause]").onclick = () => {
        if (!global.speechSynthesis) return;
        if (isPaused) { isPaused = false; global.speechSynthesis.resume(); }
        else { isPaused = true; global.speechSynthesis.pause(); }
        updateBar();
      };
      barEl.querySelector("[data-tts-spd]").onclick = () => {
        const i = SPEEDS.indexOf(speed);
        speed = SPEEDS[(i + 1) % SPEEDS.length];
        updateBar();
        if (activeId !== null && !isPaused) {
          global.speechSynthesis.cancel();
          speakChunk();
        }
      };
      barEl.querySelector("[data-tts-stop]").onclick = () => stop();
      document.body.appendChild(barEl);
    }
    updateBar();
  }

  function speakChunk() {
    if (activeId === null || chunkIdx >= chunks.length) { stop(); return; }
    const u = new SpeechSynthesisUtterance(chunks[chunkIdx]);
    const voice = pickBestVoice();
    if (voice) u.voice = voice;
    u.lang = voice?.lang || "en-IN";
    u.rate = speed;
    u.pitch = 1.0;
    u.onend = () => {
      if (activeId === null || isPaused) return;
      chunkIdx++;
      if (chunkIdx < chunks.length) { updateBar(); speakChunk(); }
      else stop();
    };
    u.onerror = () => {
      if (activeId === null) return;
      stop();
    };
    updateBar();
    global.speechSynthesis.speak(u);
  }

  function stop() {
    try { global.speechSynthesis?.cancel(); } catch {}
    if (activeBtn) {
      activeBtn.classList.remove("on");
      activeBtn.textContent = "🔊";
    }
    activeId = null;
    activeBtn = null;
    chunks = [];
    chunkIdx = 0;
    isPaused = false;
    if (barEl) { barEl.remove(); barEl = null; }
  }

  function toggle(id, rawText, btn) {
    ensureStyles();
    if (!global.speechSynthesis) {
      alert("Read-Aloud (TTS) is not supported on this browser.");
      return;
    }
    if (activeId === id) { stop(); return; }
    stop();
    const cleaned = cleanForSpeech(rawText);
    if (!cleaned) return;
    chunks = splitIntoChunks(cleaned);
    chunkIdx = 0;
    activeId = id;
    activeBtn = btn || null;
    isPaused = false;
    if (activeBtn) {
      activeBtn.classList.add("on");
      activeBtn.textContent = "■";
    }
    mountBar();
    speakChunk();
  }

  global.addEventListener?.("beforeunload", stop);
  global.QHubTts = { toggle, stop, cleanForSpeech };
})(window);
