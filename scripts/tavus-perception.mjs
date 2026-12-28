// Turns on Tavus's screen-reading model (Raven-2) for the donor and officer/strategist personas, so a
// shared screen (a rendering, a pledge form, a proposal) is seen during video meetings. Callouts are
// turned off, so the AI doesn't comment on the person's camera unprompted. Safe to run on every deploy:
// it changes nothing once both are set, and never stops the build. It prints only the outcome.
const KEY = process.env.TAVUS_API_KEY || process.env.Tavus_API_Key;
const IDS = [...new Set([process.env.TAVUS_PERSONA_ID, process.env.TAVUS_OFFICER_PERSONA_ID].filter(Boolean))];
const API = "https://tavusapi.com/v2";
const WANT = { perception_model: "raven-2", callouts: "off", screen_awareness_queries: ["What is shown on the shared screen (a building rendering, plan, pledge form, proposal, chart or document), and what amounts, names, dates or terms are visible?"] };

async function req(method, path, body) {
  const res = await fetch(API + path, { method, headers: { "x-api-key": KEY, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000) });
  return { ok: res.ok, status: res.status, json: await res.json().catch(() => null), text: res.ok ? "" : (await res.text().catch(() => "")).slice(0, 200) };
}

async function one(id) {
  // The API calls these PALs now; older accounts may still answer on /personas.
  for (const base of ["/pals", "/personas"]) {
    const got = await req("GET", `${base}/${id}`);
    if (got.status === 404) continue;
    if (!got.ok) return `${id.slice(0, 6)}…: couldn't read it (${got.status})`;
    const layers = got.json?.layers ?? null;
    const p = layers?.perception ?? null;
    if (p?.perception_model === WANT.perception_model && p?.callouts === WANT.callouts) return `${id.slice(0, 6)}…: already on`;
    const ops = !layers ? [{ op: "add", path: "/layers", value: { perception: WANT } }]
      : !p ? [{ op: "add", path: "/layers/perception", value: WANT }]
      : Object.entries(WANT).map(([k, v]) => ({ op: "add", path: `/layers/perception/${k}`, value: v }));
    const put = await req("PATCH", `${base}/${id}`, ops);
    return put.ok ? `${id.slice(0, 6)}…: screen reading turned on` : `${id.slice(0, 6)}…: change refused (${put.status}) ${put.text}`;
  }
  return `${id.slice(0, 6)}…: not found`;
}

if (!KEY || !IDS.length) console.log("Screen reading: no Tavus key or personas here; nothing changed.");
else {
  for (const id of IDS) {
    try { console.log("Screen reading:", await one(id)); } catch (e) { console.log("Screen reading: couldn't reach Tavus;", String(e?.message ?? e).slice(0, 120)); }
  }
}
