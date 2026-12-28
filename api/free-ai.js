function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return req.body;
}

async function resolveImageData(imageInput) {
  const s = String(imageInput || "").trim();
  if (!s) return null;
  if (s.startsWith("data:image/")) {
    const m = s.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!m) return null;
    return { mime: m[1].toLowerCase(), base64: m[2].replace(/\s+/g, ""), dataUrl: s };
  }
  if (/^https?:\/\//i.test(s)) {
    const r = await fetch(s, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const ct = String(r.headers.get("content-type") || "image/png").split(";")[0].trim().toLowerCase();
    const mime = ct.startsWith("image/") ? ct : "image/png";
    const base64 = Buffer.from(await r.arrayBuffer()).toString("base64");
    return { mime, base64, dataUrl: `data:${mime};base64,${base64}` };
  }
  return null;
}

// Ordered priority model chains per provider (verified live active models first)
const GEMINI_MODELS = [
  "gemini-flash-lite-latest",
  "gemini-flash-latest",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
  "gemma-4-31b-it"
];

const OPENAI_COMPAT = {
  groq: {
    name: "Groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    models: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
    visionModels: ["qwen/qwen3.8-27b"]
  },
  openrouter: {
    name: "OpenRouter",
    url: "https://openrouter.ai/api/v1/chat/completions",
    models: [
      "nvidia/nemotron-3.5-lightning:free",
      "google/gemma-4-31b-it:free",
      "google/gemma-4-26b-a4b-it:free",
      "nvidia/nemotron-3-ultra-550b-a55b:free",
      "z-ai/glm-5.3:free",
      "nvidia/nemotron-3.5-super-vl:free"
    ],
    extraHeaders: { "HTTP-Referer": "https://localhost:3006", "X-Title": "Q-Hub AI Guru" }
  },
  nvidia: {
    name: "NVIDIA NIM",
    url: "https://integrate.api.nvidia.com/v1/chat/completions",
    models: [
      "google/gemma-3-12b-it",
      "google/gemma-3-4b-it",
      "nvidia/nemotron-3.5-lightning-30b-a3b",
      "qwen/qwen4-35b-a3b",
      "nvidia/nemotron-3-ultra-550b-a55b"
    ]
  }
};

function isRetryableModelError(status, msg) {
  if ([404, 408, 410, 429, 500, 502, 503, 504].includes(Number(status))) return true;
  return /no longer available|not found|does not exist|deprecated|rate limit|overloaded|capacity|temporarily|quota|model|multiturn|not enabled|not supported|unsupported|invalid model|permission|unavailable for free/i.test(String(msg || ""));
}

const NON_CHAT_MODEL_RE = /tts|audio|speech|image|imagen|veo|embed|whisper|guard|moderation|aqa|robotics|computer-use|transcrib|rerank|orpheus|safeguard|allam|lyria|banana/i;

function uniqueList(arr) {
  return [...new Set(arr.filter(Boolean).map(x => String(x).trim()).filter(Boolean))];
}

function keyFp(rawKey) {
  const k = String(rawKey || "").trim();
  if (!k) return "";
  return `${k.slice(0, 6)}..${k.slice(-4)}:${k.length}`;
}

function classifyKeyStatus(status, msg) {
  const code = Number(status || 0);
  const m = String(msg || "");
  if (code === 401 || code === 403 || /api key not valid|invalid api key|invalid key|expired|unauthorized|revoked|authentication/i.test(m)) {
    return "expired";
  }
  if (code === 429 || code === 408 || code === 500 || code === 502 || code === 503 || code === 504 || /rate limit|quota|resource_exhausted|overloaded|capacity|timeout|temporarily|busy/i.test(m)) {
    return "busy";
  }
  return "expired";
}

function parseApiKeys(raw) {
  return uniqueList(String(raw || "").split(/[,;\r\n]+/)).slice(0, 5);
}

function isRetryableKeyError(status, msg) {
  if ([401, 403, 408, 429, 500, 502, 503, 504].includes(Number(status))) return true;
  return /quota|rate limit|api key|invalid key|expired|exhausted|billing|limit exceeded|overloaded|capacity|temporarily/i.test(String(msg || ""));
}

