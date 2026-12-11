import { config } from './config.js';
import { db, save, newId, addChat } from './store.js';
import { chatReply } from './ai.js';
import { sendMessage } from './telegram.js';
import { checkAll } from './checker.js';

const HELP = [
  'I watch web pages for you and message you when they change. I also answer questions.',
  '',
  'Commands:',
  '/watch <link> | <name> - start watching a page',
  '/list - show my watches',
  '/check - check all pages right now',
  '/remove <number> - stop watching one page',
  '/help - this text',
  '',
  'Any other message goes to the AI. Example: "Summarise the rules in one line."',
].join('\n');

function pretty(chatId) {
  if (!db.watches.length) return 'I watch no pages yet. Add one with:\n/watch https://example.com | Example';
  return db.watches
    .map((watch, index) => {
      const state =
        watch.status === 'error'
          ? `error: ${String(watch.error || '').slice(0, 80)}`
          : watch.lastChange
            ? `last change ${new Date(watch.lastChange).toLocaleString('en-GB')}`
            : 'no change yet';
      return `${index + 1}. ${watch.name}\n${watch.url}\n${state}`;
    })
    .join('\n\n');
}

function parseWatch(text) {
  let body = text.split(' ').slice(1).join(' ').trim();
  if (!body) return null;
  let name = '';
  const bar = body.indexOf('|');
  if (bar !== -1) {
    name = body.slice(bar + 1).trim();
    body = body.slice(0, bar).trim();
  }
  const [link, ...rest] = body.split(/\s+/);
  if (!link) return null;
  try {
    const url = new URL(link);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    return { url: url.toString(), name: name || rest.join(' ') || url.hostname };
  } catch {
    return null;
  }
}

export async function handleCommand(text, chatId) {
  const command = text.split(' ')[0].toLowerCase().replace(/@\w+$/, '');

  if (command === '/start') {
    await sendMessage(chatId, `Hi. I am your 24/7 watcher.\n\n${HELP}`);
    return;
  }
  if (command === '/help') {
    await sendMessage(chatId, HELP);
    return;
  }
  if (command === '/list') {
    await sendMessage(chatId, pretty(chatId));
    return;
  }
  if (command === '/check') {
    await sendMessage(chatId, 'Checking now...');
    const result = await checkAll();
    await sendMessage(
      chatId,
      result.changed
        ? `Checked ${result.checked} page(s). ${result.changed} changed. I sent the details.`
        : `Checked ${result.checked} page(s). No change.`,
    );
    return;
  }
  if (command === '/watch') {
    const parsed = parseWatch(text);
    if (!parsed) {
      await sendMessage(chatId, 'Send it like this:\n/watch https://example.com | My page');
      return;
    }
    if (db.watches.length >= config.maxWatches) {
      await sendMessage(chatId, `I already watch ${config.maxWatches} pages. Remove one first with /remove.`);
      return;
    }
    if (db.watches.some((w) => w.url === parsed.url)) {
      await sendMessage(chatId, 'I already watch that link.');
      return;
    }
    const watch = {
      id: newId(),
      url: parsed.url,
      name: parsed.name.slice(0, 80),
      hash: null,
      text: '',
      status: 'new',
      lastCheck: null,
      lastChange: null,
      error: null,
      fails: 0,
      createdAt: new Date().toISOString(),
    };
    db.watches.push(watch);
    await save();
    await sendMessage(chatId, `Watching "${watch.name}".\nI save the current page now, then I tell you when it changes.`);
    await checkAll({ silent: true });
    return;
  }
  if (command === '/remove' || command === '/stop') {
    const arg = text.split(/\s+/)[1];
    const index = Number.parseInt(arg, 10);
    if (!Number.isInteger(index) || index < 1 || index > db.watches.length) {
      await sendMessage(chatId, 'Send the number from /list. Example: /remove 2');
      return;
    }
    const [gone] = db.watches.splice(index - 1, 1);
    await save();
    await sendMessage(chatId, `I stopped watching "${gone.name}".`);
    return;
  }

  // Anything else goes to the AI.
  try {
    const answer = await chatReply(text);
    await sendMessage(chatId, answer);
  } catch (error) {
    console.error(`[bot] AI error: ${error.message}`);
    await sendMessage(chatId, 'The AI is busy or not set up. Try again in a moment.');
  }
}

export async function handleUpdate(update) {
  const message = update.message || update.edited_message;
  const text = message?.text?.trim();
  const chatId = message?.chat?.id;
  if (!text || !chatId) return;
  if (config.allowedChats.length && !config.allowedChats.includes(String(chatId))) {
    console.warn(`[bot] blocked chat ${chatId}`);
    return;
  }
  if (addChat(chatId)) await save();
  try {
    await handleCommand(text, chatId);
  } catch (error) {
    console.error(`[bot] handler error: ${error.message}`);
    await sendMessage(chatId, 'Something went wrong on my side. Try again.');
  }
}
