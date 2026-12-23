// Password rules for new passwords: at least 12 characters, not a common or guessable
// password, and not one already exposed in a known data breach.
import { createHash } from "node:crypto";

export const MIN_PASSWORD = 12;

const COMMON = new Set(
  `password passw0rd letmein welcome iloveyou admin administrator qwerty qwertyuiop asdfgh asdfghjkl zxcvbnm
  abc123 abcdef abcdefg monkey dragon master sunshine princess football baseball basketball soccer hockey
  superman batman trustno1 shadow michael jennifer jordan hunter ranger freedom whatever starwars pokemon
  changeme secret default login guest test testing summer winter spring autumn fall
  campaign comprehensive fundraising fundraiser donor donors giving advancement development philanthropy
  university college school alumni foundation nonprofit charity redraider redraiders guntsup wreckem
  texastech raider raiders`.split(/\s+/).filter(Boolean),
);

/** Lowercase, with leading/trailing digits and symbols and common swaps removed: "P@ssword2024!" → "password". */
function core(pw: string): string {
  return pw
    .toLowerCase()
    .replace(/^[^a-z@$]+|[^a-z]+$/g, "")
    .replace(/[@4]/g, "a").replace(/3/g, "e").replace(/[1!|]/g, "i").replace(/0/g, "o").replace(/[$5]/g, "s").replace(/7/g, "t")
    .replace(/[^a-z]/g, "");
}

/** Problems that don't need the network. Returns a message, or null when the password is fine. */
export function passwordProblem(pw: string, who: { email?: string; name?: string } = {}): string | null {
  if (pw.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters. A short phrase of three or four words works well.`;
  if (pw.length > 200) return "Use 200 characters or fewer.";
  if (/^(.)\1+$/.test(pw) || new Set(pw).size < 4) return "That password repeats too few characters. Try a short phrase instead.";
  const c = core(pw);
  if (COMMON.has(c) || [...COMMON].some((w) => w.length >= 6 && c === w + w)) return "That password is too common. Try a short phrase of three or four words.";
  if (/^(0123456789|1234567890|abcdefghijkl|qwertyuiop)/i.test(pw)) return "That password is too easy to guess. Try a short phrase instead.";
  const local = (who.email ?? "").split("@")[0]?.toLowerCase().replace(/[^a-z]/g, "") ?? "";
  if (local.length >= 4 && c.includes(local)) return "Don't use your email address in your password.";
  const names = (who.name ?? "").toLowerCase().split(/\s+/).filter((n) => n.length >= 4);
  if (names.some((n) => c === n.replace(/[^a-z]/g, ""))) return "Don't use your name as your password.";
  return null;
}

/**
 * Checks Have I Been Pwned's list of breached passwords. Only the first 5 characters of the
 * password's SHA-1 hash leave the server (k-anonymity), never the password. Fails open after 2.5s.
 */
export async function breached(pw: string): Promise<boolean> {
  const h = createHash("sha1").update(pw).digest("hex").toUpperCase();
  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`, { headers: { "Add-Padding": "true" }, signal: AbortSignal.timeout(2500) });
    if (!res.ok) return false;
    const rest = h.slice(5);
    return (await res.text()).split("\n").some((line) => { const [suf, n] = line.trim().split(":"); return suf === rest && Number(n) > 0; });
  } catch {
    return false;
  }
}

/** Everything: the local rules, then the breach check. */
export async function checkNewPassword(pw: string, who: { email?: string; name?: string } = {}): Promise<string | null> {
  const p = passwordProblem(pw, who);
  if (p) return p;
  if (await breached(pw)) return "That password has appeared in a known data breach, so attackers try it. Choose a different one.";
  return null;
}
