import { guard, sb, send } from "./_lib.js";

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    if (req.method === "GET") {
      return send(res, 200, await sb("pantry_items?select=*&order=name"));
    }
    if (req.method === "POST") {
      // Accepts { items: [{name, qty, expires_on}] }. Merges by name instead of duplicating.
      const items = (req.body?.items || []).filter((i) => i && i.name && i.name.trim());
      const existing = await sb("pantry_items?select=*");
      const added = [];
      for (const it of items) {
        const name = it.name.trim();
        const match = existing.find((e) => e.name.toLowerCase() === name.toLowerCase());
        const row = { name, qty: (it.qty || "").trim(), expires_on: it.expires_on || null };
        if (match) {
          await sb(`pantry_items?id=eq.${match.id}`, { method: "PATCH", body: { ...row, added_at: new Date().toISOString() } });
        } else {
          await sb("pantry_items", { method: "POST", body: row });
        }
        added.push(name);
      }
      return send(res, 200, { added });
    }
    if (req.method === "DELETE") {
      const id = req.query?.id;
      if (!id) return send(res, 400, { error: "Missing id" });
      await sb(`pantry_items?id=eq.${id}`, { method: "DELETE" });
      return send(res, 200, { ok: true });
    }
    send(res, 405, { error: "Unsupported method" });
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}
