// One-time, for the landing-page trailer: asks Tavus to generate short clips of its stock faces (the same
// faces officers meet in practice) speaking a script. Idempotent: clips already made are found by name and
// only their status is printed. Never stops the build, and prints no secrets.
const KEY = process.env.TAVUS_API_KEY || process.env.Tavus_API_Key;
const API = "https://tavusapi.com/v2";
const CLIPS = [
  { name: "cc-trailer-donor1", replica: "r12de861fc9f", script: "I'll be honest with you. I've given to the annual fund for twenty years. Why would I make a gift this size now?" },
  { name: "cc-trailer-officer1", replica: "rbb3d627a705", script: "That's a fair question. You told me your husband spent his whole career in that lab. The new wing is where the next generation of engineers will train, and it could carry his name." },
  { name: "cc-trailer-donor2", replica: "r12de861fc9f", script: "In his name. Well, that does change things. Send me the details, and let's sit down with my daughter next week." },
  { name: "cc-trailer-strategist1", replica: "r8fbdfb197a8", script: "I read the proposal you shared. Your ask is buried on page three. Lead with the students, then the number, and give her two ways to pay." },
];
const req = async (method, path, body) => {
  const r = await fetch(API + path, { method, headers: { "x-api-key": KEY, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30_000) });
  return { ok: r.ok, status: r.status, json: await r.json().catch(() => null) };
};
const list = async () => (await req("GET", "/videos?limit=100")).json?.data ?? [];

if (!KEY) console.log("Trailer clips: no Tavus key here; skipped.");
else {
  try {
    let have = await list();
    for (const c of CLIPS) {
      if (have.some((v) => v.video_name === c.name && v.status !== "deleted" && v.status !== "error")) continue;
      const r = await req("POST", "/videos", { replica_id: c.replica, script: c.script, video_name: c.name });
      console.log("Trailer clips: requested", c.name, r.ok ? "ok" : `refused ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`);
    }
    // Wait up to 10 minutes for them, then print where each can be downloaded.
    for (let i = 0; i < 40; i++) {
      have = await list();
      const mine = CLIPS.map((c) => have.find((v) => v.video_name === c.name));
      if (mine.every((v) => v && (v.status === "ready" || v.status === "error"))) break;
      await new Promise((ok) => setTimeout(ok, 15_000));
    }
    for (const c of CLIPS) {
      const v = have.find((x) => x.video_name === c.name);
      const full = v ? (await req("GET", `/videos/${v.video_id}`)).json : null;
      console.log("Trailer clips:", c.name, full?.status ?? "missing", full?.download_url ? `DL ${full.download_url}` : "", full?.status_details ? `(${String(full.status_details).slice(0, 120)})` : "");
    }
  } catch (e) { console.log("Trailer clips: couldn't reach Tavus;", String(e?.message ?? e).slice(0, 120)); }
}
