import { config } from './config.js';

const api = (method) => `https://api.telegram.org/bot${config.botToken}/${method}`;

export async function sendMessage(chatId, text, extra = {}) {
  const body = {
    chat_id: chatId,
    text: String(text).slice(0, 4000),
    link_preview_options: { is_disabled: true },
    ...extra,
  };
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch(api('sendMessage'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) return true;
      if (res.status === 429) {
        const wait = (data?.parameters?.retry_after || 2) * 1000;
        await new Promise((resolve) => setTimeout(resolve, wait));
        continue;
      }
      if (res.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }
      console.warn(`[telegram] send failed ${res.status}: ${JSON.stringify(data).slice(0, 200)}`);
      return false;
    } catch (error) {
      console.warn(`[telegram] send error: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  return false;
}

export async function getUpdates(offset, timeoutSec = 50) {
  const res = await fetch(api(`getUpdates?timeout=${timeoutSec}&offset=${offset}`), {
    signal: AbortSignal.timeout((timeoutSec + 20) * 1000),
  });
  if (!res.ok) throw new Error(`getUpdates ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.description || 'getUpdates failed');
  return data.result || [];
}

export async function whoAmI() {
  const res = await fetch(api('getMe'), { signal: AbortSignal.timeout(15000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.description || `getMe ${res.status}`);
  return data.result;
}
