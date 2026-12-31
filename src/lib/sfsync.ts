import "server-only";
// The live Salesforce connection (Nonprofit Success Pack, or plain Sales Cloud with contacts and opportunities).
//
// An administrator connects once with their Salesforce login (OAuth 2.0 web server flow with PKCE).
// Tokens are sealed (AES-256-GCM) and refreshed on our own. One portfolio stays in step: the contacts
// a chosen user owns, or the members of a chosen campaign, with their closed-won gifts, completed
// tasks and NPSP relationships. Contact reports logged here go back as completed tasks when the
// account turns that on.
//
// Off until SALESFORCE_CLIENT_ID and SALESFORCE_CLIENT_SECRET are set (from CC's connected app;
// its callback URL is APP_URL + SF_CALLBACK). Salesforce's API allowance belongs to each customer's
// org (15,000+ calls a day), and one sync makes a handful of calls per hundred donors.
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { newToken } from "@/lib/auth";
import { open, seal } from "@/lib/secretbox";
import { saveActions, saveAsks, saveConstituents, saveGifts, saveRelationships, applyOfficerLinks } from "@/lib/crmsave";
import { givingFrom } from "@/lib/skyapi";
import { askFromOpportunity, fromContact, soqlTime, stagesFor, syncPlan, toOpportunity, type SfStage, fromOpportunity, fromSfRelationship, fromTask, isSfId, SALESFORCE, SF_API, SF_PUSHABLE, soqlIds, toTask, type SfContact, type SfOpportunity, type SfRelationship, type SfTask, parseFieldMap, setupFrom } from "@/lib/sfapi";

export const SF_PROVIDER = "salesforce";
export const SF_CALLBACK = "/api/crm/salesforce/callback";
export const SF_STATE_COOKIE = "cc_sf_state";

const dev = process.env.NODE_ENV !== "production";
const LOGIN = (sandbox: boolean) => (dev && process.env.SALESFORCE_LOGIN_URL) || (sandbox ? "https://test.salesforce.com" : "https://login.salesforce.com");

export const sfConfigured = () => Boolean(process.env.SALESFORCE_CLIENT_ID && process.env.SALESFORCE_CLIENT_SECRET);
const appBase = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const redirectUri = () => appBase() + SF_CALLBACK;

/** Only Salesforce's own domains are ever called with a customer's token. */
function safeInstance(url: string | undefined): string | null {
  try {
    const u = new URL(url ?? "");
    if (dev && process.env.SALESFORCE_LOGIN_URL && u.origin === new URL(process.env.SALESFORCE_LOGIN_URL).origin) return u.origin;
    return u.protocol === "https:" && /(^|\.)(salesforce\.com|force\.com|salesforce\.mil|cloudforce\.com)$/i.test(u.hostname) ? u.origin : null;
  } catch { return null; }
}

/** Where to send the administrator, with the PKCE verifier and state to keep in a cookie. */
export function sfAuthorize(sandbox: boolean) {
  const state = newToken();
  const verifier = newToken() + newToken();
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const q = new URLSearchParams({ response_type: "code", client_id: process.env.SALESFORCE_CLIENT_ID ?? "", redirect_uri: redirectUri(), state, scope: "api refresh_token", code_challenge: challenge, code_challenge_method: "S256", prompt: "login consent" });
  return { url: `${LOGIN(sandbox)}/services/oauth2/authorize?${q}`, state, verifier };
}

type TokenReply = { access_token?: string; refresh_token?: string; instance_url?: string; error?: string; error_description?: string };
export class SfError extends Error { constructor(public status: number, message: string) { super(message); } }

