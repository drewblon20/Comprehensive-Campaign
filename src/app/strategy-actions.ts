"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { canEditCampaignData, seesAllProspects } from "@/lib/permissions";
import { CRM_SYSTEMS, detectKind, FILE_KIND_LABEL, mapActions, mapGifts, mapRelationships, mapRows, parseCsv, scoreProspect, type FileKind } from "@/lib/crm";
import { refreshMentions } from "@/lib/reports";
import { linkGifts } from "@/lib/giftlink";
import { giftMatcher } from "@/lib/crm";
import { audit } from "@/lib/audit";
import { askClaude, aiEnabled } from "@/lib/ai";
import { STAGE_LABEL } from "@/lib/format";
import type { FormState } from "./actions";

async function staff(feature: "STRATEGIST" | "PIPELINE" = "STRATEGIST") {
  const s = await requireFeature(feature);
  if (!canEditCampaignData(s.role) || !seesAllProspects(s)) throw new Error("Only staff who see the whole pipeline can do this.");
  const c = await db.campaign.findUniqueOrThrow({ where: { orgId: s.org.id }, select: { id: true, name: true, goal: true } });
  return { s, c };
}

// Uploads are capped by the hosting platform at about 4.5 MB a request.
const MAX_FILE = 4_000_000;

/** Imports a CRM export. Records with a CRM ID update the same prospect on re-import. */
export async function importCrm(_: FormState, fd: FormData): Promise<FormState> {
  // Bringing donors in is part of the Donors section, so it needs only that, not the strategist.
  const { c, s } = await staff("PIPELINE");
  const file = fd.get("file");
  const crm = String(fd.get("crm") ?? "");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file exported from your CRM." };
  if (file.size > MAX_FILE) return { error: "That file is over 4 MB. Export fewer columns, or split it by year." };
  if (!(CRM_SYSTEMS as readonly string[]).includes(crm)) return { error: "Choose which system the file came from." };
  const table = parseCsv((await file.text()).replace(/^\uFEFF/, ""));
  const kind = detectKind(table[0] ?? []);
  if (kind !== "constituents") {
    const res = await importOther(kind, table, c.id, s, crm);
    await audit(s, "import.crm", file.name.slice(0, 80), res?.ok ?? res?.error ?? "");
    revalidatePath("/strategy"); revalidatePath("/pipeline"); revalidatePath("/gifts");
    return res;
  }
  const { rows, matched, ignored, skipped, total } = mapRows(table);
  if (!matched.includes("name") && !(matched.includes("first") && matched.includes("last"))) return { error: "We couldn't find a name column. Include Name, or First Name and Last Name." };
  if (!rows.length) return { error: "No rows with a name were found." };
  if (rows.length > 5000) return { error: `That file has ${rows.length} rows; import 5,000 or fewer at a time (start with your top prospects).` };

  const ids = rows.map((r) => r.externalId).filter((x): x is string => !!x);
  const existing = new Map((await db.prospect.findMany({ where: { campaignId: c.id, externalId: { in: ids } }, select: { id: true, externalId: true } })).map((p) => [p.externalId!, p.id]));
  const seen = new Set<string>();
  const creates = [];
  const updates = [];
  for (const r of rows) {
    if (r.externalId) { if (seen.has(r.externalId)) continue; seen.add(r.externalId); }
    const sc = scoreProspect(r);
    const data = {
      name: r.name, crm, location: r.location, age: r.age, capacity: r.capacity, lifetimeGiving: r.lifetimeGiving, largestGift: r.largestGift,
      lastGiftDate: r.lastGiftDate, firstGiftYear: r.firstGiftYear, giftYears: r.giftYears, eventsAttended: r.eventsAttended,
      alumni: r.alumni, volunteer: r.volunteer, boardOrCommittee: r.boardOrCommittee, importedAt: new Date(),
      ...(r.interests ? { interests: r.interests } : {}),
    };
    const id = r.externalId ? existing.get(r.externalId) : undefined;
    if (id) updates.push(db.prospect.update({ where: { id }, data }));
    else creates.push({ ...data, campaignId: c.id, externalId: r.externalId, ask: sc.suggestedAsk, notes: r.notes });
  }
  for (let i = 0; i < updates.length; i += 200) await db.$transaction(updates.slice(i, i + 200));
  if (creates.length) await db.prospect.createMany({ data: creates, skipDuplicates: true });
  // Gifts imported before these donors existed can be tied to them now.
  await linkGifts(c.id);
  revalidatePath("/strategy");
  revalidatePath("/pipeline");
  await audit(s, "import.crm", file.name.slice(0, 80), `${total - skipped} constituents`);
  const note = skipped ? ` ${skipped} rows without a name were skipped.` : "";
  return { ok: `Imported ${total - skipped} records from ${crm}: ${creates.length} new prospects, ${updates.length} updated.${note} Recognised columns: ${matched.join(", ")}.${unreadNote(ignored)}` };
}

