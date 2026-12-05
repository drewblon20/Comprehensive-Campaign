import { describe, expect, it } from "vitest";
import { embedUrl, safeHttps } from "./video";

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
