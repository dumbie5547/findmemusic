"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { Story } from "@/lib/domain/story";
import { YearPlaylistButton } from "./YearPlaylistButton";

const PALETTES = [
  ["#1db954", "#0b3d22"],
  ["#ff7a59", "#5a1a0d"],
  ["#7c5cff", "#1e1250"],
  ["#f2c14e", "#4a3504"],
  ["#2ec4b6", "#073b37"],
  ["#ef476f", "#4d0a1c"],
  ["#4cc9f0", "#08324a"],
];

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
const andList = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

function Big({ children }: { children: ReactNode }) {
  return <div className="story-big">{children}</div>;
}

/** Who introduced whom: everyone on a circle, an arrow for each pair, thicker for more. */
function GroupMap({ story }: { story: Story }) {
  const n = story.people.length;
  const r = 110;
  const pos = Object.fromEntries(
    story.people.map((p, i) => {
      const a = (i / n) * 2 * Math.PI - Math.PI / 2;
      return [p.id, { x: 160 + r * Math.cos(a), y: 150 + r * Math.sin(a) }];
    }),
  );
  const max = Math.max(1, ...story.links.map((l) => l.count));
  return (
    <svg viewBox="0 0 320 300" className="story-map" role="img" aria-label="Who introduced whom">
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#fff" />
        </marker>
      </defs>
      {story.links.map((l) => {
        const a = pos[l.from];
        const b = pos[l.to];
        if (!a || !b) return null;
        // Curve each arrow to one side so A→B and B→A don't overlap.
        const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.18;
        const my = (a.y + b.y) / 2 - (b.x - a.x) * 0.18;
        const shrink = (p: { x: number; y: number }, q: { x: number; y: number }) => {
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          const len = Math.hypot(dx, dy) || 1;
          return { x: p.x + (dx / len) * 30, y: p.y + (dy / len) * 30 };
        };
        const s = shrink(a, { x: mx, y: my });
        const e = shrink(b, { x: mx, y: my });
        return (
          <path
            key={`${l.from}-${l.to}`}
            d={`M${s.x},${s.y} Q${mx},${my} ${e.x},${e.y}`}
            fill="none"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth={1.5 + (l.count / max) * 5}
            markerEnd="url(#arrow)"
          />
        );
      })}
      {story.people.map((p) => (
        <g key={p.id}>
          <circle cx={pos[p.id].x} cy={pos[p.id].y} r={26} fill="rgba(0,0,0,0.35)" stroke="#fff" strokeWidth={2} />
          <text x={pos[p.id].x} y={pos[p.id].y + 5} textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">
            {p.name.slice(0, 8)}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function StorySlides({ story, groupName, year }: { story: Story; groupName: string; year: number }) {
  const t = story.totals;
  const slides: { key: string; body: ReactNode }[] = [
    {
      key: "intro",
      body: (
        <>
          <p className="story-kicker">{groupName}</p>
          <h1 className="story-title">Our {year} in music</h1>
          <p>
            {plural(t.drops, "drop")}. {plural(t.listens, "listen")}. Zero streaks.
          </p>
          <p className="story-hint">Tap to go on</p>
        </>
      ),
    },
    {
      key: "totals",
      body: (
        <>
          <p className="story-kicker">Between us we shared</p>
          <Big>{plural(t.minutes, "minute")}</Big>
          <p>
            of music: {plural(t.songs, "bundle")} of songs and {plural(t.albums, "album")}, from {plural(t.sharers, "person", "people")}.
          </p>
          <p>
            {t.voiceNotes > 0 && <>{plural(t.voiceNotes, "voice note")}, </>}
            {plural(t.comments, "comment")} and {plural(t.loves, "heart")}.
          </p>
        </>
      ),
    },
  ];

  if (story.reasons.length) {
    slides.push({
      key: "why",
      body: (
        <>
          <p className="story-kicker">Why we shared</p>
          <div className="story-reasons">
            {story.reasons.map((r, i) => (
              <span key={r.category} style={{ fontSize: `${Math.max(1, 2.2 - i * 0.25)}rem` }}>
                {r.category}
              </span>
            ))}
          </div>
          {story.quotes.slice(0, 2).map((q) => (
            <blockquote key={q.title}>
              &ldquo;{q.text}&rdquo;
              <footer>
                {q.from}, on {q.title}
              </footer>
            </blockquote>
          ))}
        </>
      ),
    });
  }

  if (story.top) {
    slides.push({
      key: "top",
      body: (
        <>
          <p className="story-kicker">The most loved drop</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {story.top.imageUrl && <img className="story-cover" src={story.top.imageUrl} alt="" />}
          <h2 className="story-title">{story.top.title}</h2>
          <p>
            {story.top.artist !== story.top.title && <>{story.top.artist}, </>}dropped by {story.top.from}
          </p>
          {story.top.reason && <blockquote>&ldquo;{story.top.reason}&rdquo;</blockquote>}
          {story.top.lovedBy.length > 0 && <p>Loved by {andList(story.top.lovedBy)}.</p>}
        </>
      ),
    });
  }

  if (t.introductions > 0) {
    slides.push({
      key: "intros",
      body: (
        <>
          <p className="story-kicker">New to someone</p>
          <Big>{t.introductions}</Big>
          <p>times one of us introduced a friend to an artist they&apos;d never played before.</p>
          <GroupMap story={story} />
          <p className="story-small">Each arrow is from the one who shared to the one who discovered.</p>
        </>
      ),
    });
  }

  if (story.stuck) {
    slides.push({
      key: "stuck",
      body: (
        <>
          <p className="story-kicker">The one that stuck</p>
          <h2 className="story-title">{story.stuck.artist}</h2>
          <p>
            {story.stuck.from} introduced {story.stuck.to}, who has played them <strong>{plural(story.stuck.plays, "more time")}</strong> since.
          </p>
        </>
      ),
    });
  }

  for (const p of story.people) {
    slides.push({
      key: `p-${p.id}`,
      body: (
        <>
          <p className="story-kicker">{p.name}</p>
          <h2 className="story-title">{p.personaTitle}</h2>
          <p>{p.personaLine}.</p>
          <ul className="story-facts">
            {p.drops > 0 && <li>{plural(p.drops, "drop")}{p.favouriteReason && <>, mostly &ldquo;{p.favouriteReason}&rdquo;</>}</li>}
            {p.introduced.length > 0 && (
              <li>
                Introduced {andList([...new Set(p.introduced.map((i) => i.to))])} to {andList([...new Set(p.introduced.map((i) => i.artist))].slice(0, 3))}
              </li>
            )}
            {p.discovered > 0 && (
              <li>
                Discovered {plural(p.discovered, "new artist")}
                {p.mostFrom && <>, most of them from {p.mostFrom}</>}
              </li>
            )}
            {p.bestDrop && (
              <li>
                Best-loved drop: {p.bestDrop.title}
                {p.bestDrop.loved > 0 && <> ({plural(p.bestDrop.loved, "heart")})</>}
              </li>
            )}
            {p.listened > 0 && <li>Listened to {plural(p.listened, "drop")} from friends</li>}
          </ul>
        </>
      ),
    });
  }

  slides.push({
    key: "end",
    body: (
      <>
        <p className="story-kicker">Next year</p>
        <h2 className="story-title">Whatever you find.</h2>
        <p>No quotas, no rush. One drop a month still counts.</p>
        <YearPlaylistButton year={year} />
        <p style={{ marginTop: 16 }}>
          <Link className="button" href="/" onClick={(e) => e.stopPropagation()}>
            Back to the Crate
          </Link>
        </p>
      </>
    ),
  });

  const [i, setI] = useState(0);
  const next = useCallback(() => setI((x) => Math.min(slides.length - 1, x + 1)), [slides.length]);
  const prev = useCallback(() => setI((x) => Math.max(0, x - 1)), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev]);

  const [from, to] = PALETTES[i % PALETTES.length];
  return (
    <div
      className="story"
      style={{ background: `radial-gradient(120% 90% at 20% 10%, ${from} 0%, ${to} 70%)` }}
      onClick={(e) => {
        const x = e.clientX / window.innerWidth;
        if (x < 0.3) prev();
        else next();
      }}
    >
      <div className="story-progress">
        {slides.map((s, n) => (
          <span key={s.key} className={n <= i ? "on" : ""} />
        ))}
      </div>
      <Link href="/" className="story-close" aria-label="Close" onClick={(e) => e.stopPropagation()}>
        ×
      </Link>
      <section key={slides[i].key} className="story-slide">
        {slides[i].body}
      </section>
      <div className="story-nav">
        <button type="button" className="small quiet" onClick={(e) => (e.stopPropagation(), prev())} disabled={i === 0}>
          Back
        </button>
        <span>
          {i + 1} / {slides.length}
        </span>
        <button type="button" className="small quiet" onClick={(e) => (e.stopPropagation(), next())} disabled={i === slides.length - 1}>
          Next
        </button>
      </div>
    </div>
  );
}
