import { config } from './config.js';
import { db, save } from './store.js';
import { fetchPage } from './fetchPage.js';
import { summarizeChange } from './ai.js';
import { sendMessage } from './telegram.js';

export function addedLines(oldText, newText) {
  const oldSet = new Set(oldText.split('\n').map((line) => line.trim()));
  return newText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !oldSet.has(line));
}

function alertText(watch, summary, added) {
  const lines = [`🔔 Change: ${watch.name}`, watch.url];
  if (summary) lines.push('', summary);
  const fresh = added.filter((line) => line.length > 3).slice(0, 5);
  if (fresh.length) {
    lines.push('', 'New text:');
    for (const line of fresh) lines.push(`• ${line.slice(0, 160)}`);
  }
  return lines.join('\n');
}

async function checkOne(watch) {
  const page = await fetchPage(watch.url);
  const changed = Boolean(watch.hash) && page.hash !== watch.hash;
  const prevText = watch.text || '';
  watch.title = page.title || watch.title || '';
  return { changed, prevText, page };
}

export async function checkAll({ silent = false } = {}) {
  if (!db.watches.length) return { checked: 0, changed: 0 };
  let changedCount = 0;

  for (const watch of db.watches) {
    try {
      const result = await checkOne(watch);
      const now = new Date().toISOString();
      watch.lastCheck = now;

      if (!watch.hash) {
        watch.hash = result.page.hash;
        watch.text = result.page.text;
        watch.status = 'ok';
        watch.error = null;
        if (!silent) console.log(`[check] baseline saved for ${watch.name}`);
        continue;
      }

      if (!result.changed) {
        watch.status = 'ok';
        watch.error = null;
        continue;
      }

      const added = addedLines(result.prevText, result.page.text);
      const summary = await summarizeChange({
        name: watch.name,
        url: watch.url,
        oldText: result.prevText,
        newText: result.page.text,
        added: added.join('\n'),
      });

      watch.hash = result.page.hash;
      watch.text = result.page.text;
      watch.status = 'changed';
      watch.error = null;
      watch.lastChange = now;
      changedCount += 1;

      for (const chat of db.chats) {
        await sendMessage(chat.id, alertText(watch, summary, added));
      }
      console.log(`[check] change found: ${watch.name} (${added.length} new line(s))`);
    } catch (error) {
      watch.error = error.message;
      watch.status = 'error';
      console.warn(`[check] ${watch.name} failed: ${error.message}`);

      const fails = (watch.fails = (watch.fails || 0) + 1);
      // Tell the user only on the 3rd failure in a row, so one glitch is quiet.
      if (fails === 3) {
        const note = `⚠️ I cannot check "${watch.name}" any more.\n${watch.url}\n${error.message.slice(0, 200)}`;
        for (const chat of db.chats) await sendMessage(chat.id, note);
      }
    }
    if (watch.status === 'ok') watch.fails = 0;
  }

  await save();
  return { checked: db.watches.length, changed: changedCount };
}

export async function checkerLoop() {
  const interval = config.checkMinutes * 60 * 1000;
  for (;;) {
    try {
      await checkAll();
    } catch (error) {
      console.error(`[checker] loop error: ${error.message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, interval));
  }
}
