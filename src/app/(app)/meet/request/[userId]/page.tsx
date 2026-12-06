import Link from "next/link";
import { firstName } from "@/lib/format";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { tierName } from "@/lib/hierarchy";
import { requestMeeting } from "../../../../meet-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";

export const metadata = { title: "Request a conversation" };

export default async function RequestMeeting({ params }: { params: Promise<{ userId: string }> }) {
  const s = await requireFeature("LIVE");
  const { userId } = await params;
  const host = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, openToTalk: true, talkTopics: true, talkMinTier: true, talkMaxTier: true, memberships: { take: 1, select: { title: true, tier: true, org: { select: { name: true } } } } },
  });
  if (!host || !host.openToTalk || host.id === s.user.id) notFound();
  const m = host.memberships[0];
  const mine = (await db.membership.findUnique({ where: { userId_orgId: { userId: s.user.id, orgId: s.org.id } }, select: { tier: true } }))?.tier ?? null;
  if (mine !== null && (mine < host.talkMinTier || mine > host.talkMaxTier)) notFound();
  return (
    <main className="band">
      <div className="wrap narrow">
        <p className="small crumbs"><Link href="/meet">Conversations</Link> /</p>
        <div className="vh">
          <div>
            <h1>Request a conversation with {host.name}</h1>
            <p className="muted">{m?.title}{m ? ` · ${m.org.name} · ${tierName(m.tier)}` : ""}</p>
            {host.talkTopics && <p className="small" style={{ marginTop: 6 }}>Happy to talk about: {host.talkTopics}</p>}
          </div>
        </div>
        <div className="panel">
          <ActionForm action={requestMeeting} submitLabel="Send request" footer={<Link href="/meet">Cancel</Link>}>
            <input type="hidden" name="hostId" value={host.id} />
            <Field name="topic" label="What would you like to talk about?" wide required hint="For example: How you structured your first planned giving program" />
            <Field name="message" label="A little context" type="textarea" wide hint="Who you are, where you are in your work, and what would help most." />
            <Field name="proposed" label="Days and times that work for you" wide required hint="For example: Tue or Thu afternoons, Eastern time, the next two weeks" />
            <Field name="minutes" label="Length" type="select" defaultValue="30" options={[["15", "15 minutes"], ["30", "30 minutes"], ["45", "45 minutes"], ["60", "1 hour"]]} />
            <label className="check wide">
              <input type="checkbox" name="openToAll" />
              <span><b>Open it to everyone.</b> Others on The Comprehensive Campaign can join to listen and learn. {firstName(host.name)} sees this before accepting.</span>
            </label>
          </ActionForm>
        </div>
      </div>
    </main>
  );
}
