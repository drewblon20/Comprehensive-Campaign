import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { pct } from "@/lib/campaign";
import { canEditCampaignData } from "@/lib/permissions";
import { embedUrl, safeHttps } from "@/lib/video";
import { deleteCourse, deleteLesson, saveCourse, saveLesson, toggleLesson } from "../../../content-actions";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Field } from "@/components/Field";

export const metadata = { title: "Course" };

export default async function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireFeature("TRAINING");
  const staff = canEditCampaignData(s.role);
  const c = await db.course.findFirst({
    where: { id, orgId: s.org.id, sort: { lt: 1000 } },
    include: { lessons: { orderBy: { sort: "asc" }, include: { completions: { where: { userId: s.user.id } } } } },
  });
  if (!c) notFound();
  const done = c.lessons.filter((l) => l.completions.length).length;
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>{c.title}</h1>
            {c.description && <p className="muted">{c.description}</p>}
          </div>
          <div className="row" style={{ minWidth: 220, margin: 0 }}>
            <span className="muted small">{done} of {c.lessons.length} done</span><b>{Math.round(pct(done, c.lessons.length))}%</b>
            <div className="bar"><span className="a" style={{ width: `${pct(done, c.lessons.length)}%` }} /></div>
          </div>
        </div>
        <div className="grid2">
          <ol className="lessons">
            {c.lessons.map((l, i) => {
              const src = embedUrl(l.videoUrl);
              const link = safeHttps(l.videoUrl);
              const isDone = l.completions.length > 0;
              return (
                <li key={l.id} className={"panel lesson" + (isDone ? " done" : "")}>
                  <div className="lessonhead">
                    <span className="lessonno">{i + 1}</span>
                    <h2>{l.title}</h2>
                    <form action={toggleLesson}>
                      <input type="hidden" name="lessonId" value={l.id} />
                      <button type="submit" className={"btn sm" + (isDone ? "" : " ghost")} aria-pressed={isDone}>{isDone ? "Done ✓" : "Mark done"}</button>
                    </form>
                  </div>
                  {src ? (
                    <div className="video"><iframe src={src} title={l.title} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" /></div>
                  ) : link ? (
                    <p><a href={link} target="_blank" rel="noopener noreferrer">Watch the video</a></p>
                  ) : null}
                  {l.body && <div className="prose">{l.body.split(/\n\s*\n/).map((p, k) => <p key={k}>{p}</p>)}</div>}
                  {l.takeaways.length > 0 && <div className="vscenario"><h4 className="teamh">Key takeaways</h4><ul className="brief">{l.takeaways.map((t) => <li key={t}>{t}</li>)}</ul></div>}
                  {staff && (
                    <details className="edit">
                      <summary>Edit lesson</summary>
                      <ActionForm action={saveLesson} submitLabel="Save lesson" className="form one">
                        <input type="hidden" name="courseId" value={c.id} />
                        <input type="hidden" name="id" value={l.id} />
                        <Field name="title" label="Title" defaultValue={l.title} required />
                        <Field name="videoUrl" label="Video link (optional)" defaultValue={l.videoUrl} />
                        <Field name="body" label="Lesson text" type="textarea" defaultValue={l.body} />
                      </ActionForm>
                      <form action={deleteLesson} style={{ marginTop: 10 }}><input type="hidden" name="id" value={l.id} /><ConfirmButton label="Delete lesson" confirmLabel="Click again to delete" /></form>
                    </details>
                  )}
                </li>
              );
            })}
            {!c.lessons.length && <li className="empty panel">No lessons yet.</li>}
          </ol>
          {staff && (
            <div className="side">
              <div className="panel">
                <h2 style={{ marginBottom: 12 }}>Add a lesson</h2>
                <ActionForm action={saveLesson} submitLabel="Add lesson" className="form one">
                  <input type="hidden" name="courseId" value={c.id} />
                  <Field name="title" label="Title" required />
                  <Field name="videoUrl" label="Video link (optional)" hint="YouTube or Vimeo plays on the page." />
                  <Field name="body" label="Lesson text" type="textarea" />
                </ActionForm>
              </div>
              <details className="panel edit">
                <summary>Course details</summary>
                <ActionForm action={saveCourse} submitLabel="Save course" className="form one">
                  <input type="hidden" name="id" value={c.id} />
                  <Field name="title" label="Course title" defaultValue={c.title} required />
                  <Field name="description" label="What it covers" type="textarea" defaultValue={c.description} />
                </ActionForm>
                <form action={deleteCourse} style={{ marginTop: 10 }}><input type="hidden" name="id" value={c.id} /><ConfirmButton label="Delete course" confirmLabel="Click again to delete" /></form>
              </details>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
