import { guard, sb, send, DAYS } from "./_lib.js";

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    if (req.method === "GET") {
      const rows = await sb("plans?select=*&order=week_start.desc&limit=1");
      return send(res, 200, { plan: rows[0] || null });
    }
    if (req.method === "POST") {
      const { action, id, day } = req.body || {};
      if (!id) return send(res, 400, { error: "Missing plan id" });
      const rows = await sb(`plans?id=eq.${id}&select=*`);
      if (!rows.length) return send(res, 404, { error: "Plan not found" });
      const plan = rows[0];

      if (action === "approve") {
        const upd = await sb(`plans?id=eq.${id}`, { method: "PATCH", body: { status: "approved" }, prefer: "return=representation" });
        return send(res, 200, { plan: upd[0] });
      }

      if (action === "made" && DAYS.includes(day)) {
        const d = plan.days[day];
        d.made = true;
        // Subtract used ingredients from the pantry (coarse name matching is fine here).
        const pantry = await sb("pantry_items?select=*");
        for (const ing of d.ingredients || []) {
          const key = (ing.item || "").toLowerCase().trim();
          const match = pantry.find((p) => {
            const pn = p.name.toLowerCase().trim();
            return pn && (pn.includes(key) || key.includes(pn));
          });
          if (match) await sb(`pantry_items?id=eq.${match.id}`, { method: "DELETE" });
        }
        // Grow the meal library automatically.
        const existing = await sb(`meals?name=ilike.${encodeURIComponent(d.meal)}&select=*`);
        if (existing.length) {
          await sb(`meals?id=eq.${existing[0].id}`, {
            method: "PATCH",
            body: { times_made: (existing[0].times_made || 0) + 1, last_made: new Date().toISOString().slice(0, 10) },
          });
        } else {
          await sb("meals", { method: "POST", body: { name: d.meal, ingredients: d.ingredients, times_made: 1, last_made: new Date().toISOString().slice(0, 10) } });
        }
        const upd = await sb(`plans?id=eq.${id}`, { method: "PATCH", body: { days: plan.days }, prefer: "return=representation" });
        return send(res, 200, { plan: upd[0] });
      }

      if (action === "verdict" && DAYS.includes(day)) {
        const up = req.body?.up === true;
        const d = plan.days[day];
        d.verdict = up ? "up" : "down";
        await sb("feedback", { method: "POST", body: { meal_name: d.meal, day, verdict: d.verdict } });
        // Nudge the library rating so future drafts learn from it.
        const existing = await sb(`meals?name=ilike.${encodeURIComponent(d.meal)}&select=*`);
        if (existing.length) {
          const cur = existing[0].rating ?? 3;
          const next = Math.max(1, Math.min(5, Math.round((up ? cur + 0.4 : cur - 0.6) * 10) / 10));
          await sb(`meals?id=eq.${existing[0].id}`, { method: "PATCH", body: { rating: next } });
        }
        const upd = await sb(`plans?id=eq.${id}`, { method: "PATCH", body: { days: plan.days }, prefer: "return=representation" });
        return send(res, 200, { plan: upd[0] });
      }

      return send(res, 400, { error: "Unknown action" });
    }
    send(res, 405, { error: "Unsupported method" });
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}
