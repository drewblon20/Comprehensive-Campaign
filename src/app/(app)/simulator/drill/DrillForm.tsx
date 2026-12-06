"use client";

import { useActionState } from "react";
import { scoreDrill, type DrillResult } from "@/app/drill-actions";

export function DrillForm({ skill, donor, task }: { skill: string; donor: string; task: string }) {
  const [state, action, pending] = useActionState<DrillResult, FormData>(scoreDrill, undefined);
  const done = state && "score" in state;
  return (
    <form action={action} className="form one">
      <input type="hidden" name="skill" value={skill} />
      <div className="drillq"><span className="small muted">The donor says</span><p>“{donor}”</p></div>
      <label className="field wide" htmlFor="f_answer"><span>{task}</span><textarea id="f_answer" name="answer" rows={3} required /></label>
      <button className="btn" disabled={pending}>{pending ? "Scoring…" : done ? "Try again" : "Check my answer"}</button>
      {state && "error" in state && <p className="msg err" role="alert">{state.error}</p>}
      {done && (
        <div className="msg ok" role="status">
          <p><b>{state.score}/100.</b> {state.notes.join(" ")}</p>
          <p><b>A stronger line:</b> {state.better}</p>
        </div>
      )}
    </form>
  );
}