type Staff = Awaited<ReturnType<typeof staff>>["s"];

/** Names the columns an import left out, so nothing important is dropped without the user knowing. */
function unreadNote(ignored: string[]): string {
  if (!ignored.length) return "";
  const list = ignored.length > 12 ? `${ignored.slice(0, 12).join(", ")} and ${ignored.length - 12} more` : ignored.join(", ");
  return ` Columns not read: ${list}. If one of them matters, rename it to a column from the template and import again.`;
}

/** Gifts, actions (contact reports) and relationships, matched to prospects by CRM ID (or exact name). */
async function importOther(kind: "gifts" | "actions" | "relationships", table: string[][], campaignId: string, s: Staff, crm: string): Promise<FormState> {
  const people = await db.prospect.findMany({ where: { campaignId }, select: { id: true, name: true, externalId: true } });
  const byExt = new Map(people.filter((p) => p.externalId).map((p) => [p.externalId!, p.id]));
  const byName = new Map(people.map((p) => [p.name.toLowerCase(), p.id]));
  const find = (ext: string | null, name = "") => (ext && byExt.get(ext)) || byName.get(name.toLowerCase());
  const label = FILE_KIND_LABEL[kind].split(" (")[0];
  if (kind === "gifts") {
    const { rows, ignored, skipped, total } = mapGifts(table);
    const match = giftMatcher(people);
    if (!rows.length) return { error: "No gifts with an amount and date were found." };
    const pri = await db.priority.findMany({ where: { campaignId }, select: { id: true, name: true } });
    const priFor = (fund: string) => pri.find((p) => fund && (fund.toLowerCase().includes(p.name.toLowerCase()) || p.name.toLowerCase().includes(fund.toLowerCase())))?.id ?? null;
    const notes = (g: (typeof rows)[number]) => [g.externalId ? `${crm} gift ${g.externalId}` : "", g.fund ? `Fund: ${g.fund}` : "", g.type && !/^(cash|pledge)$/i.test(g.type) ? `Type: ${g.type}` : "", g.campaign ? `Campaign: ${g.campaign}` : "", g.appeal ? `Appeal: ${g.appeal}` : ""].filter(Boolean).join(" · ");
    const already = new Set((await db.gift.findMany({ where: { campaignId, notes: { startsWith: `${crm} gift ` } }, select: { notes: true } })).map((g) => g.notes.split(" · ")[0]));
    const fresh = rows.filter((g) => !g.externalId || !already.has(`${crm} gift ${g.externalId}`));
    const link = (g: (typeof rows)[number]) => ({ crmDonorId: g.constituentId ?? "", prospectId: match({ crmDonorId: g.constituentId ?? "", donorName: g.donorName }) });
    await db.gift.createMany({ data: fresh.map((g) => ({ campaignId, donorName: g.donorName, amount: g.amount, kind: g.pledge ? "PLEDGE" : "CASH", source: crm, date: g.date, notes: notes(g), priorityId: priFor(g.fund), ...link(g) })) });
    // Gifts already here from an earlier import: record their donor's CRM ID and link them.
    const again = rows.filter((g) => g.externalId && g.constituentId && already.has(`${crm} gift ${g.externalId}`));
    const ups = again.map((g) => { const l = link(g); return db.gift.updateMany({ where: { campaignId, notes: { startsWith: `${crm} gift ${g.externalId}` } }, data: l.prospectId ? l : { crmDonorId: l.crmDonorId } }); });
    for (let i = 0; i < ups.length; i += 200) await db.$transaction(ups.slice(i, i + 200));
    await linkGifts(campaignId);
    const linked = await db.gift.count({ where: { campaignId, source: crm, prospectId: { not: null } } });
    const all = await db.gift.count({ where: { campaignId, source: crm } });
    const loose = all - linked;
    return { ok: `Imported ${fresh.length} ${label.toLowerCase()} from ${crm}${rows.length - fresh.length ? ` (${rows.length - fresh.length} were already here)` : ""}. ${linked} of ${all} are on a donor's page${loose ? `; ${loose} didn't match a donor by CRM ID or name (import constituents first, or include the Constituent ID column)` : ""}.${skipped ? ` ${skipped} of ${total} rows had no amount or date and were skipped.` : ""}${unreadNote(ignored)}` };
  }
  if (kind === "actions") {
    const { rows, ignored, skipped, total } = mapActions(table);
    const members = await db.membership.findMany({ where: { orgId: s.org.id }, select: { userId: true, user: { select: { name: true } } } });
    const author = (n: string) => members.find((m) => n && m.user.name.toLowerCase() === n.toLowerCase())?.userId ?? null;
    let made = 0, unmatched = 0;
    const ids: string[] = [];
    for (const a of rows) {
      const pid = find(a.constituentId, a.name);
      if (!pid) { unmatched++; continue; }
      const data = { prospectId: pid, authorId: author(a.solicitor), authorName: a.solicitor || "", date: a.date, kind: a.kind, summary: a.solicitor && !author(a.solicitor) ? `${a.summary}\n(${crm} solicitor: ${a.solicitor})` : a.summary, nextStep: a.nextStep, externalId: a.externalId };
      const r = a.externalId
        ? await db.contactReport.upsert({ where: { prospectId_externalId: { prospectId: pid, externalId: a.externalId } }, create: data, update: data, select: { id: true } })
        : await db.contactReport.create({ data, select: { id: true } });
      ids.push(r.id); made++;
    }
    const links = ids.length ? await refreshMentions(campaignId, ids) : 0;
    return { ok: `Imported ${made} contact reports from ${crm}. Found ${links} ${links === 1 ? "person" : "people"} mentioned in other donors' reports and connected them.${unmatched ? ` ${unmatched} didn't match a prospect: import constituents first.` : ""}${skipped ? ` ${skipped} of ${total} rows had no date or summary.` : ""}${unreadNote(ignored.filter((h) => !/name$/i.test(h)))}` };
  }
  const { rows, ignored, skipped } = mapRelationships(table);
  let made = 0, unmatched = 0;
  for (const r of rows) {
    const a = byExt.get(r.fromId), b = byExt.get(r.toId);
    if (!a || !b) { unmatched++; continue; }
    await db.relationship.upsert({ where: { fromId_toId: { fromId: a, toId: b } }, create: { fromId: a, toId: b, label: r.label }, update: { label: r.label } });
    made++;
  }
  return { ok: `Imported ${made} relationships from ${crm}.${unmatched ? ` ${unmatched} named people who aren't imported yet.` : ""}${skipped ? ` ${skipped} rows were incomplete.` : ""}${unreadNote(ignored.filter((h) => !/name$/i.test(h)))}` };
}

const BRIEF_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "summary", "priorities", "segments", "risks", "next30days"],
  properties: {
    headline: { type: "string" },
    summary: { type: "string" },
    priorities: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["ref", "move", "ask", "asker", "why"],
        properties: { ref: { type: "string" }, move: { type: "string" }, ask: { type: "number" }, asker: { type: "string" }, why: { type: "string" } },
      },
    },
    segments: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "plan"], properties: { name: { type: "string" }, plan: { type: "string" } } } },
    risks: { type: "array", items: { type: "string" } },
    next30days: { type: "array", items: { type: "string" } },
  },
} as const;

