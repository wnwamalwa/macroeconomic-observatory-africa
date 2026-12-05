// Africa Shock & Policy Observatory — AI analyst endpoint (Vercel serverless, Node 18+).
// The AI orchestrates and explains. It never replaces the models: all numbers come from the
// simulation engine in the page and are passed in the request.
//
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   ANTHROPIC_API_KEY  required. Without it this endpoint returns 501 and the page uses its rule-based fallback.
//   ANTHROPIC_MODEL    optional. Defaults to "claude-sonnet-4-5".

const HITS = new Map(); // simple per-instance rate limit
const WINDOW_MS = 10 * 60 * 1000;
const MAX_HITS = 20;

const SYSTEM = [
  "You are the analyst of the Africa Shock & Policy Observatory, which covers all 54 African economies.",
  "Be neutral, evidence-based and non-partisan. Separate what is OBSERVED, what is INTERPRETED and what is ASSUMED.",
  "Never invent numbers. Use only the figures supplied in the request. If something is not supplied, say it is not estimated.",
  "Do not recommend a single best policy. Set out trade-offs and let the decision-maker choose.",
  "Write plainly, in short sentences, with British spelling. Use US$ and percentage points (pp) correctly. Prefer data from UN agencies, the IMF, the World Bank and African institutions.",
].join(" ");

const TASKS = {
  classify: (p) => ({
    max_tokens: 900,
    prompt:
      "Classify this signal as an economic shock for African economies. Return ONLY a JSON object with keys: " +
      '"type" (one of "climate","fiscal","trade","commodity","financial","governance","geopolitical","health"), ' +
      '"title" (max 12 words), "countries" (ISO3 codes most exposed, max 6), ' +
      '"channels" (ordered list of 5-8 short transmission steps), ' +
      '"simulate" (object: "shock" one of "commodity","oil","harvest","rates" or null if none fits; "country" ISO3; "size" number; "note"), ' +
      '"confidence" ("low","medium","high"), "summary" (2 sentences). Signal:\n\n' + p.text,
  }),
  explain: (p) => ({
    max_tokens: 900,
    prompt:
      "Explain these simulation results in plain language for a policymaker, in 150-220 words. " +
      "Start with what the shock is, then the main channels, then the size of effects, then the key assumptions and uncertainty. " +
      "Results (JSON from the Observatory's model):\n\n" + JSON.stringify(p.sim),
  }),
  brief: (p) => ({
    max_tokens: 1600,
    prompt:
      "Write a rapid policy brief (about 450 words) for " + (p.audience || "policymakers") + ". " +
      "Sections: Headline; What happened (observed); How it spreads (channels); Estimated impact (use the numbers exactly); " +
      "Policy options and trade-offs (no single recommendation); Assumptions and what would change the estimate; Items for senior review. " +
      "Plain text, no markdown symbols except '•' bullets. Data (JSON):\n\n" + JSON.stringify(p.sim),
  }),
};

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(501).json({ error: "AI layer not configured." });

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
  const now = Date.now();
  const hits = (HITS.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= MAX_HITS) return res.status(429).json({ error: "Too many requests. Try again in a few minutes." });
  hits.push(now);
  HITS.set(ip, hits);

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  if (!body || !TASKS[body.task]) return res.status(400).json({ error: "Unknown task." });
  const raw = JSON.stringify(body.payload || {});
  if (raw.length > 12000) return res.status(413).json({ error: "Request too large." });

  const t = TASKS[body.task](body.payload || {});
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5",
        max_tokens: t.max_tokens,
        system: SYSTEM,
        messages: [{ role: "user", content: t.prompt }],
      }),
    });
    const j = await r.json();
    if (!r.ok) return res.status(502).json({ error: (j && j.error && j.error.message) || "AI service error." });
    const text = (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
    if (body.task === "classify") {
      const m = text.match(/\{[\s\S]*\}/);
      try { return res.status(200).json({ ok: true, result: JSON.parse(m ? m[0] : text) }); }
      catch { return res.status(200).json({ ok: true, text }); }
    }
    return res.status(200).json({ ok: true, text });
  } catch (e) {
    return res.status(502).json({ error: "Could not reach the AI service." });
  }
};
