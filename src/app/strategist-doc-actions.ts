"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { presignPut, publicSize, r2Enabled, r2Key, r2PublicUrl } from "@/lib/r2";
import { createDocument, videoEnabled } from "@/lib/tavus";
import { DOC_MAX_COUNT, DOC_MAX_MB, docTypeOk, removeDoc } from "@/lib/strategist-docs";

async function who() {
  const s = await requireFeature("SIMULATOR");
  if (!s.org.features.includes("SIMULATOR_VIDEO")) throw new Error("not allowed");
  return s;
}

/** Step 1: a short-lived address the browser uploads the file to. */
export async function signStrategistDoc(name: string, size: number): Promise<{ id: string; uploadUrl: string } | { error: string }> {
  const s = await who();
  if (!videoEnabled() || !r2Enabled()) return { error: "Document sharing isn't set up yet." };
  name = String(name).slice(0, 140);
  if (!docTypeOk(name)) return { error: "Use a PDF, Word, PowerPoint, Excel, CSV, text or image file." };
  if (!(size > 0) || size > DOC_MAX_MB * 1024 * 1024) return { error: `Files can be up to ${DOC_MAX_MB} MB.` };
  if ((await db.strategistDoc.count({ where: { userId: s.user.id, orgId: s.org.id } })) >= DOC_MAX_COUNT) return { error: `You can keep ${DOC_MAX_COUNT} documents. Delete one you no longer need first.` };
  // An unguessable address; the file is deleted as soon as the strategist has read it.
  const key = `strategist-docs/${randomBytes(16).toString("hex")}/${r2Key("x", name).split("/")[1]}`;
  const d = await db.strategistDoc.create({ data: { userId: s.user.id, orgId: s.org.id, name, size: Math.round(size), fileKey: key } });
  return { id: d.id, uploadUrl: await presignPut(key) };
}

/** Step 2: once uploaded, hand it to the strategist to read. */
export async function finishStrategistDoc(id: string): Promise<{ ok: true } | { error: string }> {
  const s = await who();
  const d = await db.strategistDoc.findFirst({ where: { id, userId: s.user.id, orgId: s.org.id, status: "uploading" } });
  if (!d?.fileKey) return { error: "Upload not found." };
  const url = r2PublicUrl(d.fileKey);
  if ((await publicSize(url)) !== d.size) { await removeDoc(d); return { error: "The upload didn't finish. Try again." }; }
  const tavusId = await createDocument(d.name, url, `org-${s.org.id}`);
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
