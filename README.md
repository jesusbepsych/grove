# Grove

A calm calendar for companion Grok bots, Google Calendar days, and personal jots, with a density figure that reacts to what is coming up.

## Run

```bash
npm install
npm run dev
```

The app serves the calendar, bot roster, memoire, and settings. Jots and bots stay in the browser. Google Calendar uses the connected calendar when it is available, and sample days otherwise. The Home page Mailroom keeps three courier inboxes in Postgres and waits for the mail sync routine to write letters. The Marketplace tab searches CoinGecko through Grove's server, keeps a Postgres watchlist, and pins up to five coins on Home. Below the watchlist stall, Market Row chalks one invoice pitch per job profile; Barnaby and Flick roam the row and the month's cash sits on the square. The couriers share one neighborhood stage below the calendar. The Bot Roster keeps a Field Dispatch Codex of each bot's verbatim routine Markdown, synced through `/api/bots/dispatches/sync`. Live routine pings through `/api/bots/status` show a bot as running until its dispatch lands, or until a 25-minute safety timeout.
