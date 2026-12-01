import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  displayName: text("display_name").notNull(),
  bio: text("bio").notNull().default(""),
  musicEra: text("music_era").notNull().default("2010s"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const groups = sqliteTable("groups", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  purpose: text("purpose").notNull(),
  theme: text("theme").notNull(),
  mainColor: text("main_color"),
  accentColor: text("accent_color"),
  inviteCode: text("invite_code").notNull().unique(),
  ownerId: text("owner_id").notNull().references(() => users.id),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const memberships = sqliteTable("memberships", {
  id: text("id").primaryKey(),
  groupId: text("group_id").notNull().references(() => groups.id),
  userId: text("user_id").notNull().references(() => users.id),
  role: text("role").notNull().default("member"),
  joinedAt: integer("joined_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("membership_group_user").on(table.groupId, table.userId)]);

export const favorites = sqliteTable("favorites", {
  id: text("id").primaryKey(),
  groupId: text("group_id").notNull().references(() => groups.id),
  userId: text("user_id").notNull().references(() => users.id),
  artistName: text("artist_name").notNull(),
  artistKey: text("artist_key").notNull(),
  trackName: text("track_name").notNull(),
  trackKey: text("track_key").notNull(),
  albumName: text("album_name").notNull().default(""),
  artworkUrl: text("artwork_url").notNull().default(""),
  youtubeUrl: text("youtube_url").notNull().default(""),
  playbackUrl: text("playback_url").notNull().default(""),
  comment: text("comment").notNull().default(""),
  provider: text("provider").notNull().default("manual"),
  providerArtistId: text("provider_artist_id"),
  providerTrackId: text("provider_track_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  uniqueIndex("favorite_user_artist").on(table.groupId, table.userId, table.artistKey),
  uniqueIndex("favorite_user_track").on(table.groupId, table.userId, table.trackKey),
]);
