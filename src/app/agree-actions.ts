"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { missingPolicies, POLICY_VERSION, safeNext } from "@/lib/policies";
import { audit } from "@/lib/audit";
import type { FormState } from "./actions";

/** Records agreement to every outstanding policy. Each box must be ticked. */
export async function agreeToPolicies(_: FormState, fd: FormData): Promise<FormState> {
  const s = await getSession();
  if (!s) redirect("/login");
  const { all } = await missingPolicies(s.user.id, s.org.id, s.role === "OWNER");
  const unticked = all.filter((p) => fd.get(`agree_${p.doc}`) !== "on");
  if (unticked.length) return { error: `Please read and tick: ${unticked.map((p) => p.title).join(", ")}.` };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 64);
  await db.policyAcceptance.createMany({
    data: all.map((p) => ({ userId: s.user.id, orgId: p.doc === "DPA" ? s.org.id : null, doc: p.doc, version: POLICY_VERSION, ip })),
  });
  await audit(s, "policy.accept", all.map((p) => p.doc).join(","), `Agreed to version ${POLICY_VERSION}`);
  redirect(safeNext(fd.get("next")));
}
