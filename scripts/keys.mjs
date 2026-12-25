// Prints fresh random values for the app's three secrets, ready to paste
// into Vercel (Settings > Environment Variables). Nothing is saved.
import { randomBytes } from "node:crypto";

for (const name of ["SESSION_SECRET", "TOKEN_KEY", "CRON_SECRET"]) {
  console.log(`${name}=${randomBytes(32).toString("base64")}`);
}
