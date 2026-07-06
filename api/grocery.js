import { guard, sb, send } from "./_lib.js";

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });
  try {
    const { id, item, action } = req.body || {};
    if (!id || !item) return send(res, 400, { error: "Missing plan id or item" });
    const rows = await sb(`plans?id=eq.${id}&select=*`);
    if (!rows.length) return send(res, 404, { error: "Plan not found" });
    const plan = rows[0];
    const g = plan.grocery.find((x) => x.item === item);
    if (!g) return send(res, 404, { error: "Item not on the list" });

    if (action === "toggle") g.checked = !g.checked;
    if (action === "have") {
      g.have = true;
      // Teach the pantry so next week's list is smarter.
      await sb("pantry_items", { method: "POST", body: { name: g.item, qty: g.qty || "" } });
    }
    const upd = await sb(`plans?id=eq.${id}`, { method: "PATCH", body: { grocery: plan.grocery }, prefer: "return=representation" });
    send(res, 200, { plan: upd[0] });
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}