async function token(base: string, body: Record<string, string>): Promise<TokenReply> {
  const r = await fetch(`${base}/services/oauth2/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ ...body, client_id: process.env.SALESFORCE_CLIENT_ID ?? "", client_secret: process.env.SALESFORCE_CLIENT_SECRET ?? "" }), cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as TokenReply;
  if (!r.ok || !j.access_token) throw new SfError(r.status || 400, j.error_description || j.error || "Salesforce didn't accept the sign-in.");
  return j;
}

/** Back from Salesforce: swap the code for tokens, note the org's name, save the connection. */
export async function sfConnect(orgId: string, userId: string, code: string, verifier: string, sandbox: boolean) {
  const t = await token(LOGIN(sandbox), { grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: verifier });
  const instance = safeInstance(t.instance_url);
  if (!instance || !t.refresh_token) throw new SfError(400, "Salesforce didn't return a usable connection (refresh access may be off for the app).");
  const data = {
    provider: SF_PROVIDER, status: "connected", accessToken: seal(t.access_token!), refreshToken: seal(t.refresh_token), expiresAt: new Date(Date.now() + 2 * 3_600_000),
    environmentId: instance, environmentName: "", connectedById: userId, lastResult: "Connected. Choose the portfolio to keep in step.", syncState: "", listId: "", listName: "",
  };
  const conn = await db.crmConnection.upsert({ where: { orgId }, create: { orgId, ...data }, update: data });
  const org = await new Sf(conn).query<{ Name?: string }>("SELECT Name FROM Organization LIMIT 1").catch(() => []);
  if (org[0]?.Name) await db.crmConnection.update({ where: { id: conn.id }, data: { environmentName: org[0].Name.slice(0, 120) } });
}

type Conn = NonNullable<Awaited<ReturnType<typeof db.crmConnection.findUnique>>>;

/** Calls to one customer's Salesforce org, refreshing the token when Salesforce says it lapsed. */
class Sf {
  calls = 0;
  private base: string;
  constructor(private conn: Conn) {
    const b = safeInstance(conn.environmentId);
    if (!b) throw new SfError(400, "The saved Salesforce address isn't valid; connect again.");
    this.base = b;
  }
  private async refresh() {
    try {
      const t = await token(this.base, { grant_type: "refresh_token", refresh_token: open(this.conn.refreshToken) });
      const instance = safeInstance(t.instance_url) ?? this.base;
      this.conn = await db.crmConnection.update({ where: { id: this.conn.id }, data: { accessToken: seal(t.access_token!), ...(t.refresh_token ? { refreshToken: seal(t.refresh_token) } : {}), environmentId: instance, expiresAt: new Date(Date.now() + 2 * 3_600_000), status: "connected" } });
      this.base = instance;
    } catch {
      await db.crmConnection.update({ where: { id: this.conn.id }, data: { status: "error", lastResult: "Salesforce needs you to connect again (the sign-in lapsed or was withdrawn)." } });
      throw new SfError(401, "Salesforce needs you to connect again.");
    }
  }
  async call<T>(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      this.calls++;
      const r = await fetch(this.base + path, { method, cache: "no-store", headers: { Authorization: `Bearer ${open(this.conn.accessToken)}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
      if (r.ok) return (r.status === 204 ? {} : await r.json()) as T;
      if (r.status === 401 && attempt === 0) { await this.refresh(); continue; }
      const err = (await r.json().catch(() => [])) as { errorCode?: string; message?: string }[];
      const e = Array.isArray(err) ? err[0] : undefined;
      if (e?.errorCode === "REQUEST_LIMIT_EXCEEDED") throw new SfError(403, "Your Salesforce org's daily API allowance is used up; the sync carries on tomorrow.");
      throw new SfError(r.status, `Salesforce answered ${r.status}${e ? `: ${e.errorCode} ${(e.message ?? "").replace(/\s+/g, " ").slice(0, 400)}` : ""}`);
    }
  }
  /** A SOQL query, following every page. */
  async query<T>(soql: string, max = 50_000): Promise<T[]> {
    const out: T[] = [];
    let page = await this.call<{ records?: T[]; nextRecordsUrl?: string; done?: boolean }>("GET", `/services/data/${SF_API}/query?q=${encodeURIComponent(soql)}`);
    out.push(...(page.records ?? []));
    while (!page.done && page.nextRecordsUrl && out.length < max) {
      if (!page.nextRecordsUrl.startsWith("/services/data/")) break;
      page = await this.call("GET", page.nextRecordsUrl);
      out.push(...(page.records ?? []));
    }
    return out;
  }
  /** The fields an object has in this org (NPSP adds some; not every org has NPSP). */
  async fields(object: string): Promise<Set<string>> {
    const d = await this.call<{ fields?: { name: string }[] }>("GET", `/services/data/${SF_API}/sobjects/${object}/describe`).catch(() => ({ fields: [] as { name: string }[] }));
    return new Set((d.fields ?? []).map((f) => f.name));
  }
}

/** The portfolios to choose from: contacts owned by a user, or a campaign's members. */
type SfField = { name: string; label?: string; type?: string; referenceTo?: string[]; picklistValues?: { value: string; active?: boolean }[] };

/** What the setup page needs: how this Salesforce is built, the Contact fields a school might keep officers, capacity and interests in, and its campaign types. */
export async function sfSetupInfo(orgId: string) {
  const conn = await db.crmConnection.findUnique({ where: { orgId } });
  if (!conn || conn.provider !== SF_PROVIDER) return null;
  const sf = new Sf(conn);
  const [objs, contact, campaign] = await Promise.all([
    sf.call<{ sobjects?: { name: string }[] }>("GET", `/services/data/${SF_API}/sobjects/`),
    sf.call<{ fields?: SfField[] }>("GET", `/services/data/${SF_API}/sobjects/Contact/describe`),
    sf.call<{ fields?: SfField[] }>("GET", `/services/data/${SF_API}/sobjects/Campaign/describe`).catch(() => ({ fields: [] as SfField[] })),
  ]);
  const fields = (contact.fields ?? []).map((f) => ({ name: f.name, label: f.label ?? f.name, type: f.type ?? "", ref: f.referenceTo ?? [] }));
  const pick = (ok: (f: (typeof fields)[number]) => boolean, hint: RegExp) => fields.filter(ok).sort((a, b) => Number(hint.test(b.label)) - Number(hint.test(a.label)) || a.label.localeCompare(b.label)).map(({ name, label }) => ({ name, label }));
  return {
    setup: setupFrom((objs.sobjects ?? []).map((o) => o.name)),
    officer: pick((f) => f.type === "reference" && f.ref.includes("User") && !["OwnerId", "CreatedById", "LastModifiedById"].includes(f.name), /officer|manager|solicitor|assigned|liaison/i),
    capacity: pick((f) => ["currency", "double", "int", "picklist", "string"].includes(f.type) && /capacity|rating|wealth|ability|gift range/i.test(f.label), /capacity/i),
    interests: pick((f) => ["picklist", "multipicklist", "string", "textarea"].includes(f.type) && /interest|passion|affinity|area|program/i.test(f.label), /interest/i),
    campaignTypes: ((campaign.fields ?? []).find((f) => f.name === "Type")?.picklistValues ?? []).filter((v) => v.active !== false).map((v) => v.value),
  };
}

