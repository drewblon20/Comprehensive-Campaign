import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canEditCampaignData } from "@/lib/permissions";
import { GiftForm } from "../GiftForm";

export const metadata = { title: "Record a gift" };

export default async function NewGift() {
  const s = await requireFeature("GIFTS", canEditCampaignData);
  const priorities = await db.priority.findMany({ where: { campaign: { orgId: s.org.id } }, orderBy: { sort: "asc" } });
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh"><h1>Record a gift</h1></div>
        <div className="panel"><GiftForm priorities={priorities} /></div>
      </div>
    </main>
  );
}
