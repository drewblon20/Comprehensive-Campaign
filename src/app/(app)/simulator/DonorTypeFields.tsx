"use client";

import { useState } from "react";
import { Field } from "@/components/Field";
import { KINDS, type Kind } from "@/lib/simulator";

const HINT: Record<Kind, string> = {
  individual: "One person, meeting on their own.",
  couple: "Both spouses are in the meeting, each with their own background and view. They answer separately, and they decide together. Text or spoken practice (the video donor is one person).",
  corporate: "You meet the person who speaks for the company. Below, use their job title for Occupation, the company's goals for What they care about, and its budget for Capacity.",
  foundation: "You meet the foundation's program officer. Below, use their title for Occupation, the foundation's funding priorities for What they care about, and its typical grant range for Capacity.",
};

/** Who the meeting is with, and the extra details that type needs (the spouse, or the company or foundation). */
export function DonorTypeFields() {
  const [kind, setKind] = useState<Kind>("individual");
  return (
    <div className="field wide">
      <span>Who are you meeting?</span>
      <div className="kindpick" role="radiogroup" aria-label="Who are you meeting?">
        {KINDS.map(([v, t]) => (
          <label key={v}><input type="radio" name="kind" value={v} checked={kind === v} onChange={() => setKind(v)} /> {t}</label>
        ))}
      </div>
      <p className="small muted" style={{ margin: "0 0 8px" }}>{HINT[kind]}</p>
      {kind === "couple" && (
        <div className="form" style={{ padding: 0 }}>
          <Field name="spouseName" label="Spouse's name" required />
          <Field name="spouseGender" label="Spouse is a" type="select" options={[["", "Not specified"], ["woman", "Woman"], ["man", "Man"]]} />
          <Field name="spouseAge" label="Spouse's age" type="number" />
          <Field name="spouseOccupation" label="Spouse's occupation or background" />
          <Field name="spouseInterests" label="What the spouse cares about" wide />
          <Field name="spouseView" label="How the spouse sees this gift" wide hint={"In their words, where they differ from their partner: \u201cI\u2019m not an alum, and I want any gift to include us both.\u201d"} />
        </div>
      )}
      {(kind === "corporate" || kind === "foundation") && (
        <div className="form" style={{ padding: 0 }}>
          <Field name="orgName" label={kind === "corporate" ? "Company" : "Foundation"} required />
          <Field name="process" label="How they decide" type="textarea" wide hint={kind === "corporate" ? "Giving committee, budget cycle, who signs off, sponsorship versus grant" : "Letter of inquiry, proposal deadlines, board meeting dates, grant limits"} />
        </div>
      )}
    </div>
  );
}
