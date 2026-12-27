/*!
 * Q-Hub Free AI Providers Registry (Single source of truth for Vault + AI Guru)
 * Supports 9 official free/long-lasting AI providers:
 *   Gemini, Groq, GitHub Models, OpenRouter, Cerebras, Mistral, SambaNova, NVIDIA NIM, Cloudflare Workers AI
 */
(function (global) {
  "use strict";

  const MODELS_PREF_KEY = "qhubAiProviderModelsV1";

  const PROVIDERS = [
    {
      id: "gemini",
      name: "Google Gemini",
      short: "GEMINI",
      icon: "✨",
      lsKey: "geminiApiKeyV1",
      envKey: "GEMINI_API_KEY",
      placeholder: "AIza...",
      url: "https://aistudio.google.com/apikey",
      vision: true,
      defaultModel: "gemini-flash-lite-latest",
      models: ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-2.5-flash", "gemma-4-31b-it"],
      steps: [
        "Open Google AI Studio and sign in with your Google account.",
        "Tap 'Create API key' (free tier, no card needed).",
        "Copy the key starting with AIza... and paste it below."
      ]
    },
    {
      id: "groq",
      name: "Groq Cloud",
      short: "GROQ",
      icon: "⚡",
      lsKey: "groqApiKeyV1",
      envKey: "GROQ_API_KEY",
      placeholder: "gsk_...",
      url: "https://console.groq.com/keys",
      vision: true,
      defaultModel: "openai/gpt-oss-120b",
      models: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
      steps: [
        "Open Groq Console and sign in with Google or GitHub.",
        "Go to API Keys → 'Create API Key' and give it any name.",
        "Copy the key starting with gsk_... and paste it below."
      ]
    },
    {
      id: "github",
      name: "GitHub Models",
      short: "GITHUB",
      icon: "🐙",
      lsKey: "githubModelsKeyV1",
      envKey: "GITHUB_MODELS_TOKEN",
      placeholder: "github_pat_... or ghp_...",
      url: "https://github.com/settings/personal-access-tokens/new",
      endpoint: "https://models.github.ai/inference/chat/completions",
      vision: true,
      defaultModel: "openai/gpt-4o-mini",
      models: ["openai/gpt-4o-mini", "openai/gpt-4o", "openai/gpt-4.1-mini", "meta/Llama-3.3-70B-Instruct", "microsoft/Phi-4", "deepseek/DeepSeek-R1"],
      steps: [
        "Sign in to GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens.",
        "Click 'Generate new token', name it 'Q-Hub', set Expiration (e.g. 90 days or No expiration).",
        "Under Account/Model permissions, allow 'Models: Read-only' (no repo access needed).",
        "Generate, copy the token (github_pat_...), and paste it below."
      ]
    },
    {
      id: "openrouter",
      name: "OpenRouter",
      short: "OPENROUTER",
      icon: "🧭",
      lsKey: "openrouterApiKeyV1",
      envKey: "OPENROUTER_API_KEY",
      placeholder: "sk-or-v1-...",
      url: "https://openrouter.ai/keys",
      endpoint: "https://openrouter.ai/api/v1/chat/completions",
      vision: false,
      defaultModel: "nvidia/nemotron-3.5-lightning:free",
      models: [
        "nvidia/nemotron-3.5-lightning:free",
        "google/gemma-4-31b-it:free",
        "google/gemma-4-26b-a4b-it:free",
        "nvidia/nemotron-3-ultra-550b-a55b:free",
        "z-ai/glm-5.3:free",
        "nvidia/nemotron-3.5-super-vl:free"
      ],
      steps: [
        "Open OpenRouter and sign in with Google or GitHub.",
        "Go to Keys → 'Create Key' (free models ending in :free cost ₹0).",
        "Copy the key starting with sk-or-v1-... and paste it below."
      ]
    },
    {
      id: "cerebras",
      name: "Cerebras",
      short: "CEREBRAS",
      icon: "🔥",
      lsKey: "cerebrasApiKeyV1",
      envKey: "CEREBRAS_API_KEY",
      placeholder: "csk-...",
      url: "https://cloud.cerebras.ai/",
      endpoint: "https://api.cerebras.ai/v1/chat/completions",
      vision: false,
      defaultModel: "llama-3.3-70b",
      models: ["llama-3.3-70b", "llama3.1-8b", "qwen-3-32b"],
      steps: [
        "Open Cerebras Cloud and create a free account (no card needed).",
        "Go to API Keys → 'Generate API Key'.",
        "Copy the key starting with csk-... and paste it below."
      ]
    },
    {
      id: "mistral",
      name: "Mistral AI",
      short: "MISTRAL",
      icon: "🌬",
      lsKey: "mistralApiKeyV1",
      envKey: "MISTRAL_API_KEY",
      placeholder: "Mistral API key...",
      url: "https://console.mistral.ai/api-keys/",
      endpoint: "https://api.mistral.ai/v1/chat/completions",
      vision: true,
      defaultModel: "mistral-small-latest",
      models: ["mistral-small-latest", "pixtral-12b-2409", "open-mistral-nemo"],
      steps: [
        "Open Mistral Console (La Plateforme) and select the free 'Experiment' plan.",
        "Go to API Keys → 'Create new key'.",
        "Copy the generated key and paste it below."
      ]
    },
    {
      id: "sambanova",
      name: "SambaNova",
      short: "SAMBA",
      icon: "🧬",
      lsKey: "sambanovaApiKeyV1",
      envKey: "SAMBANOVA_API_KEY",
      placeholder: "SambaNova API key...",
      url: "https://cloud.sambanova.ai/apis",
      endpoint: "https://api.sambanova.ai/v1/chat/completions",
      vision: false,
      defaultModel: "Meta-Llama-3.3-70B-Instruct",
      models: ["Meta-Llama-3.3-70B-Instruct", "DeepSeek-R1-Distill-Llama-70B", "Qwen2.5-72B-Instruct"],
      steps: [
        "Open SambaNova Cloud and sign in with Google or GitHub.",
        "Go to APIs → 'Create New API Key'.",
        "Copy the API key and paste it below."
      ]
    },
    {
      id: "nvidia",
      name: "NVIDIA NIM",
      short: "NVIDIA",
      icon: "🟢",
      lsKey: "nvidiaApiKeyV1",
      envKey: "NVIDIA_API_KEY",
      placeholder: "nvapi-...",
      url: "https://build.nvidia.com/",
      endpoint: "https://integrate.api.nvidia.com/v1/chat/completions",
      vision: false,
      defaultModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
      models: ["nvidia/nemotron-3.5-lightning-30b-a3b", "google/gemma-3-12b-it", "qwen/qwen4-35b-a3b", "nvidia/nemotron-3-ultra-550b-a55b"],
      steps: [
        "Open build.nvidia.com and create a free NVIDIA developer account.",
        "Open any free model → click 'Get API Key' → 'Generate Key'.",
        "Copy the key starting with nvapi-... and paste it below."
      ]
    },
    {
      id: "cloudflare",
      name: "Cloudflare AI",
      short: "CF AI",
      icon: "☁",
      lsKey: "cloudflareAiKeyV1",
      extraKey: "cloudflareAccountIdV1",
      extraLabel: "Account ID",
      extraPlaceholder: "32-char Cloudflare Account ID",
      envKey: "CLOUDFLARE_AI_TOKEN",
      extraEnvKey: "CLOUDFLARE_ACCOUNT_ID",
      placeholder: "Cloudflare API token...",
      url: "https://dash.cloudflare.com/profile/api-tokens",
      vision: false,
      defaultModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      models: [
        "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        "@cf/meta/llama-3.1-8b-instruct",
        "@cf/mistral/mistral-7b-instruct-v0.1"
      ],
      steps: [
        "Sign in to Cloudflare Dashboard → note your Account ID on the Workers & Pages sidebar.",
        "Go to My Profile → API Tokens → 'Create Token' → use 'Workers AI' template (Read/Write).",
        "Paste BOTH your API Token and Account ID below (10,000 free neurons/day)."
      ]
    }
  ];

  function byId(id) {
    return PROVIDERS.find(p => p.id === String(id || "").toLowerCase()) || PROVIDERS[0];
  }

  function getKey(id) {
    const p = byId(id);
    try { return String(localStorage.getItem(p.lsKey) || "").trim(); } catch { return ""; }
  }

  function setKey(id, val) {
    const p = byId(id);
    try {
      const v = String(val || "").trim();
      if (v) localStorage.setItem(p.lsKey, v);
      else localStorage.removeItem(p.lsKey);
    } catch {}
  }

  function getExtra(id) {
    const p = byId(id);
    if (!p.extraKey) return "";
    try { return String(localStorage.getItem(p.extraKey) || "").trim(); } catch { return ""; }
  }

  function setExtra(id, val) {
    const p = byId(id);
    if (!p.extraKey) return;
    try {
      const v = String(val || "").trim();
      if (v) localStorage.setItem(p.extraKey, v);
      else localStorage.removeItem(p.extraKey);
    } catch {}
  }

  function loadModelPrefs() {
    try { return JSON.parse(localStorage.getItem(MODELS_PREF_KEY) || "{}") || {}; } catch { return {}; }
  }

  function getModel(id) {
    const p = byId(id);
    const prefs = loadModelPrefs();
    return String(prefs[p.id] || p.defaultModel);
  }

  function setModel(id, model) {
    const p = byId(id);
    try {
      const prefs = loadModelPrefs();
      prefs[p.id] = String(model || p.defaultModel).trim();
      localStorage.setItem(MODELS_PREF_KEY, JSON.stringify(prefs));
    } catch {}
  }

  function isConfigured(id) {
    const p = byId(id);
    if (!getKey(p.id)) return false;
    if (p.extraKey && !getExtra(p.id)) return false;
    return true;
  }

  function getConfiguredCount() {
    return PROVIDERS.filter(p => isConfigured(p.id)).length;
  }

  global.QHubAiProviders = {
    PROVIDERS,
    MODELS_PREF_KEY,
    byId,
    getKey,
    setKey,
    getExtra,
    setExtra,
    getModel,
    setModel,
    isConfigured,
    getConfiguredCount
  };
})(window);
