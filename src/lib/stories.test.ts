import { describe, expect, it } from "vitest";
import { parseStories, storiesFromForm } from "./stories";
import { resolvePhoto } from "./photos";

describe("stories", () => {
  it("drops empty stories and bad values", () => {
    expect(parseStories([{ title: "A", body: 3 }, {}, "x", { body: "Only body" }])).toEqual([
      { title: "A", body: "", name: "", role: "", photo: "" },
      { title: "", body: "Only body", name: "", role: "", photo: "" },
    ]);
    expect(parseStories(null)).toEqual([]);
  });
  it("reads the form", () => {
    const fd = new FormData();
    fd.set("story_1_title", "First in her family");
    fd.set("story_1_body", "Maria is the first in her family to finish college.");
    expect(storiesFromForm(fd)).toHaveLength(1);
  });
  it("only accepts library or https images", () => {
    expect(resolvePhoto("graduation")?.src).toBe("/photos/graduation.jpg");
    expect(resolvePhoto("https://example.org/a.jpg", "Jane")?.credit).toBe("Jane");
    expect(resolvePhoto("javascript:alert(1)")).toBeNull();
    expect(resolvePhoto("http://example.org/a.jpg")).toBeNull();
  });
});
