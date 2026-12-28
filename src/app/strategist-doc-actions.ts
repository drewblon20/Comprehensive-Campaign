"use server";

import { revalidatePath } from "next/cache";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { publicSize } from "@/lib/r2";
import { createDocument, videoEnabled } from "@/lib/tavus";
import { blobOk, DOC_MAX_COUNT, DOC_MAX_MB, docsEnabled, docTypeOk, removeDoc } from "@/lib/strategist-docs";

async function who() {
  const s = await requireFeature("SIMULATOR");
  if (!s.org.features.includes("SIMULATOR_VIDEO")) throw new Error("not allowed");
  return s;
}

/** After the browser has stored the file: hand it to the strategist to read. */
export async function finishStrategistDoc(url: string, name: string, size: number): Promise<{ ok: true } | { error: string }> {
  const s = await who();
  if (!videoEnabled() || !docsEnabled()) return { error: "Document sharing isn't set up yet." };
  name = String(name).slice(0, 140);
  if (!blobOk(url) || !docTypeOk(name)) return { error: "Upload not found." };
  const got = await publicSize(url);
  if (!got || got > DOC_MAX_MB * 1024 * 1024 || (size && got !== size)) return { error: "The upload didn't finish. Try again." };
  const count = await db.strategistDoc.count({ where: { userId: s.user.id, orgId: s.org.id } });
  const d = await db.strategistDoc.create({ data: { userId: s.user.id, orgId: s.org.id, name, size: got, fileKey: url } });
  if (count >= DOC_MAX_COUNT) { await removeDoc(d); return { error: `You can keep ${DOC_MAX_COUNT} documents. Delete one you no longer need first.` }; }
  const tavusId = await createDocument(name, url, `org-${s.org.id}`);
  if (!tavusId) { await removeDoc(d); return { error: "The strategist couldn't take this file. Try a PDF." }; }
  await db.strategistDoc.update({ where: { id: d.id }, data: { tavusId, status: "processing" } });
  await audit(s, "strategist.document.add", d.id);
  revalidatePath("/strategist");
  return { ok: true };
}

export async function deleteStrategistDoc(fd: FormData): Promise<void> {
  const s = await who();
  const d = await db.strategistDoc.findFirst({ where: { id: String(fd.get("id") ?? ""), userId: s.user.id, orgId: s.org.id } });
  if (d) await removeDoc(d);
  revalidatePath("/strategist");
}
