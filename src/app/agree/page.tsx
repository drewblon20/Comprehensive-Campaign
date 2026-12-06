import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { missingPolicies, POLICY_VERSION, safeNext } from "@/lib/policies";
import { ActionForm } from "@/components/ActionForm";
import { AuthShell } from "../AuthShell";
import { agreeToPolicies } from "../agree-actions";

export const metadata = { title: "Agree to our terms and policies" };

export default async function Agree({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const s = await getSession();
  if (!s) redirect("/login");
  const { user, org } = await missingPolicies(s.user.id, s.org.id, s.role === "OWNER");
  const next = safeNext((await searchParams).next);
  if (!user.length && !org.length) redirect(next);
  return (
    <AuthShell title="Before you continue" intro="Please open and read each policy, then tick to agree. We keep a record of what you agreed to and when. You'll be asked again only if a policy changes.">
      <ActionForm action={agreeToPolicies} submitLabel="I agree, continue" className="form one agree">
        <input type="hidden" name="next" value={next} />
        {user.length > 0 && <h2 className="sech">For you</h2>}
        {user.map((p) => (
          <label key={p.doc} className="agreeitem">
            <input type="checkbox" name={`agree_${p.doc}`} />
            <span><b>I have read and agree to the <Link href={p.href} target="_blank" rel="noopener">{p.title} ↗</Link></b><span className="small muted">{p.gist}</span></span>
          </label>
        ))}
        {org.length > 0 && <h2 className="sech">For {s.org.name}</h2>}
        {org.map((p) => (
          <label key={p.doc} className="agreeitem">
            <input type="checkbox" name={`agree_${p.doc}`} />
            <span><b>I am authorized to accept, and accept on behalf of {s.org.name}, the <Link href={p.href} target="_blank" rel="noopener">{p.title} ↗</Link></b><span className="small muted">{p.gist}</span></span>
          </label>
        ))}
        <p className="small muted">Version {POLICY_VERSION}. Questions first? <Link href="/#pilot">Contact us</Link>, or <Link href="/login">log out</Link> and come back later.</p>
      </ActionForm>
    </AuthShell>
  );
}
