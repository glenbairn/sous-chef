import crypto from "node:crypto";

const SB = () => process.env.SUPABASE_URL;
const SBK = () => process.env.SUPABASE_SERVICE_KEY;

// The session token is derived from the PIN, so logging in never stores anything server-side.
export function sessionToken() {
  return crypto.createHmac("sha256", process.env.APP_PIN || "").update("sous-chef-v1").digest("hex");
}

export function authed(req) {
  const t = req.headers["x-app-token"];
  if (t && process.env.APP_PIN && t === sessionToken()) return true;
  // Vercel cron calls arrive with this header when CRON_SECRET is set.
  const b = req.headers["authorization"];
  if (b && process.env.CRON_SECRET && b === `Bearer ${process.env.CRON_SECRET}`) return true;
  return false;
}

export function send(res, status, data) {
  res.status(status).json(data);
}

export function guard(req, res) {
  if (!authed(req)) { send(res, 401, { error: "Not signed in" }); return false; }
  return true;
}

// Tiny Supabase REST helper (no SDK needed).
export async function sb(path, { method = "GET", body, prefer } = {}) {
  const r = await fetch(`${SB()}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SBK(),
      Authorization: `Bearer ${SBK()}`,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`Database error ${r.status}: ${await r.text()}`);
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

// Call Claude. `messages` follows the Anthropic Messages API shape.
export async function claude({ system, messages, maxTokens = 4000 }) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({ model: "claude-sonnet-5", max_tokens: maxTokens, system, messages }),
  });
  if (!r.ok) throw new Error(`Claude API error ${r.status}: ${await r.text()}`);
  const data = await r.json();
  return data.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
}

// The model is told to answer with pure JSON; this digs it out even if it adds stray text.
export function extractJson(text) {
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a === -1 || b === -1) throw new Error("The model reply contained no JSON");
  return JSON.parse(text.slice(a, b + 1));
}

const AISLES = [
  ["produce", ["apple","banana","lettuce","tomato","onion","garlic","pepper","avocado","lime","lemon","cilantro","carrot","potato","broccoli","spinach","cucumber","mushroom","berries","salad","zucchini","celery","corn","herb","fruit","ginger","scallion","cabbage"]],
  ["meat & seafood", ["chicken","beef","pork","turkey","salmon","fish","shrimp","sausage","bacon","steak","ground","ham","tilapia","carnitas"]],
  ["dairy & eggs", ["milk","cheese","butter","yogurt","cream","egg","mozzarella","cheddar","parmesan"]],
  ["bakery", ["bread","tortilla","bun","roll","pita","dough","bagel","naan"]],
  ["frozen", ["frozen","ice cream","peas"]],
  ["pantry", ["rice","pasta","bean","sauce","oil","flour","sugar","salt","spice","cumin","paprika","broth","stock","canned","salsa","noodle","cereal","oats","vinegar","soy","honey","seasoning","chips","tortilla chips","peanut","salsa","ketchup","mustard","mayo"]],
];

export function aisleFor(name) {
  const n = name.toLowerCase();
  for (const [aisle, words] of AISLES) if (words.some((w) => n.includes(w))) return aisle;
  return "other";
}

// Union of all ingredients across the week, minus anything matching the pantry.
export function buildGrocery(days, pantry) {
  const items = [];
  const seen = new Set();
  for (const d of Object.values(days)) {
    for (const ing of d.ingredients || []) {
      const key = (ing.item || "").toLowerCase().trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const have = pantry.some((p) => {
        const pn = p.name.toLowerCase().trim();
        return pn && (pn.includes(key) || key.includes(pn));
      });
      items.push({ item: ing.item, qty: ing.qty || "", have, checked: false, aisle: aisleFor(ing.item) });
    }
  }
  items.sort((x, y) => x.aisle.localeCompare(y.aisle) || x.item.localeCompare(y.item));
  return items;
}

// Monday of the current week in Arizona time (UTC-7 year-round, no DST).
export function weekStartAZ() {
  const az = new Date(Date.now() - 7 * 3600 * 1000);
  const back = (az.getUTCDay() + 6) % 7;
  az.setUTCDate(az.getUTCDate() - back);
  return az.toISOString().slice(0, 10);
}

export const DAYS = ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];

// Assembles everything Claude needs to know before drafting or swapping.
export async function gatherContext() {
  const [settingsRows, pantry, meals, recent, fb] = await Promise.all([
    sb("settings?id=eq.1&select=*"),
    sb("pantry_items?select=*&order=name"),
    sb("meals?select=*&order=rating.desc.nullslast&limit=40"),
    sb("plans?select=week_start,days&order=week_start.desc&limit=3"),
    sb("feedback?select=*&order=created_at.desc&limit=20"),
  ]);
  const profile = (settingsRows[0]?.profile || "").trim() || "A family. No preferences saved yet — keep meals broadly kid-friendly.";
  const pantryText = pantry.length
    ? pantry.map((p) => `- ${p.name}${p.qty ? ` (${p.qty})` : ""}${p.expires_on ? ` [expires ${p.expires_on}]` : ""}`).join("\n")
    : "(pantry list is empty)";
  const mealsText = meals.length
    ? meals.map((m) => `- ${m.name}${m.rating ? ` (rated ${m.rating}/5` : " (unrated"}${m.times_made ? `, made ${m.times_made}x` : ""}${m.last_made ? `, last on ${m.last_made}` : ""})`).join("\n")
    : "(no saved meals yet — propose sensible family dinners)";
  const recentText = recent.length
    ? recent.map((p) => `- Week of ${p.week_start}: ${DAYS.map((d) => p.days?.[d]?.meal).filter(Boolean).join(", ")}`).join("\n")
    : "(no past weeks)";
  const fbText = fb.length
    ? fb.map((f) => `- ${f.meal_name}: ${f.verdict}`).join("\n")
    : "(no feedback yet)";
  return { pantry, context: `FAMILY PROFILE:\n${profile}\n\nPANTRY RIGHT NOW:\n${pantryText}\n\nMEAL LIBRARY:\n${mealsText}\n\nRECENT WEEKS (avoid repeating):\n${recentText}\n\nRECENT FEEDBACK:\n${fbText}` };
}

export const DAY_SCHEMA = `{"meal": "name", "why": "one short sentence on why this pick", "time_minutes": 30, "kid_note": "optional note for picky eaters, or empty string", "ingredients": [{"item": "chicken thighs", "qty": "2 lb"}]}`;

export function normalizeDay(x) {
  return {
    meal: x?.meal || "Cook's choice",
    why: x?.why || "",
    time_minutes: x?.time_minutes || null,
    kid_note: x?.kid_note || "",
    ingredients: Array.isArray(x?.ingredients) ? x.ingredients.filter((i) => i && i.item) : [],
    made: false,
    verdict: null,
  };
}
