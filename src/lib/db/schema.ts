import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  spotifyUserId: text("spotify_user_id").notNull().unique(),
  displayName: text("display_name").notNull(),
  avatarUrl: text("avatar_url"),
  homeArea: text("home_area"),
  gigRadiusKm: integer("gig_radius_km"),
  createdAt: createdAt(),
});

/** Refresh tokens are encrypted before they reach this table (see lib/crypto.ts). */
export const spotifyTokens = pgTable("spotify_tokens", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  refreshTokenEnc: text("refresh_token_enc").notNull(),
  accessToken: text("access_token"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  scopes: text("scopes").notNull(),
});

export const groups = pgTable("groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  inviteCode: text("invite_code").notNull().unique(),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
});

export const memberRole = pgEnum("member_role", ["owner", "member"]);

export const groupMembers = pgTable(
  "group_members",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: memberRole("role").notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    /** When they last opened the Crate, for "since you were last here". */
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] })],
);

export const itemKind = pgEnum("item_kind", ["track", "album", "artist"]);

/** Cache of Spotify catalogue data, so the feed never calls Spotify. */
export const spotifyItems = pgTable("spotify_items", {
  spotifyId: text("spotify_id").primaryKey(),
  kind: itemKind("kind").notNull(),
  name: text("name").notNull(),
  artistNames: text("artist_names").array().notNull(),
  artistIds: text("artist_ids").array().notNull(),
  imageUrl: text("image_url"),
  durationMs: integer("duration_ms"),
  releaseDate: text("release_date"),
  /** Albums only: every track on the album, in order. */
  trackIds: text("track_ids").array(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  groupId: uuid("group_id")
    .notNull()
    .references(() => groups.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  isFestival: boolean("is_festival").notNull().default(false),
});

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/**
 * Short voice notes (up to a minute). The audio is kept in Postgres for now (`data`): a minute is
 * well under 1 MB, so the free database holds hundreds. `storagePath` is for moving them to file
 * storage later; it is "db" while the audio lives here.
 */
export const voiceNotes = pgTable("voice_notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  storagePath: text("storage_path").notNull(),
  mimeType: text("mime_type").notNull().default("audio/webm"),
  data: bytea("data"),
  durationSeconds: integer("duration_seconds").notNull(),
  createdAt: createdAt(),
});

export const dropKind = pgEnum("drop_kind", ["songs", "album"]);

/** A share in the Crate: one album, one song, or up to 5 songs by one artist. */
export const recommendations = pgTable(
  "recommendations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    fromUserId: uuid("from_user_id")
      .notNull()
      .references(() => users.id),
    kind: dropKind("kind").notNull(),
    reasonText: text("reason_text"),
    voiceNoteId: uuid("voice_note_id").references(() => voiceNotes.id),
    totalDurationMs: integer("total_duration_ms").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("recommendations_group_created").on(t.groupId, t.createdAt)],
);

export const recommendationItems = pgTable(
  "recommendation_items",
  {
    recommendationId: uuid("recommendation_id")
      .notNull()
      .references(() => recommendations.id, { onDelete: "cascade" }),
    spotifyId: text("spotify_id")
      .notNull()
      .references(() => spotifyItems.spotifyId),
    position: integer("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.recommendationId, t.position] })],
);

export const recommendationCategories = pgTable(
  "recommendation_categories",
  {
    recommendationId: uuid("recommendation_id")
      .notNull()
      .references(() => recommendations.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.recommendationId, t.categoryId] })],
);

export const recipientStatus = pgEnum("recipient_status", ["waiting", "listened", "later"]);
export const detectedBy = pgEnum("detected_by", ["spotify", "manual"]);

