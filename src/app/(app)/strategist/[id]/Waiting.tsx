"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { finishStrategist } from "@/app/strategist-actions";

/** After the session: waits for the transcript, then shows the plan. */
export function Waiting({ id }: { id: string }) {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      const r = await finishStrategist(id).catch(() => ({ done: false }));
      if (stop) return;
      if (r.done) router.refresh();
      else { setTries((n) => n + 1); setTimeout(tick, 4000); }
    };
    tick();
    return () => { stop = true; };
  }, [id, router]);
  return (
    <div className="panel scoring" role="status">
      <h2>Writing up your plan</h2>
      <p className="muted">The session&apos;s transcript is on its way from the video service. This usually takes under a minute{tries > 8 ? "; almost there" : ""}.</p>
    </div>
  );
}
