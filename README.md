# findmemusic

Share music with your mates, with a reason. Drops land in everyone's own Spotify, in a
"Crate: To listen" playlist that keeps itself up to date: new drops are added, and songs drop
off once you've played them. A shared "Crate: Hotlist" playlist sits next to it.

## Set up

1. **Spotify app.** In the [developer dashboard](https://developer.spotify.com/dashboard),
   create an app with the Web API. Add redirect URIs for local
   (`http://127.0.0.1:3000/api/auth/callback`) and production
   (`https://<your-app>.vercel.app/api/auth/callback`). Add each friend's Spotify email under
   User Management (Personal tier: you plus 5). The app owner needs Spotify Premium.
2. **Database.** Create a Supabase project and copy its Postgres connection string
   (transaction pooler) into `DATABASE_URL`. Run `npm run db:migrate`.
3. **Env.** Copy `.env.example` to `.env.local` and fill it in. Use the same values in Vercel.
4. **Sync schedule.** Add GitHub repository secrets `CRATE_URL` and `CRON_SECRET`. The Sync
   workflow then runs every 30 minutes.
5. **Invite friends.** The first person to sign in creates the group. Share the invite link
   shown on the home page.

## Develop

```bash
npm install
npm run dev      # http://127.0.0.1:3000 (use 127.0.0.1, not localhost, to match Spotify's redirect rules)
npm test
```
