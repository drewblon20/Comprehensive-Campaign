"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireFeature, type SessionInfo } from "@/lib/auth";
import { isStaff, seesAllProspects } from "@/lib/permissions";
import { aiEnabled, lastJson, researchWeb } from "@/lib/ai";
import { audit } from "@/lib/audit";
import { CAREERS, cleanGifts, cleanSources, rate, type PublicGift, type Source } from "@/lib/research";
import type { FormState } from "./actions";

const AI_PER_ORG_PER_DAY = 40;

/** Research is for staff: anyone who sees the whole pipeline, or a staff owner. Never board members or volunteers. */
async function prospectFor(s: SessionInfo, id: string) {
  if (!isStaff(s.role)) return null;
  return db.prospect.findFirst({
    where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) },
    include: { research: true },
  });
}

/** "$1,250,000", "1.25M", "750k" → number; blank → null; unreadable → NaN. */
function amount(v: unknown): number | null {
  const t = String(v ?? "").trim().replace(/[$,\s]/g, "").toLowerCase();
  if (!t) return null;
  const m = /^(\d+(?:\.\d+)?)([kmb])?$/.exec(t);
  if (!m) return NaN;
  const n = Number(m[1]) * (m[2] === "k" ? 1e3 : m[2] === "m" ? 1e6 : m[2] === "b" ? 1e9 : 1);
  return n > 1e12 ? NaN : Math.round(n);
}

/** One gift per line: "Organization, amount, year" (year optional). */
function giftsFromText(text: string): PublicGift[] | string {
  const out: PublicGift[] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const m = /^(.*?)[\s,|;–-]+\$?([\d.,]+\s*[kKmMbB]?)(?:[\s,|;]+(\d{4}))?\s*$/.exec(line);
    const amt = m ? amount(m[2]) : null;
    if (!m || !m[1].trim() || !amt || Number.isNaN(amt)) return `Couldn't read the gift "${line.slice(0, 60)}". Use: Organization, amount, year.`;
    out.push({ org: m[1].trim().replace(/[,|;]$/, ""), amount: amt, year: m[3] ? Number(m[3]) : null });
  }
  return cleanGifts(out);
}

/** One source per line: "Label | https://…" or just the link. */
function sourcesFromText(text: string): Source[] {
  return cleanSources(
    text.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
      const url = /(https:\/\/\S+)/.exec(line)?.[1] ?? "";
      const label = line.replace(url, "").replace(/[|:–-]+\s*$/, "").trim();
      return { label: label || url.replace(/^https:\/\/(www\.)?/, "").split("/")[0], url };
    }),
  );
}

export async function saveResearch(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("PIPELINE");
  const p = await prospectFor(s, String(fd.get("id")));
  if (!p) return { error: "You can't research that prospect." };
  const nums: Record<string, number | null> = {};
  for (const [k, label] of [["realEstate", "Real estate"], ["stock", "Stock holdings"], ["business", "Business value"], ["foundation", "Foundation assets"]] as const) {
    const n = amount(fd.get(k));
    if (n !== null && Number.isNaN(n)) return { error: `${label}: enter an amount like 1,250,000 or 1.25M.` };
    nums[k] = n;
  }
  const props = Math.max(0, Math.min(50, Number(fd.get("properties")) || 0));
  const gifts = giftsFromText(String(fd.get("gifts") ?? ""));
  if (typeof gifts === "string") return { error: gifts };
  const career = String(fd.get("career") ?? "");
  const data = {
    title: String(fd.get("title") ?? "").trim().slice(0, 160),
    employer: String(fd.get("employer") ?? "").trim().slice(0, 160),
    career: CAREERS.some(([k]) => k === career) ? career : "",
    realEstate: nums.realEstate, properties: props, stock: nums.stock, business: nums.business, foundation: nums.foundation,
    publicGifts: gifts,
    affiliations: String(fd.get("affiliations") ?? "").trim().slice(0, 1000),
    sources: sourcesFromText(String(fd.get("sources") ?? "")),
    summary: String(fd.get("summary") ?? "").trim().slice(0, 4000),
    updatedById: s.user.id,
  };
  await db.prospectResearch.upsert({ where: { prospectId: p.id }, create: { prospectId: p.id, ...data }, update: data });
  await audit(s, "research.save", p.id, p.name);
  revalidatePath(`/pipeline/${p.id}/research`);
  return { ok: "Research saved. The rating below is updated." };
}

