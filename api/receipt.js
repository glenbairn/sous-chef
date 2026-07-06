import { guard, sb, claude, extractJson, send } from "./_lib.js";

const PROMPTS = {
  receipt: `This is a grocery receipt. Extract only the FOOD items. Normalize cryptic abbreviations into plain names (e.g. "GV WHL MLK 1GAL" becomes "whole milk", qty "1 gallon"). Skip tax, totals, bags, and non-food items. Respond with ONLY valid JSON: {"items": [{"name": "whole milk", "qty": "1 gallon"}]}`,
  photo: `This is a photo of a fridge, pantry, or kitchen shelf. List the food items you can clearly identify, with rough quantities when visible. Respond with ONLY valid JSON: {"items": [{"name": "eggs", "qty": "about a dozen"}]}`,
};

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });
  try {
    const { image, mode } = req.body || {};
    const m = mode === "photo" ? "photo" : "receipt";
    const match = /^data:(image\/\w+);base64,(.+)$/s.exec(image || "");
    if (!match) return send(res, 400, { error: "Send the image as a base64 data URL" });

    const out = await claude({
      maxTokens: 1500,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: match[1], data: match[2] } },
          { type: "text", text: PROMPTS[m] },
        ],
      }],
    });
    const items = (extractJson(out).items || []).filter((i) => i && i.name);

    // Merge into the pantry by name.
    const existing = await sb("pantry_items?select=*");
    for (const it of items) {
      const dup = existing.find((e) => e.name.toLowerCase() === it.name.toLowerCase());
      if (dup) await sb(`pantry_items?id=eq.${dup.id}`, { method: "PATCH", body: { qty: it.qty || dup.qty, added_at: new Date().toISOString() } });
      else await sb("pantry_items", { method: "POST", body: { name: it.name, qty: it.qty || "" } });
    }
    send(res, 200, { added: items });
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}
