import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq, and, desc } from "drizzle-orm";
import { openMics, feedLog, apiKeys, type OpenMic, type InsertOpenMic, type FeedLog, type InsertFeedLog, type ApiKey, type InsertApiKey } from "@shared/schema";

const sqlite = new Database("data.db");
sqlite.pragma("journal_mode = WAL");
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
