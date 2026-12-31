import "server-only";
// Saving CRM records, shared by the CSV import and live CRM connections, so both
// behave exactly the same: records with a CRM ID update in place on every run.
import { db } from "@/lib/db";
import { crmLabel, giftMatcher, scoreProspect, type ImportedAction, type ImportedGift, type ImportedProspect, type ImportedRelation } from "@/lib/crm";
import { linkGifts } from "@/lib/giftlink";
import { refreshMentions } from "@/lib/reports";
import type { ImportedAsk } from "@/lib/sfapi";
import { planStewardship } from "@/lib/steward-plan";

const people = (campaignId: string) => db.prospect.findMany({ where: { campaignId }, select: { id: true, name: true, externalId: true } });

/** Donors: new ones are created, ones with a known CRM ID are updated. */
export async function saveConstituents(campaignId: string, crm: string, rows: (ImportedProspect & { recordId?: string })[], opts: { keepGiving?: boolean } = {}) {
  const ids = rows.map((r) => r.externalId).filter((x): x is string => !!x);
  const existing = new Map((await db.prospect.findMany({ where: { campaignId, externalId: { in: ids } }, select: { id: true, externalId: true } })).map((p) => [p.externalId!, p.id]));
  const seen = new Set<string>();
  const creates = [];
  const updates = [];
  for (const r of rows) {
    if (r.externalId) { if (seen.has(r.externalId)) continue; seen.add(r.externalId); }
    const sc = scoreProspect(r);
    // A live connection works out giving from the gifts themselves, after this, so it leaves those fields alone here.
    const giving = { lifetimeGiving: r.lifetimeGiving, largestGift: r.largestGift, lastGiftDate: r.lastGiftDate, firstGiftYear: r.firstGiftYear, giftYears: r.giftYears };
    const flags = { eventsAttended: r.eventsAttended, alumni: r.alumni, volunteer: r.volunteer, boardOrCommittee: r.boardOrCommittee };
    const data = {
      name: r.name, crm, location: r.location, age: r.age, importedAt: new Date(),
      ...(r.recordId ? { crmRecordId: r.recordId } : {}),
      ...(r.crmOwnerId !== undefined ? { crmOwnerId: r.crmOwnerId } : {}),
      ...(opts.keepGiving ? (r.capacity != null ? { capacity: r.capacity } : {}) : { capacity: r.capacity, ...giving, ...flags }),
      ...(r.interests ? { interests: r.interests } : {}),
    };
    const id = r.externalId ? existing.get(r.externalId) : undefined;
    if (id) updates.push(db.prospect.update({ where: { id }, data }));
    else creates.push({ capacity: r.capacity, ...giving, ...flags, ...data, campaignId, externalId: r.externalId, ask: sc.suggestedAsk, notes: r.notes });
  }
  for (let i = 0; i < updates.length; i += 200) await db.$transaction(updates.slice(i, i + 200));
  if (creates.length) await db.prospect.createMany({ data: creates, skipDuplicates: true });
  // Gifts that arrived before these donors existed can be tied to them now.
  await linkGifts(campaignId);
  return { created: creates.length, updated: updates.length };
}

/** Gifts: new ones are added (a gift ID is only ever added once) and tied to their donor. */
export async function saveGifts(campaignId: string, crm: string, rows: ImportedGift[]) {
  const match = giftMatcher(await people(campaignId));
  const pri = await db.priority.findMany({ where: { campaignId }, select: { id: true, name: true } });
  const priFor = (fund: string) => pri.find((p) => fund && (fund.toLowerCase().includes(p.name.toLowerCase()) || p.name.toLowerCase().includes(fund.toLowerCase())))?.id ?? null;
  const notes = (g: ImportedGift) => [g.externalId ? `${crm} gift ${g.externalId}` : "", g.fund ? `Fund: ${g.fund}` : "", g.type && !/^(cash|pledge)$/i.test(g.type) ? `Type: ${g.type}` : "", g.campaign ? `Campaign: ${g.campaign}` : "", g.appeal ? `Appeal: ${g.appeal}` : ""].filter(Boolean).join(" · ");
  const already = new Set((await db.gift.findMany({ where: { campaignId, notes: { startsWith: `${crm} gift ` } }, select: { notes: true } })).map((g) => g.notes.split(" · ")[0]));
  const fresh = rows.filter((g) => !g.externalId || !already.has(`${crm} gift ${g.externalId}`));
  const link = (g: ImportedGift) => ({ crmDonorId: g.constituentId ?? "", prospectId: match({ crmDonorId: g.constituentId ?? "", donorName: g.donorName }) });
  if (fresh.length) await db.gift.createMany({ data: fresh.map((g) => ({ campaignId, donorName: g.donorName, amount: g.amount, kind: g.pledge ? "PLEDGE" : "CASH", source: crm, date: g.date, notes: notes(g), priorityId: priFor(g.fund), ...link(g) })) });
  // Gifts already here from an earlier run: record their donor's CRM ID and link them.
  const again = rows.filter((g) => g.externalId && g.constituentId && already.has(`${crm} gift ${g.externalId}`));
  const ups = again.map((g) => { const l = link(g); return db.gift.updateMany({ where: { campaignId, notes: { startsWith: `${crm} gift ${g.externalId}` } }, data: l.prospectId ? l : { crmDonorId: l.crmDonorId } }); });
  for (let i = 0; i < ups.length; i += 200) await db.$transaction(ups.slice(i, i + 200));
  await linkGifts(campaignId);
  await planStewardship(campaignId);
  const [linked, all] = await Promise.all([
    db.gift.count({ where: { campaignId, source: crm, prospectId: { not: null } } }),
    db.gift.count({ where: { campaignId, source: crm } }),
  ]);
  return { added: fresh.length, already: rows.length - fresh.length, linked, all };
}

