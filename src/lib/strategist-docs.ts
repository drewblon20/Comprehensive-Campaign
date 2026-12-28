import "server-only";
import { db } from "./db";
import { del } from "@vercel/blob";
import { deleteDocument, documentStatus } from "./tavus";

/** Files Tavus can read, and the limits we set. */
export const DOC_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".doc": "application/msword",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv",
  ".txt": "text/plain",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};
export const DOC_TYPES = Object.keys(DOC_MIME);
export const docsEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
/** Stored copies live in Vercel Blob, under this folder. */
export const blobOk = (url: string) => /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/strategist-docs\//i.test(url);
const drop = async (url: string | null) => { if (url && blobOk(url)) await del(url).catch(() => undefined); };
export const DOC_MAX_MB = 25;
export const DOC_MAX_COUNT = 20;
export const docTypeOk = (name: string) => DOC_TYPES.some((t) => name.toLowerCase().endsWith(t));

/** One person's documents, after asking Tavus about any still being read. Our copy of a file is removed once Tavus has it. */
export async function myDocs(userId: string, orgId: string) {
  // An upload that never finished.
  const stale = await db.strategistDoc.findMany({ where: { userId, orgId, status: "uploading", createdAt: { lt: new Date(Date.now() - 3_600_000) } } });
  for (const d of stale) { await drop(d.fileKey); await db.strategistDoc.delete({ where: { id: d.id } }); }
  const docs = await db.strategistDoc.findMany({ where: { userId, orgId, status: { not: "uploading" } }, orderBy: { createdAt: "desc" } });
  for (const d of docs) {
    if (d.status !== "processing" || !d.tavusId) continue;
    const st = await documentStatus(d.tavusId);
    if (st === "ready" || st === "error") {
      await drop(d.fileKey);
      await db.strategistDoc.update({ where: { id: d.id }, data: { status: st, fileKey: null } });
      d.status = st; d.fileKey = null;
    }
  }
  return docs;
}

/** Removes a document everywhere it's kept. */
export async function removeDoc(d: { id: string; tavusId: string | null; fileKey: string | null }) {
  if (d.tavusId) await deleteDocument(d.tavusId);
  await drop(d.fileKey);
  await db.strategistDoc.delete({ where: { id: d.id } });
}
