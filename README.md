# Watch Bot

A Telegram bot that runs 24/7 on a server. It watches web pages for you and messages you when something changes. You can also send it questions, and a free AI answers.

It keeps running when your laptop is off.

## What it does

- `/watch https://example.com | Example` - start watching a page
- `/list` - show your pages
- `/check` - check all pages now
- `/remove 2` - stop watching page number 2
- Any other message goes to the AI

When a page changes, the bot sends you the link, a one-line AI summary, and the new lines of text.
If a page fails 3 times in a row, it tells you once.

## Setup (about 10 minutes)

### 1. Make a Telegram bot

1. Open Telegram and write to **@BotFather**.
2. Send `/newbot`. Give it a name and a username that ends in `bot`.
3. Copy the token. It looks like `123456:ABC-DEF...`.

### 2. Get a free AI key

1. Open <https://console.groq.com/keys> and make an account.
2. Create a key and copy it.
3. Keep the default `AI_BASE_URL` and `AI_MODEL`. Any OpenAI-style API works if you change them.

### 3. Get free storage (important)

Free servers lose their disk on restart. Upstash keeps your watch list safe.

1. Open <https://console.upstash.com> and make a free Redis database. No card needed.
2. Copy **UPSTASH_REDIS_REST_URL** and **UPSTASH_REDIS_REST_TOKEN**.

If you skip this step, the bot saves to `data/state.json`. That is fine on your own computer.

### 4. Run it on your computer first

```bash
cp .env.example .env
# put your keys in .env
npm run start:env
```

Open your bot in Telegram and send `/start`.

### 5. Put it on a server (free)

The bot only makes outgoing connections. It needs a host that does not sleep.

1. Make a GitHub repository and push this folder.
2. On <https://render.com>, choose **New → Web Service**, pick your repo.
3. Build command: `npm install`. Start command: `npm start`. Plan: **Free**.
4. Add all values from `.env` as environment variables.
5. Copy your service URL, for example `https://my-bot.onrender.com`.
6. On <https://cron-job.org>, make a free job that calls that URL every 5 minutes. This stops Render from sleeping.

Any other always-on host also works (Docker, a small VPS, Fly.io). The `Dockerfile` is ready. Telegram long polling needs no public URL.

## Files

- `src/index.js` - start, health page, loops
- `src/bot.js` - commands
- `src/checker.js` - page check and alerts
- `src/fetchPage.js` - reads a page and turns it into text
- `src/ai.js` - AI answers and change summaries
- `src/store.js` - Upstash or local file
- `src/telegram.js` - Telegram API

## Limits

- One check reads the page as text. Pages that need a login or heavy JavaScript may fail.
- Free AI keys have rate limits. The bot keeps working without AI, but summaries stop.
- Do not put your tokens in a public repository or in a chat.
