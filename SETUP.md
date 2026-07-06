# Sous-Chef — Setup Guide

Total time: about 20 minutes. You'll create three free accounts (GitHub, Supabase, Vercel),
paste in a few values, and you're live. No coding required.

---

## Phase 1 — Put the code on GitHub (~5 min)

1. Sign in at **github.com** (create an account if needed).
2. Click **+** (top right) → **New repository**.
   - Name: `sous-chef`
   - Visibility: **Private**
   - Do NOT check "Add a README" (keep it empty).
   - Click **Create repository**.
3. On the empty-repo page, click the **"uploading an existing file"** link.
4. Unzip `sous-chef.zip` on your computer, then drag **everything inside the sous-chef folder**
   (the `api` folder, `public` folder, and all the loose files) into the upload box.
5. Click **Commit changes**.

> Prefer the command line? From inside the unzipped folder:
> ```
> git init && git add -A && git commit -m "Initial Sous-Chef"
> git branch -M main
> git remote add origin https://github.com/YOUR_USERNAME/sous-chef.git
> git push -u origin main
> ```

## Phase 2 — Create the database on Supabase (~5 min)

1. Go to **supabase.com** → Start your project → sign in with GitHub.
2. **New project**: name it `sous-chef`, set any strong database password (you won't need it
   again — the app doesn't use it), pick the region closest to you, click **Create**.
3. Wait ~1 minute for it to provision.
4. Left sidebar → **SQL Editor** → **New query** → paste the ENTIRE contents of `schema.sql`
   from this project → click **Run**. You should see "Success".
5. Left sidebar → **Project Settings** (gear) → **API**. Copy two values into a notes app:
   - **Project URL** (looks like `https://abcdefgh.supabase.co`)
   - **service_role key** (under "Project API keys" — click reveal). ⚠️ This key is a secret.
     It only ever goes into Vercel's environment settings, never into the code.

## Phase 3 — Get your Anthropic API key (~3 min)

1. Go to **console.anthropic.com** → sign in.
2. **Settings → Billing** → add a payment method and $5 of credit (this will last many months).
3. **Settings → API Keys → Create Key**. Name it `sous-chef`. Copy the `sk-ant-...` value
   immediately — it's shown only once.

## Phase 4 — Deploy on Vercel (~5 min)

1. Go to **vercel.com** → sign up **with GitHub**.
2. **Add New → Project** → Import your `sous-chef` repository.
3. Leave Framework Preset as **Other**. Don't change build settings.
4. Open the **Environment Variables** section and add these five (name → value):

   | Name | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | your `sk-ant-...` key |
   | `SUPABASE_URL` | your Supabase Project URL |
   | `SUPABASE_SERVICE_KEY` | your Supabase service_role key |
   | `APP_PIN` | the PIN you and your wife will use (e.g. `4823`) |
   | `CRON_SECRET` | any long random string (mash the keyboard, 30+ characters) |

5. Click **Deploy**. In ~1 minute you'll get a URL like `https://sous-chef-xyz.vercel.app`.
6. The Monday 7 am auto-draft is already configured (in `vercel.json`). Verify it under
   your project → **Settings → Cron Jobs** — you should see `/api/draft` scheduled
   `0 14 * * 1` (that's 7:00 am Arizona time in UTC).

## Phase 5 — Set up the phones (~3 min)

1. Open the Vercel URL on each phone and enter the PIN.
2. **iPhone**: Safari → Share button → **Add to Home Screen**.
   **Android**: Chrome → menu (⋮) → **Add to Home screen**.
   It now opens full-screen like a real app.
3. First-run checklist (5 minutes that make everything work):
   - **Settings tab**: write the family profile — people, dislikes, time limits, favorite
     cuisines, staples you always have. Save.
   - **Pantry tab**: scan your latest grocery receipt, or snap a photo of the fridge/pantry,
     or type in the basics.
   - **Meals tab**: add 8–10 dinners the family already loves.
   - **Plan tab**: tap "Draft this week's plan" and watch it work.

---

## Everyday use

- **Monday 7 am**: a fresh draft appears on its own.
- Review it: ✓ approve, ↺ swap anything (optionally say why).
- Shop from the **Grocery** tab — it already excludes what's in the pantry. Tap "Have it"
  on anything it got wrong; it learns.
- After cooking, tap ✓ "made it" (pantry updates itself), then 👍/👎 (ratings update).
- After shopping, scan the receipt so the pantry stays current.

## Making changes later

Every file is plain JavaScript. To change something, open the file on GitHub, or paste it
into Claude and describe the change, then commit — Vercel redeploys automatically on every push.

## If something breaks

- **"Wrong PIN"** — check `APP_PIN` in Vercel → Settings → Environment Variables (redeploy after changes).
- **"Database error"** — re-check `SUPABASE_URL` / `SUPABASE_SERVICE_KEY`, and confirm schema.sql ran.
- **"Claude API error 401"** — the `ANTHROPIC_API_KEY` is wrong or was revoked.
- **"Claude API error 400 ... credit"** — add credit at console.anthropic.com.
- Logs live in Vercel → your project → **Logs** (pick the function that failed).