/** Puts the research estimate on the prospect, so scoring and the strategist use it. */
export async function useEstimate(fd: FormData) {
  const s = await requireFeature("PIPELINE");
  const p = await prospectFor(s, String(fd.get("id")));
  if (!p?.research) return;
  const r = p.research;
  const rating = rate({
    career: r.career, realEstate: r.realEstate == null ? null : Number(r.realEstate), properties: r.properties, stock: r.stock == null ? null : Number(r.stock),
    business: r.business == null ? null : Number(r.business), foundation: r.foundation == null ? null : Number(r.foundation),
    publicGifts: cleanGifts(r.publicGifts), largestGift: Number(p.largestGift), screening: null, sources: cleanSources(r.sources),
  });
  if (!rating.estimate) return;
  await db.prospect.update({ where: { id: p.id }, data: { capacity: rating.estimate } });
  await audit(s, "research.capacity", p.id, `${p.name}: capacity set to ${rating.estimate}`);
  revalidatePath(`/pipeline/${p.id}/research`);
  revalidatePath("/strategy");
}

const SYSTEM = `You are a careful prospect researcher for a nonprofit advancement office, following the APRA ethics statement. You research one person using public sources only, to estimate giving capacity for a planning conversation.

Rules:
- Use only public, professional and philanthropic information: job title and employer, public company filings (SEC proxy statements and Form 4), property records and real estate listings, business news (founding, sale, IPO), private foundation filings (IRS Form 990-PF, Candid), and gifts listed in donor honor rolls, annual reports or press releases.
- Never record health, religion, ethnicity, sexual orientation, family or relationship matters, legal troubles, political opinions, social media posts, or anything about children. Do not speculate.
- Many people share names. Use the location, employer and other details given to confirm identity. If you cannot confirm the person, say so and return low identity confidence with no wealth figures.
- Every figure must come from a source you found. Do not estimate figures that you did not find; leave them null.
- Amounts are US dollars as plain numbers.

Finish with one JSON object in a \`\`\`json fence, with exactly these keys:
{"identity": "high" | "medium" | "low", "identityNotes": string, "title": string, "employer": string, "career": "public_exec" | "private_owner" | "senior" | "professional" | "retired" | "other" | "", "realEstate": number | null, "properties": number, "stock": number | null, "business": number | null, "foundation": number | null, "publicGifts": [{"org": string, "amount": number, "year": number | null}], "affiliations": string, "summary": string, "sources": [{"label": string, "url": string}]}
summary: three or four plain sentences a gift officer can use, with no speculation.`;

export type AiDraft = {
  identity: "high" | "medium" | "low";
  identityNotes: string;
  title: string; employer: string; career: string;
  realEstate: number | null; properties: number; stock: number | null; business: number | null; foundation: number | null;
  publicGifts: PublicGift[]; affiliations: string; summary: string; sources: Source[];
};

function cleanDraft(x: unknown, found: { title: string; url: string }[]): AiDraft | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && v > 0 && v < 1e12 ? Math.round(v) : null);
  const str = (v: unknown, n = 300) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const identity = o.identity === "high" || o.identity === "medium" ? o.identity : "low";
  // Only keep links the search actually returned, so a source can't be invented.
  const seen = new Set(found.map((f) => f.url));
  const sources = cleanSources(o.sources).filter((s) => !s.url || seen.has(s.url));
  const low = identity === "low";
  return {
    identity, identityNotes: str(o.identityNotes, 600),
    title: str(o.title, 160), employer: str(o.employer, 160),
    career: CAREERS.some(([k]) => k === o.career) ? String(o.career) : "",
    realEstate: low ? null : num(o.realEstate), properties: low ? 0 : Math.min(50, Math.max(0, Math.round(Number(o.properties) || 0))),
    stock: low ? null : num(o.stock), business: low ? null : num(o.business), foundation: low ? null : num(o.foundation),
    publicGifts: low ? [] : cleanGifts(o.publicGifts), affiliations: str(o.affiliations, 1000), summary: str(o.summary, 2000),
    sources: sources.length ? sources : found.slice(0, 8).map((f) => ({ label: f.title.slice(0, 160), url: f.url })),
  };
}

