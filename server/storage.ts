import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq, and, desc } from "drizzle-orm";
import { openMics, feedLog, apiKeys, type OpenMic, type InsertOpenMic, type FeedLog, type InsertFeedLog, type ApiKey, type InsertApiKey } from "@shared/schema";

const sqlite = new Database("data.db");
sqlite.pragma("journal_mode = WAL");

// Create tables on startup — required for ephemeral filesystems (Railway, etc.)
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS open_mics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    venue TEXT NOT NULL,
    city TEXT NOT NULL,
    address TEXT,
    lat REAL,
    lng REAL,
    day TEXT NOT NULL,
    time TEXT,
    type TEXT NOT NULL,
    details TEXT,
    signup TEXT,
    link TEXT,
    link_text TEXT,
    distance REAL,
    source TEXT NOT NULL,
    source_id TEXT,
    last_seen TEXT,
    is_active INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS feed_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    status TEXT NOT NULL,
    events_found INTEGER DEFAULT 0,
    new_events INTEGER DEFAULT 0,
    message TEXT,
    timestamp TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    service TEXT NOT NULL UNIQUE,
    api_key TEXT NOT NULL
  );
`);

console.log("Database tables ensured");

export const db = drizzle(sqlite);

export interface IStorage {
  // Open Mics
  getAllOpenMics(): OpenMic[];
  getActiveOpenMics(): OpenMic[];
  getOpenMicBySourceId(source: string, sourceId: string): OpenMic | undefined;
  upsertOpenMic(mic: InsertOpenMic): OpenMic;
  deactivateOldMics(source: string, cutoffDate: string): void;

  // Feed Log
  addFeedLog(log: InsertFeedLog): FeedLog;
  getRecentFeedLogs(limit: number): FeedLog[];

  // API Keys
  getApiKey(service: string): ApiKey | undefined;
  setApiKey(service: string, key: string): ApiKey;
}

export class SqliteStorage implements IStorage {
  getAllOpenMics(): OpenMic[] {
    return db.select().from(openMics).all();
  }

  getActiveOpenMics(): OpenMic[] {
    return db.select().from(openMics).where(eq(openMics.isActive, 1)).all();
  }

  getOpenMicBySourceId(source: string, sourceId: string): OpenMic | undefined {
    return db.select().from(openMics)
      .where(and(eq(openMics.source, source), eq(openMics.sourceId, sourceId)))
      .get();
  }

  upsertOpenMic(mic: InsertOpenMic): OpenMic {
    if (mic.sourceId) {
      const existing = this.getOpenMicBySourceId(mic.source, mic.sourceId);
      if (existing) {
        db.update(openMics)
          .set({ ...mic, isActive: 1 })
          .where(eq(openMics.id, existing.id))
          .run();
        return db.select().from(openMics).where(eq(openMics.id, existing.id)).get()!;
      }
    }
    return db.insert(openMics).values(mic).returning().get();
  }

  deactivateOldMics(source: string, cutoffDate: string): void {
    // Don't deactivate curated mics
    if (source === "curated") return;
    // Mark as inactive if last seen before cutoff
    const mics = db.select().from(openMics)
      .where(eq(openMics.source, source))
      .all();
    for (const mic of mics) {
      if (mic.lastSeen && mic.lastSeen < cutoffDate) {
        db.update(openMics).set({ isActive: 0 }).where(eq(openMics.id, mic.id)).run();
      }
    }
  }

  addFeedLog(log: InsertFeedLog): FeedLog {
    return db.insert(feedLog).values(log).returning().get();
  }

  getRecentFeedLogs(limit: number): FeedLog[] {
    return db.select().from(feedLog).orderBy(desc(feedLog.timestamp)).limit(limit).all();
  }

  getApiKey(service: string): ApiKey | undefined {
    return db.select().from(apiKeys).where(eq(apiKeys.service, service)).get();
  }

  setApiKey(service: string, key: string): ApiKey {
    const existing = this.getApiKey(service);
    if (existing) {
      db.update(apiKeys).set({ apiKey: key }).where(eq(apiKeys.id, existing.id)).run();
      return db.select().from(apiKeys).where(eq(apiKeys.id, existing.id)).get()!;
    }
    return db.insert(apiKeys).values({ service, apiKey: key }).returning().get();
  }
}

export const storage = new SqliteStorage();
