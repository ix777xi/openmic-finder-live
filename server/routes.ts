import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { runAllFeeds, seedCuratedData } from "./feeds";
import { insertOpenMicSchema, insertApiKeySchema } from "@shared/schema";

// Feed scheduler state
let feedInterval: ReturnType<typeof setInterval> | null = null;
let feedRunning = false;
let lastFeedResult: any = null;
let feedIntervalMs = 30000; // 30 seconds default

export function registerRoutes(server: Server, app: Express) {
  // Seed curated data on startup
  seedCuratedData();

  // ─── OPEN MICS ────────────────────────────────────
  app.get("/api/mics", (_req, res) => {
    const mics = storage.getActiveOpenMics();
    res.json(mics);
  });

  app.get("/api/mics/all", (_req, res) => {
    const mics = storage.getAllOpenMics();
    res.json(mics);
  });

  // Add a new mic manually
  app.post("/api/mics", (req, res) => {
    try {
      const data = insertOpenMicSchema.parse(req.body);
      const mic = storage.upsertOpenMic(data);
      res.json(mic);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // ─── FEED STATUS ──────────────────────────────────
  app.get("/api/feeds/status", (_req, res) => {
    const logs = storage.getRecentFeedLogs(30);
    const activeMics = storage.getActiveOpenMics().length;

    // Group latest log per source
    const sourceStatus: Record<string, any> = {};
    for (const log of logs) {
      if (!sourceStatus[log.source]) {
        sourceStatus[log.source] = log;
      }
    }

    res.json({
      isRunning: feedInterval !== null,
      isFetching: feedRunning,
      intervalMs: feedIntervalMs,
      lastResult: lastFeedResult,
      activeMics,
      sourceStatus,
      recentLogs: logs.slice(0, 20),
    });
  });

  // Trigger a manual feed run
  app.post("/api/feeds/run", async (_req, res) => {
    if (feedRunning) {
      return res.json({ status: "already_running" });
    }
    feedRunning = true;
    try {
      lastFeedResult = await runAllFeeds();
      res.json({ status: "complete", result: lastFeedResult });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    } finally {
      feedRunning = false;
    }
  });

  // Start/stop the auto-refresh scheduler
  app.post("/api/feeds/scheduler", (req, res) => {
    const { action, intervalMs } = req.body;

    if (action === "start") {
      if (feedInterval) clearInterval(feedInterval);
      if (intervalMs && intervalMs >= 10000) feedIntervalMs = intervalMs;

      feedInterval = setInterval(async () => {
        if (feedRunning) return;
        feedRunning = true;
        try {
          lastFeedResult = await runAllFeeds();
        } catch (err) {
          console.error("Feed error:", err);
        } finally {
          feedRunning = false;
        }
      }, feedIntervalMs);

      res.json({ status: "started", intervalMs: feedIntervalMs });
    } else if (action === "stop") {
      if (feedInterval) {
        clearInterval(feedInterval);
        feedInterval = null;
      }
      res.json({ status: "stopped" });
    } else {
      res.status(400).json({ error: "action must be 'start' or 'stop'" });
    }
  });

  // ─── FEED LOGS ────────────────────────────────────
  app.get("/api/feeds/logs", (_req, res) => {
    const logs = storage.getRecentFeedLogs(50);
    res.json(logs);
  });

  // ─── API KEYS ─────────────────────────────────────
  app.get("/api/keys", (_req, res) => {
    const services = ["eventbrite", "songkick"];
    const keys = services.map(s => {
      const k = storage.getApiKey(s);
      return {
        service: s,
        configured: !!k,
        // Mask the key for display
        maskedKey: k ? k.apiKey.substring(0, 6) + "..." + k.apiKey.substring(k.apiKey.length - 4) : null,
      };
    });
    res.json(keys);
  });

  app.post("/api/keys", (req, res) => {
    const { service, apiKey } = req.body;
    if (!service || !apiKey) {
      return res.status(400).json({ error: "service and apiKey required" });
    }
    const key = storage.setApiKey(service, apiKey);
    res.json({ service: key.service, configured: true });
  });

  // ─── STATS ────────────────────────────────────────
  app.get("/api/stats", (_req, res) => {
    const mics = storage.getActiveOpenMics();
    const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
    const today = days[new Date().getDay()];

    const byDay: Record<string, number> = {};
    const byType: Record<string, number> = {};
    const bySource: Record<string, number> = {};
    const cities = new Set<string>();

    for (const m of mics) {
      byDay[m.day] = (byDay[m.day] || 0) + 1;
      byType[m.type] = (byType[m.type] || 0) + 1;
      bySource[m.source] = (bySource[m.source] || 0) + 1;
      cities.add(m.city);
    }

    const tonight = mics.filter(m => m.day === today).length;
    const closest = mics.reduce((min, m) => {
      if (m.distance && m.distance < min) return m.distance;
      return min;
    }, 999);

    res.json({
      total: mics.length,
      tonight,
      thisWeek: mics.filter(m => m.day !== "Monthly" && m.day !== "Varies" && m.day !== "Weekly").length,
      cities: cities.size,
      closest,
      byDay,
      byType,
      bySource,
    });
  });

  // Auto-start the feed scheduler on boot
  feedInterval = setInterval(async () => {
    if (feedRunning) return;
    feedRunning = true;
    try {
      lastFeedResult = await runAllFeeds();
    } catch (err) {
      console.error("Feed error:", err);
    } finally {
      feedRunning = false;
    }
  }, feedIntervalMs);

  // Run initial feed immediately
  setTimeout(async () => {
    feedRunning = true;
    try {
      lastFeedResult = await runAllFeeds();
    } catch (err) {
      console.error("Initial feed error:", err);
    } finally {
      feedRunning = false;
    }
  }, 2000);

  console.log(`Feed scheduler started (every ${feedIntervalMs / 1000}s)`);
}
