// RFC 9116 security contact file, so researchers know how to report a vulnerability.
export const dynamic = "force-static";

export function GET() {
  const base = (process.env.APP_URL ?? "https://comprehensivecampaign.com").replace(/\/$/, "");
  const expires = new Date(Date.now() + 300 * 86_400_000).toISOString();
  const body = [
    "Contact: mailto:security@comprehensivecampaign.com",
    `Policy: ${base}/security`,
    `Expires: ${expires}`,
    "Preferred-Languages: en",
    `Canonical: ${base}/.well-known/security.txt`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
