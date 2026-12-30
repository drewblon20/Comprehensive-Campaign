import "server-only";
// The live Raiser's Edge NXT connection (Blackbaud SKY API).
//
// An administrator connects once with their Blackbaud login (OAuth 2.0 authorization code flow).
// We keep the tokens sealed (AES-256-GCM), refresh them on our own, and keep one saved
// constituent list (an officer's portfolio, say) in step: donors, gifts, actions and relationships
// come in; contact reports logged here go back as completed actions when the account turns that on.
//
// Off until BLACKBAUD_CLIENT_ID, BLACKBAUD_CLIENT_SECRET and BLACKBAUD_SUBSCRIPTION_KEY are set
// (from CC's application at developer.blackbaud.com; its redirect URI is APP_URL + CALLBACK).
//
// Blackbaud's limits (sky-api-docs, basics): 5 calls a second (429 with Retry-After when exceeded),
// 25,000 calls a day per subscription (403 when out), 60-minute access tokens, 60-day refresh tokens.
// So a sync runs in short, resumable steps: each run works within a time budget, saves where it got
// to, and the next run (the button, or the daily job) carries on from there.
import { db } from "@/lib/db";
import { open, seal } from "@/lib/secretbox";
import { saveActions, saveConstituents, saveGifts, saveRelationships } from "@/lib/crmsave";
import { fromAction, fromConstituent, fromGift, fromRelationship, givingFrom, PUSHABLE_KINDS, RE_NXT, toAction, type Names, type SkyAction, type SkyConstituent, type SkyGift, type SkyList, type SkyRelationship } from "@/lib/skyapi";

export const PROVIDER = "blackbaud";
export const CALLBACK = "/api/crm/blackbaud/callback";
export const STATE_COOKIE = "cc_crm_state";

const dev = process.env.NODE_ENV !== "production";
// Test servers can stand in for Blackbaud's only outside production.
const OAUTH = (dev && process.env.BLACKBAUD_OAUTH_BASE) || "https://oauth2.sky.blackbaud.com";
const AUTHORIZE = (dev && process.env.BLACKBAUD_AUTHORIZE_URL) || "https://oauth2.sky.blackbaud.com/authorization";
const API = (dev && process.env.BLACKBAUD_API_BASE) || "https://api.sky.blackbaud.com";

export const crmConfigured = () => Boolean(process.env.BLACKBAUD_CLIENT_ID && process.env.BLACKBAUD_CLIENT_SECRET && process.env.BLACKBAUD_SUBSCRIPTION_KEY);
const appBase = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const redirectUri = () => appBase() + CALLBACK;

/** Where to send the administrator to approve the connection with their Blackbaud login. */
export function authorizeUrl(state: string): string {
  const q = new URLSearchParams({ client_id: process.env.BLACKBAUD_CLIENT_ID ?? "", response_type: "code", redirect_uri: redirectUri(), state });
  return `${AUTHORIZE}?${q}`;
}

type TokenReply = { access_token?: string; refresh_token?: string; expires_in?: number; environment_id?: string; environment_name?: string; legal_entity_name?: string; error?: string; error_description?: string };

