// Back from Blackbaud: check the state, save the connection, and return to the import page.
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getApiSession } from "@/lib/auth";
import { canManageTeam } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { connect, crmConfigured, STATE_COOKIE } from "@/lib/crmsync";

export const dynamic = "force-dynamic";

const back = (req: NextRequest, result: string) => NextResponse.redirect(new URL(`/pipeline/import?crm=${result}#live`, req.url));

export async function GET(req: NextRequest) {
  const jar = await cookies();
  const saved = jar.get(STATE_COOKIE)?.value ?? "";
  jar.delete(STATE_COOKIE);
  const s = await getApiSession();
  if (!s || !canManageTeam(s.role) || !crmConfigured()) return back(req, "denied");
  const [state, orgId, userId] = saved.split(".");
  const q = req.nextUrl.searchParams;
  if (!state || q.get("state") !== state || orgId !== s.org.id || userId !== s.user.id) return back(req, "expired");
  if (q.get("error")) return back(req, q.get("error") === "access_denied" ? "declined" : "failed");
  const code = q.get("code");
  if (!code) return back(req, "failed");
  try {
    await connect(s.org.id, s.user.id, code);
  } catch {
    return back(req, "failed");
  }
  await audit(s, "crm.connect", "Raiser's Edge NXT");
  return back(req, "connected");
}
