import { promises as fs } from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const REST_KEY = 'watch-bot:state:v1';
const useRedis = Boolean(config.upstashUrl && config.upstashToken);

export const db = { watches: [], chats: [] };

let pending = Promise.resolve();

async function redis(cmd) {
  const res = await fetch(config.upstashUrl.replace(/\/$/, ''), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.upstashToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(cmd),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Upstash ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.result;
}

function clean(raw) {
  const next = { watches: [], chats: [] };
  if (Array.isArray(raw?.watches)) next.watches = raw.watches.filter((w) => w && w.url);
  if (Array.isArray(raw?.chats)) next.chats = raw.chats.filter((c) => c && c.id);
  return next;
}

export async function load() {
  try {
    let raw = null;
    if (useRedis) {
      const value = await redis(['GET', REST_KEY]);
      raw = value ? JSON.parse(value) : null;
    } else {
      raw = JSON.parse(await fs.readFile(config.dataFile, 'utf8'));
    }
    const next = clean(raw);
    db.watches = next.watches;
    db.chats = next.chats;
    console.log(`[store] loaded ${db.watches.length} watch(es) from ${useRedis ? 'Upstash' : config.dataFile}`);
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn(`[store] load failed: ${error.message}`);
    db.watches = [];
    db.chats = [];
  }
}

export function save() {
  const copy = JSON.stringify(clean(db), null, 2);
  pending = pending
    .then(async () => {
      if (useRedis) {
        await redis(['SET', REST_KEY, copy]);
      } else {
        await fs.mkdir(path.dirname(config.dataFile), { recursive: true });
        await fs.writeFile(config.dataFile, copy);
      }
    })
    .catch((error) => console.error(`[store] save failed: ${error.message}`));
  return pending;
}

export function newId() {
  return Math.random().toString(16).slice(2, 6);
}

export function addChat(id) {
  if (db.chats.some((c) => String(c.id) === String(id))) return false;
  db.chats.push({ id: String(id), addedAt: new Date().toISOString() });
  return true;
}
