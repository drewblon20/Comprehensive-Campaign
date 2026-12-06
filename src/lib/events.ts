import type { EventFormat, NoteKind } from "@prisma/client";

export const FORMAT_LABEL: Record<EventFormat, string> = {
  WEBINAR: "Presentation",
  PANEL: "Panel",
  DISCUSSION: "Discussion",
  WORKSHOP: "Workshop",
  FIRESIDE: "Fireside chat",
  OFFICE_HOURS: "Office hours",
};

export const FORMAT_HINT: Record<EventFormat, string> = {
  WEBINAR: "Presenters share; questions at the end",
  PANEL: "Several voices; audience questions",
  DISCUSSION: "Everyone takes part, not just listening",
  WORKSHOP: "Hands-on: bring your own work",
  FIRESIDE: "An informal conversation with a guest",
  OFFICE_HOURS: "Bring your questions; open floor",
};

/** Formats where the audience is expected to take part. */
export const INTERACTIVE: EventFormat[] = ["DISCUSSION", "WORKSHOP", "OFFICE_HOURS"];

export const NOTE_KINDS: { kind: NoteKind; label: string; hint: string }[] = [
  { kind: "QUESTION", label: "Question", hint: "For the presenters" },
  { kind: "PLUS", label: "Takeaway", hint: "Something you'll use" },
  { kind: "IDEA", label: "Idea", hint: "From your own work" },
  { kind: "DELTA", label: "Suggestion", hint: "For next time" },
];

export const durationText = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);

/** Presenters are stored one per line, "Name, role". */
export const presenterList = (s: string) =>
  s.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf(",");
    return i > 0 ? { name: l.slice(0, i).trim(), role: l.slice(i + 1).trim() } : { name: l, role: "" };
  });
