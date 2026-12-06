"use client";

import { useState } from "react";
import type { Scenario } from "@/lib/guides";
import { recordScenario } from "@/app/scenario-actions";

/** One scenario: read the situation, pick an answer, see why. The first answer is saved. */
export function Practice({ s, id, label, done }: { s: Scenario; id: string; label: string; done: boolean }) {
  const [pick, setPick] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  const [saved, setSaved] = useState(done);
  const check = () => {
    setShown(true);
    if (!saved && pick !== null) {
      setSaved(true);
      void recordScenario(id, pick === s.answer);
    }
  };
  return (
    <article className={"panel quiz scen" + (shown ? (pick === s.answer ? " right" : " wrong") : "")}>
      <p className="fmeta"><span className="tag">{s.category}</span><span className="small muted">{label}</span>{saved && <span className="tag soft">Done</span>}</p>
      <h2>{s.title}</h2>
      <p>{s.situation}</p>
      <fieldset>
        <legend>{s.question}</legend>
        {s.choices.map((c, j) => (
          <label key={j} className={"choice" + (shown && j === s.answer ? " ans" : "")}>
            <input type="radio" name={id} checked={pick === j} disabled={shown} onChange={() => setPick(j)} />
            <span>{c}</span>
          </label>
        ))}
      </fieldset>
      {!shown ? (
        <button type="button" className="btn sm" disabled={pick === null} onClick={check}>Check my answer</button>
      ) : (
        <div role="status">
          <p><b>{pick === s.answer ? "Right." : `Not quite. The best answer is ${String.fromCharCode(65 + s.answer)}.`}</b> {s.why}</p>
          <button type="button" className="linkbtn small" onClick={() => { setPick(null); setShown(false); }}>Try again</button>
        </div>
      )}
    </article>
  );
}
