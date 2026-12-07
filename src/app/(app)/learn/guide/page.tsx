import { requireSession } from "@/lib/auth";
import { GuidePlayer } from "@/components/GuidePlayer";
import { GUIDE_CHAPTERS, GUIDE_TOTAL } from "@/lib/guide";

export const metadata = { title: "Platform guide" };

export default async function LearnGuide() {
  await requireSession();
  return (
    <main className="band">
      <div className="wrap">
        <h1>Platform guide</h1>
        <p className="muted" style={{ maxWidth: "70ch" }}>A complete walkthrough{GUIDE_TOTAL ? ` (${Math.round(GUIDE_TOTAL / 60)} minutes)` : ""}: every area of The Comprehensive Campaign, when to use it, and how to get the most from it for your role. Jump to a chapter or follow the path for your role.</p>
        <GuidePlayer chapters={GUIDE_CHAPTERS} total={GUIDE_TOTAL} />
      </div>
    </main>
  );
}
