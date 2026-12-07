import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { QuickEvaluator } from "@/components/QuickEvaluator";

export const metadata = { title: "Quick evaluation" };

export default async function QuickEvaluate() {
  await requireFeature("PIPELINE");
  return (
    <main className="band">
      <div className="wrap">
        <p className="small"><Link href="/evaluate">← Evaluate donors</Link></p>
        <h1>Quick evaluation</h1>
        <p className="muted" style={{ maxWidth: 720 }}>For someone who isn&rsquo;t in your list yet: a new referral, a board member&rsquo;s friend, a name from an event. Type what you know and see right away whether they look like a major gift, a planned gift, a future major donor or an annual donor, and what to do next.</p>
        <QuickEvaluator />
      </div>
    </main>
  );
}
