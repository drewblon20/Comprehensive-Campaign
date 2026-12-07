"use client";

import { useMemo, useState } from "react";
import { evaluate } from "@/lib/evaluate";
import { EvaluationView } from "./Evaluation";

const num = (v: string) => (v.trim() === "" ? null : Math.max(0, Number(v.replace(/[$,\s]/g, "")) || 0));

/** Type in what you know about someone and see the evaluation instantly. Nothing is saved. */
export function QuickEvaluator() {
  const [f, setF] = useState({ age: "", capacity: "", lifetime: "", largest: "", lastGift: "", years: "", events: "", alumni: false, volunteer: false, board: false, contact: false });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target instanceof HTMLInputElement && e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const result = useMemo(() => {
    const last = f.lastGift === "" ? null : new Date(Date.now() - Number(f.lastGift) * 365.25 * 86_400_000);
    return evaluate({
      age: num(f.age), capacity: num(f.capacity), lifetimeGiving: num(f.lifetime) ?? 0, largestGift: num(f.largest) ?? 0, lastGiftDate: last,
      firstGiftYear: null, giftYears: num(f.years) ?? 0, eventsAttended: num(f.events) ?? 0, alumni: f.alumni, volunteer: f.volunteer, boardOrCommittee: f.board,
      lastContact: f.contact ? new Date() : null,
    });
  }, [f]);
  const empty = !f.age && !f.capacity && !f.lifetime && !f.largest && !f.years;
  return (
    <div className="grid2 quickev">
      <form className="panel form one" onSubmit={(e) => e.preventDefault()} aria-label="What you know about them">
        <h2 className="sech">What you know</h2>
        <p className="small muted">Fill in what you have; leave the rest blank. Nothing here is saved.</p>
        <div className="qgrid">
          <label className="field"><span>Age</span><input inputMode="numeric" value={f.age} onChange={set("age")} placeholder="e.g. 67" /></label>
          <label className="field"><span>Estimated capacity ($)</span><input inputMode="numeric" value={f.capacity} onChange={set("capacity")} placeholder="From screening, if any" /></label>
          <label className="field"><span>Lifetime giving ($)</span><input inputMode="numeric" value={f.lifetime} onChange={set("lifetime")} /></label>
          <label className="field"><span>Largest gift ($)</span><input inputMode="numeric" value={f.largest} onChange={set("largest")} /></label>
          <label className="field"><span>Last gift</span>
            <select value={f.lastGift} onChange={set("lastGift")}>
              <option value="">Never gave / unknown</option>
              <option value="0.3">In the last 6 months</option>
              <option value="0.8">6 to 12 months ago</option>
              <option value="1.5">1 to 2 years ago</option>
              <option value="2.5">2 to 3 years ago</option>
              <option value="4">More than 3 years ago</option>
            </select>
          </label>
          <label className="field"><span>Years they have given</span><input inputMode="numeric" value={f.years} onChange={set("years")} /></label>
          <label className="field"><span>Events attended</span><input inputMode="numeric" value={f.events} onChange={set("events")} /></label>
        </div>
        <div className="qchecks">
          <label className="check"><input type="checkbox" checked={f.alumni} onChange={set("alumni")} /> <span>Alumnus or alumna</span></label>
          <label className="check"><input type="checkbox" checked={f.volunteer} onChange={set("volunteer")} /> <span>Volunteers</span></label>
          <label className="check"><input type="checkbox" checked={f.board} onChange={set("board")} /> <span>Board or committee</span></label>
          <label className="check"><input type="checkbox" checked={f.contact} onChange={set("contact")} /> <span>Talked with staff in the last 6 months</span></label>
        </div>
      </form>
      <section className="panel" aria-live="polite" aria-labelledby="res">
        <h2 id="res" className="sech">Evaluation</h2>
        {empty ? <p className="muted">Start typing on the left and the evaluation appears here.</p> : <EvaluationView e={result} />}
      </section>
    </div>
  );
}
