import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { getApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { DOC_MAX_COUNT, DOC_MAX_MB, DOC_MIME, docTypeOk } from "@/lib/strategist-docs";

// Upload permission for a document the strategist will read: the person's own file, sent straight
// from their browser to storage under an unguessable address, and deleted once it has been read.
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const s = await getApiSession();
        if (!s || !s.org.features.includes("SIMULATOR") || !s.org.features.includes("SIMULATOR_VIDEO")) throw new Error("Not allowed");
        if (!pathname.startsWith("strategist-docs/") || !docTypeOk(pathname)) throw new Error("Use a PDF, Word, PowerPoint, Excel, CSV, text or image file.");
        if ((await db.strategistDoc.count({ where: { userId: s.user.id, orgId: s.org.id } })) >= DOC_MAX_COUNT) throw new Error(`You can keep ${DOC_MAX_COUNT} documents. Delete one you no longer need first.`);
        return { allowedContentTypes: Object.values(DOC_MIME), maximumSizeInBytes: DOC_MAX_MB * 1024 * 1024, addRandomSuffix: true };
      },
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Upload failed" }, { status: 400 });
  }
}
