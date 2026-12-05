import Link from "next/link";
import type { EventFormat } from "@prisma/client";
import { durationText, FORMAT_LABEL, INTERACTIVE, presenterList } from "@/lib/events";
import { EVENT_STATUS_LABEL } from "@/lib/format";
import { LocalTime } from "@/components/LocalTime";

export type CardEvent = {
  id: string; title: string; description: string; startsAt: Date; status: string; format: EventFormat; audience: string; presenters: string;
  durationMinutes: number; registration: boolean; capacity: number | null; forLeadership: boolean; org: { name: string; isPlatform: boolean };
  _count: { registrations: number }; registered: boolean;
};

export function EventCard({ e }: { e: CardEvent }) {
  const people = presenterList(e.presenters);
  const full = e.capacity !== null && e._count.registrations >= e.capacity;
  return (
    <Link href={`/live/e/${e.id}`} className="card evcard">
      <div className="cardtop">
        {e.status === "LIVE" ? <span className="tag hot">Live now</span> : <span className="tag">{EVENT_STATUS_LABEL[e.status as keyof typeof EVENT_STATUS_LABEL]}</span>}
        <span className="tag dark">{FORMAT_LABEL[e.format]}</span>
        {INTERACTIVE.includes(e.format) && <span className="tag">Interactive</span>}
        {e.forLeadership && <span className="tag hot">Leadership</span>}
      </div>
      <h3>{e.title}</h3>
      <p className="small muted"><LocalTime iso={e.startsAt.toISOString()} /> · {durationText(e.durationMinutes)}</p>
      {e.audience && <p className="small"><b>For:</b> {e.audience}</p>}
      {people.length > 0 && <p className="small"><b>With:</b> {people.map((p) => p.name).join(", ")}</p>}
      <p className="small cardfoot">
        {e.registered ? <b className="okc">You&rsquo;re registered</b> : e.registration ? (full ? "Full" : "Register →") : "Open to all, no registration"}
        {e.registration && <span className="muted"> · {e._count.registrations}{e.capacity ? ` of ${e.capacity}` : ""} registered</span>}
      </p>
    </Link>
  );
}
