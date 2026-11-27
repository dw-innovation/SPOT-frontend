import { Db } from "mongodb";

import mongoClientPromise from "./mongoClient";

type Env = Record<string, string | undefined>;

let indexesEnsured = false;

// The app's database, on the one shared client (lib/mongoClient.ts).
export async function connectToDatabase(): Promise<Db> {
  const client = await mongoClientPromise();
  return client.db(process.env.MONGODB_DBNAME);
}

/**
 * Days from a retention setting: a positive number, or undefined when the
 * setting is unset or empty (records are kept, as before). Zero, negative or
 * unreadable values are refused (logged): a TTL of 0 would delete every
 * record about a minute after it is written.
 */
export const ttlDays = (name: string, env: Env = process.env): number | undefined => {
  const raw = env[name]?.trim();
  if (!raw) return undefined;
  const days = Number(raw);
  if (!Number.isFinite(days) || days <= 0) {
    console.error(`${name}=${raw} is not a number of days above 0; records are kept`);
    return undefined;
  }
  return days;
};

/**
 * A TTL index: MongoDB deletes a document `days` after its `field` (a date).
 * A changed number of days is applied with collMod (createIndex alone fails
 * with IndexOptionsConflict and the old expiry would silently stay).
 */
export async function ensureTtlIndex(
  db: Db,
  collection: string,
  field: string,
  days: number
): Promise<void> {
  const name = `${field}_ttl`;
  // at least a second: 0 would delete each record as soon as it is written
  const expireAfterSeconds = Math.max(1, Math.round(days * 86_400));
  try {
    await db.collection(collection).createIndex({ [field]: 1 }, { name, expireAfterSeconds });
  } catch (e) {
    const code = (e as { code?: number }).code;
    // 85 IndexOptionsConflict, 86 IndexKeySpecsConflict: the index exists
    // with another expiry.
    if (code !== 85 && code !== 86) throw e;
    await db.command({ collMod: collection, index: { name, expireAfterSeconds } });
  }
}

/**
 * Days a share link (a saved session) works (FE2): 30 unless SESSION_TTL_DAYS
 * says otherwise; "keep" (or "never", "off") keeps them, as before.
 */
export const DEFAULT_SESSION_TTL_DAYS = 30;

export const sessionTtlDays = (env: Env = process.env): number | undefined => {
  const raw = env.SESSION_TTL_DAYS?.trim().toLowerCase();
  if (!raw) return DEFAULT_SESSION_TTL_DAYS;
  if (["keep", "never", "off"].includes(raw)) return undefined;
  return ttlDays("SESSION_TTL_DAYS", env) ?? DEFAULT_SESSION_TTL_DAYS;
};

/** Whether a stored session has expired (its link no longer works), by its save date. */
export const sessionExpired = (
  savedAt: Date | string | undefined,
  now: Date = new Date(),
  env: Env = process.env
): boolean => {
  const days = sessionTtlDays(env);
  if (days === undefined || !savedAt) return false;
  const saved = new Date(savedAt).getTime();
  return Number.isFinite(saved) && now.getTime() - saved > days * 86_400_000;
};

// What each collection's retention setting deletes by (INF38, INF29, FE33).
// Unset keeps the documents, as before: a decision for the team.
export const RETENTION = [
  { setting: "ERROR_RECORD_TTL_DAYS", collection: "errors", field: "date" },
  // A share link stops working when its session expires (INF29, FE2: 30 days
  // by default, sessionTtlDays).
  { setting: "SESSION_TTL_DAYS", collection: "sessions", field: "date" },
  // The request log (FE33).
  { setting: "REQUEST_LOG_TTL_DAYS", collection: "requests", field: "date" },
] as const;

// Create the indexes the analytics dashboard queries against, and the TTL
// indexes of the retention settings (idempotent, once per server instance).
export async function ensureIndexes(db: Db, env: Env = process.env): Promise<void> {
  if (indexesEnsured) return;
  indexesEnsured = true;

  await db
    .collection("errors")
    .createIndexes([
      { key: { date: -1 } },
      { key: { errorType: 1, date: -1 } },
      { key: { severity: 1, date: -1 } },
      // The per-user limit of /api/trackError (FE13).
      { key: { userId: 1, date: -1 } },
    ])
    .catch((e) => console.error("ensureIndexes failed:", e));
  await db
    .collection("requests")
    .createIndexes([{ key: { date: -1 } }, { key: { path: 1, date: -1 } }])
    .catch((e) => console.error("ensureIndexes failed:", e));

  for (const { setting, collection, field } of RETENTION) {
    const days = setting === "SESSION_TTL_DAYS" ? sessionTtlDays(env) : ttlDays(setting, env);
    if (days === undefined) continue;
    await ensureTtlIndex(db, collection, field, days).catch((e) =>
      console.error(`${setting}: the TTL index on ${collection}.${field} failed:`, e)
    );
  }
}

/** For tests: forget that the indexes were made. */
export const resetIndexesForTests = () => {
  indexesEnsured = false;
};
