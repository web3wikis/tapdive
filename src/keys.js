// Which AI to use, from environment variables.
import { PROVIDERS } from './providers.js';

export const KEY_ENV = {
  gemini: 'GEMINI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  openai: 'OPENAI_API_KEY',
  groq: 'GROQ_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
  orfree: 'OPENROUTER_API_KEY',
  custom: 'CUSTOM_API_KEY',
};

/** Pick a provider from the environment: the one asked for, else the first with a key. */
export function pickProvider(env = process.env, wanted = env.TAPDIVE_PROVIDER) {
  if (wanted) {
    if (!PROVIDERS[wanted] || wanted === 'proxy') throw new Error(`Unknown provider "${wanted}". Use one of: ${Object.keys(KEY_ENV).join(', ')}`);
    return wanted;
  }
  if (env.CUSTOM_BASE_URL) return 'custom';
  for (const id of ['gemini', 'anthropic', 'openai', 'groq', 'openrouter']) if (env[KEY_ENV[id]]) return id;
  throw new Error('No AI key found. Set GEMINI_API_KEY (free at aistudio.google.com/apikey), or ANTHROPIC_API_KEY, OPENAI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY, or CUSTOM_BASE_URL for Ollama / LM Studio.');
}
