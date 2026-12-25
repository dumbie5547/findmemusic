# Going live

About 20 minutes, all doable from a phone browser except step 3 (any
terminal works, including the codespace's). The app ends up at
`https://findmemusic.vercel.app` (or whatever name Vercel gives the project).

Order matters a little: the database first, then Vercel, then Spotify.

## 1. Supabase: the database (5 min)

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and sign in with GitHub.
2. **New project**:
   - Name: `findmemusic`
   - Database password: tap **Generate a password** and save it in your password manager.
   - Region: **West EU (London)**, to sit next to the app (Vercel runs it in London, `lhr1`).
   - Plan: Free.
3. When it's ready, tap **Connect** at the top of the project page. You need two strings:
   - **Transaction pooler** (port **6543**). This is `DATABASE_URL`.
   - **Session pooler** (port **5432**). This is `DIRECT_URL`, used only to create tables.

   Both look like
   `postgresql://postgres.<ref>:[YOUR-PASSWORD]@aws-0-eu-west-2.pooler.supabase.com:6543/postgres`.
   Replace `[YOUR-PASSWORD]` with the password from step 2. Don't use "Direct connection":
   Vercel can't reach it (IPv6 only).

Nothing else to set up in Supabase. The tables are created by the first Vercel build.
Voice notes live in the database, so Storage isn't needed.

Free projects pause after a week with no activity. The 30-minute sync keeps it awake.

## 2. Vercel: the app (10 min)

1. Merge the open pull request first, so `main` has everything.
2. Go to [vercel.com/new](https://vercel.com/new), sign in with GitHub, and **Import** `dumbie5547/findmemusic`.
   If the repo isn't listed, tap **Adjust GitHub App Permissions** and give Vercel access to it.
3. Leave Framework (Next.js), Root Directory and Build Command as they are. `vercel.json`
   already sets the build to create tables first, the London region and the 30-minute sync.
4. Open **Environment Variables** and add these (all environments is fine):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Transaction pooler string (port 6543) |
   | `DIRECT_URL` | Session pooler string (port 5432) |
   | `SPOTIFY_CLIENT_ID` | From the Spotify dashboard |
   | `SPOTIFY_REDIRECT_URI` | `https://findmemusic.vercel.app/api/auth/callback` (match your project's address) |
   | `SESSION_SECRET` | From step 3 |
   | `TOKEN_KEY` | From step 3 |
   | `CRON_SECRET` | From step 3 |

   Do **not** add `DEMO_MODE`. The app refuses to run in production with it.
5. Tap **Deploy**. When it's done, Vercel shows the address. If it isn't
   `findmemusic.vercel.app`, update `SPOTIFY_REDIRECT_URI` to match and redeploy
   (Deployments, ⋯, Redeploy).

## 3. The three secrets (1 min)

In any terminal with the repo (the codespace's Terminal tab works):

```bash
npm run keys
```

It prints `SESSION_SECRET`, `TOKEN_KEY` and `CRON_SECRET`, fresh each time. Paste each into
Vercel. Keep `TOKEN_KEY` safe: changing it later signs everyone out of Spotify.

No terminal? `openssl rand -base64 32` anywhere gives a valid value for each of the three.

## 4. Spotify dashboard (3 min)

At [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard), open the app:

1. **Settings, Redirect URIs**: the exact `SPOTIFY_REDIRECT_URI` from step 2. Save.
2. **User Management**: add each friend's name and the email of their Spotify account.
   The Personal tier allows you plus 5. Anyone not listed gets an error from Spotify at sign-in.

## 5. Check it

Open `https://<your-app>.vercel.app/api/health`. It says `"ok": true`, or lists exactly which
setting is missing or wrong (names only, never values). Then sign in with Spotify, which
creates the group. Share the invite link on the Crate page with the others.

## If something goes wrong

- **Build fails at `drizzle-kit migrate`**: `DIRECT_URL` is wrong. Check the password and port 5432.
- **"INVALID_CLIENT: Invalid redirect URI"** at Spotify: the redirect in Vercel and the one in
  the Spotify dashboard differ, often by a trailing slash or `http` instead of `https`.
- **A friend gets an error after approving Spotify**: they aren't in User Management, or the
  email differs from their Spotify account's.
- **Free plan limits**: one function region (London is fine), and up to 5,000 scheduled runs a
  month. The sync every 30 minutes uses about 1,500. Runs can arrive up to 15 minutes late on
  the free plan, which doesn't matter here.
- **The sync never runs**: Vercel, project, Settings, Cron Jobs (Schedules) shows the runs.
  It needs `CRON_SECRET` set before the deploy.