async function token(body: Record<string, string>): Promise<TokenReply> {
  const basic = Buffer.from(`${process.env.BLACKBAUD_CLIENT_ID}:${process.env.BLACKBAUD_CLIENT_SECRET}`).toString("base64");
  const r = await fetch(`${OAUTH}/token`, { method: "POST", headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body), cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as TokenReply;
  if (!r.ok || !j.access_token || !j.refresh_token) throw new SkyError(r.status || 400, j.error_description || j.error || "Blackbaud didn't accept the sign-in.");
  return j;
}

/** Back from Blackbaud: swap the one-time code for tokens and save the connection. */
export async function connect(orgId: string, userId: string, code: string) {
  const t = await token({ grant_type: "authorization_code", code, redirect_uri: redirectUri() });
  const data = {
    provider: PROVIDER, status: "connected", accessToken: seal(t.access_token!), refreshToken: seal(t.refresh_token!),
    expiresAt: new Date(Date.now() + (t.expires_in ?? 3600) * 1000), environmentId: t.environment_id ?? "",
    environmentName: t.environment_name || t.legal_entity_name || "", connectedById: userId, lastResult: "Connected. Choose the list to keep in step.", syncState: "",
  };
  await db.crmConnection.upsert({ where: { orgId }, create: { orgId, ...data }, update: data });
}

export class SkyError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type Conn = NonNullable<Awaited<ReturnType<typeof db.crmConnection.findUnique>>>;

/** Calls to one account's Raiser's Edge, within Blackbaud's rate limit, refreshing the token as needed. */
class Sky {
  private last = 0;
  calls = 0;
  /** `allowance`: calls this run may make before stopping for the day. */
  constructor(private conn: Conn, private allowance = Infinity) {}

  private async refresh() {
    try {
      const t = await token({ grant_type: "refresh_token", refresh_token: open(this.conn.refreshToken) });
      this.conn = await db.crmConnection.update({ where: { id: this.conn.id }, data: { accessToken: seal(t.access_token!), refreshToken: seal(t.refresh_token!), expiresAt: new Date(Date.now() + (t.expires_in ?? 3600) * 1000), status: "connected" } });
    } catch {
      await db.crmConnection.update({ where: { id: this.conn.id }, data: { status: "error", lastResult: "Blackbaud needs you to connect again (the sign-in lapsed or was withdrawn)." } });
      throw new SkyError(401, "Blackbaud needs you to connect again.");
    }
  }

  async call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    if (this.conn.expiresAt.getTime() < Date.now() + 60_000) await this.refresh();
    for (let attempt = 0; ; attempt++) {
      if (this.calls >= this.allowance) throw new SkyError(429, "Today's Blackbaud allowance is used up, so the sync paused; it carries on tomorrow from where it stopped.");
      const wait = this.last + 220 - Date.now(); // stay under 5 calls a second
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.last = Date.now();
      this.calls++;
      const r = await fetch(API + path, {
        method, cache: "no-store",
        headers: { Authorization: `Bearer ${open(this.conn.accessToken)}`, "Bb-Api-Subscription-Key": process.env.BLACKBAUD_SUBSCRIPTION_KEY ?? "", ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (r.ok) return (r.status === 204 ? {} : await r.json()) as T;
      if (r.status === 401 && attempt === 0) { await this.refresh(); continue; }
      if (r.status === 429 && attempt < 4) { await new Promise((ok) => setTimeout(ok, Math.min(10, Number(r.headers.get("retry-after")) || 1) * 1000)); continue; }
      const text = await r.text().catch(() => "");
      if (r.status === 403 && /quota/i.test(text)) throw new SkyError(403, "Blackbaud's daily limit for the connection was reached; the sync carries on tomorrow.");
      throw new SkyError(r.status, `Blackbaud answered ${r.status}${text ? `: ${text.slice(0, 160)}` : ""}`);
    }
  }

  /** Every page of a list endpoint, by limit and offset. */
  async all<T>(path: string, limit = 500, max = 20_000): Promise<T[]> {
    const out: T[] = [];
    for (let offset = 0; offset < max; offset += limit) {
      const sep = path.includes("?") ? "&" : "?";
      const page = await this.call<{ value?: T[] }>("GET", `${path}${sep}limit=${limit}&offset=${offset}`);
      out.push(...(page.value ?? []));
      if ((page.value?.length ?? 0) < limit) break;
    }
    return out;
  }
}

// Blackbaud allows a set number of calls a day for CC's whole subscription (1,000 on the free tier),
// shared by every connected account. Each run takes what's left, keeping a small reserve.
const DAILY_CALLS = Number(process.env.BLACKBAUD_DAILY_CALLS) || 1000;
const RESERVE = Math.min(50, Math.floor(DAILY_CALLS / 10));
const today = () => new Date().toISOString().slice(0, 10);
async function callsLeft() {
  const used = await db.crmConnection.aggregate({ where: { callsDay: today() }, _sum: { callsToday: true } });
  return Math.max(0, DAILY_CALLS - RESERVE - (used._sum.callsToday ?? 0));
}
async function recordCalls(conn: Conn, calls: number) {
  if (!calls) return;
  const fresh = await db.crmConnection.findUnique({ where: { id: conn.id }, select: { callsDay: true } });
  if (!fresh) return;
  await db.crmConnection.update({ where: { id: conn.id }, data: fresh.callsDay === today() ? { callsToday: { increment: calls } } : { callsDay: today(), callsToday: calls } });
}

/** The account's saved constituent lists, for choosing which one to keep in step. */
export async function constituentLists(orgId: string): Promise<SkyList[]> {
  const conn = await db.crmConnection.findUnique({ where: { orgId } });
  if (!conn || conn.status === "disconnected") return [];
  const sky = new Sky(conn, (await callsLeft()) + RESERVE); // choosing a list may use the reserve
  try {
    const r = await sky.call<{ value?: SkyList[] }>("GET", "/list/v1/lists?list_type=Constituent");
    return (r.value ?? []).sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
  } finally {
    await recordCalls(conn, sky.calls);
  }
}

// ---------- Syncing ----------

const PHASES = ["constituents", "gifts", "giving", "actions", "relationships", "push", "done"] as const;
type Phase = (typeof PHASES)[number];
type Counts = { donors: number; gifts: number; reports: number; relationships: number; sent: number };
type State = { phase: Phase; at: number; counts: Counts; started: string };
const fresh = (): State => ({ phase: "constituents", at: 0, counts: { donors: 0, gifts: 0, reports: 0, relationships: 0, sent: 0 }, started: new Date().toISOString() });
const PHASE_LABEL: Record<Phase, string> = { constituents: "donors", gifts: "gifts", giving: "giving totals", actions: "contact reports", relationships: "relationships", push: "sending reports", done: "done" };

export type SyncResult = { done: boolean; message: string; step: string; calls: number };

function summary(c: Counts, writeBack: boolean) {
  const n = (k: number, one: string, many = `${one}s`) => `${k.toLocaleString("en-US")} ${k === 1 ? one : many}`;
  return `${n(c.donors, "donor")}, ${n(c.gifts, "new gift")}, ${n(c.reports, "contact report")} and ${n(c.relationships, "relationship")} in step${writeBack ? `; ${n(c.sent, "report")} sent to Raiser's Edge` : ""}.`;
}

/**
 * Runs one step of an account's sync, for about `budgetMs`, and saves where it got to.
 * Call again until `done`. A finished sync starts over the next time it's run.
 */
export async function runSync(orgId: string, budgetMs = 40_000): Promise<SyncResult> {
  const stop = Date.now() + budgetMs;
  const conn = await db.crmConnection.findUnique({ where: { orgId } });
  if (!conn || conn.status === "disconnected") return { done: true, message: "Not connected.", step: "", calls: 0 };
  if (!conn.listId) return { done: true, message: "Choose the list to keep in step first.", step: "", calls: 0 };
  const campaign = await db.campaign.findUnique({ where: { orgId }, select: { id: true } });
  if (!campaign) return { done: true, message: "This account has no campaign yet.", step: "", calls: 0 };
  const cid = campaign.id;
  let st: State = fresh();
  try { if (conn.syncState) st = JSON.parse(conn.syncState) as State; } catch { /* start over */ }
  if (st.phase === "done") st = fresh();
  const left = await callsLeft();
  if (left < 5) return { done: true, message: "Today's Blackbaud allowance is used up; the sync carries on tomorrow.", step: PHASE_LABEL[st.phase], calls: 0 };
  const sky = new Sky(conn, left);
  const save = (s: State, extra: Record<string, unknown> = {}) => db.crmConnection.update({ where: { id: conn.id }, data: { syncState: s.phase === "done" ? "" : JSON.stringify(s), ...extra } });
  const ours = () => db.prospect.findMany({ where: { campaignId: cid, crm: RE_NXT, crmRecordId: { not: null } }, select: { id: true, name: true, externalId: true, crmRecordId: true }, orderBy: { id: "asc" } });
  const next = (s: State) => ({ ...s, phase: PHASES[PHASES.indexOf(s.phase) + 1], at: 0 });

  try {
    while (Date.now() < stop && st.phase !== "done") {
      if (st.phase === "constituents") {
        const limit = 500;
        const page = await sky.call<{ value?: SkyConstituent[] }>("GET", `/constituent/v1/constituents?list_id=${encodeURIComponent(conn.listId)}&limit=${limit}&offset=${st.at}`);
        const rows = (page.value ?? []).map((c) => fromConstituent(c)).filter((r): r is NonNullable<typeof r> => !!r);
        if (rows.length) await saveConstituents(cid, RE_NXT, rows, { keepGiving: true });
        st.counts.donors += rows.length;
        st = (page.value?.length ?? 0) < limit ? next(st) : { ...st, at: st.at + limit };
      } else if (st.phase === "gifts") {
        const people = await ours();
        const donor = new Map(people.map((p) => [p.crmRecordId!, { crmId: p.externalId ?? p.crmRecordId!, name: p.name }]));
        const names = await giftNames(sky);
        while (st.at < people.length && Date.now() < stop) {
          const batch = people.slice(st.at, st.at + 20);
          const q = batch.map((p) => `constituent_id=${encodeURIComponent(p.crmRecordId!)}`).join("&");
          const gifts = await sky.all<SkyGift>(`/gift/v1/gifts?${q}`);
          const rows = gifts.map((g) => fromGift(g, donor, names)).filter((r): r is NonNullable<typeof r> => !!r);
          if (rows.length) st.counts.gifts += (await saveGifts(cid, RE_NXT, rows)).added;
          st.at += batch.length;
          await save(st);
        }
        if (st.at >= people.length) st = next(st);
      } else if (st.phase === "giving") {
        // Giving totals from the gifts now here, for every donor this connection keeps in step.
        const people = await ours();
        const gifts = await db.gift.findMany({ where: { campaignId: cid, source: RE_NXT, prospectId: { in: people.map((p) => p.id) } }, select: { prospectId: true, amount: true, date: true, kind: true } });
        const by = new Map<string, typeof gifts>();
        for (const g of gifts) by.set(g.prospectId!, [...(by.get(g.prospectId!) ?? []), g]);
        const ups = people.map((p) => db.prospect.update({ where: { id: p.id }, data: givingFrom((by.get(p.id) ?? []).map((g) => ({ ...g, amount: Number(g.amount) }))) }));
        for (let i = 0; i < ups.length; i += 200) await db.$transaction(ups.slice(i, i + 200));
        st = next(st);
      } else if (st.phase === "actions") {
        const people = await ours();
        // Actions we sent there ourselves aren't brought back as copies.
        const pushed = new Set((await db.contactReport.findMany({ where: { prospect: { campaignId: cid }, crmPushedId: { not: null } }, select: { crmPushedId: true } })).map((r) => r.crmPushedId!));
        while (st.at < people.length && Date.now() < stop) {
          const p = people[st.at];
          const r = await sky.call<{ value?: SkyAction[] }>("GET", `/constituent/v1/constituents/${encodeURIComponent(p.crmRecordId!)}/actions`);
          const rows = (r.value ?? []).filter((a) => !pushed.has(a.id)).map((a) => fromAction(a, p.externalId ?? p.crmRecordId!)).filter((x): x is NonNullable<typeof x> => !!x);
          if (rows.length) st.counts.reports += (await saveActions(cid, orgId, RE_NXT, rows)).made;
          st.at++;
          if (st.at % 10 === 0) await save(st);
        }
        if (st.at >= people.length) st = next(st);
      } else if (st.phase === "relationships") {
        // Relationships change rarely: read them on the first sync, then once a week.
        if (st.at === 0 && conn.relationshipsAt && Date.now() - conn.relationshipsAt.getTime() < 7 * 86_400_000) { st = next(st); continue; }
        const people = await ours();
        const crmIdFor = new Map(people.map((p) => [p.crmRecordId!, p.externalId ?? p.crmRecordId!]));
        while (st.at < people.length && Date.now() < stop) {
          const p = people[st.at];
          const r = await sky.call<{ value?: SkyRelationship[] }>("GET", `/constituent/v1/constituents/${encodeURIComponent(p.crmRecordId!)}/relationships`);
          const rows = (r.value ?? []).map((x) => fromRelationship({ ...x, constituent_id: x.constituent_id ?? p.crmRecordId }, crmIdFor)).filter((x): x is NonNullable<typeof x> => !!x);
          if (rows.length) st.counts.relationships += (await saveRelationships(cid, rows)).made;
          st.at++;
          if (st.at % 10 === 0) await save(st);
        }
        if (st.at >= people.length) { st = next(st); await save(st, { relationshipsAt: new Date() }); }
      } else if (st.phase === "push") {
        if (conn.writeBack) {
          const queue = await db.contactReport.findMany({
            where: { prospect: { campaignId: cid, crmRecordId: { not: null } }, externalId: null, crmPushedId: null, kind: { in: PUSHABLE_KINDS } },
            select: { id: true, date: true, kind: true, summary: true, nextStep: true, authorName: true, author: { select: { name: true } }, prospect: { select: { crmRecordId: true } } },
            orderBy: { date: "asc" }, take: 200,
          });
          for (const r of queue) {
            if (Date.now() >= stop) break;
            const made = await sky.call<{ id?: string }>("POST", "/constituent/v1/actions", toAction({ ...r, authorName: r.author?.name || r.authorName }, r.prospect.crmRecordId!));
            await db.contactReport.update({ where: { id: r.id }, data: { crmPushedId: String(made.id ?? "sent"), exportedAt: new Date() } });
            st.counts.sent++;
          }
          if (queue.length === 200 || Date.now() >= stop) { await save(st); continue; }
        }
        st = next(st);
      }
      await save(st);
    }
  } catch (e) {
    const msg = e instanceof SkyError ? e.message : "The sync stopped on an unexpected error; it will try again.";
    await save(st, { lastResult: msg, ...(e instanceof SkyError && e.status === 401 ? { status: "error" } : {}) });
    await recordCalls(conn, sky.calls);
    return { done: true, message: msg, step: PHASE_LABEL[st.phase], calls: sky.calls };
  }
  const done = st.phase === "done";
  const message = done ? `Synced ${new Date().toISOString().slice(0, 10)}: ${summary(st.counts, conn.writeBack)}` : `Working on ${PHASE_LABEL[st.phase]}…`;
  await save(st, done ? { lastSyncAt: new Date(), lastResult: message, status: "connected" } : {});
  await recordCalls(conn, sky.calls);
  return { done, message, step: PHASE_LABEL[st.phase], calls: sky.calls };
}

/** Fund, campaign and appeal names, so gifts read the way they do in Raiser's Edge. */
async function giftNames(sky: Sky): Promise<Names> {
  const get = async (path: string) => {
    const rows = await sky.call<{ value?: { id: string; description?: string | null }[] }>("GET", `${path}?limit=5000&include_inactive=true`).catch(() => ({ value: [] }));
    return new Map((rows.value ?? []).map((r) => [r.id, (r.description ?? "").trim()]));
  };
  // One after another, so the rate limit holds.
  const funds = await get("/fundraising/v1/funds");
  const campaigns = await get("/fundraising/v1/campaigns");
  const appeals = await get("/fundraising/v1/appeals");
  return { funds, campaigns, appeals };
}

/** The daily job: carries on unfinished syncs and starts the day's for every connected account. */
export async function syncAllDue(budgetMs = 45_000) {
  if (!crmConfigured()) return "off";
  const stop = Date.now() + budgetMs;
  const due = await db.crmConnection.findMany({
    where: { status: "connected", listId: { not: "" }, OR: [{ syncState: { not: "" } }, { lastSyncAt: null }, { lastSyncAt: { lt: new Date(Date.now() - 20 * 3_600_000) } }] },
    select: { orgId: true }, orderBy: { lastSyncAt: { sort: "asc", nulls: "first" } },
  });
  let ran = 0;
  for (const c of due) {
    const left = stop - Date.now();
    if (left < 8_000) break;
    await runSync(c.orgId, Math.min(left - 3_000, 30_000)).catch(() => null);
    ran++;
  }
  return `${ran} of ${due.length}`;
}
