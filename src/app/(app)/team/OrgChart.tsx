"use client";

import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { buildChart, type ChartNode, type ChartPerson } from "@/lib/orgchart";

export type ChartMember = ChartPerson & {
  email: string;
  role: string;
  roleLabel: string;
  tierLabel: string;
  credentials: string;
  years: number | null;
  bio: string;
  topics: string;
  openToTalk: boolean;
  joined: string;
  location: string;
  specialties: string;
  mentor: boolean;
  lessons: number;
  tierWarn: string | null;
};

const ini = (n: string) => n.split(/\s+/).filter((w) => !/^(dr|mr|mrs|ms|mx|prof|rev)\.?$/i.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function Card({ p, on, pick, head }: { p: ChartMember; on: boolean; pick: (id: string) => void; head?: boolean }) {
  return (
    <button type="button" className={"ocard" + (on ? " on" : "") + (head ? " head" : "")} onClick={() => pick(p.id)} aria-pressed={on} title={`${p.name}${p.title ? ", " + p.title : ""}`}>
      <span className="avatar ink" aria-hidden="true">{ini(p.name)}</span>
      <span className="ocb"><b>{p.name}{p.tierWarn && <span className="ocwarn" aria-label="Title and tier don't match" title="Title and tier don't match">!</span>}</b><span className="small muted">{p.title || p.roleLabel}</span></span>
    </button>
  );
}

function Branch({ n, sel, pick }: { n: ChartNode<ChartMember>; sel: string; pick: (id: string) => void }) {
  return (
    <li>
      <Card p={n.p} on={sel === n.p.id} pick={pick} />
      {n.children.length > 0 && <ul>{n.children.map((c) => <Branch key={c.p.id} n={c} sel={sel} pick={pick} />)}</ul>}
    </li>
  );
}

export function OrgChart({ members }: { members: ChartMember[] }) {
  const { roots, others } = useMemo(() => buildChart(members), [members]);
  const [sel, setSel] = useState(roots[0]?.p.id ?? members[0]?.id ?? "");
  const by = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const p = by.get(sel);
  const node = useMemo(() => {
    const find = (ns: ChartNode<ChartMember>[]): ChartNode<ChartMember> | undefined => {
      for (const n of ns) { if (n.p.id === sel) return n; const f = find(n.children); if (f) return f; }
    };
    return find(roots);
  }, [roots, sel]);
  const parentOf = (id: string): ChartNode<ChartMember> | undefined => {
    const walk = (ns: ChartNode<ChartMember>[], par?: ChartNode<ChartMember>): ChartNode<ChartMember> | undefined => {
      for (const n of ns) { if (n.p.id === id) return par; const f = walk(n.children, n); if (f) return f; }
    };
    return walk(roots);
  };
  const boss = p ? parentOf(p.id) : undefined;
  const pick = (id: string) => setSel(id);
  const box = useRef<HTMLDivElement>(null);
  // The trunk line runs from the top person down to the last row of their direct reports.
  useLayoutEffect(() => {
    const fit = () => box.current?.querySelectorAll<HTMLElement>(".ocbody").forEach((b) => {
      const cols = [...b.querySelectorAll<HTMLElement>(":scope > .occols > .occol")];
      const last = Math.max(0, ...cols.map((c) => c.offsetTop));
      b.style.setProperty("--trunk", `${last + 1}px`);
    });
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [roots]);

  return (
    <div className="ocwrap">
      <div className="occhart panel" aria-label="Reporting lines" ref={box}>
        {roots.map((r) => (
          <div key={r.p.id} className="ocroot">
            <div className="octop"><Card p={r.p} on={sel === r.p.id} pick={pick} head /></div>
            {r.children.length > 0 && (
              <div className="ocbody"><ul className="occols">
                {r.children.map((c) => (
                  <li key={c.p.id} className="occol">
                    <Card p={c.p} on={sel === c.p.id} pick={pick} head />
                    {c.children.length > 0 && <ul className="octree">{c.children.map((g) => <Branch key={g.p.id} n={g} sel={sel} pick={pick} />)}</ul>}
                  </li>
                ))}
              </ul></div>
            )}
          </div>
        ))}
        {others.length > 0 && (
          <div className="ocothers">
            <h3 className="teamh">Board and volunteers</h3>
            <div className="ocrow">{others.map((o) => <Card key={o.id} p={o} on={sel === o.id} pick={pick} />)}</div>
          </div>
        )}
      </div>
      <aside className="ocside panel" aria-live="polite">
        {p ? (
          <>
            <div className="ochead">
              <span className="avatar ink big" aria-hidden="true">{ini(p.name)}</span>
              <div>
                <h2>{p.name}{p.credentials ? <span className="creds">, {p.credentials}</span> : null}</h2>
                <p className="muted">{p.title || "Profile not finished"}</p>
              </div>
            </div>
            <dl className="ocdl">
              {p.staff && <><dt>Seniority</dt><dd>{p.tierLabel}{p.tierWarn && <p className="small tierwarn inline">{p.tierWarn}</p>}</dd></>}
              <dt>Role</dt><dd>{p.roleLabel}</dd>
              {p.team && <><dt>Team</dt><dd>{p.team}</dd></>}
              {p.staff && <><dt>Reports to</dt><dd>{boss ? <button type="button" className="linkbtn" onClick={() => pick(boss.p.id)}>{boss.p.name}</button> : "Top of the organization"}{boss && node?.inferred ? <span className="small muted"> (by team; an admin can set this)</span> : null}</dd></>}
              {node && node.children.length > 0 && (
                <><dt>Direct reports</dt><dd><ul className="ocreports">{node.children.map((c) => <li key={c.p.id}><button type="button" className="linkbtn" onClick={() => pick(c.p.id)}>{c.p.name}</button> <span className="small muted">{c.p.title}</span></li>)}</ul></dd></>
              )}
              <dt>Email</dt><dd><a href={`mailto:${p.email}`}>{p.email}</a></dd>
              {p.years !== null && <><dt>Experience</dt><dd>{p.years} {p.years === 1 ? "year" : "years"} in fundraising</dd></>}
              {p.location && <><dt>Based in</dt><dd>{p.location}</dd></>}
              <dt>CC Academy</dt><dd>{p.lessons} {p.lessons === 1 ? "lesson" : "lessons"} completed</dd>
              <dt>On the team since</dt><dd>{p.joined}</dd>
              {p.openToTalk && <><dt>Conversations</dt><dd>Open to requests from other organizations{p.topics ? `: ${p.topics}` : ""}</dd></>}
            </dl>
            {(p.mentor || p.specialties) && <p className="pmeta small">{p.mentor && <span className="tag hot">Open to mentoring</span>}{p.specialties.split(",").map((t) => t.trim()).filter(Boolean).map((t) => <span key={t} className="tag">{t}</span>)}</p>}
            {p.bio && <p className="small">{p.bio}</p>}
            <p className="small"><Link href={`/people/${p.userId}`}>Full profile</Link></p>
          </>
        ) : <p className="muted">Choose a name to see their details.</p>}
      </aside>
    </div>
  );
}
