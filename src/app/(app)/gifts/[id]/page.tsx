import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canEditCampaignData } from "@/lib/permissions";
import { deleteGift } from "../../../actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { GiftForm } from "../GiftForm";

export const metadata = { title: "Edit gift" };

export default async function EditGift({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireFeature("GIFTS", canEditCampaignData);
  const g = await db.gift.findFirst({ where: { id, campaign: { orgId: s.org.id } } });
  if (!g) notFound();
  const priorities = await db.priority.findMany({ where: { campaignId: g.campaignId }, orderBy: { sort: "asc" } });
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh">
          <h1>{g.donorName}</h1>
          <form action={deleteGift}>
            <input type="hidden" name="id" value={g.id} />
            <ConfirmButton label="Delete gift" confirmLabel="Click again to delete" />
          </form>
        </div>
        <div className="panel"><GiftForm gift={{ ...g, amount: Number(g.amount) }} priorities={priorities} /></div>
      </div>
    </main>
  );
}
