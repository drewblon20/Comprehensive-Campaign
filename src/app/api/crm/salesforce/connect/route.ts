// Starts the Salesforce connection: owners and admins approve it with their Salesforce login.
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getApiSession } from "@/lib/auth";
import { canManageTeam } from "@/lib/permissions";
import { sfAuthorize, sfConfigured, SF_STATE_COOKIE } from "@/lib/sfsync";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const s = await getApiSession();
  if (!s || !canManageTeam(s.role) || !s.org.features.includes("PIPELINE")) return new Response("Not allowed", { status: 403 });
  if (!sfConfigured()) return NextResponse.redirect(new URL("/pipeline/import?crm=off#live", req.url));
  const sandbox = req.nextUrl.searchParams.get("sandbox") === "1";
  const a = sfAuthorize(sandbox);
  // State, PKCE verifier and which login to use, tied to this person and account for 10 minutes.
  (await cookies()).set(SF_STATE_COOKIE, [a.state, s.org.id, s.user.id, a.verifier, sandbox ? "1" : "0"].join("."), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 600 });
  return NextResponse.redirect(a.url);
}
