import { requireSession } from "@/lib/auth";
import { ProgressView } from "./ProgressView";

export const metadata = { title: "My progress" };

// One page for every development officer: where they stand, what is assigned to them,
// which practice skill to work on next and what to do this week. Managers and leaders see
// the same view for each teammate on that person's profile.
export default async function MyProgress() {
  const s = await requireSession();
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>My progress</h1>
            <p className="muted">Where you stand, what's assigned to you and what to do next. Your practice conversations stay private: your manager sees scores and skill areas, never what you said.</p>
          </div>
        </div>
        <ProgressView s={s} userId={s.user.id} name={s.user.name} self />
      </div>
    </main>
  );
}