/** Salesforce users who could be officers: active people, plus anyone who owns a donor here even if they've since left. */
export async function sfUsers(orgId: string): Promise<{ id: string; name: string; email: string; title: string; active: boolean }[]> {
  const conn = await db.crmConnection.findUnique({ where: { orgId } });
  if (!conn || conn.provider !== SF_PROVIDER) return [];
  const owners = (await db.prospect.findMany({ where: { campaign: { orgId }, crmOwnerId: { not: null } }, distinct: ["crmOwnerId"], select: { crmOwnerId: true } })).map((p) => p.crmOwnerId!).filter(isSfId).slice(0, 300);
  const sf = new Sf(conn);
  const rows = await sf.query<{ Id: string; Name?: string; Email?: string; Title?: string; IsActive?: boolean }>(`SELECT Id, Name, Email, Title, IsActive FROM User WHERE (IsActive = true AND UserType = 'Standard')${owners.length ? ` OR Id IN (${soqlIds(owners)})` : ""} ORDER BY Name LIMIT 500`);
  return rows.filter((u) => isSfId(u.Id) && u.Name).map((u) => ({ id: u.Id, name: u.Name!.slice(0, 120), email: (u.Email ?? "").slice(0, 200), title: (u.Title ?? "").slice(0, 120), active: u.IsActive !== false }));
}

export async function sfPortfolios(orgId: string): Promise<{ id: string; name: string; count: number | null }[]> {
  const conn = await db.crmConnection.findUnique({ where: { orgId } });
  if (!conn || conn.provider !== SF_PROVIDER) return [];
  const sf = new Sf(conn);
  const [users, campaigns, owned] = await Promise.all([
    sf.query<{ Id: string; Name: string }>("SELECT Id, Name FROM User WHERE IsActive = true AND UserType = 'Standard' ORDER BY Name LIMIT 300"),
    sf.query<{ Id: string; Name: string; NumberOfContacts?: number }>("SELECT Id, Name, NumberOfContacts FROM Campaign WHERE IsActive = true ORDER BY Name LIMIT 300").catch(() => []),
    sf.query<{ OwnerId: string; n: number }>("SELECT OwnerId, COUNT(Id) n FROM Contact GROUP BY OwnerId").catch(() => null),
  ]);
  const count = owned ? new Map(owned.map((o) => [o.OwnerId, Number(o.n) || 0])) : null;
  return [
    ...users.filter((u) => isSfId(u.Id)).map((u) => ({ id: `owner:${u.Id}`, name: `Contacts owned by ${u.Name}`, count: count ? count.get(u.Id) ?? 0 : null })),
    ...campaigns.filter((c) => isSfId(c.Id)).map((c) => ({ id: `campaign:${c.Id}`, name: `Campaign members: ${c.Name}`, count: c.NumberOfContacts ?? null })),
  ];
}

const PHASES = ["constituents", "sendasks", "gifts", "giving", "actions", "relationships", "push", "done"] as const;
type Phase = (typeof PHASES)[number];
type Counts = { donors: number; gifts: number; reports: number; relationships: number; sent: number; refused?: number; removed?: number; asks?: number; asksSent?: number; asksFailed?: number };
type State = {
  phase: Phase; at: number; counts: Counts;
  /** quick: only records changed since `since`; full: everything in the portfolio */
  mode?: "full" | "quick"; since?: string; started?: string; why?: string;
  /** In a quick sync, whether the changed-records query for this phase has run */
  swept?: boolean;
};
const fresh = (): State => ({ phase: "constituents", at: 0, counts: { donors: 0, gifts: 0, reports: 0, relationships: 0, sent: 0 } });
const LABEL: Record<Phase, string> = { constituents: "donors", sendasks: "sending asks", gifts: "gifts", giving: "giving totals", actions: "contact reports", relationships: "relationships", push: "sending reports", done: "done" };
const BATCH = 150;

