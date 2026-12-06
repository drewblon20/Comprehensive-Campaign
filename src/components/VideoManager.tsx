"use client";

import { useActionState, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import type { FormState } from "@/app/actions";

type Props = {
  scope: "platform" | "org";
  categories: string[];
  action: (state: FormState, fd: FormData) => Promise<FormState>;
};

/** Add a training video by link (YouTube, Vimeo, Loom) or by uploading a file. */
export function VideoManager({ scope, categories, action }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [mode, setMode] = useState<"link" | "file">("link");
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const urlRef = useRef<HTMLInputElement>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setErr("");
    setPct(0);
    try {
      const safe = f.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").slice(-60);
      const res = await upload(`videos/${safe}`, f, { access: "public", handleUploadUrl: "/api/upload-video", clientPayload: scope, contentType: f.type, multipart: f.size > 20 * 1024 * 1024, onUploadProgress: (p) => setPct(Math.round(p.percentage)) });
      if (urlRef.current) urlRef.current.value = res.url;
      setPct(100);
    } catch (e) {
      setPct(null);
      setErr(e instanceof Error ? e.message : "The upload didn't work. Try again or use a link.");
    }
  };

  return (
    <form action={formAction} className="form">
      <input type="hidden" name="scope" value={scope} />
      <label className="field wide" htmlFor="v_title"><span>Title</span><input id="v_title" name="title" required /></label>
      <fieldset className="field wide seg">
        <legend>The video</legend>
        <label><input type="radio" name="mode" checked={mode === "link"} onChange={() => setMode("link")} /> Paste a link</label>
        <label><input type="radio" name="mode" checked={mode === "file"} onChange={() => setMode("file")} /> Upload a file</label>
      </fieldset>
      <label className="field wide" htmlFor="v_url" hidden={mode !== "link"}>
        <span>YouTube, Vimeo or Loom link</span>
        <input id="v_url" name="url" ref={urlRef} placeholder="https://" />
      </label>
      {mode === "file" && (
        <label className="field wide" htmlFor="v_file">
          <span>Video file (MP4, WebM or MOV, up to 2 GB)</span>
          <input id="v_file" type="file" accept="video/mp4,video/webm,video/quicktime,video/x-m4v" onChange={(e) => onFile(e.target.files?.[0])} />
          {pct !== null && <span className="small muted" role="status">{pct < 100 ? `Uploading… ${pct}%` : "Uploaded. Add the details and save."}</span>}
          {err && <span className="small late" role="alert">{err}</span>}
        </label>
      )}
      <label className="field" htmlFor="v_cat"><span>Category</span><select id="v_cat" name="category" defaultValue={categories[0]}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label className="field" htmlFor="v_min"><span>Length in minutes</span><input id="v_min" name="minutes" type="number" min={0} max={600} /></label>
      <label className="field wide" htmlFor="v_pres"><span>Presenter (optional)</span><input id="v_pres" name="presenter" /></label>
      <label className="field wide" htmlFor="v_desc"><span>What viewers will learn</span><textarea id="v_desc" name="description" rows={3} /></label>
      {state?.error && <p className="msg err" role="alert">{state.error}</p>}
      {state?.ok && <p className="msg ok" role="status">{state.ok}</p>}
      <div><button type="submit" className="btn" disabled={pending || (mode === "file" && pct !== null && pct < 100)}>{pending ? "Saving…" : "Add video"}</button></div>
    </form>
  );
}
