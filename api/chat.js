/* DUAI server proxy — owner's Gemini key stays in Vercel env var, never in code.
   Set GEMINI_API_KEY in Vercel > Project > Settings > Environment Variables. */
const hits = new Map(); // ip -> [timestamps] (best-effort, per instance)
function rateLimited(ip) {
  const now = Date.now(), win = 60_000, max = 20;
  const arr = (hits.get(ip) || []).filter(t => now - t < win);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > max;
}
module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: "AI server not configured", code: "no_key" });
  const ip = (req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
  if (rateLimited(ip)) return res.status(429).json({ error: "Too many requests, wait a minute", code: "rate" });
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const q = String(body?.q || "").slice(0, 1000).trim();
  const context = String(body?.context || "").slice(0, 3000);
  if (!q) return res.status(400).json({ error: "Empty question" });
  const prompt = "তুমি ঢাকা বিশ্ববিদ্যালয়ের (DUAI) সহকারী। শিক্ষার্থীর প্রশ্নের উত্তর বাংলায় সংক্ষেপে, সহজভাবে দাও। " +
    "ঢাকা বিশ্ববিদ্যালয় সংক্রান্ত তথ্যে নিশ্চিত না হলে স্পষ্ট বলো নিশ্চিত নও এবং du.ac.bd বা সংশ্লিষ্ট অফিসে যাচাই করতে বলো। " +
    "ব্যক্তিগত ফোন নম্বর বা গোপন তথ্য দেবে না।" +
    (context ? "\n\nঅ্যাপের ডেটাবেজ থেকে সম্পর্কিত তথ্য:\n" + context : "") +
    "\n\nপ্রশ্ন: " + q;
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 800 } })
    });
    if (!r.ok) return res.status(502).json({ error: "Gemini error " + r.status, code: "upstream" });
    const j = await r.json();
    const text = j.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || "";
    if (!text) return res.status(502).json({ error: "Empty AI answer", code: "empty" });
    return res.status(200).json({ answer: text });
  } catch (e) {
    return res.status(502).json({ error: "AI server unreachable", code: "network" });
  }
};