/** One step of an account's Salesforce sync, for about `budgetMs`. Call again until `done`. */
export async function sfRunSync(orgId: string, budgetMs = 40_000, opts: { full?: boolean } = {}) {
  const stop = Date.now() + budgetMs;
  const conn = await db.crmConnection.findUnique({ where: { orgId } });
  if (!conn || conn.provider !== SF_PROVIDER) return { done: true, message: "Not connected.", step: "", calls: 0 };
  const [kind, pid] = conn.listId.split(":");
  if (!isSfId(pid) || !["owner", "campaign"].includes(kind)) return { done: true, message: "Choose the portfolio to keep in step first.", step: "", calls: 0 };
  const campaign = await db.campaign.findUnique({ where: { orgId }, select: { id: true } });
  if (!campaign) return { done: true, message: "This account has no campaign yet.", step: "", calls: 0 };
  const cid = campaign.id;
  let st = fresh();
  try { if (conn.syncState) st = JSON.parse(conn.syncState) as State; } catch { /* start over */ }
  if (st.phase === "done" || !st.started) {
    const plan = syncPlan(conn, new Date(), opts.full);
    st = { ...fresh(), started: new Date().toISOString(), ...(plan.mode === "quick" ? { mode: "quick", since: plan.since.toISOString() } : { mode: "full", why: plan.why }) };
  }
  const quick = st.mode === "quick";
  const since = quick ? soqlTime(new Date(st.since!)) : "";
  const started = new Date(st.started!);
  const fmap = parseFieldMap(conn.fieldMap);
  const sf = new Sf(conn);
  const save = (s: State, extra: Record<string, unknown> = {}) => db.crmConnection.update({ where: { id: conn.id }, data: { syncState: s.phase === "done" ? "" : JSON.stringify(s), ...extra } });
  const ours = () => db.prospect.findMany({ where: { campaignId: cid, crm: SALESFORCE, crmRecordId: { not: null } }, select: { id: true, name: true, crmRecordId: true, createdAt: true }, orderBy: { id: "asc" } });
  const next = (s: State): State => ({ ...s, phase: PHASES[PHASES.indexOf(s.phase) + 1], at: 0, swept: false });
  // The portfolio's contacts, as a subquery, so a quick sync can ask for every changed record in one go.
  const members = kind === "owner" ? `SELECT Id FROM Contact WHERE OwnerId = '${pid}'` : `SELECT ContactId FROM CampaignMember WHERE CampaignId = '${pid}'`;
  // In a quick sync, donors new to CC this run still need their whole history.
  const toRead = (people: Awaited<ReturnType<typeof ours>>) => (quick ? people.filter((p) => p.createdAt >= started) : people);
  /** A changed-records query for the whole portfolio; if this org's Salesforce won't take the subquery, batch by donor. */
  const sweep = async <T,>(one: string | null, batched: (ids: string) => string, people: Awaited<ReturnType<typeof ours>>): Promise<T[]> => {
    if (one) {
      try { return await sf.query<T>(one); } catch (e) { if (!(e instanceof SfError) || e.status !== 400) throw e; }
    }
    const out: T[] = [];
    for (let i = 0; i < people.length; i += BATCH) out.push(...(await sf.query<T>(batched(soqlIds(people.slice(i, i + BATCH).map((p) => p.crmRecordId!))))));
    return out;
  };

  try {
    while (Date.now() < stop && st.phase !== "done") {
      if (st.phase === "constituents") {
        const f = await sf.fields("Contact");
        const mine = [fmap.officer, fmap.capacity, fmap.interests].filter((x): x is string => !!x && f.has(x));
        const cols = [...new Set(["Id", "Name", "FirstName", "LastName", "MailingCity", "MailingState", "Birthdate", "OwnerId", ...(f.has("npsp__Deceased__c") ? ["npsp__Deceased__c"] : []), ...mine])].filter((c) => !f.size || f.has(c));
        const where = kind === "owner" ? `OwnerId = '${pid}'` : `Id IN (SELECT ContactId FROM CampaignMember WHERE CampaignId = '${pid}')`;
        const q = (w: string) => sf.query<SfContact>(`SELECT ${cols.join(", ")} FROM Contact WHERE ${w} ORDER BY Id LIMIT 5000`);
        // Quick: contacts edited since the last sync (a new owner counts as an edit), plus people newly added to the campaign.
        const got = quick
          ? [...(await q(`${where} AND SystemModstamp > ${since}`)), ...(kind === "campaign" ? await q(`Id IN (SELECT ContactId FROM CampaignMember WHERE CampaignId = '${pid}' AND SystemModstamp > ${since})`) : [])]
          : await q(where);
        const rows = [...new Map(got.map((c) => [c.Id, c])).values()].map((c) => fromContact(c, new Date(), fmap)).filter((r): r is NonNullable<typeof r> => !!r);
        if (rows.length) await saveConstituents(cid, SALESFORCE, rows, { keepGiving: true });
        st.counts.donors = rows.length;
        st = next(st);
      } else if (st.phase === "sendasks") {
        // Before reading opportunities, so a change made here is never overwritten by the copy Salesforce still has.
        if (!conn.asksWriteBack) { st = next(st); continue; }
        const stageRows = await sf.query<SfStage>("SELECT ApiName, MasterLabel, IsClosed, IsWon, IsActive, SortOrder FROM OpportunityStage WHERE IsActive = true ORDER BY SortOrder");
        const stage = stagesFor(stageRows);
        if (!stage) { st = next(st); continue; }
        const of = await sf.fields("Opportunity");
        const npsp = of.has("npsp__Primary_Contact__c");
        const queue = await db.ask.findMany({
          where: { campaignId: cid, sendError: "", prospect: { crm: SALESFORCE, crmRecordId: { not: null } }, OR: [{ externalId: null, sentAt: null }, { sentAt: { not: null }, sendPending: true }] },
          select: { id: true, amount: true, purpose: true, vehicle: true, status: true, decisionBy: true, decidedOn: true, presentedOn: true, solicitorName: true, externalId: true, sentAt: true, prospect: { select: { crmRecordId: true } } },
          orderBy: { createdAt: "asc" }, take: 100,
        });
        const today = new Date();
        for (const a of queue) {
          if (Date.now() >= stop) break;
          const body = toOpportunity({ ...a, amount: Number(a.amount) }, stage, today);
          try {
            if (a.sentAt && a.externalId) {
              await sf.call("PATCH", `/services/data/${SF_API}/sobjects/Opportunity/${a.externalId}`, body);
              await db.ask.update({ where: { id: a.id }, data: { sendPending: false, crmStage: body.StageName } });
            } else {
              const contact = a.prospect.crmRecordId!;
              const made = await sf.call<{ id?: string }>("POST", `/services/data/${SF_API}/sobjects/Opportunity`, { ...body, ...(npsp ? { npsp__Primary_Contact__c: contact } : {}) });
              if (!isSfId(made.id)) throw new SfError(500, "Salesforce didn't return the new opportunity's ID.");
              if (!npsp) await sf.call("POST", `/services/data/${SF_API}/sobjects/OpportunityContactRole`, { OpportunityId: made.id, ContactId: contact, IsPrimary: true }).catch(() => null);
              await db.ask.update({ where: { id: a.id }, data: { externalId: made.id, crm: SALESFORCE, crmStage: body.StageName, sentAt: new Date(), sendPending: false } });
              await db.askEvent.create({ data: { askId: a.id, to: a.status, userName: SALESFORCE, note: `Added to Salesforce as an opportunity, stage: ${body.StageName}` } });
            }
            st.counts.asksSent = (st.counts.asksSent ?? 0) + 1;
          } catch (e) {
            if (!(e instanceof SfError) || e.status === 401 || e.status === 403) throw e;
            // Usually a field this org requires; it waits until someone edits the ask or the org changes.
            await db.ask.update({ where: { id: a.id }, data: { sendError: e.message.slice(0, 400), sendPending: false } });
            st.counts.asksFailed = (st.counts.asksFailed ?? 0) + 1;
          }
        }
        if (queue.length === 100 && Date.now() >= stop) { await save(st); continue; }
        st = next(st);
      } else if (st.phase === "gifts") {
        const people = await ours();
        const donor = new Map(people.map((p) => [p.crmRecordId!, p.name]));
        const f = await sf.fields("Opportunity");
        const who = f.has("npsp__Primary_Contact__c") ? "npsp__Primary_Contact__c" : "ContactId";
        const cols = ["Id", "Name", "Amount", "CloseDate", "Type", "StageName", "IsClosed", "IsWon", who, ...(f.has("OwnerId") || !f.size ? ["Owner.Name"] : []), ...(f.has("RecordTypeId") ? ["RecordType.Name"] : []), ...(f.has("CampaignId") ? ["Campaign.Name"] : [])];
        // Won gifts, plus open opportunities (asks in progress) and recently closed ones (to close asks we already hold).
        const which = "(IsWon = true OR IsClosed = false OR LastModifiedDate = LAST_N_DAYS:400)";
        // NPSP names the donor on the gift; plain Sales Cloud links people through contact roles.
        const npsp = who === "npsp__Primary_Contact__c";
        const oppQ = (filter: string, ids: string) => npsp
          ? `SELECT ${cols.join(", ")} FROM Opportunity WHERE ${filter} AND ${who} IN (${ids})`
          : `SELECT ${cols.join(", ")}, (SELECT ContactId, IsPrimary FROM OpportunityContactRoles) FROM Opportunity WHERE ${filter} AND Id IN (SELECT OpportunityId FROM OpportunityContactRole WHERE ContactId IN (${ids}))`;
        const take = async (opps: SfOpportunity[]) => {
          const rows = opps.filter((o) => o.IsWon !== false).map((o) => fromOpportunity(o, donor)).filter((r): r is NonNullable<typeof r> => !!r);
          if (rows.length) st.counts.gifts += (await saveGifts(cid, SALESFORCE, rows)).added;
          const asks = opps.map((o) => askFromOpportunity(o, donor)).filter((r): r is NonNullable<typeof r> => !!r);
          if (asks.length) st.counts.asks = (st.counts.asks ?? 0) + (await saveAsks(cid, orgId, SALESFORCE, asks)).made;
        };
        const read = toRead(people);
        while (st.at < read.length && Date.now() < stop) {
          await take(await sf.query<SfOpportunity>(oppQ(which, soqlIds(read.slice(st.at, st.at + BATCH).map((p) => p.crmRecordId!)))));
          st.at += BATCH;
          await save(st);
        }
        if (quick && st.at >= read.length && !st.swept && Date.now() < stop) {
          const changed = `SystemModstamp > ${since}`;
          const one = npsp
            ? `SELECT ${cols.join(", ")} FROM Opportunity WHERE ${changed} AND ${who} IN (${members})`
            : kind === "owner" ? `SELECT ${cols.join(", ")}, (SELECT ContactId, IsPrimary FROM OpportunityContactRoles) FROM Opportunity WHERE ${changed} AND Id IN (SELECT OpportunityId FROM OpportunityContactRole WHERE Contact.OwnerId = '${pid}')` : null;
          await take(await sweep<SfOpportunity>(one, (ids) => oppQ(changed, ids), people));
          st.swept = true;
        }
        if (st.at >= read.length && (!quick || st.swept)) st = next(st);
      } else if (st.phase === "giving") {
        // A quick sync with no new gifts and no new donors leaves every total as it was.
        if (quick && st.counts.gifts === 0 && st.counts.donors === 0) { st = next(st); continue; }
        const people = await ours();
        const gifts = await db.gift.findMany({ where: { campaignId: cid, source: SALESFORCE, prospectId: { in: people.map((p) => p.id) } }, select: { prospectId: true, amount: true, date: true, kind: true } });
        const by = new Map<string, { amount: number; date: Date; kind: string }[]>();
        for (const g of gifts) by.set(g.prospectId!, [...(by.get(g.prospectId!) ?? []), { amount: Number(g.amount), date: g.date, kind: g.kind }]);
        // Events attended: people who responded to campaigns of the types the school counts as events (full syncs only).
        let events: Map<string, number> | null = null;
        if (!quick && fmap.eventTypes?.length) {
          events = new Map();
          const types = fmap.eventTypes.map((t) => `'${t.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`).join(", ");
          for (let i = 0; i < people.length; i += BATCH) {
            const ids = soqlIds(people.slice(i, i + BATCH).map((p) => p.crmRecordId!));
            const rows = await sf.query<{ ContactId: string; n: number }>(`SELECT ContactId, COUNT(Id) n FROM CampaignMember WHERE HasResponded = true AND Campaign.Type IN (${types}) AND ContactId IN (${ids}) GROUP BY ContactId`).catch(() => null);
            if (!rows) { events = null; break; }
            for (const r of rows) events.set(r.ContactId, Number(r.n) || 0);
          }
        }
        const ups = people.map((p) => db.prospect.update({ where: { id: p.id }, data: { ...givingFrom(by.get(p.id) ?? []), ...(events ? { eventsAttended: events.get(p.crmRecordId!) ?? 0 } : {}) } }));
        for (let i = 0; i < ups.length; i += 200) await db.$transaction(ups.slice(i, i + 200));
        st = next(st);
      } else if (st.phase === "actions") {
        const people = await ours();
        const pushed = new Set((await db.contactReport.findMany({ where: { prospect: { campaignId: cid }, crmPushedId: { not: null } }, select: { crmPushedId: true } })).map((r) => r.crmPushedId!));
        // Orgs differ: some hide Type or Description from the API, and IsClosed is the safe test for a finished task.
        const tf = await sf.fields("Task");
        const has = (c: string) => !tf.size || tf.has(c);
        const taskCols = ["Id", "WhoId", "Subject", ...["Description", "ActivityDate", "CreatedDate", "Type"].filter(has), ...(has("OwnerId") ? ["Owner.Name"] : [])].join(", ");
        const done = has("IsClosed") ? "IsClosed = true" : "Status = 'Completed'";
        const read = toRead(people);
        while (st.at < read.length && Date.now() < stop) {
          const ids = soqlIds(read.slice(st.at, st.at + BATCH).map((p) => p.crmRecordId!));
          const tasks = await sf.query<SfTask>(`SELECT ${taskCols} FROM Task WHERE ${done} AND WhoId IN (${ids}) ORDER BY CreatedDate DESC LIMIT 10000`);
          const rows = tasks.filter((t) => !pushed.has(t.Id) && !conn.deleteTasks.includes(t.Id)).map(fromTask).filter((r): r is NonNullable<typeof r> => !!r);
          if (rows.length) st.counts.reports += (await saveActions(cid, orgId, SALESFORCE, rows)).made;
          // Deleted in Salesforce (or no longer complete) means gone here too, but only reports that came from
          // Salesforce. Reports written in CC have no externalId and are never touched. If Salesforce's answer
          // might be cut short, nothing is removed for this batch.
          if (tasks.length < 10000) {
            const seen = new Set(tasks.map((t) => t.Id));
            const batch = read.slice(st.at, st.at + BATCH).map((p) => p.id);
            const stale = (await db.contactReport.findMany({ where: { prospectId: { in: batch }, externalId: { not: null } }, select: { id: true, externalId: true } })).filter((r) => !seen.has(r.externalId!));
            if (stale.length) {
              await db.contactReport.deleteMany({ where: { id: { in: stale.map((r) => r.id) } } });
              st.counts.removed = (st.counts.removed ?? 0) + stale.length;
            }
          }
          st.at += BATCH;
          await save(st);
        }
        if (quick && st.at >= read.length && !st.swept && Date.now() < stop) {
          // Reports logged, edited or reopened since the last sync, for the whole portfolio at once.
          const closedCol = has("IsClosed") ? "IsClosed" : "Status";
          const cols2 = taskCols.includes(closedCol) ? taskCols : `${taskCols}, ${closedCol}`;
          const changed = await sweep<SfTask & { IsClosed?: boolean; Status?: string }>(
            `SELECT ${cols2} FROM Task WHERE SystemModstamp > ${since} AND WhoId IN (${members}) LIMIT 10000`,
            (ids) => `SELECT ${cols2} FROM Task WHERE SystemModstamp > ${since} AND WhoId IN (${ids}) LIMIT 10000`, people);
          const isDone = (t: { IsClosed?: boolean; Status?: string }) => (has("IsClosed") ? t.IsClosed === true : t.Status === "Completed");
          const rows = changed.filter((t) => isDone(t) && !pushed.has(t.Id)).map(fromTask).filter((r): r is NonNullable<typeof r> => !!r);
          if (rows.length) st.counts.reports += (await saveActions(cid, orgId, SALESFORCE, rows)).made;
          // Gone from Salesforce since the last sync: deleted, or reopened. Only reports that came from Salesforce.
          const deleted = await sf.call<{ deletedRecords?: { id: string }[] }>("GET", `/services/data/${SF_API}/sobjects/Task/deleted/?start=${encodeURIComponent(soqlTime(new Date(st.since!)))}&end=${encodeURIComponent(soqlTime(new Date()))}`).catch(() => ({ deletedRecords: [] }));
          const gone = [...(deleted.deletedRecords ?? []).map((d) => d.id), ...changed.filter((t) => !isDone(t)).map((t) => t.Id)];
          if (gone.length) {
            const r = await db.contactReport.deleteMany({ where: { prospect: { campaignId: cid }, externalId: { in: gone } } });
            if (r.count) st.counts.removed = (st.counts.removed ?? 0) + r.count;
          }
          st.swept = true;
        }
        if (st.at >= read.length && (!quick || st.swept)) st = next(st);
      } else if (st.phase === "relationships") {
        if (conn.relationshipsAt && Date.now() - conn.relationshipsAt.getTime() < 7 * 86_400_000) { st = next(st); continue; }
        const people = await ours();
        const held = new Set(people.map((p) => p.crmRecordId!));
        for (let i = 0; i < people.length; i += BATCH) {
          const ids = soqlIds(people.slice(i, i + BATCH).map((p) => p.crmRecordId!));
          // NPSP's relationship object; orgs without NPSP don't have it, and that's fine.
          const rels = await sf.query<SfRelationship>(`SELECT npe4__Contact__c, npe4__RelatedContact__c, npe4__Type__c FROM npe4__Relationship__c WHERE npe4__Contact__c IN (${ids})`).catch(() => null);
          if (!rels) break;
          const rows = rels.map((r) => fromSfRelationship(r, held)).filter((r): r is NonNullable<typeof r> => !!r);
          if (rows.length) st.counts.relationships += (await saveRelationships(cid, rows)).made;
        }
        st = next(st);
        await save(st, { relationshipsAt: new Date() });
      } else if (st.phase === "push") {
        // Tasks for reports CC sent and then deleted go first, so they never come back as Salesforce reports.
        const gone = [...conn.deleteTasks];
        for (const id of gone) {
          if (Date.now() >= stop) break;
          await sf.call("DELETE", `/services/data/${SF_API}/sobjects/Task/${id}`).catch((e) => { if (e instanceof SfError && (e.status === 401 || e.status === 403 || e.status >= 500)) throw e; });
          conn.deleteTasks = conn.deleteTasks.filter((x) => x !== id);
          await db.crmConnection.update({ where: { orgId }, data: { deleteTasks: conn.deleteTasks } });
        }
        if (conn.writeBack) {
          // Only reports written here since sending was turned on, never ones already downloaded for the CRM team,
          // and not ones Salesforce refused (they wait, with the reason on the report, until someone looks).
          const queue = await db.contactReport.findMany({
            where: { prospect: { campaignId: cid, crm: SALESFORCE, crmRecordId: { not: null } }, externalId: null, crmPushedId: null, exportedAt: null, pushError: "", kind: { in: SF_PUSHABLE }, ...(conn.writeBackSince ? { createdAt: { gte: conn.writeBackSince } } : {}) },
            select: { id: true, date: true, kind: true, summary: true, nextStep: true, authorId: true, authorName: true, author: { select: { name: true } }, prospect: { select: { crmRecordId: true } } },
            orderBy: { date: "asc" }, take: 200,
          });
          // The task belongs to the author's Salesforce user when a manager has matched them; otherwise to whoever connected.
          // Orgs hide fields (Type is often switched off on tasks): send only the ones this org has.
          const tf = await sf.fields("Task");
          const fit = <T extends Record<string, unknown>>(o: T) => (tf.size ? (Object.fromEntries(Object.entries(o).filter(([k]) => tf.has(k))) as Partial<T>) : o);
          const sfUser = new Map((await db.crmUserLink.findMany({ where: { orgId, provider: SF_PROVIDER, userId: { not: null } }, select: { userId: true, crmUserId: true } })).map((l) => [l.userId!, l.crmUserId]));
          for (const r of queue) {
            if (Date.now() >= stop) break;
            const body = fit(toTask({ ...r, authorName: r.author?.name || r.authorName }, r.prospect.crmRecordId!));
            const owner = r.authorId ? sfUser.get(r.authorId) : undefined;
            try {
              const made = await sf.call<{ id?: string }>("POST", `/services/data/${SF_API}/sobjects/Task`, owner && (!tf.size || tf.has("OwnerId")) ? { ...body, OwnerId: owner } : body)
                .catch((e) => { if (owner && e instanceof SfError && e.status === 400) return sf.call<{ id?: string }>("POST", `/services/data/${SF_API}/sobjects/Task`, body); throw e; });
              await db.contactReport.update({ where: { id: r.id }, data: { crmPushedId: String(made.id ?? "sent"), pushedAt: new Date(), exportedAt: new Date() } });
              st.counts.sent++;
            } catch (e) {
              // Problems with the whole connection stop the sync; a problem with this one report is kept on the report.
              if (!(e instanceof SfError) || e.status === 401 || e.status === 403 || e.status >= 500) throw e;
              await db.contactReport.update({ where: { id: r.id }, data: { pushError: e.message.slice(0, 300) || "Salesforce refused it." } });
              st.counts.refused = (st.counts.refused ?? 0) + 1;
            }
          }
          if (queue.length === 200 || Date.now() >= stop) { await save(st); continue; }
        }
        st = next(st);
      }
      await save(st);
    }
  } catch (e) {
    const msg = e instanceof SfError ? e.message : "The sync stopped on an unexpected error; it will try again.";
    await save(st, { lastResult: msg, ...(e instanceof SfError && e.status === 401 ? { status: "error" } : {}) });
    return { done: true, message: msg, step: LABEL[st.phase], calls: sf.calls };
  }
  const done = st.phase === "done";
  if (done) await applyOfficerLinks(orgId, cid, conn.assignOwners);
  const c = st.counts;
  const n = (k: number, one: string) => `${k.toLocaleString("en-US")} ${one}${k === 1 ? "" : "s"}`;
  const asksOut = conn.asksWriteBack ? `; ${n(c.asksSent ?? 0, "ask")} sent to Salesforce${c.asksFailed ? ` (${n(c.asksFailed, "ask")} refused: see the donor's page)` : ""}` : "";
  const sinceText = quick ? `${new Date(st.since!).toISOString().slice(0, 16).replace("T", " ")} UTC` : "";
  const message = done && quick ? `Quick sync ${new Date().toISOString().slice(0, 10)}, changes since ${sinceText}: ${n(c.donors, "donor")} updated, ${n(c.gifts, "new gift")}, ${n(c.reports, "new or changed contact report")}${c.asks ? `, ${n(c.asks, "new open ask")}` : ""}${c.removed ? `; ${n(c.removed, "report")} deleted in Salesforce removed here` : ""}${conn.writeBack ? `; ${n(c.sent, "report")} sent to Salesforce${c.refused ? ` (${n(c.refused, "report")} refused: see the donor's timeline)` : ""}` : ""}${asksOut}. A full check runs weekly.` : done && c.donors === 0 ? `Connected and synced, but this portfolio has no contacts in Salesforce yet. Add contacts (or choose a user or campaign that has some), then sync again.` : done ? `Synced ${new Date().toISOString().slice(0, 10)}: ${n(c.donors, "donor")}, ${n(c.gifts, "new gift")}, ${n(c.reports, "contact report")} and ${n(c.relationships, "relationship")} in step${c.asks ? `; ${n(c.asks, "new open ask")} from opportunities` : ""}${c.removed ? `; ${n(c.removed, "report")} deleted in Salesforce removed here` : ""}${conn.writeBack ? `; ${n(c.sent, "report")} sent to Salesforce${c.refused ? ` (${n(c.refused, "report")} refused: see the donor's timeline)` : ""}` : ""}${asksOut}.` : `Working on ${LABEL[st.phase]}…`;
  await save(st, done ? { lastSyncAt: new Date(), lastResult: message, status: "connected", syncedFrom: started, syncedListId: conn.listId, ...(quick ? {} : { fullSyncAt: new Date() }) } : {});
  return { done, message, step: LABEL[st.phase], calls: sf.calls };
}
