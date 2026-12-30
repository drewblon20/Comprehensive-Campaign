// Back from Salesforce: check the state, save the connection, and return to the import page.
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getApiSession } from "@/lib/auth";
import { canManageTeam } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { sfConfigured, sfConnect, SF_STATE_COOKIE } from "@/lib/sfsync";

export const dynamic = "force-dynamic";

const back = (req: NextRequest, result: string) => NextResponse.redirect(new URL(`/pipeline/import?crm=${result}#live`, req.url));

export async function GET(req: NextRequest) {
  const jar = await cookies();
  const saved = jar.get(SF_STATE_COOKIE)?.value ?? "";
  jar.delete(SF_STATE_COOKIE);
  const s = await getApiSession();
  if (!s || !canManageTeam(s.role) || !sfConfigured()) return back(req, "denied");
  const [state, orgId, userId, verifier, sandbox] = saved.split(".");
  const q = req.nextUrl.searchParams;
  if (!state || !verifier || q.get("state") !== state || orgId !== s.org.id || userId !== s.user.id) return back(req, "expired");
  if (q.get("error")) return back(req, q.get("error") === "access_denied" ? "declined" : "failed");
  const code = q.get("code");
  if (!code) return back(req, "failed");
  try {
    await sfConnect(s.org.id, s.user.id, code, verifier, sandbox === "1");
  } catch {
    return back(req, "failed");
  }
  await audit(s, "crm.connect", "Salesforce");
  return back(req, "connected");
}
