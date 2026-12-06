/** Turns a YouTube, Vimeo or Loom link into an embeddable player address, or null. */
export function embedUrl(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  const id = (s: string | null | undefined) => (s && /^[\w-]{6,20}$/.test(s) ? s : null);
  if (host === "youtu.be") {
    const v = id(u.pathname.slice(1));
    return v ? `https://www.youtube-nocookie.com/embed/${v}` : null;
  }
  if (host === "youtube.com") {
    const m = u.pathname.match(/^\/(?:live|embed|shorts)\/([\w-]+)/);
    const v = id(m ? m[1] : u.searchParams.get("v"));
    return v ? `https://www.youtube-nocookie.com/embed/${v}` : null;
  }
  if (host === "loom.com") {
    const m = u.pathname.match(/^\/(?:share|embed)\/([a-f0-9]{20,40})/);
    return m ? `https://www.loom.com/embed/${m[1]}` : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = u.pathname.match(/(\d{6,12})/);
    return m ? `https://player.vimeo.com/video/${m[1]}` : null;
  }
  return null;
}

/** Only https links are shown as links. */
export const safeHttps = (url: string) => (/^https:\/\//i.test(url.trim()) ? url.trim() : "");

/** A video file uploaded to the app's own storage. */
export const isUploadedVideo = (url: string) => /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/[^\s"'<>]+$/i.test(url.trim());

/** A preview picture for YouTube videos; other services don't expose one without an API call. */
export function videoThumb(url: string): string | null {
  const e = embedUrl(url);
  const m = e?.match(/youtube-nocookie\.com\/embed\/([\w-]+)/);
  return m ? `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` : null;
}

export const VIDEO_CATEGORIES = ["Getting started", "Discovery and cultivation", "Making the ask", "Gift planning", "Stewardship", "Campaigns", "Leadership and management", "Boards and volunteers", "Annual and digital giving", "General"];
