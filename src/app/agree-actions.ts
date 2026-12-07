"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { missingPolicies, POLICY_VERSION, safeNext } from "@/lib/policies";
import { audit } from "@/lib/audit";
import type { FormState } from "./actions";

/** Records agreement to every outstanding policy. One box covers them all. */
export async function agreeToPolicies(_: FormState, fd: FormData): Promise<FormState> {
  const s = await getSession();
  if (!s) redirect("/login");
  const { all } = await missingPolicies(s.user.id, s.org.id, s.role === "OWNER");
  if (fd.get("agree_all") !== "on") return { error: "Please tick the box to agree to the policies." };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 64);
  await db.policyAcceptance.createMany({
    data: all.map((p) => ({ userId: s.user.id, orgId: p.doc === "DPA" ? s.org.id : null, doc: p.doc, version: POLICY_VERSION, ip })),
  });
  await audit(s, "policy.accept", all.map((p) => p.doc).join(","), `Agreed to version ${POLICY_VERSION}`);
  redirect(safeNext(fd.get("next")));
}