/** Contact reports: matched to donors by CRM ID (or a name only one donor has); an action ID updates in place. */
export async function saveActions(campaignId: string, orgId: string, crm: string, rows: ImportedAction[]) {
  const find = giftMatcher(await people(campaignId));
  const members = await db.membership.findMany({ where: { orgId }, select: { userId: true, user: { select: { name: true } } } });
  const author = await officerResolver(orgId, members);
  let made = 0, unmatched = 0;
  const ids: string[] = [];
  const latest = new Map<string, Date>();
  const today = new Date();
  for (const a of rows) {
    const pid = find({ crmDonorId: a.constituentId ?? "", donorName: a.name });
    if (!pid) { unmatched++; continue; }
    const who = author(a.solicitor);
    const data = { prospectId: pid, authorId: who, authorName: a.solicitor || "", date: a.date, kind: a.kind, summary: a.summary, nextStep: a.nextStep, externalId: a.externalId };
    const r = a.externalId
      ? await db.contactReport.upsert({ where: { prospectId_externalId: { prospectId: pid, externalId: a.externalId } }, create: data, update: data, select: { id: true } })
      : await db.contactReport.create({ data, select: { id: true } });
    ids.push(r.id); made++;
    if (a.kind !== "HANDOFF" && a.kind !== "STRATEGY" && a.date <= today && !(latest.get(pid)! >= a.date)) latest.set(pid, a.date);
  }
  // An imported contact counts as contact, the same as one logged here: it moves "last contact" forward, never back.
  for (const [id, date] of latest) await db.prospect.updateMany({ where: { id, OR: [{ lastContact: null }, { lastContact: { lt: date } }] }, data: { lastContact: date } });
  const links = ids.length ? await refreshMentions(campaignId, ids) : 0;
  return { made, unmatched, links };
}

/** Relationships between donors who are both here, by CRM ID. */
export async function saveRelationships(campaignId: string, rows: ImportedRelation[]) {
  const byExt = new Map((await people(campaignId)).filter((p) => p.externalId).map((p) => [p.externalId!, p.id]));
  let made = 0, unmatched = 0;
  for (const r of rows) {
    const a = byExt.get(r.fromId), b = byExt.get(r.toId);
    if (!a || !b || a === b) { unmatched++; continue; }
    await db.relationship.upsert({ where: { fromId_toId: { fromId: a, toId: b } }, create: { fromId: a, toId: b, label: r.label }, update: { label: r.label } });
    made++;
  }
  return { made, unmatched };
}

/**
 * Asks from a live CRM's opportunities. The CRM owns the amount, stage and dates, so those follow it on every sync;
 * what officers add here (vehicle, priority, objections, next step, notes) is never overwritten.
 * Open opportunities become asks; a closed one only updates an ask that's already here.
 */