export type Brief = {
  headline: string;
  summary: string;
  priorities: { ref: string; name?: string; move: string; ask: number; asker: string; why: string }[];
  segments: { name: string; plan: string }[];
  risks: string[];
  next30days: string[];
  engine: "claude" | "rules";
};

const SYSTEM = `You are a senior campaign strategist for a nonprofit or university advancement office. You receive a scored prospect pool (names replaced by reference codes) and campaign totals. Write a practical strategy brief for the vice president and gift officers.
Rules: use only the data given; never invent donors, facts or numbers. Ask amounts should be realistic for the capacity and affinity given, rounded to amounts people actually ask for. Name who should make each ask by role. Be specific and brief: plain sentences, no markdown. Pick at most 10 priorities, choosing by expected value and readiness. Segments: 3 to 5 groups with a plan each. Risks: up to 4. Next 30 days: 4 to 6 concrete actions.`;

/** Writes the campaign strategy brief: with Claude when configured, otherwise from the scoring rules. */
export async function writeBrief(_: FormState): Promise<FormState> {
  const { c } = await staff();
  const ps = await db.prospect.findMany({ where: { campaignId: c.id, stage: { not: "CLOSED" } } });
  const gifts = await db.gift.aggregate({ where: { campaignId: c.id }, _sum: { amount: true } });
  if (!ps.length) return { error: "Import or add prospects first." };
  const scored = ps
    .map((p) => ({ p, sc: scoreProspect({ ...p, capacity: p.capacity == null ? null : Number(p.capacity), lifetimeGiving: Number(p.lifetimeGiving), largestGift: Number(p.largestGift) }) }))
    .sort((a, b) => b.sc.capacity * (b.sc.affinity + 10) - a.sc.capacity * (a.sc.affinity + 10));
  const top = scored.slice(0, 40);
  const refName = new Map(top.map((x, i) => [`P${i + 1}`, x.p.name]));
  const goal = Number(c.goal);
  const raised = Number(gifts._sum.amount ?? 0);

  let brief: Brief | null = null;
  if (aiEnabled()) {
    const lines = top.map((x, i) => {
      const p = x.p;
      return [`P${i + 1}`, `stage ${STAGE_LABEL[p.stage]}`, `capacity ~$${Math.round(x.sc.capacity).toLocaleString("en-US")} (${x.sc.capacitySource})`, `affinity ${x.sc.affinity}/100`, `lifetime $${Number(p.lifetimeGiving).toLocaleString("en-US")}`, `largest $${Number(p.largestGift).toLocaleString("en-US")}`, `years giving ${p.giftYears}`, p.lastGiftDate ? `last gift ${p.lastGiftDate.toISOString().slice(0, 10)}` : "no recorded gift", p.age ? `age ${p.age}` : "", p.alumni ? "alumni" : "", p.volunteer ? "volunteer" : "", p.boardOrCommittee ? "board/committee" : "", `current ask $${Number(p.ask).toLocaleString("en-US")}`, p.ownerId ? "has an owner" : "unassigned"].filter(Boolean).join("; ");
    });
    const segCounts = ["ask", "cultivate", "steward", "annual"].map((k) => `${k}: ${scored.filter((x) => x.sc.segment === k).length}`).join(", ");
    const text = await askClaude({
      tier: "smart",
      system: SYSTEM,
      effort: "medium",
      maxTokens: 6000,
      schema: BRIEF_SCHEMA,
      messages: [{ role: "user", content: `Campaign "${c.name}": goal $${goal.toLocaleString("en-US")}, raised $${raised.toLocaleString("en-US")}. ${ps.length} open prospects; segments ${segCounts}.\nTop prospects by expected value:\n${lines.join("\n")}` }],
    });
    try {
      if (text) brief = { ...(JSON.parse(text) as Omit<Brief, "engine">), engine: "claude" };
    } catch { brief = null; }
  }
  if (!brief) {
    const ready = scored.filter((x) => x.sc.segment === "ask");
    const gap = Math.max(0, goal - raised);
    const pipeline = ready.reduce((n, x) => n + x.sc.suggestedAsk, 0);
    brief = {
      engine: "rules",
      headline: gap ? `$${Math.round(gap).toLocaleString("en-US")} to go; ${ready.length} prospects look ready for an ask worth about $${Math.round(pipeline).toLocaleString("en-US")}.` : "The goal is met. Focus on stewardship and the next priorities.",
      summary: `Scores combine giving history, loyalty, events, alumni, volunteer and board ties (affinity) with screened or giving-based capacity. Start with the highest expected-value prospects below; confirm capacity with research where flagged.`,
      priorities: scored.filter((x) => x.sc.segment === "ask" || x.sc.segment === "cultivate").slice(0, 10).map((x, i) => ({ ref: `P${i + 1}`, move: x.sc.nextMove, ask: x.sc.suggestedAsk, asker: x.sc.asker, why: x.sc.affinityWhy.slice(0, 3).join(", ") || "Capacity" })),
      segments: [
        { name: `Ready to ask (${ready.length})`, plan: "Proposals and ask meetings this quarter, led by the right tier." },
        { name: `Cultivate (${scored.filter((x) => x.sc.segment === "cultivate").length})`, plan: "Discovery visits and a meaningful involvement before any ask." },
        { name: `Loyal donors (${scored.filter((x) => x.sc.segment === "steward").length})`, plan: "Personal thanks, impact reports, upgrades and legacy conversations." },
        { name: `Annual (${scored.filter((x) => x.sc.segment === "annual").length})`, plan: "Annual appeals, giving day and peer volunteers; watch for rising engagement." },
      ],
      risks: [
        scored.some((x) => x.sc.flags.includes("Lapsed")) ? `${scored.filter((x) => x.sc.flags.includes("Lapsed")).length} prospects have lapsed for over two years.` : "",
        scored.filter((x) => !x.p.ownerId && x.sc.segment !== "annual").length ? `${scored.filter((x) => !x.p.ownerId && x.sc.segment !== "annual").length} high-potential prospects have no owner.` : "",
      ].filter(Boolean),
      next30days: ["Assign an owner to every unassigned high-potential prospect.", "Book discovery visits with the top cultivation prospects.", "Draft proposals for the top three ready-to-ask prospects.", "Send personal thank-yous to loyal donors flagged for planned giving."],
    };
  }
  brief.priorities = brief.priorities.map((p) => ({ ...p, name: refName.get(p.ref) ?? "" }));
  await db.campaign.update({ where: { id: c.id }, data: { strategyBrief: brief as object, strategyAt: new Date() } });
  revalidatePath("/strategy");
  return { ok: brief.engine === "claude" ? "Strategy brief written by the AI strategist." : "Strategy brief written from the scoring rules (add an Anthropic API key to turn on the AI strategist)." };
}


