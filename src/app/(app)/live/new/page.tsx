import { requireSuperAdmin } from "@/lib/auth";
import { EventForm } from "../EventForm";

export const metadata = { title: "Schedule an event" };

export default async function NewEvent() {
  await requireSuperAdmin();
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh"><h1>Schedule an event</h1></div>
        <div className="panel"><EventForm platform /></div>
      </div>
    </main>
  );
}
