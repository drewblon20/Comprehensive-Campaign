import { NextResponse } from "next/server";
import { getApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/email";
import { allowBrowserUploads, presignPut, publicSize, r2Enabled, r2Key, r2PublicBase, r2PublicUrl } from "@/lib/r2";

// CC admins only: signed upload addresses for CC Academy videos on R2, attaching a stored file to an
// academy video (after checking its size), and allowing browser uploads from the platform's address.
export async function POST(request: Request) {
  const s = await getApiSession();
  if (!s?.user.superAdmin) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const b = (await request.json().catch(() => ({}))) as { action?: string; name?: string; no?: number; url?: string; size?: number };

  // Attaching needs only the public address; signing uploads and browser access need the full R2 settings.
  if (b.action !== "attach" && b.action !== "cover" && !r2Enabled()) return NextResponse.json({ error: "Video storage isn't set up yet." }, { status: 400 });
  if (b.action === "sign") {
    const key = r2Key("academy", String(b.name ?? "video.mp4"));
    return NextResponse.json({ uploadUrl: await presignPut(key), url: r2PublicUrl(key) });
  }
  if (b.action === "attach") {
    const no = Number(b.no), url = String(b.url ?? "");
    if (!r2PublicBase().startsWith("https://")) return NextResponse.json({ error: "Video storage isn't set up yet." }, { status: 400 });
    if (!Number.isInteger(no) || no < 1 || !url.startsWith(r2PublicBase() + "/")) return NextResponse.json({ error: "Bad request" }, { status: 400 });
    const got = await publicSize(url);
    if (got === null || (b.size && got !== Number(b.size))) return NextResponse.json({ error: `Stored file isn't complete (${got ?? "unreadable"} of ${b.size ?? "?"} bytes).` }, { status: 409 });
    const r = await db.videoTraining.updateMany({ where: { academyNo: no, org: { isPlatform: true } }, data: { url, published: true } });
    return NextResponse.json({ ok: r.count > 0, bytes: got });
  }
  if (b.action === "cover") {
    const no = Number(b.no), url = String(b.url ?? "");
    if (!r2PublicBase().startsWith("https://") || !Number.isInteger(no) || no < 1 || !url.startsWith(r2PublicBase() + "/covers/")) return NextResponse.json({ error: "Bad request" }, { status: 400 });
    if (!(await publicSize(url))) return NextResponse.json({ error: "Cover isn't readable yet." }, { status: 409 });
    const r = await db.videoTraining.updateMany({ where: { academyNo: no, org: { isPlatform: true } }, data: { cover: url } });
    return NextResponse.json({ ok: r.count > 0 });
  }
  if (b.action === "cors") {
    return NextResponse.json({ ok: await allowBrowserUploads([appUrl().replace(/\/$/, ""), "http://localhost:3000"]) });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
