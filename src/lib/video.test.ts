import { describe, expect, it } from "vitest";
import { embedUrl, isUploadedVideo, safeHttps, videoThumb } from "./video";

describe("embedUrl", () => {
  it("handles YouTube and Vimeo links", () => {
    expect(embedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(embedUrl("https://youtu.be/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(embedUrl("https://www.youtube.com/live/dQw4w9WgXcQ?si=x")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(embedUrl("https://vimeo.com/123456789")).toBe("https://player.vimeo.com/video/123456789");
  });
  it("refuses other links", () => {
    expect(embedUrl("http://youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(embedUrl("https://evil.example/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(embedUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttps("javascript:alert(1)")).toBe("");
  });
});

describe("training videos", () => {
  it("embeds Loom and recognizes uploads", () => {
    expect(embedUrl("https://www.loom.com/share/0123456789abcdef0123456789abcdef")).toBe("https://www.loom.com/embed/0123456789abcdef0123456789abcdef");
    expect(isUploadedVideo("https://abc123.public.blob.vercel-storage.com/videos/ask-x1.mp4")).toBe(true);
    expect(isUploadedVideo("https://evil.example.com/x.mp4")).toBe(false);
    expect(isUploadedVideo("https://pub-0123abcd.r2.dev/academy/v1.mp4")).toBe(true);
    expect(videoThumb("https://youtu.be/dQw4w9WgXcQ")).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
  });
});
