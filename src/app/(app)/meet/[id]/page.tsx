import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { cancelMeeting, respondMeeting } from "../../../meet-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { DateTimeField, LocalTime } from "@/components/LocalTime";
import { ConfirmButton } from "@/components/ConfirmButton";

export const metadata = { title: "Conversation" };

const STATUS = { PENDING: "Waiting for an answer", ACCEPTED: "Scheduled", DECLINED: "Declined", CANCELED: "Canceled" } as const;

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireFeature("LIVE");
  const { id } = await params;
  const person = { select: { id: true, name: true, credentials: true, memberships: { take: 1, select: { title: true, org: { select: { name: true } } } } } } as const;
  const m = await db.meeting.findUnique({ where: { id }, include: { host: person, requester: person } });
  if (!m) notFound();
  const isHost = m.hostId === s.user.id;
  const isRequester = m.requesterId === s.user.id;
  const guest = !isHost && !isRequester;
  if (guest && !(m.openToAll && m.status === "ACCEPTED")) notFound();
  const who = (p: typeof m.host) => `${p.name}${p.credentials ? `, ${p.credentials}` : ""}${p.memberships[0] ? ` · ${p.memberships[0].title}, ${p.memberships[0].org.name}` : ""}`;
  return (
    <main className="band">
      <div className="wrap narrow">
        <p className="small crumbs"><Link href="/meet">Conversations</Link> /</p>
        <div className="vh">
          <div>
            <div className="cardtop" style={{ marginBottom: 8 }}>
              <span className={"tag" + (m.status === "ACCEPTED" ? " hot" : "")}>{STATUS[m.status]}</span>
              {m.openToAll && <span className="tag">Open to everyone</span>}
            </div>
            <h1>{m.topic}</h1>
            <p className="muted">{m.scheduledAt ? <><LocalTime iso={m.scheduledAt.toISOString()} /> · </> : null}{m.minutes} minutes on video</p>
          </div>
        </div>
        <div className="panel" style={{ marginBottom: 20 }}>
          <dl className="dl">
            <div><dt>Sharing their expertise</dt><dd>{who(m.host)}</dd></div>
            <div><dt>Asked by</dt><dd>{who(m.requester)}</dd></div>
            {!guest && m.proposed && <div><dt>Proposed times</dt><dd>{m.proposed}</dd></div>}
          </dl>
          {m.message && <div className="prose" style={{ marginTop: 12 }}>{m.message.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}</div>}
          {m.reply && <p className="small" style={{ marginTop: 12 }}><b>{m.host.name.split(" ")[0]} replied:</b> {m.reply}</p>}
        </div>

        {m.status === "ACCEPTED" && m.roomUrl && (
          <div className="panel videobox" style={{ marginBottom: 20 }}>
            <h2 className="sech">Video room</h2>
            <p className="muted small">The room opens in a new tab in any browser; no download needed. {isHost ? "As the host, sign in when Jitsi asks so the room can start." : "Join a minute or two early."}</p>
            <a className="btn" href={m.roomUrl} target="_blank" rel="noopener noreferrer">Join the video conversation</a>
            <p className="small muted" style={{ marginTop: 8 }}>{m.roomUrl}</p>
          </div>
        )}

        {isHost && m.status === "PENDING" && (
          <div className="panel" style={{ marginBottom: 20 }}>
            <h2 className="sech">Answer this request</h2>
            {m.openToAll && <p className="small" style={{ marginBottom: 10 }}>They asked to make this open to everyone, so others may join to listen.</p>}
            <ActionForm action={respondMeeting} submitLabel="Accept and schedule">
              <input type="hidden" name="id" value={m.id} />
              <input type="hidden" name="decision" value="accept" />
              <DateTimeField name="scheduledAt" label="When" />
              <Field name="reply" label="Note (optional)" type="textarea" wide />
            </ActionForm>
            <ActionForm action={respondMeeting} submitLabel="Decline" className="form one" >
              <input type="hidden" name="id" value={m.id} />
              <input type="hidden" name="decision" value="decline" />
              <label className="field wide" htmlFor="f_declinenote"><span>Note for declining (optional)</span><input id="f_declinenote" name="reply" /></label>
            </ActionForm>
          </div>
        )}

        {!guest && (m.status === "PENDING" || m.status === "ACCEPTED") && (
          <form action={cancelMeeting}>
            <input type="hidden" name="id" value={m.id} />
            <ConfirmButton label={isHost && m.status === "PENDING" ? "Withdraw" : "Cancel this conversation"} confirmLabel="Click again to cancel" />
          </form>
        )}
      </div>
    </main>
  );
}
