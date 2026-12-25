# findmemusic

A private web app (installable PWA) for a small group of friends to share music with a reason.
Successor to the group's "album a day" Google Sheets. Planning doc: the Music project's
"Music sharing app: product plan".

## Stack

Next.js 15 (App Router, server actions) · TypeScript · Postgres via Drizzle · Spotify Web API
(Authorization Code with PKCE) · iron-session cookies · Vitest · Vercel hosting, with a Vercel
schedule (`vercel.json`) running the 30-minute sync · GitHub Actions for CI.

## Layout

| Path | What lives there |
|---|---|
| `src/lib/domain/` | Pure rules, no I/O: drop shape, drop size, "listened", playlist diffs. Unit tested. |
| `src/lib/spotify/` | Link parsing, PKCE auth, API client, token storage and refresh. |
| `src/lib/db/` | Drizzle schema, client, seed categories. Migrations in `drizzle/`. |
| `src/lib/sync.ts` | The scheduled pass: pull plays, update statuses, sync playlists. |
| `src/lib/voice.ts` | Voice notes: audio kept in Postgres (`voice_notes.data`) for now, served only within the group. |
| `src/lib/feedback.ts` | Reactions (loved, liked, not for me), favourite track, comments, manual "listened" fallback. |
| `src/lib/sundayMix.ts` | Weekly mix built Sunday 6pm UK from the week's drops and finds. Rule in `domain/sundayMix.ts`. |
| `src/lib/festivals.ts` | Festivals people join: pasted lineups matched to Spotify artists by exact name, lineup playlist. Parsing in `domain/lineup.ts`. |
| `src/lib/story.ts` | The Story: the group's year in music (introductions, most loved, personas). Rules in `domain/story.ts`. |
| `src/lib/hotlist.ts` | Hotlist suggestions from new plays, tap to share. Rule in `domain/hotlist.ts`. |
| `src/app/` | Pages, server actions, API routes. |

## Invariants

These are product decisions, not implementation details. Changing one is Sasha's call.

- **No daily quota, no streaks, no overdue counters.** The old sheets died from a daily album.
  Unplayed drops move quietly to Later after 4 weeks.
- **A drop needs a reason**: a category, a line of text, or a voice note (up to a minute).
- **A drop is one album, or 1 to 5 songs sharing an artist.** Songs count as much as albums.
- **"Listened" comes from Spotify plays**: every song in a bundle, or half an album's tracks.
  Manual tick is a fallback, never the main path.
- **Nothing is shared to the Hotlist without the person's tap** (assumption pending Sasha).
- **Spotify Personal tier:** owner plus 5 users, owner needs Premium. Only use endpoints that tier
  has: no batch "get several", no `/users/{id}`, no recommendations or audio features; search
  max 10 results. Never scrape or use private Spotify endpoints.
- **Tokens stay server-side.** Refresh tokens are AES-GCM encrypted at rest (`src/lib/crypto.ts`).
- **Cache Spotify data in Postgres.** Pages never call Spotify; the quota is shared per account.
- **Everything is async.** Nothing needs people to listen at the same time.

## Conventions

- Rules go in `src/lib/domain/` with a unit test in the same commit.
- Schema changes go through `npm run db:generate`; commit the migration.
- No new dependencies without flagging it in the PR.

## Verify

```bash
npm run lint && npm run typecheck && npm test
# The end-to-end test needs Postgres:
TEST_DATABASE_URL=postgres://crate:crate@localhost:5432/crate npm test
```

Spotify itself is mocked in tests. Sign-in and real playlist writes can only be checked against a
real Spotify account on a deployed preview; say so rather than implying it was verified.

## Demo mode

`DEMO_MODE=1` routes every Spotify call through `src/lib/spotify/transport.ts` to an in-process
fake (`src/lib/demo/`). It must never be set in production. The Codespaces setup in
`.devcontainer/` turns it on by default.
