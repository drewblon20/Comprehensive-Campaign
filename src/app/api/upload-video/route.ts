import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { getApiSession } from "@/lib/auth";
import { canManageTeam } from "@/lib/permissions";

// Upload permission for training videos: CC admins (platform library) and
// organization owners and admins (their own team's videos). The browser sends
// the file straight to storage.
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (_pathname, clientPayload) => {
        const s = await getApiSession();
        const scope = String(clientPayload ?? "");
        const ok = s && (scope === "platform" ? s.user.superAdmin : canManageTeam(s.role));
        if (!ok) throw new Error("Not allowed");
        return {
          allowedContentTypes: ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"],
          maximumSizeInBytes: 2 * 1024 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Upload failed" }, { status: 400 });
  }
}