const keyCursor = new Map();
function rotateKeys(provider, keys) {
  if (keys.length <= 1) return keys;
  const start = (keyCursor.get(provider) || 0) % keys.length;
  keyCursor.set(provider, (start + 1) % keys.length);
  return [...keys.slice(start), ...keys.slice(0, start)];
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const body = parseBody(req);
  const rawProv = String(body.provider || "gemini").toLowerCase();
  const provider = (rawProv === "gemini" || rawProv === "cloudflare" || OPENAI_COMPAT[rawProv]) ? rawProv : "gemini";
  const apiKeys = rotateKeys(provider, parseApiKeys(body.apiKey));
  const accountId = String(body.accountId || "").trim();
  const requestedModel = String(body.model || "").trim();
  const text = String(body.text || "").trim();
  const history = Array.isArray(body.history) ? body.history.slice(-10) : [];

  if (!apiKeys.length) {
    return res.status(401).json({ error: `Missing ${provider.toUpperCase()} API Key. Add it in Vault → AI Configuration.` });
  }
  if (provider === "cloudflare" && !accountId) {
    return res.status(401).json({ error: "Missing Cloudflare Account ID. Add it in Vault → AI Configuration." });
  }

  // Fast key health check mode (no chat message required)
  if (body.action === "check") {
    const key = apiKeys[0];
    const fp = keyFp(key);
    try {
      let r;
      if (provider === "gemini") {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(10000) });
      } else if (provider === "cloudflare") {
        r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model: "@cf/meta/llama-3.1-8b-instruct", messages: [{ role: "user", content: "hi" }], max_tokens: 1 }),
          signal: AbortSignal.timeout(12000)
        });
      } else {
        const modelsUrl = provider === "groq"
          ? "https://api.groq.com/openai/v1/models"
          : provider === "openrouter"
            ? "https://openrouter.ai/api/v1/models"
            : "https://integrate.api.nvidia.com/v1/models";
        r = await fetch(modelsUrl, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10000) });
      }
      if (r.ok) return res.status(200).json({ ok: true, fp, status: "ok", note: "Running (OK)" });
      const txt = await r.text().catch(() => "");
      let msg = `HTTP ${r.status}`;
      try { const j = JSON.parse(txt); msg = j?.error?.message || j?.errors?.[0]?.message || j?.message || msg; } catch {}
      const st = classifyKeyStatus(r.status, msg);
      return res.status(200).json({ ok: false, fp, status: st, note: msg.slice(0, 100) });
    } catch (err) {
      return res.status(200).json({ ok: false, fp, status: "busy", note: err?.message || "Timeout" });
    }
  }

  if (!text && !body.image) {
    return res.status(400).json({ error: "Message or image is required." });
  }

  try {
    const imgData = await resolveImageData(body.image);
    const sysPrompt = [
      "You are a concise, accurate NEET (Physics, Chemistry, Biology) tutor. Use clear steps, consistent formatting, and LaTeX ($...$ / $$...$$) for equations.",
      "1) CHEMICAL STRUCTURES: Whenever the student asks for a chemical structure, ring, isomer, functional group, or organic reaction — OR whenever showing a skeletal structure helps — include a fenced ```chem JSON block with accurate canonical SMILES:",
      'Single molecule: ```chem\n{"title":"Aspirin","smiles":"CC(=O)Oc1ccccc1C(=O)O","labels":["-COOH (Carboxylic acid)","-OCOCH3 (Ester)","Benzene ring"]}\n```',
      'Reaction: ```chem\n{"title":"Nitration of Benzene","reaction":["c1ccccc1","O=[N+]([O-])c1ccccc1"],"arrow":"HNO3 / H2SO4, 60°C","labels":["Electrophilic substitution"]}\n```',
      "Keep SMILES valid (aromatic rings lowercase like c1ccccc1) and keep labels short & helpful.",
      "2) FLOWCHARTS / PATHWAYS: Whenever explaining a Biology cycle/pathway (Krebs cycle, Glycolysis, Mitosis, Lac Operon, Cardiac cycle), Physics logic/steps, or multi-step reaction flow, include a fenced ```mermaid diagram (flowchart TD or flowchart LR). Keep node labels short and avoid HTML tags or unescaped parentheses inside node brackets.",
      "3) GRAPHS / PLOTS: Whenever a Physics or Maths graph helps (e.g., y = sin(x), isothermal P = k/V, v-t graph, photoelectric K.E. vs frequency, radioactive decay), include a fenced ```plot JSON block:",
      '```plot\n{"title":"Isothermal Curve (P vs V)","xLabel":"Volume V (L)","yLabel":"Pressure P (atm)","xMin":0.5,"xMax":5,"yMin":0,"yMax":8,"curves":[{"label":"T1=300K","expr":"2/x","color":"#2563eb"},{"label":"T2=600K","expr":"4/x","color":"#dc2626"}],"points":[{"x":1,"y":2,"label":"A"}]}\n```',
      "Use valid math expressions in `expr` with variable `x` (`+ - * / ^`, `sin cos tan exp ln log sqrt abs pi e`).",
      "4) PHYSICS FBD / VECTOR / RAY OPTICS / CIRCUIT: When drawing free-body diagrams, inclined planes, pulleys, lenses/mirrors, or simple circuits, include a fenced ```fbd JSON block:",
      'Incline FBD: ```fbd\n{"title":"Block on 30° Incline","body":"incline","angle":30,"mass":"5 kg","vectors":[{"label":"mg","angle":-90,"color":"red"},{"label":"N","angle":120,"color":"blue"},{"label":"f","angle":30,"color":"amber"}]}\n```',
      'Ray optics: ```fbd\n{"title":"Convex Lens","body":"convex_lens","f":10,"u":25,"objectHeight":46}\n```  |  Circuit: ```fbd\n{"title":"Series RC","body":"circuit","current":"2 A","elements":[{"type":"battery","label":"12V"},{"type":"resistor","label":"4Ω"},{"type":"capacitor","label":"2μF"},{"type":"ammeter","label":"A"}]}\n```',
      "5) ORBITAL BOXES & ENERGY LEVELS: For electron configurations, Hund's rule, magnetic moment, or atomic spectral transitions, include a fenced ```orbital JSON block:",
      'Boxes: ```orbital\n{"title":"Fe³⁺ [Ar] 3d⁵","mode":"boxes","core":"[Ar]","subshells":[{"name":"3d","electrons":5},{"name":"4s","electrons":0}]}\n```  (use "pairing":"low-spin" for strong-field complexes).',
      'Energy ladder: ```orbital\n{"title":"H-atom Balmer Series","mode":"energy","transitions":[{"from":3,"to":2,"label":"Hα 656 nm","color":"#ef4444"},{"from":4,"to":2,"label":"Hβ 486 nm","color":"#3b82f6"}]}\n```',
      "6) PUNNETT SQUARE (GENETICS): For Mendelian crosses, dihybrid crosses, or Hardy-Weinberg genotype tables, include a fenced ```punnett JSON block:",
      '```punnett\n{"title":"Dihybrid Cross","cross":"AaBb x AaBb","phenotypes":{"A":"Yellow","a":"Green","B":"Round","b":"Wrinkled"}}\n```'
    ].join("\n");

    // ===== 1. Native Google Gemini (with automatic model cascade + live discovery) =====
    if (provider === "gemini") {
      const contents = [];
      for (const h of history) {
        if (!h?.text) continue;
        contents.push({ role: h.role === "bot" ? "model" : "user", parts: [{ text: String(h.text) }] });
      }
      const userParts = [];
      if (imgData) userParts.push({ inline_data: { mime_type: imgData.mime, data: imgData.base64 } });
      if (text) userParts.push({ text });
      contents.push({ role: "user", parts: userParts });

      const callGemini = async (model, key) => {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: sysPrompt }] },
            contents,
            generationConfig: { temperature: 0.3, maxOutputTokens: 4096 }
          }),
          signal: AbortSignal.timeout(25000)
        });
        const data = await r.json().catch(() => null);
        return { ok: r.ok, status: r.status, data, err: data?.error?.message || `Gemini HTTP ${r.status}` };
      };

      const candidates = uniqueList([...(requestedModel && GEMINI_MODELS.includes(requestedModel) ? [requestedModel] : []), ...GEMINI_MODELS]);
      let lastRes = null;
      const keyStatuses = [];
      for (let ki = 0; ki < apiKeys.length; ki++) {
        const apiKey = apiKeys[ki];
        const fp = keyFp(apiKey);
        for (let i = 0; i < candidates.length; i++) {
          const model = candidates[i];
          try {
            lastRes = await callGemini(model, apiKey);
            if (lastRes.ok) {
              const reply = (lastRes.data?.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim();
              if (reply) {
                keyStatuses.push({ fp, status: "ok", note: `Running (${model})` });
                return res.status(200).json({ text: reply, provider: "gemini", model, fallbackUsed: i > 0, keyRotated: ki > 0, keyCount: apiKeys.length, keyStatuses });
              }
            }
            if (!isRetryableModelError(lastRes.status, lastRes.err)) break;
          } catch (err) {
            lastRes = { ok: false, status: 502, err: err?.message || "Gemini timeout" };
          }
        }
        // Live model discovery fallback on this key if all static models failed
        try {
          const mr = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`, { signal: AbortSignal.timeout(10000) });
          const mj = await mr.json().catch(() => null);
          const live = (mj?.models || [])
            .filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
            .map(m => String(m.name || "").replace(/^models\//, ""))
            .filter(name => name && !candidates.includes(name) && !NON_CHAT_MODEL_RE.test(name));
          live.sort((a, b) => {
            const score = n => (/2\.5.*flash/i.test(n) ? 4 : /2\.0.*flash/i.test(n) ? 3 : /flash/i.test(n) ? 2 : /pro/i.test(n) ? 1 : 0);
            return score(b) - score(a);
          });
          for (const bestLive of live.slice(0, 3)) {
            const liveRes = await callGemini(bestLive, apiKey);
            if (liveRes.ok) {
              const reply = (liveRes.data?.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim();
              if (reply) {
                keyStatuses.push({ fp, status: "ok", note: `Running (${bestLive})` });
                return res.status(200).json({ text: reply, provider: "gemini", model: bestLive, fallbackUsed: true, keyRotated: ki > 0, keyCount: apiKeys.length, keyStatuses });
              }
            }
            lastRes = liveRes;
            if (!isRetryableModelError(liveRes.status, liveRes.err)) break;
          }
        } catch {}
        keyStatuses.push({ fp, status: classifyKeyStatus(lastRes?.status, lastRes?.err), note: lastRes?.err || "Failed" });
        if (!isRetryableKeyError(lastRes?.status, lastRes?.err)) break;
      }

      return res.status(lastRes?.status || 502).json({ error: lastRes?.err || "All Gemini models failed.", keyStatuses });
    }

    // ===== 2. OpenAI-Compatible Providers (auto model cascade + temperature consistency) =====
    const cfg = provider === "cloudflare"
      ? {
          name: "Cloudflare AI",
          url: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1/chat/completions`,
          models: [
            "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
            "@cf/meta/llama-3.1-8b-instruct",
            "@cf/mistral/mistral-7b-instruct-v0.1"
          ]
        }
      : OPENAI_COMPAT[provider];

    const hasVision = Boolean(cfg.visionModels && cfg.visionModels.length);
    const messages = [{ role: "system", content: sysPrompt }];
    for (const h of history) {
      if (!h?.text) continue;
      messages.push({ role: h.role === "bot" ? "assistant" : "user", content: String(h.text) });
    }
    if (imgData && hasVision) {
      messages.push({
        role: "user",
        content: [
          { type: "text", text: text || "Analyze this image and solve it." },
          { type: "image_url", image_url: { url: imgData.dataUrl } }
        ]
      });
    } else {
      messages.push({ role: "user", content: text || "Please explain." });
    }

    // Put user's requested model first only if it's not a known retired slug; then cascade through verified live models
    const candidates = (imgData && hasVision)
      ? uniqueList([...(requestedModel && cfg.visionModels.includes(requestedModel) ? [requestedModel] : []), ...cfg.visionModels])
      : uniqueList([...(requestedModel && cfg.models.includes(requestedModel) ? [requestedModel] : []), ...cfg.models]);

    const callOpenAi = async (model, key) => {
      const r = await fetch(cfg.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
          ...(cfg.extraHeaders || {})
        },
        body: JSON.stringify({ model, messages, max_tokens: 4096, temperature: 0.3 }),
        signal: AbortSignal.timeout(25000)
      });
      const rawText = await r.text();
      let data = null;
      try { data = JSON.parse(rawText); } catch {}
      const errMsg = data?.error?.message || data?.errors?.[0]?.message || data?.message || `${cfg.name} HTTP ${r.status}`;
      return { ok: r.ok && Boolean(data), status: r.status, data, err: errMsg };
    };

    let lastRes = null;
    const keyStatuses = [];
    for (let ki = 0; ki < apiKeys.length; ki++) {
      const apiKey = apiKeys[ki];
      const fp = keyFp(apiKey);
      for (let i = 0; i < candidates.length; i++) {
        const model = candidates[i];
        try {
          lastRes = await callOpenAi(model, apiKey);
          if (lastRes.ok) {
            const rawContent = lastRes.data?.choices?.[0]?.message?.content || lastRes.data?.result?.response || "";
            const reply = String(rawContent).trim();
            if (reply) {
              keyStatuses.push({ fp, status: "ok", note: `Running (${model})` });
              return res.status(200).json({ text: reply, provider, model, fallbackUsed: i > 0, keyRotated: ki > 0, keyCount: apiKeys.length, keyStatuses });
            }
          }
          if (!isRetryableModelError(lastRes.status, lastRes.err)) break;
        } catch (err) {
          lastRes = { ok: false, status: 502, err: err?.message || `${cfg.name} timeout` };
        }
      }

      // Live model discovery fallback for Groq (strictly exclude non-chat models)
      if (provider === "groq") {
        try {
          const mr = await fetch("https://api.groq.com/openai/v1/models", {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(10000)
          });
          const mj = await mr.json().catch(() => null);
          const ids = (mj?.data || []).map(m => m.id).filter(id => id && !candidates.includes(id) && !NON_CHAT_MODEL_RE.test(id));
          ids.sort((a, b) => {
            const score = n => (/llama-3\.3-70b/i.test(n) ? 4 : /qwen/i.test(n) ? 3 : /llama-3\.1/i.test(n) ? 2 : 0);
            return score(b) - score(a);
          });
          for (const pick of ids.slice(0, 3)) {
            const liveRes = await callOpenAi(pick, apiKey);
            if (liveRes.ok) {
              const reply = String(liveRes.data?.choices?.[0]?.message?.content || "").trim();
              if (reply) {
                keyStatuses.push({ fp, status: "ok", note: `Running (${pick})` });
                return res.status(200).json({ text: reply, provider, model: pick, fallbackUsed: true, keyRotated: ki > 0, keyCount: apiKeys.length, keyStatuses });
              }
            }
            lastRes = liveRes;
            if (!isRetryableModelError(liveRes.status, liveRes.err)) break;
          }
        } catch {}
      }
      keyStatuses.push({ fp, status: classifyKeyStatus(lastRes?.status, lastRes?.err), note: lastRes?.err || "Failed" });
      if (!isRetryableKeyError(lastRes?.status, lastRes?.err)) break;
    }

    return res.status(lastRes?.status || 502).json({ error: lastRes?.err || `All ${cfg.name} models failed.`, keyStatuses });
  } catch (err) {
    return res.status(502).json({ error: err?.message || "AI request failed" });
  }
}
