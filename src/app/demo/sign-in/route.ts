import { DEMO_FRIENDS } from "@/lib/demo/catalogue";
import { ensureDemoSeed } from "@/lib/demo/seed";
import { demoMode } from "@/lib/spotify/transport";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Demo stand-in for Spotify's sign-in page: pick which friend you are. */
export async function GET(req: Request) {
  if (!demoMode()) return new Response("Not found", { status: 404 });
  await ensureDemoSeed();
  const params = new URL(req.url).searchParams;
  const redirect = params.get("redirect_uri") ?? "/api/auth/callback";
  if (!redirect.startsWith("/") || redirect.startsWith("//") || redirect.includes("\\")) return new Response("Demo sign-in only returns to this app", { status: 400 });
  const state = params.get("state") ?? "";
  const links = DEMO_FRIENDS.map((f) => {
    const href = `${redirect}?${new URLSearchParams({ code: f.id, state })}`;
    return `<li><a class="button" href="${esc(href)}">${esc(f.name)}</a></li>`;
  }).join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Demo sign-in</title><style>body{font-family:system-ui,sans-serif;max-width:28rem;margin:3rem auto;padding:0 1rem;line-height:1.5}
ul{list-style:none;padding:0;display:grid;gap:.5rem}.button{display:block;padding:.6rem 1rem;border-radius:999px;background:#1db954;color:#000;text-decoration:none;font-weight:600;text-align:center}</style></head>
<body><h1>Demo sign-in</h1><p>This stands in for Spotify. Pick who you want to be. Sign out on the home page to switch to someone else.</p><ul>${links}</ul></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
