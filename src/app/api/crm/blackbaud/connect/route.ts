// Starts the Raiser's Edge NXT connection: owners and admins approve it with their Blackbaud login.
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getApiSession, newToken } from "@/lib/auth";
import { canManageTeam } from "@/lib/permissions";
import { authorizeUrl, crmConfigured, STATE_COOKIE } from "@/lib/crmsync";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const s = await getApiSession();
  if (!s || !canManageTeam(s.role) || !s.org.features.includes("PIPELINE")) return new Response("Not allowed", { status: 403 });
  if (!crmConfigured()) return NextResponse.redirect(new URL("/pipeline/import?crm=off#live", req.url));
  const state = newToken();
  // The state ties Blackbaud's answer to this person and account, and expires in 10 minutes.
  (await cookies()).set(STATE_COOKIE, `${state}.${s.org.id}.${s.user.id}`, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 600 });
  return NextResponse.redirect(authorizeUrl(state));
}
