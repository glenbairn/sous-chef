import crypto from "node:crypto";
import { sessionToken, send } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });
  const pin = String(req.body?.pin || "");
  const real = String(process.env.APP_PIN || "");
  if (!real) return send(res, 500, { error: "APP_PIN is not set in Vercel environment variables" });
  const a = crypto.createHash("sha256").update(pin).digest();
  const b = crypto.createHash("sha256").update(real).digest();
  if (!crypto.timingSafeEqual(a, b)) return send(res, 401, { error: "Wrong PIN" });
  send(res, 200, { token: sessionToken() });
}