/** Runs AI research on public sources. Results wait as suggestions until a person applies them. */
export async function runAiResearch(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("PIPELINE");
  const p = await prospectFor(s, String(fd.get("id")));
  if (!p) return { error: "You can't research that prospect." };
  if (!aiEnabled()) return { error: "AI research needs an Anthropic API key. Ask The Comprehensive Campaign to turn it on. You can still enter what you find by hand below." };
  const since = new Date(Date.now() - 86_400_000);
  if ((await db.auditEvent.count({ where: { orgId: s.org.id, action: "research.ai", createdAt: { gte: since } } })) >= AI_PER_ORG_PER_DAY) {
    return { error: `Your organization has used today's ${AI_PER_ORG_PER_DAY} AI research runs. Try again tomorrow.` };
  }
  const hints = String(fd.get("hints") ?? "").trim().slice(0, 300);
  const known = [
    `Name: ${p.name}`,
    p.location && `Location: ${p.location}`,
    p.research?.employer && `Employer: ${p.research.employer}`,
    p.research?.title && `Title: ${p.research.title}`,
    p.age && `Age: about ${p.age}`,
    p.alumni && `Alumnus or alumna of ${s.org.name}`,
    hints && `Other details from the gift officer: ${hints}`,
  ].filter(Boolean).join("\n");
  await audit(s, "research.ai", p.id, p.name);
  const res = await researchWeb({ system: SYSTEM, prompt: `Research this prospect of ${s.org.name}, a nonprofit.\n${known}`, maxSearches: 5 });
  if (!res) return { error: "The AI research didn't finish. Try again in a minute." };
  const draft = cleanDraft(lastJson(res.text), res.sources);
  if (!draft) return { error: "The AI couldn't put together a usable result. Add a detail like employer or city and try again." };
  await db.prospectResearch.upsert({ where: { prospectId: p.id }, create: { prospectId: p.id, aiAt: new Date(), aiDraft: draft }, update: { aiAt: new Date(), aiDraft: draft } });
  revalidatePath(`/pipeline/${p.id}/research`);
  return draft.identity === "low"
    ? { ok: "Done, but the AI couldn't confirm this is the right person, so it left out wealth figures. Add details such as employer or city, then try again." }
    : { ok: "Done. Review the suggestions below and apply them if they look right." };
}

/** Copies the AI suggestions into the research, keeping what a person already entered where the AI found nothing. */
export async function applyAiDraft(fd: FormData) {
  const s = await requireFeature("PIPELINE");
  const p = await prospectFor(s, String(fd.get("id")));
  const r = p?.research;
  const d = r?.aiDraft as AiDraft | null | undefined;
  if (!p || !r || !d) return;
  const keep = <T,>(ai: T | null | undefined | "", old: T) => (ai === null || ai === undefined || ai === "" ? old : ai);
  const dec = (v: { toString(): string } | null) => (v == null ? null : Number(v));
  const gifts = [...cleanGifts(r.publicGifts)];
  for (const g of d.publicGifts) if (!gifts.some((x) => x.org === g.org && x.amount === g.amount)) gifts.push(g);
  const sources = [...cleanSources(r.sources)];
  for (const x of d.sources) if (!sources.some((y) => y.url === x.url)) sources.push(x);
  await db.prospectResearch.update({
    where: { prospectId: p.id },
    data: {
      title: keep(d.title, r.title), employer: keep(d.employer, r.employer), career: keep(d.career, r.career),
      realEstate: keep(d.realEstate, dec(r.realEstate)), properties: d.properties || r.properties, stock: keep(d.stock, dec(r.stock)),
      business: keep(d.business, dec(r.business)), foundation: keep(d.foundation, dec(r.foundation)),
      publicGifts: gifts.slice(0, 20), sources: sources.slice(0, 20),
      affiliations: keep(d.affiliations, r.affiliations), summary: r.summary ? `${r.summary}\n\n${d.summary}`.slice(0, 4000) : d.summary,
      aiDraft: Prisma.DbNull, updatedById: s.user.id,
    },
  });
  await audit(s, "research.apply", p.id, p.name);
  revalidatePath(`/pipeline/${p.id}/research`);
}

export async function discardAiDraft(fd: FormData) {
  const s = await requireFeature("PIPELINE");
  const p = await prospectFor(s, String(fd.get("id")));
  if (!p?.research) return;
  await db.prospectResearch.update({ where: { prospectId: p.id }, data: { aiDraft: Prisma.DbNull } });
  revalidatePath(`/pipeline/${p.id}/research`);
}
