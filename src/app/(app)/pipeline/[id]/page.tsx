import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { canEditCampaignData } from "@/lib/permissions";
import { deleteProspect } from "../../../actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ProspectForm } from "../ProspectForm";

export const metadata = { title: "Edit prospect" };

export default async function EditProspect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const staff = canEditCampaignData(s.role);
  const p = await db.prospect.findFirst({
    where: { id, campaign: { orgId: s.org.id }, ...(staff ? {} : { ownerId: s.user.id }) },
    include: { campaign: { include: { priorities: { orderBy: { sort: "asc" } } } } },
  });
  if (!p) notFound();
  const members = await db.membership.findMany({ where: { orgId: s.org.id }, include: { user: true } });
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh">
          <h1>{p.name}</h1>
          {staff && (
            <form action={deleteProspect}>
              <input type="hidden" name="id" value={p.id} />
              <ConfirmButton label="Delete prospect" confirmLabel="Click again to delete" />
            </form>
          )}
        </div>
        <div className="panel">
          <ProspectForm
            prospect={{ ...p, ask: Number(p.ask) }}
            priorities={p.campaign.priorities}
            members={members.map((m) => ({ id: m.userId, name: m.user.name }))}
            staff={staff}
          />
        </div>
      </div>
    </main>
  );
}
