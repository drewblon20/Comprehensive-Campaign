import "server-only";
import { db } from "./db";
import { deleteDocument, documentStatus, videoToken } from "./tavus";

/** Files Tavus can read, and the limits we set (uploads pass through the site, which takes up to about 4.5 MB). */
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
export const DOC_MAX_MB = 4;
export const DOC_MAX_COUNT = 20;
export const extOf = (name: string) => DOC_TYPES.find((t) => name.toLowerCase().endsWith(t)) ?? null;
export const docTypeOk = (name: string) => Boolean(extOf(name));

/** The private address Tavus reads a document from, valid only while it's being read. */
export const docToken = (id: string) => videoToken(`doc-${id}`);
export const docUrl = (base: string, id: string) => `${base.replace(/\/$/, "")}/api/strategist-doc/${id}?t=${docToken(id)}`;

/** One person's documents, after asking Tavus about any still being read. The stored file is erased once Tavus has it. */
export async function myDocs(userId: string, orgId: string) {
  const docs = await db.strategistDoc.findMany({ where: { userId, orgId }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, status: true, tavusId: true, createdAt: true, lastUsed: true } });
  for (const d of docs) {
    if (d.status !== "processing" || !d.tavusId) continue;
    const st = await documentStatus(d.tavusId);
    // Tavus reads within minutes; one that's still "processing" after an hour has failed.
    const stuck = Date.now() - d.createdAt.getTime() > 3_600_000;
    if (st === "ready" || st === "error" || stuck) {
      const status = st === "ready" ? "ready" : "error";
      await db.strategistDoc.update({ where: { id: d.id }, data: { status, data: null } });
      d.status = status;
    }
  }
  return docs;
}

/** Removes a document everywhere it's kept. */
export async function removeDoc(d: { id: string; tavusId: string | null }) {
  if (d.tavusId) await deleteDocument(d.tavusId);
  await db.strategistDoc.delete({ where: { id: d.id } });
}

/** Deletes every document for a person (optionally in one organization) or a whole organization, at Tavus too. */
export async function removeDocsOf(where: { userId?: string; orgId?: string }) {
  if (!where.userId && !where.orgId) return 0;
  const docs = await db.strategistDoc.findMany({ where, select: { id: true, tavusId: true } });
  for (const d of docs) if (d.tavusId) await deleteDocument(d.tavusId);
  await db.strategistDoc.deleteMany({ where: { id: { in: docs.map((d) => d.id) } } });
  return docs.length;
}

/** Daily: settle documents still being read and erase any file held here, even if its owner never came back. */
export async function sweepDocs() {
  const held = await db.strategistDoc.findMany({ where: { OR: [{ status: "processing" }, { data: { not: null } }] }, select: { id: true, status: true, tavusId: true, createdAt: true } });
  let erased = 0;
  for (const d of held) {
    const st = d.tavusId && d.status === "processing" ? await documentStatus(d.tavusId) : d.status;
    const old = Date.now() - d.createdAt.getTime() > 3_600_000;
    if (st === "ready" || st === "error" || old) {
      await db.strategistDoc.update({ where: { id: d.id }, data: { status: st === "ready" ? "ready" : "error", data: null } });
      erased++;
    }
  }
  return erased;
}
