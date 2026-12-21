// Model providers. Each one takes the same inputs and returns the model's raw
// text; prompt.js turns that text into a step. Add a provider by adding an
// entry here.

const CLAUDE_LIMITS = { maxEdge: 1568, maxTokens: 4784 }; // Claude 4.7+ tier, edge kept modest for speed
const GENERIC_LIMITS = { maxEdge: 1536, maxTokens: 1e9 };

export const PROVIDERS = {
  anthropic: {
    label: 'Claude (Anthropic)',
    short: 'Claude',
    blurb: 'From Anthropic. Very accurate. Pay as you go.',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keySite: 'the Claude Console',
    steps: ['Sign in or sign up. You add a few dollars of credit before the key works.', 'Tap Create Key, give it any name, and copy it.', 'Come back to this tab and paste it below.'],
    keyHint: 'sk-ant-…  from console.anthropic.com',
    defaultModel: 'claude-opus-5-5',
    models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
    coordMode: 'pixel',
    limits: CLAUDE_LIMITS,
    async ask({ system, userText, image, model, key, signal }) {
      const useFallback = !/haiku/.test(model);
      const headers = {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2026-10-21',
      };
      // Lets a page on your own phone call the API with your own key.
      if (typeof window !== 'undefined') headers['anthropic-dangerous-direct-browser-access'] = 'true';
      if (useFallback) headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
      const body = {
        model,
        max_tokens: 4096,
        output_config: { effort: 'low' }, // one pointing step needs speed more than depth
        system,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.base64 } },
            { type: 'text', text: userText },
          ],
        }],
      };
      if (useFallback) body.fallbacks = 'default';
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', headers, body: JSON.stringify(body), signal,
      });
      const data = await readJSON(res);
      if (data.stop_reason === 'refusal') throw new Error('The model declined this photo. Try a different angle or goal.');
      return (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    },
  },

  openai: {
    label: 'OpenAI',
    short: 'OpenAI',
    blurb: 'The company behind ChatGPT. Pay as you go.',
    keyUrl: 'https://platform.openai.com/api-keys',
    keySite: 'the OpenAI platform',
    steps: ['Sign in or sign up. You add a few dollars of credit before the key works.', 'Tap Create new secret key and copy it. It is shown only once.', 'Come back to this tab and paste it below.'],
    keyHint: 'sk-…  from platform.openai.com',
    defaultModel: 'gpt-6.1-terra',
    models: ['gpt-6.1-terra', 'gpt-6-luna', 'gpt-6.2-sol'],
    coordMode: 'pixel',
    limits: GENERIC_LIMITS,
    ask: (o) => openAICompatible({ ...o, baseUrl: 'https://api.openai.com/v1' }),
  },

  gemini: {
    label: 'Google Gemini',
    short: 'Gemini',
    blurb: 'From Google. Free plan, no card. The best free choice.',
    keyUrl: 'https://aistudio.google.com/apikey',
    keySite: 'Google AI Studio',
    free: true,
    steps: ['Sign in with any Google account. No card needed.', 'Tap Create API key, then copy it.', 'Come back to this tab and paste it below.'],
    note: 'On the free plan Google may use what you send to improve its products, so don\'t point it at passwords or bank details.',
    keyHint: 'AIza…  from aistudio.google.com',
    defaultModel: 'gemini-3.6-flash',
    models: ['gemini-3.6-flash', 'gemini-3.5-flash-lite'],
    coordMode: 'norm1000', // Gemini is trained on 0-1000 box_2d boxes
    limits: GENERIC_LIMITS,
    async ask({ system, userText, image, model, key, signal }) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ inline_data: { mime_type: image.mediaType, data: image.base64 } }, { text: userText }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
        signal,
      });
      const data = await readJSON(res);
      return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
    },
  },

  openrouter: {
    label: 'OpenRouter (any model)',
    short: 'OpenRouter',
    blurb: 'One key for hundreds of paid models.',
    keyUrl: 'https://openrouter.ai/keys',
    keySite: 'OpenRouter',
    steps: ['Sign in or sign up, then add credit for paid models.', 'Tap Create API Key, give it any name, and copy it. It is shown only once.', 'Come back to this tab and paste it below.'],
    keyHint: 'sk-or-…  from openrouter.ai',
    defaultModel: 'anthropic/claude-opus-5-5',
    models: ['anthropic/claude-opus-5-5', 'google/gemini-3.6-flash', 'qwen/qwen3-vl-235b-a22b-instruct'],
    coordMode: 'pixel',
    limits: CLAUDE_LIMITS,
    ask: (o) => openAICompatible({ ...o, baseUrl: 'https://openrouter.ai/api/v1' }),
  },

  orfree: {
    label: 'OpenRouter free models',
    short: 'OpenRouter free',
    blurb: 'Free models from several makers. Daily limit, accuracy varies.',
    keyUrl: 'https://openrouter.ai/keys',
    keySite: 'OpenRouter',
    free: true,
    steps: ['Sign up free with Google, GitHub or email. No card needed.', 'Tap Create API Key, give it any name, and copy it. It is shown only once.', 'Come back to this tab and paste it below.'],
    note: 'Free models have a daily limit, and some of their makers may keep what you send, so don\'t point it at passwords or bank details.',
    keyHint: 'sk-or-…  from openrouter.ai',
    defaultModel: 'openrouter/free',
    models: ['openrouter/free'],
    coordMode: 'pixel',
    limits: GENERIC_LIMITS,
    ask: (o) => openAICompatible({ ...o, baseUrl: 'https://openrouter.ai/api/v1' }),
  },

  groq: {
    label: 'Groq',
    short: 'Groq',
    blurb: 'Very fast. Free plan with a daily limit, no card.',
    keyUrl: 'https://console.groq.com/keys',
    keySite: 'the GroqCloud console',
    free: true,
    steps: ['Sign up free with Google, GitHub or email. No card needed.', 'Tap Create API Key, give it any name, and copy it. It is shown only once.', 'Come back to this tab and paste it below.'],
    note: 'Free use has a daily limit. Don\'t point it at passwords or bank details.',
    keyHint: 'gsk_…  from console.groq.com',
    defaultModel: 'qwen/qwen3.8-27b',
    models: ['qwen/qwen3.8-27b'],
    coordMode: 'pixel',
    limits: GENERIC_LIMITS,
    ask: (o) => openAICompatible({ ...o, baseUrl: 'https://api.groq.com/openai/v1', detail: false }),
  },

  custom: {
    label: 'OpenAI-compatible (Ollama, LM Studio, vLLM)',
    short: 'Local model',
    blurb: 'Ollama, LM Studio or vLLM on your own network.',
    keyHint: 'optional',
    defaultModel: 'qwen2.5vl',
    models: ['qwen2.5vl', 'llava', 'gemma3'],
    coordMode: 'pixel',
    limits: GENERIC_LIMITS,
    needsBaseUrl: true,
    ask: (o) => openAICompatible({ ...o, baseUrl: o.baseUrl || 'http://localhost:11434/v1' }),
  },

  proxy: {
    label: 'My own server (no key on the phone)',
    short: 'My own server',
    blurb: 'Your server holds the key. For teams and hosts.',
    keyHint: 'optional shared secret',
    defaultModel: '',
    models: [],
    coordMode: 'pixel',
    limits: CLAUDE_LIMITS,
    needsBaseUrl: true,
    async ask({ goal, history, note, image, width, height, key, baseUrl, signal }) {
      // The server builds the prompt itself (see proxy/), so it cannot be used as an open relay.
      const res = await fetch(baseUrl.replace(/\/$/, '') + '/api/step', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
        body: JSON.stringify({ goal, history, note, image: image.base64, mediaType: image.mediaType, width, height }),
        signal,
      });
      const data = await readJSON(res);
      // The server says which box format its AI used.
      return { text: data.text, coordMode: data.coordMode };
    },
  },
};

async function openAICompatible({ system, userText, image, model, key, baseUrl, signal, detail = true }) {
  const res = await fetch(baseUrl.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: [
          { type: 'image_url', image_url: detail ? { url: image.dataUrl, detail: 'high' } : { url: image.dataUrl } },
          { type: 'text', text: userText },
        ] },
      ],
    }),
    signal,
  });
  const data = await readJSON(res);
  const c = data.choices?.[0]?.message?.content;
  return Array.isArray(c) ? c.map((p) => p.text || '').join('') : c || '';
}

async function readJSON(res) {
  let data;
  try { data = await res.json(); } catch { data = {}; }
  if (!res.ok) {
    const msg = data?.error?.message || data?.error || data?.message || `${res.status} ${res.statusText}`;
    const e = new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    e.status = res.status;
    throw e;
  }
  return data;
}
