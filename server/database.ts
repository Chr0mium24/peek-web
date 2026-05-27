import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Database } from "bun:sqlite";
import { databasePath } from "./config";
import {
  clamp,
  defaultDeviceSettings,
  type DeviceSettings,
  type DeviceSlot,
  type InteractionStats
} from "../src/shared";

interface SettingRow {
  key: keyof DeviceSettings;
  value: string;
}

interface BucketRow {
  bucketStart: number;
  count: number;
}

const bucketMinutes = 5;
const bucketMs = bucketMinutes * 60 * 1000;

mkdirSync(dirname(databasePath), { recursive: true });

const db = new Database(databasePath);

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS interaction_buckets (
    slot TEXT NOT NULL,
    bucket_start INTEGER NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (slot, bucket_start)
  );
  CREATE INDEX IF NOT EXISTS idx_interaction_buckets_bucket_start
    ON interaction_buckets(bucket_start);
  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);

const insertInteraction = db.query(`
  INSERT INTO interaction_buckets (slot, bucket_start, count, updated_at)
  VALUES (?, ?, 1, ?)
  ON CONFLICT(slot, bucket_start) DO UPDATE SET
    count = count + 1,
    updated_at = excluded.updated_at
`);

const selectSettings = db.query("SELECT key, value FROM app_settings");
const upsertSetting = db.query(`
  INSERT INTO app_settings (key, value, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET
    value = excluded.value,
    updated_at = excluded.updated_at
`);
const selectBucketRows = db.query(`
  SELECT bucket_start AS bucketStart, SUM(count) AS count
  FROM interaction_buckets
  WHERE bucket_start >= ? AND bucket_start < ?
  GROUP BY bucket_start
  ORDER BY bucket_start ASC
`);
const selectTotal = db.query(`
  SELECT COALESCE(SUM(count), 0) AS count
  FROM interaction_buckets
  WHERE bucket_start >= ? AND bucket_start < ?
`);

export function recordInteraction(slot: DeviceSlot, at = Date.now()) {
  insertInteraction.run(slot, floorToBucket(at), at);
}

export function getSettings(): DeviceSettings {
  const settings = defaultDeviceSettings();

  for (const row of selectSettings.all() as SettingRow[]) {
    if (row.key in settings) {
      settings[row.key] = Number(row.value);
    }
  }

  return normalizeSettings(settings);
}

export function updateSettings(patch: Partial<DeviceSettings>): DeviceSettings {
  const next = normalizeSettings({ ...getSettings(), ...patch });
  const now = Date.now();

  for (const [key, value] of Object.entries(next) as Array<[keyof DeviceSettings, number]>) {
    upsertSetting.run(key, String(value), now);
  }

  return next;
}

export function getInteractionStats(now = Date.now()): InteractionStats {
  const dayStart = startOfLocalDay(now);
  const dayEnd = dayStart + 24 * 60 * 60 * 1000;
  const weekStart = startOfLocalWeek(now);

  const rows = selectBucketRows.all(dayStart, dayEnd) as BucketRow[];
  const rowMap = new Map(rows.map((row) => [row.bucketStart, Number(row.count)]));
  const buckets = Array.from({ length: (dayEnd - dayStart) / bucketMs }, (_, index) => {
    const bucketStart = dayStart + index * bucketMs;
    return {
      bucketStart,
      count: rowMap.get(bucketStart) ?? 0
    };
  });

  const days = Array.from({ length: 7 }, (_, index) => {
    const start = weekStart + index * 24 * 60 * 60 * 1000;
    const end = start + 24 * 60 * 60 * 1000;
    return {
      date: dateKey(start),
      count: sumBetween(start, end)
    };
  });

  return {
    today: {
      date: dateKey(dayStart),
      bucketMinutes,
      total: buckets.reduce((total, bucket) => total + bucket.count, 0),
      buckets
    },
    week: {
      startsAt: weekStart,
      total: days.reduce((total, day) => total + day.count, 0),
      days
    }
  };
}

function normalizeSettings(settings: DeviceSettings): DeviceSettings {
  return {
    sleepStartMinutes: clamp(Math.round(settings.sleepStartMinutes), 0, 1439),
    sleepEndMinutes: clamp(Math.round(settings.sleepEndMinutes), 0, 1439),
    sensorThresholdDeg: clamp(Math.round(settings.sensorThresholdDeg), 15, 75),
    motorStrength: clamp(Number(settings.motorStrength), 0, 1)
  };
}

function floorToBucket(timestamp: number) {
  return Math.floor(timestamp / bucketMs) * bucketMs;
}

function startOfLocalDay(timestamp: number) {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function startOfLocalWeek(timestamp: number) {
  const dayStart = startOfLocalDay(timestamp);
  const day = new Date(dayStart).getDay();
  const mondayOffset = (day + 6) % 7;
  return dayStart - mondayOffset * 24 * 60 * 60 * 1000;
}

function sumBetween(start: number, end: number) {
  const row = selectTotal.get(start, end) as { count: number };
  return Number(row.count);
}

function dateKey(timestamp: number) {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
