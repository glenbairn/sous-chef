import { guard, sb, claude, extractJson, buildGrocery, weekStartAZ, send, DAYS, DAY_SCHEMA, gatherContext, normalizeDay } from "./_lib.js";

const SYSTEM = `You are the meal-planning engine for one family's dinner app. You draft one week of dinners (Monday through Sunday).
Rules:
- Prefer ingredients already in the pantry, ESPECIALLY anything close to its expiration date (use those early in the week).
- Never repeat a dinner from the recent weeks listed. Respect the family profile and feedback strictly.
- Lean on highly rated meals from the library; include at most one brand-new recipe idea per week.
- One "leftovers night" is allowed midweek if the earlier meals produce sensible leftovers.
- Keep weeknight meals under 40 minutes unless the profile says otherwise.
- Ingredients lists should be complete enough to cook from, but use common pantry staple names (e.g. "olive oil", not brands).
Respond with ONLY valid JSON, no markdown fences, no commentary, exactly this shape:
{"days": {"monday": ${DAY_SCHEMA}, "tuesday": {...}, "wednesday": {...}, "thursday": {...}, "friday": {...}, "saturday": {...}, "sunday": {...}}, "notes": "one or two sentences for the cook about the week"}`;

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    const force = req.query?.force === "1" || req.body?.force === true;
    const week = weekStartAZ();
    const existing = await sb(`plans?week_start=eq.${week}&select=*`);
    if (existing.length && !force) return send(res, 200, { plan: existing[0], existed: true });

    const { pantry, context } = await gatherContext();
    const out = await claude({
      system: SYSTEM,
      messages: [{ role: "user", content: `${context}\n\nDraft the week of ${week}.` }],
    });
    const parsed = extractJson(out);

    const days = {};
    for (const d of DAYS) days[d] = normalizeDay(parsed.days?.[d]);
    const grocery = buildGrocery(days, pantry);
    const record = { days, grocery, status: "draft", notes: parsed.notes || "" };

    if (existing.length) {
      const rows = await sb(`plans?id=eq.${existing[0].id}`, { method: "PATCH", body: record, prefer: "return=representation" });
      return send(res, 200, { plan: rows[0], redrafted: true });
    }
    const rows = await sb("plans", { method: "POST", body: { week_start: week, ...record }, prefer: "return=representation" });
    send(res, 200, { plan: rows[0] });
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}
