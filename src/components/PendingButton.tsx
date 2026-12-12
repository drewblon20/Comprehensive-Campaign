"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

/** A submit button that shows it's working (starting a video donor takes a few seconds). */
export function PendingButton({ children, pendingText, className = "btn", formAction }: { children: React.ReactNode; pendingText: string; className?: string; formAction?: (fd: FormData) => void | Promise<void> }) {
  const { pending } = useFormStatus();
  const [clicked, setClicked] = useState(false);
  useEffect(() => { if (!pending) setClicked(false); }, [pending]);
  return (
    <button type="submit" className={className} disabled={pending} aria-disabled={pending} formAction={formAction} onClick={() => setClicked(true)}>
      {pending && clicked ? pendingText : children}
    </button>
  );
}
