import { Db } from "mongodb";

import mongoClientPromise from "./mongoClient";

let indexesEnsured = false;

// The app's database, on the one shared client (lib/mongoClient.ts).
export async function connectToDatabase(): Promise<Db> {
  const client = await mongoClientPromise();
  return client.db(process.env.MONGODB_DBNAME);
}

// Create the indexes the analytics dashboard queries against (idempotent).
export async function ensureIndexes(db: Db): Promise<void> {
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
}
