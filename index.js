import http from 'node:http';
import { config, hasTelegram, hasAi } from './config.js';
import { db, load, save } from './store.js';
import { getUpdates, whoAmI, sendMessage } from './telegram.js';
import { handleUpdate } from './bot.js';
import { checkerLoop } from './checker.js';

let updates = 0;

function healthServer() {
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: true,
        uptime: Math.round(process.uptime()),
        watches: db.watches.length,
        chats: db.chats.length,
        updates,
        ai: hasAi,
      }),
    );
  });
  server.listen(config.port, '0.0.0.0', () => {
    console.log(`[web] health server on port ${config.port}`);
  });
  return server;
}

async function pollLoop() {
  let offset = 0;
  let backoff = 1000;
  for (;;) {
    try {
      const batch = await getUpdates(offset, 50);
      backoff = 1000;
      for (const update of batch) {
        offset = Math.max(offset, update.update_id + 1);
        updates += 1;
        handleUpdate(update).catch((error) => console.error(`[bot] ${error.message}`));
      }
    } catch (error) {
      console.error(`[telegram] poll failed: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, backoff));
      backoff = Math.min(backoff * 2, 60000);
    }
  }
}

async function main() {
  await load();
  healthServer();

  if (!hasTelegram) {
    console.error('[start] BOT_TOKEN is missing. The health server runs, but the bot cannot talk to Telegram.');
    return;
  }
  if (!hasAi) console.warn('[start] AI_API_KEY is missing. The bot answers commands only.');

  try {
    const me = await whoAmI();
    console.log(`[start] bot @${me.username} is online`);
    for (const chat of db.chats) await sendMessage(chat.id, 'I am back online.');
  } catch (error) {
    console.error(`[start] cannot reach Telegram: ${error.message}`);
    process.exit(1);
  }

  checkerLoop().catch((error) => console.error(`[checker] stopped: ${error.message}`));
  pollLoop().catch((error) => {
    console.error(`[poll] stopped: ${error.message}`);
    process.exit(1);
  });
}

process.on('unhandledRejection', (error) => console.error('[crash] unhandled:', error));
process.on('uncaughtException', (error) => console.error('[crash] uncaught:', error));
process.on('SIGTERM', async () => {
  await save();
  process.exit(0);
});

main();
