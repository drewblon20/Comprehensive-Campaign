import { requireFeature } from "@/lib/auth";
import { canEditCampaignData } from "@/lib/permissions";
import { EventForm } from "../EventForm";

export const metadata = { title: "Schedule an event" };

export default async function NewEvent() {
  const s = await requireFeature("LIVE", canEditCampaignData);
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh"><h1>Schedule an event</h1></div>
        <div className="panel"><EventForm platform={s.org.isPlatform} /></div>
      </div>
    </main>
  );
}
