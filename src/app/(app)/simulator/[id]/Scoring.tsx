"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { finishVideoMeeting } from "@/app/sim-actions";

/** After a video meeting: waits for the call's transcript, then shows the debrief. */
export function Scoring({ id }: { id: string }) {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      const r = await finishVideoMeeting(id).catch(() => ({ done: false }));
      if (stop) return;
      if (r.done) router.replace(`/simulator/${id}`);
      else { setTries((n) => n + 1); setTimeout(tick, 4000); }
    };
    tick();
    return () => { stop = true; };
  }, [id, router]);
  return (
    <div className="panel scoring" role="status">
      <h2>Getting your debrief</h2>
      <p className="muted">The video call&apos;s transcript is on its way from the video service. This usually takes under a minute{tries > 8 ? "; almost there" : ""}.</p>
    </div>
  );
}