export const recipients = pgTable(
  "recipients",
  {
    recommendationId: uuid("recommendation_id")
      .notNull()
      .references(() => recommendations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: recipientStatus("status").notNull().default("waiting"),
    listenedAt: timestamp("listened_at", { withTimezone: true }),
    detectedBy: detectedBy("detected_by"),
    heardBefore: boolean("heard_before"),
  },
  (t) => [primaryKey({ columns: [t.recommendationId, t.userId] }), index("recipients_user_status").on(t.userId, t.status)],
);

export const reaction = pgEnum("reaction", ["loved", "liked", "not_for_me"]);

export const feedback = pgTable("feedback", {
  id: uuid("id").primaryKey().defaultRandom(),
  recommendationId: uuid("recommendation_id")
    .notNull()
    .references(() => recommendations.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  reaction: reaction("reaction"),
  rating: integer("rating"),
  favouriteTrackId: text("favourite_track_id"),
  comment: text("comment"),
  voiceNoteId: uuid("voice_note_id").references(() => voiceNotes.id),
  replyToId: uuid("reply_to_id"),
  createdAt: createdAt(),
});

export const playlistKind = pgEnum("playlist_kind", ["to_listen", "hotlist", "sunday_mix"]);

/** Playlists the app made and keeps in sync, in each person's own Spotify. */
export const playlists = pgTable(
  "playlists",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    kind: playlistKind("kind").notNull(),
    spotifyPlaylistId: text("spotify_playlist_id").notNull(),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("playlists_user_group_kind").on(t.userId, t.groupId, t.kind)],
);

/** Every play the app has seen, from recently played. Spotify keeps only the last 50. */
export const listeningEvents = pgTable(
  "listening_events",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    trackId: text("track_id").notNull(),
    albumId: text("album_id"),
    artistIds: text("artist_ids").array().notNull(),
    playedAt: timestamp("played_at", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.playedAt] }), index("listening_events_user_track").on(t.userId, t.trackId)],
);

/** Baseline of what someone already knows, captured at sign-up and refreshed daily. */
export const topItems = pgTable("top_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  kind: itemKind("kind").notNull(),
  timeRange: text("time_range").notNull(),
  rank: integer("rank").notNull(),
  spotifyId: text("spotify_id").notNull(),
  capturedAt: timestamp("captured_at", { withTimezone: true }).notNull().defaultNow(),
});

export const hotlistPicks = pgTable("hotlist_picks", {
  id: uuid("id").primaryKey().defaultRandom(),
  groupId: uuid("group_id")
    .notNull()
    .references(() => groups.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  trackId: text("track_id").notNull(),
  reason: text("reason"),
  /** The track's main artist, so the same artist isn't suggested twice. */
  artistId: text("artist_id"),
  /** Null while it is only a suggestion; set when the person taps yes. */
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  /** Set when the person says "not this one". */
  dismissedAt: timestamp("dismissed_at", { withTimezone: true }),
  suggestedAt: createdAt(),
  extra: jsonb("extra"),
});

/** One Sunday Mix per group per week (UK weeks, labelled by their Monday). */
export const sundayMixes = pgTable(
  "sunday_mixes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    weekStart: text("week_start").notNull(),
    /** MixEntry[]: each track and where it came from. */
    entries: jsonb("entries").notNull(),
    recap: jsonb("recap").notNull(),
    builtAt: timestamp("built_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sunday_mixes_group_week").on(t.groupId, t.weekStart)],
);

/** A festival someone in the group is going to. Lineups are pasted in and matched to Spotify artists. */
export const festivals = pgTable("festivals", {
  id: uuid("id").primaryKey().defaultRandom(),
  groupId: uuid("group_id")
    .notNull()
    .references(() => groups.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  startsOn: text("starts_on"),
  place: text("place"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
});

export const festivalActs = pgTable(
  "festival_acts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    festivalId: uuid("festival_id")
      .notNull()
      .references(() => festivals.id, { onDelete: "cascade" }),
    /** As written on the lineup. */
    name: text("name").notNull(),
    /** Null when no Spotify artist matched the name exactly. */
    spotifyArtistId: text("spotify_artist_id"),
    position: integer("position").notNull(),
  },
  (t) => [index("festival_acts_festival").on(t.festivalId)],
);

/** Who is going. Each person can have their own "getting to know the lineup" playlist. */
export const festivalMembers = pgTable(
  "festival_members",
  {
    festivalId: uuid("festival_id")
      .notNull()
      .references(() => festivals.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    spotifyPlaylistId: text("spotify_playlist_id"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.festivalId, t.userId] })],
);
