import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { canEditCampaignData } from "@/lib/permissions";
import { ProspectForm } from "../ProspectForm";

export const metadata = { title: "Add prospect" };

export default async function NewProspect() {
  const s = await requireSession();
  const c = await db.campaign.findUniqueOrThrow({ where: { orgId: s.org.id }, include: { priorities: { orderBy: { sort: "asc" } } } });
  const members = await db.membership.findMany({ where: { orgId: s.org.id }, include: { user: true } });
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh"><h1>Add a prospect</h1></div>
        <div className="panel">
          <ProspectForm priorities={c.priorities} members={members.map((m) => ({ id: m.userId, name: m.user.name }))} staff={canEditCampaignData(s.role)} />
        </div>
      </div>
    </main>
  );
}
