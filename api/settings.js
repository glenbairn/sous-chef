import { guard, sb, send } from "./_lib.js";

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  try {
    if (req.method === "GET") {
      const rows = await sb("settings?id=eq.1&select=*");
      return send(res, 200, rows[0] || { id: 1, profile: "" });
    }
    if (req.method === "POST") {
      const profile = String(req.body?.profile || "");
      const rows = await sb("settings?on_conflict=id", {
        method: "POST",
        body: { id: 1, profile, updated_at: new Date().toISOString() },
        prefer: "resolution=merge-duplicates,return=representation",
      });
      return send(res, 200, rows[0]);
    }
    send(res, 405, { error: "Unsupported method" });
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}
