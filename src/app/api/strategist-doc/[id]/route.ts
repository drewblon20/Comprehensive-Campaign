import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { DOC_MIME, docToken, extOf } from "@/lib/strategist-docs";

// Where the video service fetches a document to read it: needs the private token, and works only until it has been read.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = new URL(request.url).searchParams.get("t") ?? "";
  const a = Buffer.from(docToken(id)), b = Buffer.from(t);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return new Response("Not found", { status: 404 });
  const d = await db.strategistDoc.findUnique({ where: { id }, select: { name: true, data: true } });
  if (!d?.data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(d.data), {
    headers: { "Content-Type": DOC_MIME[extOf(d.name) ?? ".pdf"] ?? "application/octet-stream", "Content-Disposition": `inline; filename="${d.name.replace(/[^\w.\- ]/g, "_")}"`, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
