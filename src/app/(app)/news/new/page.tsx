import { requireFeature } from "@/lib/auth";
import { canEditCampaignData } from "@/lib/permissions";
import { PostForm } from "../PostForm";

export const metadata = { title: "Write" };

export default async function NewPost({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  await requireFeature("NEWS", canEditCampaignData);
  const { kind } = await searchParams;
  return (
    <main className="band">
      <div className="wrap narrow">
        <div className="vh"><h1>Write something</h1></div>
        <div className="panel"><PostForm kind={kind} /></div>
      </div>
    </main>
  );
}
