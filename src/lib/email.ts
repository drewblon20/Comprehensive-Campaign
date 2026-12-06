import "server-only";

/**
 * Transactional email through Resend's HTTP API. Turned on by RESEND_API_KEY
 * and EMAIL_FROM (for example "The Comprehensive Campaign <hello@yourdomain.org>",
 * on a domain verified in Resend). Without them, callers fall back: invites
 * show a link to copy, and password resets go through a CC admin.
 */
export const emailEnabled = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** A simple branded email: a heading, paragraphs, one button. */
export function layout(o: { heading: string; paragraphs: string[]; button?: { label: string; url: string }; footer?: string }) {
  const text = [o.heading, "", ...o.paragraphs, ...(o.button ? ["", `${o.button.label}: ${o.button.url}`] : []), "", o.footer ?? "The Comprehensive Campaign"].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#eef1f6;font-family:Inter,Helvetica,Arial,sans-serif;color:#18223a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:10px;overflow:hidden">
<tr><td style="background:#0f1d38;padding:18px 28px;color:#fff;font-weight:800;letter-spacing:.02em">THE COMPREHENSIVE <span style="color:#e3a92b">CAMPAIGN</span></td></tr>
<tr><td style="padding:28px">
<h1 style="font-size:22px;margin:0 0 14px;color:#0f1d38">${esc(o.heading)}</h1>
${o.paragraphs.map((p) => `<p style="font-size:15px;line-height:1.55;margin:0 0 12px">${esc(p)}</p>`).join("")}
${o.button ? `<p style="margin:22px 0 6px"><a href="${esc(o.button.url)}" style="background:#0f1d38;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:600;display:inline-block">${esc(o.button.label)}</a></p>` : ""}
</td></tr>
<tr><td style="padding:16px 28px;background:#f6f8fb;font-size:12px;color:#5a6780">${esc(o.footer ?? "The Comprehensive Campaign")}</td></tr>
</table></td></tr></table></body></html>`;
  return { html, text };
}

/** Sends one email. Returns true when accepted by the provider. Never throws. */
export async function sendEmail(to: string, subject: string, body: { html: string; text: string }): Promise<boolean> {
  if (!emailEnabled()) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, html: body.html, text: body.text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("Email failed", res.status, await res.text().catch(() => ""));
    return res.ok;
  } catch (e) {
    console.error("Email failed", e);
    return false;
  }
}

export const appUrl = () => process.env.APP_URL ?? "https://comprehensive-campaign.vercel.app";