export type FilePreview = {
  name: string; kind: FileKind; label: string; total: number; skipped: number; ignored: string[];
  /** Constituents: new and updated donors. Gifts: new and already here. Actions/relationships: will attach, won't. */
  a: number; b: number; linked?: number; ids?: string[]; names?: string[]; error?: string;
};

/**
 * Reads one file of a batch and says what importing it would do, without saving anything.
 * `batch` carries the constituent IDs and names from files earlier in the same batch, so gifts
 * and actions can count donors that aren't imported yet.
 */
export async function previewCrmFile(fd: FormData): Promise<FilePreview> {
  const { c } = await staff("PIPELINE");
  const file = fd.get("file");
  const crm = String(fd.get("crm") ?? "");
  const name = file instanceof File ? file.name : "file";
  const blank = { name, kind: "constituents" as FileKind, label: "", total: 0, skipped: 0, ignored: [], a: 0, b: 0 };
  if (!(file instanceof File) || file.size === 0) return { ...blank, error: "Empty file." };
  if (file.size > MAX_FILE) return { ...blank, error: "Over 4 MB: export fewer columns, or split it by year." };
  if (!/\.(csv|txt)$/i.test(name) && file.type && !/csv|text/.test(file.type)) return { ...blank, error: "Not a CSV file." };
  let batch: { ids: string[]; names: string[] } = { ids: [], names: [] };
  try { batch = JSON.parse(String(fd.get("batch") ?? "{}")); batch.ids ??= []; batch.names ??= []; } catch { /* none */ }
  const table = parseCsv((await file.text()).replace(/^\uFEFF/, ""));
  const kind = detectKind(table[0] ?? []);
  const label = FILE_KIND_LABEL[kind];
  const people = await db.prospect.findMany({ where: { campaignId: c.id }, select: { id: true, name: true, externalId: true } });
  const extSet = new Set([...people.map((p) => p.externalId).filter(Boolean) as string[], ...batch.ids]);
  const nameCount = new Map<string, number>();
  for (const n of [...people.map((p) => p.name), ...batch.names]) { const k = n.trim().toLowerCase(); nameCount.set(k, (nameCount.get(k) ?? 0) + 1); }
  const known = (ext: string | null, n = "") => (!!ext && extSet.has(ext)) || nameCount.get(n.trim().toLowerCase()) === 1;
  if (kind === "constituents") {
    const r = mapRows(table);
    if (!r.matched.includes("name") && !(r.matched.includes("first") && r.matched.includes("last"))) return { ...blank, kind, label, error: "No name column. Include Name, or First Name and Last Name." };
    const had = new Set(people.map((p) => p.externalId).filter(Boolean) as string[]);
    const uniq = new Map<string, (typeof r.rows)[number]>();
    for (const x of r.rows) uniq.set(x.externalId ?? `#${uniq.size}`, x);
    const rows = [...uniq.values()];
    const upd = rows.filter((x) => x.externalId && had.has(x.externalId)).length;
    return { name, kind, label, total: r.total, skipped: r.skipped, ignored: r.ignored, a: rows.length - upd, b: upd, ids: rows.map((x) => x.externalId).filter(Boolean) as string[], names: rows.map((x) => x.name) };
  }
  if (kind === "gifts") {
    const r = mapGifts(table);
    const already = new Set((await db.gift.findMany({ where: { campaignId: c.id, notes: { startsWith: `${crm} gift ` } }, select: { notes: true } })).map((g) => g.notes.split(" · ")[0]));
    const fresh = r.rows.filter((g) => !g.externalId || !already.has(`${crm} gift ${g.externalId}`));
    return { name, kind, label, total: r.total, skipped: r.skipped, ignored: r.ignored, a: fresh.length, b: r.rows.length - fresh.length, linked: r.rows.filter((g) => known(g.constituentId, g.donorName)).length };
  }
  if (kind === "actions") {
    const r = mapActions(table);
    const ok = r.rows.filter((x) => known(x.constituentId, x.name)).length;
    return { name, kind, label, total: r.total, skipped: r.skipped, ignored: r.ignored.filter((h) => !/name$/i.test(h)), a: ok, b: r.rows.length - ok };
  }
  const r = mapRelationships(table);
  const ok = r.rows.filter((x) => extSet.has(x.fromId) && extSet.has(x.toId)).length;
  return { name, kind, label, total: r.total, skipped: r.skipped, ignored: r.ignored.filter((h) => !/name$/i.test(h)), a: ok, b: r.rows.length - ok };
}
