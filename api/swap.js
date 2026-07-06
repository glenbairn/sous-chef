import { guard, sb, claude, extractJson, buildGrocery, send, DAYS, DAY_SCHEMA, gatherContext, normalizeDay } from "./_lib.js";

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });
  try {
    const { id, day, reason } = req.body || {};
    if (!id || !DAYS.includes(day)) return send(res, 400, { error: "Need a plan id and a valid day" });
    const rows = await sb(`plans?id=eq.${id}&select=*`);
    if (!rows.length) return send(res, 404, { error: "Plan not found" });
    const plan = rows[0];

    const { pantry, context } = await gatherContext();
    const weekList = DAYS.map((d) => `${d}: ${plan.days[d]?.meal}`).join("\n");
    const out = await claude({
      maxTokens: 1500,
      system: `You replace ONE dinner in a family's weekly plan. Respond with ONLY valid JSON, no fences, exactly this shape: ${DAY_SCHEMA}`,
      messages: [{ role: "user", content: `${context}\n\nCURRENT WEEK:\n${weekList}\n\nReplace ${day}'s dinner ("${plan.days[day]?.meal}"). ${reason ? `Reason given: ${reason}.` : "No reason given — just offer something meaningfully different."} Don't duplicate any other dinner this week.` }],
    });
    const days = { ...plan.days, [day]: normalizeDay(extractJson(out)) };
    const grocery = buildGrocery(days, pantry);
    const updated = await sb(`plans?id=eq.${id}`, { method: "PATCH", body: { days, grocery }, prefer: "return=representation" });
    send(res, 200, { plan: updated[0] });
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}
