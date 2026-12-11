import { config, hasAi } from './config.js';

const SYSTEM = [
  'You are a calm, useful assistant in a Telegram chat.',
  'Write in simple English. Keep answers short: 1 to 5 sentences unless the user asks for more.',
  'If you are not sure about a fact, say so. Do not invent links or numbers.',
].join(' ');

export async function askAi(messages, { maxTokens = 500 } = {}) {
  if (!hasAi) return null;
  const res = await fetch(`${config.aiBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.aiApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.aiModel,
      messages,
      temperature: 0.3,
      max_tokens: maxTokens,
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`AI ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('AI returned an empty answer');
  return text;
}

export async function chatReply(question) {
  const text = await askAi([
    { role: 'system', content: SYSTEM },
    { role: 'user', content: question },
  ]);
  return text || 'I have no AI key yet, so I cannot answer questions. Add AI_API_KEY on the server.';
}

export async function summarizeChange({ name, url, oldText, newText, added }) {
  if (!hasAi) return '';
  const prompt = [
    `A web page that I watch changed. Name: "${name}". URL: ${url}.`,
    'Write one short sentence for a phone alert that says what changed. Use at most 25 words.',
    'Use only the text below. If the change is not clear, write "The page content changed".',
    '',
    'Before:',
    oldText.slice(0, 1500),
    '',
    'After:',
    newText.slice(0, 1500),
    '',
    'New lines:',
    added.slice(0, 800),
  ].join('\n');
  try {
    return await askAi(
      [
        { role: 'system', content: 'You write short, factual change alerts. No greetings.' },
        { role: 'user', content: prompt },
      ],
      { maxTokens: 90 },
    );
  } catch (error) {
    console.warn(`[ai] summary failed: ${error.message}`);
    return '';
  }
}
