import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canEditCampaignData } from "@/lib/permissions";
import { deleteEvent } from "../../../content-actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { EventForm } from "../EventForm";

export const metadata = { title: "Edit event" };

export default async function EditEvent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireFeature("LIVE", canEditCampaignData);
  const e = await db.liveEvent.findFirst({ where: { id, orgId: s.org.id } });
  if (!e) notFound();
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh">
          <h1>{e.title}</h1>
          <form action={deleteEvent}>
            <input type="hidden" name="id" value={e.id} />
            <ConfirmButton label="Delete event" confirmLabel="Click again to delete" />
          </form>
        </div>
        <div className="panel"><EventForm ev={{ ...e, goal: Number(e.goal), raised: Number(e.raised) }} platform={s.org.isPlatform} /></div>
      </div>
    </main>
  );
}
