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
    <AuthShell title="Welcome" intro="One step before you start: open and read the policies below, then tick the box to agree. You only do this once.">
      <ActionForm action={agreeToPolicies} submitLabel="I agree, continue" className="form one agree">
        <input type="hidden" name="next" value={next} />
        <ul className="agreelist">
          {[...user, ...org].map((p) => (
            <li key={p.doc}><Link href={p.href} target="_blank" rel="noopener">{p.title} ↗</Link><span className="small muted">{p.gist}</span></li>
          ))}
        </ul>
        <label className="agreeitem">
          <input type="checkbox" name="agree_all" required />
          <span><b>I have read and agree to {list(user.map((p) => p.title))}{org.length > 0 && <>, and I am authorized to accept the {list(org.map((p) => p.title))} on behalf of {s.org.name}</>}.</b></span>
        </label>
        <p className="small muted">Version {POLICY_VERSION}. Questions first? <Link href="/#pilot">Contact us</Link>, or <Link href="/login">log out</Link> and come back later.</p>
      </ActionForm>
    </AuthShell>
  );
}

/** "A, B and C" */
function list(items: string[]) {
  const all = items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
  return `the ${all}`;
}
