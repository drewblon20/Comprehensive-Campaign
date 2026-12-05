"use client";

import { useState } from "react";

/** A submit button that needs a second click, for deletes. */
export function ConfirmButton({ label, confirmLabel }: { label: string; confirmLabel: string }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type={armed ? "submit" : "button"}
      className="btn ghost sm danger"
      onClick={() => {
        if (!armed) setArmed(true);
      }}
      onBlur={() => setArmed(false)}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}
