const num = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const config = {
  botToken: process.env.BOT_TOKEN || '',
  aiBaseUrl: (process.env.AI_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, ''),
  aiApiKey: process.env.AI_API_KEY || '',
  aiModel: process.env.AI_MODEL || 'openai/gpt-oss-120b',
  checkMinutes: num(process.env.CHECK_INTERVAL_MIN, 15),
  port: num(process.env.PORT, 3000),
  maxWatches: num(process.env.MAX_WATCHES, 20),
  // Optional: only answer these chat ids. Empty means: answer anyone who writes.
  allowedChats: (process.env.ALLOWED_CHAT_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  upstashUrl: process.env.UPSTASH_REDIS_REST_URL || '',
  upstashToken: process.env.UPSTASH_REDIS_REST_TOKEN || '',
  dataFile: process.env.DATA_FILE || 'data/state.json',
};

export const hasTelegram = Boolean(config.botToken);
export const hasAi = Boolean(config.aiApiKey);
