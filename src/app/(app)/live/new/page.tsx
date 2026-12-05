import { requireSession } from "@/lib/auth";
import { canEditCampaignData } from "@/lib/permissions";
import { EventForm } from "../EventForm";

export const metadata = { title: "Schedule an event" };

export default async function NewEvent() {
  await requireSession(canEditCampaignData);
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh"><h1>Schedule an event</h1></div>
        <div className="panel"><EventForm /></div>
      </div>
    </main>
  );
}
