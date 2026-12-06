"use client";

import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { requestPilot } from "@/app/readiness-actions";

const SECTORS = ["", "Higher education", "Hospital or health system", "Independent or K-12 school", "Arts and culture", "Human services", "Faith-based", "Environment", "National nonprofit", "Other"];
const SIZES = ["", "1-2 fundraisers", "3-10", "11-25", "26-100", "More than 100"];

export function PilotForm() {
  return (
    <div className="panel">
      <ActionForm action={requestPilot} submitLabel="Request a pilot">
        <Field name="name" label="Your name" autoComplete="name" required />
        <Field name="email" label="Work email" type="email" autoComplete="email" required />
        <Field name="organization" label="Organization" autoComplete="organization" required />
        <Field name="title" label="Your title" autoComplete="organization-title" />
        <Field name="sector" label="Sector" type="select" options={SECTORS.map((s) => [s, s || "Choose one"])} />
        <Field name="teamSize" label="Fundraising team size" type="select" options={SIZES.map((s) => [s, s || "Choose one"])} />
        <Field name="message" label="What would you like your team to get better at?" type="textarea" wide />
        <div className="hp" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      </ActionForm>
    </div>
  );
}