export async function saveAsks(campaignId: string, orgId: string, crm: string, rows: ImportedAsk[]) {
  if (!rows.length) return { made: 0, updated: 0 };
  const byRecord = new Map((await db.prospect.findMany({ where: { campaignId, crmRecordId: { in: [...new Set(rows.map((r) => r.constituentId))] } }, select: { id: true, crmRecordId: true } })).map((p) => [p.crmRecordId!, p.id]));
  const have = new Map((await db.ask.findMany({ where: { campaignId, externalId: { in: rows.map((r) => r.externalId) } }, select: { id: true, prospectId: true, externalId: true, status: true, presentedOn: true, decidedOn: true, sentAt: true, sendPending: true, crmStage: true } })).map((a) => [`${a.prospectId}:${a.externalId}`, a]));
  const members = await db.membership.findMany({ where: { orgId }, select: { userId: true, user: { select: { name: true } } } });
  const author = await officerResolver(orgId, members);
  const today = new Date(new Date().toISOString().slice(0, 10));
  let made = 0, updated = 0;
  for (const r of rows) {
    const pid = byRecord.get(r.constituentId);
    if (!pid) continue;
    const a = have.get(`${pid}:${r.externalId}`);
    if (!a && r.closed) continue;
    // An ask CC sent stays as CC has it until someone moves its stage in Salesforce; a change waiting to go out wins too.
    if (a?.sentAt && (a.sendPending || r.crmStage === a.crmStage)) continue;
    const decided = r.status === "ACCEPTED" || r.status === "DECLINED" || r.status === "DEFERRED";
    const data = {
      amount: r.amount, purpose: r.purpose, status: r.status, decisionBy: decided ? undefined : r.decisionBy, crmStage: r.crmStage, crm,
      ...(r.solicitor || !a?.sentAt ? { solicitorName: r.solicitor, solicitorId: author(r.solicitor) } : {}),
      ...(r.status !== "PLANNED" && !a?.presentedOn ? { presentedOn: decided ? r.decisionBy ?? today : today } : {}),
      ...(decided ? { decidedOn: a?.decidedOn ?? r.decisionBy ?? today, ...(r.status === "ACCEPTED" ? { committed: r.amount } : {}) } : { decidedOn: null }),
    };
    if (a) {
      await db.ask.update({ where: { id: a.id }, data });
      if (a.status !== r.status) await db.askEvent.create({ data: { askId: a.id, from: a.status, to: r.status, userName: crm, note: r.crmStage ? `Stage in ${crm}: ${r.crmStage}` : "" } });
      updated++;
    } else {
      const n = await db.ask.create({ data: { ...data, decisionBy: r.decisionBy, campaignId, prospectId: pid, externalId: r.externalId }, select: { id: true } });
      await db.askEvent.create({ data: { askId: n.id, to: r.status, userName: crm, note: r.crmStage ? `From ${crmLabel(crm)}, stage: ${r.crmStage}` : `From ${crmLabel(crm)}` } });
      made++;
    }
  }
  return { made, updated };
}

/**
 * Who a CRM officer's name is here: the person a manager matched to that CRM user first, then anyone here with exactly
 * that name.
 */
export async function officerResolver(orgId: string, members?: { userId: string; user: { name: string } }[]) {
  const people = members ?? await db.membership.findMany({ where: { orgId }, select: { userId: true, user: { select: { name: true } } } });
  const linked = new Map((await db.crmUserLink.findMany({ where: { orgId, userId: { not: null } }, select: { crmName: true, userId: true } })).filter((l) => l.crmName).map((l) => [l.crmName.toLowerCase(), l.userId!]));
  return (n: string) => (n ? linked.get(n.toLowerCase()) ?? people.find((m) => m.user.name.toLowerCase() === n.toLowerCase())?.userId ?? null : null);
}

/**
 * Puts what came from the CRM with the people managers matched: reports and asks by that officer, and (when switched on)
 * donors they own in the CRM who have no owner here yet. Owners set here are never changed.
 */
export async function applyOfficerLinks(orgId: string, campaignId: string, assignOwners: boolean) {
  const links = await db.crmUserLink.findMany({ where: { orgId, userId: { not: null } }, select: { crmUserId: true, crmName: true, userId: true } });
  let donors = 0, reports = 0, asks = 0;
  for (const l of links) {
    if (assignOwners) donors += (await db.prospect.updateMany({ where: { campaignId, crmOwnerId: l.crmUserId, ownerId: null }, data: { ownerId: l.userId } })).count;
    if (!l.crmName) continue;
    reports += (await db.contactReport.updateMany({ where: { prospect: { campaignId }, authorId: null, authorName: { equals: l.crmName, mode: "insensitive" } }, data: { authorId: l.userId } })).count;
    asks += (await db.ask.updateMany({ where: { campaignId, solicitorId: null, solicitorName: { equals: l.crmName, mode: "insensitive" } }, data: { solicitorId: l.userId } })).count;
  }
  return { donors, reports, asks };
}
