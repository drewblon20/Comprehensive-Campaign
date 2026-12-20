"use client";

import { useState } from "react";
import { submitQuiz, type QuizResult } from "@/app/academy-actions";
import { submitVideoQuiz } from "@/app/practice-actions";

/** The knowledge check: scenario questions, then the reasoning behind each answer. */
export function Quiz({ lessonId, videoNo, questions }: { lessonId?: string; videoNo?: number; questions: { q: string; choices: string[] }[] }) {
  const [picks, setPicks] = useState<(number | null)[]>(questions.map(() => null));
  const [res, setRes] = useState<QuizResult | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = picks.every((p) => p !== null);
  const check = async () => {
    setBusy(true);
    setRes(videoNo ? await submitVideoQuiz(videoNo, picks as number[]) : await submitQuiz(lessonId ?? "", picks as number[]));
    setBusy(false);
  };
  return (
    <section className="panel quiz" aria-labelledby="kc">
      <h2 id="kc">{videoNo ? "1. Check yourself" : "Knowledge check"}</h2>
      {questions.map((q, i) => {
        const r = res?.results?.[i];
        return (
          <fieldset key={i} className={r ? (r.correct ? "right" : "wrong") : ""}>
            <legend>{i + 1}. {q.q}</legend>
            {q.choices.map((c, j) => (
              <label key={j} className={"choice" + (r && j === r.answer ? " ans" : "")}>
                <input type="radio" name={`q${i}`} checked={picks[i] === j} disabled={!!res?.results} onChange={() => setPicks((p) => p.map((x, k) => (k === i ? j : x)))} />
                <span>{c}</span>
              </label>
            ))}
            {r && <p className="small why"><b>{r.correct ? "Correct." : "Not quite."}</b> {r.why}</p>}
          </fieldset>
        );
      })}
      {res?.error && <p className="msg err" role="alert">{res.error}</p>}
      {res?.results ? (
        <div className="quizfoot">
          <p><b>{res.score} of {res.total} correct.</b> {videoNo ? (res.score === res.total ? "Nicely done." : "Review the reasoning above, then try again any time.") : res.score === res.total ? "Lesson complete." : "Lesson complete; review the reasoning above, then try again any time."}</p>
          <button type="button" className="btn ghost sm" onClick={() => { setRes(null); setPicks(questions.map(() => null)); }}>Try again</button>
        </div>
      ) : (
        <button type="button" className="btn" disabled={!ready || busy} onClick={check}>{busy ? "Checking…" : "Check my answers"}</button>
      )}
    </section>
  );
}
