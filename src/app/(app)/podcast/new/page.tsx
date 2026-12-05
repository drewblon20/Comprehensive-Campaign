import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canEditCampaignData } from "@/lib/permissions";
import { EpisodeForm } from "../EpisodeForm";

export const metadata = { title: "New episode" };

export default async function NewEpisode() {
  const s = await requireFeature("PODCAST", canEditCampaignData);
  const [priorities, last] = await Promise.all([
    db.priority.findMany({ where: { campaign: { orgId: s.org.id } }, orderBy: { sort: "asc" } }),
    db.episode.findFirst({ where: { orgId: s.org.id }, orderBy: { number: "desc" } }),
  ]);
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh"><div><h1>New episode</h1><p className="muted">Create the episode first. You can record it on the next screen.</p></div></div>
        <div className="panel"><EpisodeForm next={(last?.number ?? 0) + 1} priorities={priorities} /></div>
      </div>
    </main>
  );
}
