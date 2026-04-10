import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const openMics = sqliteTable("open_mics", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  venue: text("venue").notNull(),
  city: text("city").notNull(),
  address: text("address"),
  lat: real("lat"),
  lng: real("lng"),
  day: text("day").notNull(),
  time: text("time"),
  type: text("type").notNull(), // Music, Comedy, Mixed, Poetry
  details: text("details"),
  signup: text("signup"),
  link: text("link"),
  linkText: text("link_text"),
  distance: real("distance"),
  source: text("source").notNull(), // curated, eventbrite, songkick, web
  sourceId: text("source_id"), // external unique ID for dedup
  lastSeen: text("last_seen"), // ISO timestamp of last verification
  isActive: integer("is_active").default(1),
});

export const feedLog = sqliteTable("feed_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  source: text("source").notNull(),
  status: text("status").notNull(), // success, error
  eventsFound: integer("events_found").default(0),
  newEvents: integer("new_events").default(0),
  message: text("message"),
  timestamp: text("timestamp").notNull(),
});

export const apiKeys = sqliteTable("api_keys", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  service: text("service").notNull().unique(),
  apiKey: text("api_key").notNull(),
});

export const insertOpenMicSchema = createInsertSchema(openMics).omit({ id: true });
export const insertFeedLogSchema = createInsertSchema(feedLog).omit({ id: true });
export const insertApiKeySchema = createInsertSchema(apiKeys).omit({ id: true });

export type OpenMic = typeof openMics.$inferSelect;
export type InsertOpenMic = z.infer<typeof insertOpenMicSchema>;
export type FeedLog = typeof feedLog.$inferSelect;
export type InsertFeedLog = z.infer<typeof insertFeedLogSchema>;
export type ApiKey = typeof apiKeys.$inferSelect;
export type InsertApiKey = z.infer<typeof insertApiKeySchema>;
