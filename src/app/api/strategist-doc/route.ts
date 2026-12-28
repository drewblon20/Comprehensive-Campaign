import { NextResponse } from "next/server";
import { getApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { createDocument, videoEnabled } from "@/lib/tavus";
import { DOC_MAX_COUNT, DOC_MAX_MB, docUrl, extOf, removeDoc } from "@/lib/strategist-docs";

// A document the strategist will read: the person's own file. It's held here only until the video
// service has read it (a few minutes), then erased; the service keeps the readable copy until they delete it.
export async function POST(request: Request) {
  const s = await getApiSession();
  if (!s || !s.org.features.includes("SIMULATOR") || !s.org.features.includes("SIMULATOR_VIDEO") || !videoEnabled()) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const form = await request.formData().catch(() => null);
  const f = form?.get("file");
  if (!(f instanceof File)) return NextResponse.json({ error: "Choose a file." }, { status: 400 });
  const name = f.name.slice(0, 140);
  if (!extOf(name)) return NextResponse.json({ error: "Use a PDF, Word, PowerPoint, Excel, CSV, text or image file." }, { status: 400 });
  if (!f.size || f.size > DOC_MAX_MB * 1024 * 1024) return NextResponse.json({ error: `Files can be up to ${DOC_MAX_MB} MB. Save a smaller PDF (File, Export or Reduce file size) and try again.` }, { status: 400 });
  if ((await db.strategistDoc.count({ where: { userId: s.user.id, orgId: s.org.id } })) >= DOC_MAX_COUNT) return NextResponse.json({ error: `You can keep ${DOC_MAX_COUNT} documents. Delete one you no longer need first.` }, { status: 400 });
  const d = await db.strategistDoc.create({ data: { userId: s.user.id, orgId: s.org.id, name, size: f.size, data: Buffer.from(await f.arrayBuffer()) } });
  const base = process.env.APP_URL ?? new URL(request.url).origin;
  const tavusId = await createDocument(name, docUrl(base, d.id), `org-${s.org.id}`);
  if (!tavusId) { await removeDoc(d); return NextResponse.json({ error: "The strategist couldn't take this file. Try a PDF." }, { status: 502 }); }
  await db.strategistDoc.update({ where: { id: d.id }, data: { tavusId, status: "processing" } });
  await audit(s, "strategist.document.add", d.id);
  return NextResponse.json({ ok: true });
}
