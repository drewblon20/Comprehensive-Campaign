// One list of everything someone has practised: donor meetings, calls, voicemail drills and strategist sessions.
import { OUTCOME_LABEL, whoAnswers, type CallFeedback, type VoicemailFeedback } from "./coldcall";
import type { CallPersona } from "./call-usage";
import { donorLabel, PURPOSES, type Persona } from "./simulator";
import { FOCUSES, type StrategistPlan, type StrategistSetup } from "./strategist";

export const HISTORY_TYPES = [
  ["all", "Everything"],
  ["meeting", "Donor meetings"],
  ["call", "Calls"],
  ["strategist", "Strategist"],
] as const;
export type HistoryType = (typeof HISTORY_TYPES)[number][0];

/** The session modes each filter covers. */
export const MODES: Record<HistoryType, string[]> = {
  all: ["meeting", "call", "voicemail", "strategist"],
  meeting: ["meeting"],
  call: ["call", "voicemail"],
  strategist: ["strategist"],
};

export type SessionRow = {
  id: string; mode: string; seat: string; persona: unknown; feedback: unknown; score: number | null;
  createdAt: Date; endedAt: Date | null; videoStart: Date | null; userId: string; partnerId: string | null;
  user?: { name: string } | null; partner?: { name: string } | null;
};

export type HistoryItem = { id: string; kind: string; title: string; detail: string; href: string; score: number | null; video: boolean; done: boolean; when: Date };

/** What one session shows in the history. `me` is the viewer, for meetings they joined as a colleague. */
export function historyItem(x: SessionRow, me: string): HistoryItem {
  const base = { id: x.id, when: x.createdAt, video: Boolean(x.videoStart), done: Boolean(x.endedAt) };
  if (x.mode === "strategist") {
    const p = x.persona as StrategistSetup;
    const plan = (x.feedback as { plan?: StrategistPlan | null } | null)?.plan;
    const focus = FOCUSES.find((f) => f[0] === p.focus)?.[1] ?? "Session";
    return { ...base, kind: "Strategist", title: p.prospectName ? `${focus}: ${p.prospectName}` : focus, detail: [`with ${p.strategist?.name ?? "the strategist"}`, plan?.steps.length ? `${plan.steps.length}-step plan` : "", ].filter(Boolean).join(" · "), href: `/strategist/${x.id}`, score: null };
  }
  if (x.mode === "call" || x.mode === "voicemail") {
    const p = x.persona as CallPersona;
    const f = x.feedback as CallFeedback | VoicemailFeedback | null;
    const what = x.seat === "donor" ? "Model call (you answered)" : x.mode === "voicemail" ? "Voicemail drill" : f && f.kind === "call" ? OUTCOME_LABEL[f.metrics.outcome] : "Call";
    return { ...base, kind: x.mode === "voicemail" ? "Voicemail" : "Call", title: p.call ? whoAnswers(p, p.call) : p.name, detail: [what, p.call?.difficulty ?? ""].filter(Boolean).join(" · "), href: `/simulator/call/${x.id}`, score: x.seat === "pro" ? x.score : null };
  }
  const p = x.persona as Persona;
  const other = x.partnerId ? (x.userId === me ? x.partner?.name : x.user?.name) : null;
  const purpose = PURPOSES.find((q) => q[0] === p.purpose)?.[1] ?? "";
  return { ...base, kind: "Donor meeting", title: donorLabel(p), detail: [x.seat === "donor" ? "Officer demo (you played the donor)" : purpose, other ? `with ${other}` : ""].filter(Boolean).join(" · "), href: `/simulator/${x.id}`, score: x.seat === "donor" ? null : x.score };
}

/** Month headings ("December 2026") in order, each with its items. */
export function byMonth(items: HistoryItem[]): [string, HistoryItem[]][] {
  const out = new Map<string, HistoryItem[]>();
  for (const i of items) {
    const k = i.when.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
    out.set(k, [...(out.get(k) ?? []), i]);
  }
  return [...out];
}

export const average = (n: (number | null)[]) => {
  const v = n.filter((x): x is number => typeof x === "number");
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
};
