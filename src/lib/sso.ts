// University sign-in through WorkOS (SAML or OIDC with the university's own login).
// Off until WORKOS_API_KEY and WORKOS_CLIENT_ID are set; then on per account with the SSO feature
// and the account's WorkOS organization id (set by CC on the admin page).
// Only people already on the account, or with an open invite, can sign in this way.

const API = "https://api.workos.com";

export const ssoEnabled = () => Boolean(process.env.WORKOS_API_KEY && process.env.WORKOS_CLIENT_ID);

const base = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const SSO_CALLBACK = "/api/sso/callback";

/** Where to send the person to sign in with their university. */
export function authorizeUrl(workosOrg: string, state: string): string {
  const q = new URLSearchParams({ client_id: process.env.WORKOS_CLIENT_ID ?? "", organization: workosOrg, redirect_uri: base() + SSO_CALLBACK, response_type: "code", state });
  return `${API}/sso/authorize?${q}`;
}

export type SsoProfile = { email: string; firstName: string; lastName: string; organizationId: string };

/** Swaps the one-time code from the callback for the signed-in person's profile. */
export async function profileFor(code: string): Promise<SsoProfile | null> {
  const r = await fetch(`${API}/sso/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.WORKOS_CLIENT_ID ?? "", client_secret: process.env.WORKOS_API_KEY ?? "", grant_type: "authorization_code", code }),
  }).catch(() => null);
  if (!r?.ok) return null;
  const j = (await r.json().catch(() => null)) as { profile?: { email?: string; first_name?: string; last_name?: string; organization_id?: string } } | null;
  const p = j?.profile;
  if (!p?.email || !p.organization_id) return null;
  return { email: p.email.trim().toLowerCase(), firstName: p.first_name ?? "", lastName: p.last_name ?? "", organizationId: p.organization_id };
}

/** The account a work email belongs to, by its domain, among accounts with university sign-in on. */
export function domainOf(email: string): string {
  return email.trim().toLowerCase().split("@")[1] ?? "";
}
export function domainMatches(list: string, domain: string): boolean {
  return Boolean(domain) && list.split(",").map((d) => d.trim().toLowerCase().replace(/^@/, "")).filter(Boolean).includes(domain);
}
export const SSO_STATE = "cc_sso_state";
