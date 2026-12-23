import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { getApiSession } from "@/lib/auth";
import { canEditCampaignData } from "@/lib/permissions";
import { db } from "@/lib/db";

// Issues short-lived upload permission for podcast audio. The browser then
// sends the file straight to storage, so large recordings never pass through
// this server.
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (_pathname, clientPayload) => {
        const s = await getApiSession();
        if (!s || !canEditCampaignData(s.role) || !s.org.features.includes("PODCAST")) throw new Error("Not allowed");
        const ep = await db.episode.findFirst({ where: { id: String(clientPayload ?? ""), orgId: s.org.id } });
        if (!ep) throw new Error("Episode not found");
        return {
          allowedContentTypes: ["audio/webm", "audio/ogg", "audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/wav", "audio/x-wav"],
          maximumSizeInBytes: 500 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {
        // The browser attaches the file to the episode after upload (attachAudio).
      },
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Upload failed" }, { status: 400 });
  }
}
