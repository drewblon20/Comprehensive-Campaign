"use client";

import { useEffect, useRef } from "react";

function drop(img: HTMLImageElement) {
  const frame = img.closest(".fpic");
  frame?.closest(".haspic")?.classList.remove("haspic");
  frame?.remove();
}

/** An article picture that removes itself (and its frame) if the publisher refuses to serve it. */
export function FeedImage({ src }: { src: string }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // The image may have failed before the page became interactive.
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) drop(img);
  }, []);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={ref} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => drop(e.currentTarget)} />
  );
}
