// Renders a lesson body: paragraphs, "### " headings, "- " bullet lists and "> Speaker: line" dialogue.
export function LessonBody({ text }: { text: string }) {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <>
      {blocks.map((b, k) => {
        const lines = b.split("\n").map((l) => l.trim()).filter(Boolean);
        if (lines.length === 1 && lines[0].startsWith("### ")) return <h3 key={k}>{lines[0].slice(4)}</h3>;
        if (lines.every((l) => l.startsWith("> "))) {
          return (
            <div key={k} className="dialogue">
              {lines.map((l, i) => {
                const t = l.slice(2);
                const m = t.match(/^([A-Z][\w .'-]{0,30}):\s+(.*)$/);
                return <p key={i}>{m ? <><b>{m[1]}:</b> {m[2]}</> : t}</p>;
              })}
            </div>
          );
        }
        const bullets = lines.filter((l) => l.startsWith("- "));
        if (bullets.length && bullets.length >= lines.length - 1) {
          const lead = lines[0].startsWith("- ") ? null : lines[0];
          return (
            <div key={k}>
              {lead && <p>{lead}</p>}
              <ul>{bullets.map((l, i) => <li key={i}>{l.slice(2)}</li>)}</ul>
            </div>
          );
        }
        return <p key={k}>{b}</p>;
      })}
    </>
  );
}

/** Lesson text for reading aloud: drops the formatting marks. */
export const plainLesson = (text: string) => text.replace(/^### /gm, "").replace(/^> /gm, "").replace(/^- /gm, "");
