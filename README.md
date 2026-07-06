# Sous-Chef

A private family meal-planning app. Every Monday at 7 am it drafts the week's dinners using
Claude (Sonnet 5), built around what's already in your kitchen — then builds a grocery list
of only what's missing.

**The design principle:** the app remembers so you don't have to explain, and sees (receipts,
shelf photos) so you don't have to type. Your job is reacting: approve, swap, thumbs up/down.

## How it's put together

- `public/` — the app itself (plain HTML/CSS/JS, installable as a PWA)
- `api/` — Vercel serverless functions (the backend)
  - `_lib.js` — shared helpers: auth, database calls, Claude calls, grocery math
  - `draft.js` — drafts the week (also the Monday cron target)
  - `swap.js`, `plan.js`, `grocery.js`, `pantry.js`, `meals.js`, `settings.js`, `receipt.js`, `auth.js`
- `schema.sql` — the Supabase database tables
- `vercel.json` — static hosting config + the Monday 7 am cron schedule

Data lives in Supabase (Postgres). AI calls go to the Anthropic API server-side only —
the key never reaches the browser. Zero npm dependencies.

## Setup

See **SETUP.md** for the full 20-minute walkthrough.
