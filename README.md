# findmemusic

Share music with your mates, with a reason. Drops land in everyone's own Spotify, in a
"Crate: To listen" playlist that keeps itself up to date: new drops are added, and songs drop
off once you've played them. A shared "Crate: Hotlist" playlist sits next to it.

## Try it in GitHub Codespaces (demo mode)

Open the repo in a codespace: **Code → Codespaces → Create codespace on this branch**, or
<https://codespaces.new/dumbie5547/findmemusic>. Setup takes about five minutes the first time;
the app then starts by itself whenever the codespace starts, even with no editor open. Open the
**Ports** tab and click the address for port 3000. A 502 error means it's still starting: wait a
minute and reload. If it still fails, the log is in `/tmp/findmemusic.log`, and
`bash .devcontainer/start.sh` starts it again.

Demo mode simulates Spotify, so no Spotify app, Supabase or Vercel is needed. Click **Try the
demo**, pick one of four demo friends, and use the dashed demo box to "play" your To listen
playlist or run the sync. Sign out to switch friend. Stop the codespace when you're done: the free
plan gives 60 hours a month on the default 2-core machine.

To use real Spotify in a codespace instead, remove `DEMO_MODE=1` from `.env.local`, fill in
`SPOTIFY_CLIENT_ID`, and set `SPOTIFY_REDIRECT_URI` to
`https://<codespace-name>-3000.app.github.dev/api/auth/callback`. Add that exact address as a
redirect URI in the Spotify dashboard. It changes with each new codespace.

## On phones

Open the site and add it to the home screen (iPhone: Safari, Share, Add to Home Screen. Android:
Chrome menu, Install app). Sessions last a year, so people rarely sign in again. On iPhone the
home-screen app keeps its own cookies, separate from Safari, so sign in from the home-screen app
itself. That sign-in hop out to Spotify and back still needs checking on a real iPhone.

## Set up

**Going live on Vercel and Supabase: follow [docs/GO_LIVE.md](docs/GO_LIVE.md)** (about 20 minutes,
with a `/api/health` check at the end). The notes below are for running it on your own machine.

1. **Spotify app.** In the [developer dashboard](https://developer.spotify.com/dashboard),
   create an app with the Web API. Add redirect URIs for local
   (`http://127.0.0.1:3000/api/auth/callback`) and production
   (`https://<your-app>.vercel.app/api/auth/callback`). Add each friend's Spotify email under
   User Management (Personal tier: you plus 5). The app owner needs Spotify Premium.
2. **Database.** Create a Supabase project and copy its Postgres connection string
   (transaction pooler) into `DATABASE_URL`. Run `npm run db:migrate`.
3. **Env.** Copy `.env.example` to `.env.local` and fill it in. Use the same values in Vercel.
4. **Sync schedule.** `vercel.json` has a Vercel schedule that calls `/api/cron/sync` every 30
   minutes (Vercel Schedules, in beta, allow every 15 minutes on the free plan). Set
   `CRON_SECRET` in Vercel: it sends it as a bearer token, and the route rejects anything else.
5. **Invite friends.** The first person to sign in creates the group. Share the invite link
   shown on the home page.

## Develop

```bash
npm install
npm run demo     # demo mode with simulated Spotify, no accounts needed
npm run dev      # http://127.0.0.1:3000 (use 127.0.0.1, not localhost, to match Spotify's redirect rules)
npm test
```
