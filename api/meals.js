import { guard, sb, send } from "./_lib.js";

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    if (req.method === "GET") {
      return send(res, 200, await sb("meals?select=*&order=rating.desc.nullslast,name"));
    }
    if (req.method === "POST") {
      const name = String(req.body?.name || "").trim();
      if (!name) return send(res, 400, { error: "Meal needs a name" });
      const ingredients = String(req.body?.ingredients || "")
        .split(",").map((s) => s.trim()).filter(Boolean).map((item) => ({ item, qty: "" }));
      const rows = await sb("meals", {
        method: "POST",
        body: { name, ingredients, notes: String(req.body?.notes || "") },
        prefer: "return=representation",
      });
      return send(res, 200, rows[0]);
    }
    if (req.method === "DELETE") {
      const id = req.query?.id;
      if (!id) return send(res, 400, { error: "Missing id" });
      await sb(`meals?id=eq.${id}`, { method: "DELETE" });
      return send(res, 200, { ok: true });
    }
    send(res, 405, { error: "Unsupported method" });
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}
