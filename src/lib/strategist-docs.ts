import "server-only";
import { db } from "./db";
import { r2Delete } from "./r2";
import { deleteDocument, documentStatus } from "./tavus";

/** Files Tavus can read, and the limits we set. */
export const DOC_TYPES = [".pdf", ".docx", ".doc", ".pptx", ".xlsx", ".csv", ".txt", ".png", ".jpg", ".jpeg"];
export const DOC_MAX_MB = 25;
export const DOC_MAX_COUNT = 20;
export const docTypeOk = (name: string) => DOC_TYPES.some((t) => name.toLowerCase().endsWith(t));

/** One person's documents, after asking Tavus about any still being read. Our copy of a file is removed once Tavus has it. */
export async function myDocs(userId: string, orgId: string) {
  // An upload that never finished.
  const stale = await db.strategistDoc.findMany({ where: { userId, orgId, status: "uploading", createdAt: { lt: new Date(Date.now() - 3_600_000) } } });
  for (const d of stale) { if (d.fileKey) await r2Delete(d.fileKey); await db.strategistDoc.delete({ where: { id: d.id } }); }
  const docs = await db.strategistDoc.findMany({ where: { userId, orgId, status: { not: "uploading" } }, orderBy: { createdAt: "desc" } });
  for (const d of docs) {
    if (d.status !== "processing" || !d.tavusId) continue;
    const st = await documentStatus(d.tavusId);
    if (st === "ready" || st === "error") {
      if (d.fileKey) await r2Delete(d.fileKey);
      await db.strategistDoc.update({ where: { id: d.id }, data: { status: st, fileKey: null } });
      d.status = st; d.fileKey = null;
    }
  }
  return docs;
}

/** Removes a document everywhere it's kept. */
export async function removeDoc(d: { id: string; tavusId: string | null; fileKey: string | null }) {
  if (d.tavusId) await deleteDocument(d.tavusId);
  if (d.fileKey) await r2Delete(d.fileKey);
  await db.strategistDoc.delete({ where: { id: d.id } });
}
