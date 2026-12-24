import { createHash } from "node:crypto";

/**
 * The simulated Spotify's music. Albums the group has passed around before; track lists are
 * trimmed to keep the demo short. Ids are made up but shaped like Spotify's (22 characters),
 * so links pasted into the app go through the same parsing as real ones.
 */
const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

export function demoId(key: string): string {
  const bytes = createHash("sha256").update(key).digest();
  let out = "";
  for (let i = 0; i < 22; i++) out += ALPHABET[bytes[i] % 62];
  return out;
}

const RAW: { artist: string; album: string; year: string; colour: string; tracks: [string, number][] }[] = [
  { artist: "Sampha", album: "Lahai", year: "2023-10-06", colour: "#c8553d", tracks: [["Stereo Colour Cloud", 248], ["Spirit 2.0", 237], ["Dancing Circles", 214], ["Can't Go Back", 254], ["Jonathan L. Seagull", 202]] },
  { artist: "Fontaines D.C.", album: "Romance", year: "2024-08-23", colour: "#d94f8a", tracks: [["Romance", 233], ["Starburster", 214], ["Here's the Thing", 224], ["Favourite", 266]] },
  { artist: "Wet Leg", album: "Wet Leg", year: "2022-04-08", colour: "#7fb069", tracks: [["Being in Love", 141], ["Chaise Longue", 196], ["Wet Dream", 140], ["Ur Mum", 205]] },
  { artist: "Little Simz", album: "Sometimes I Might Be Introvert", year: "2021-09-03", colour: "#e0a458", tracks: [["Introvert", 381], ["Woman", 233], ["I Love You, I Hate You", 290], ["Point and Kill", 195], ["Fear No Man", 207]] },
  { artist: "Black Country, New Road", album: "Ants From Up There", year: "2022-02-04", colour: "#3d5a80", tracks: [["Chaos Space Marine", 216], ["Concorde", 365], ["Bread Song", 384], ["Good Will Hunting", 304]] },
  { artist: "Arlo Parks", album: "Collapsed in Sunbeams", year: "2021-01-29", colour: "#f2c14e", tracks: [["Hurt", 213], ["Too Good", 194], ["Black Dog", 228], ["Eugene", 256]] },
  { artist: "Khruangbin", album: "Mordechai", year: "2020-06-26", colour: "#5f0f40", tracks: [["First Class", 286], ["Time (You and I)", 253], ["So We Won't Forget", 236], ["Pelota", 182]] },
  { artist: "The Last Dinner Party", album: "Prelude to Ecstasy", year: "2024-02-02", colour: "#9a031e", tracks: [["Burn Alive", 246], ["Caesar on a TV Screen", 247], ["Nothing Matters", 229], ["Sinner", 211]] },
];

export interface DemoTrack {
  id: string;
  name: string;
  durationMs: number;
  albumId: string;
}

export interface DemoAlbum {
  id: string;
  name: string;
  releaseDate: string;
  artistId: string;
  artistName: string;
  imageUrl: string;
  trackIds: string[];
}

function cover(colour: string, label: string): string {
  const initials = label.split(/\s+/).map((w) => w[0]).join("").slice(0, 3).replace(/[<&>]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${colour}"/><text x="32" y="40" font-family="sans-serif" font-size="20" font-weight="700" fill="#fff" text-anchor="middle">${initials}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export const DEMO_ALBUMS: DemoAlbum[] = [];
export const DEMO_TRACKS = new Map<string, DemoTrack>();

for (const r of RAW) {
  const albumId = demoId(`album:${r.artist}:${r.album}`);
  const trackIds = r.tracks.map(([name, secs]) => {
    const id = demoId(`track:${r.artist}:${name}`);
    DEMO_TRACKS.set(id, { id, name, durationMs: secs * 1000, albumId });
    return id;
  });
  DEMO_ALBUMS.push({
    id: albumId,
    name: r.album,
    releaseDate: r.year,
    artistId: demoId(`artist:${r.artist}`),
    artistName: r.artist,
    imageUrl: cover(r.colour, r.album),
    trackIds,
  });
}

export const demoAlbum = (id: string) => DEMO_ALBUMS.find((a) => a.id === id);

/** The four demo friends you can sign in as. */
export const DEMO_FRIENDS = [
  { id: "demo-sasha", name: "Sasha" },
  { id: "demo-robin", name: "Robin" },
  { id: "demo-jo", name: "Jo" },
  { id: "demo-kit", name: "Kit" },
] as const;
