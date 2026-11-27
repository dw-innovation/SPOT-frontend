import { MongoClient } from "mongodb";

// The one MongoDB client of a server instance (FE21): NextAuth's adapter, the
// error records, the feedback and the sessions all share it. Before, three
// modules kept their own client, each with the driver's default pool of 100
// connections. Cached on globalThis so dev hot reloads reuse it too.
const globalForMongo = globalThis as unknown as {
  _authMongoClient?: Promise<MongoClient>;
};

/** Connections per server instance (MONGODB_MAX_POOL_SIZE, default 10). */
export const maxPoolSize = (env: Record<string, string | undefined> = process.env) => {
  const value = Number(env.MONGODB_MAX_POOL_SIZE);
  return Number.isInteger(value) && value > 0 ? value : 10;
};

const mongoClientPromise = (): Promise<MongoClient> => {
  globalForMongo._authMongoClient ??= MongoClient.connect(
    process.env.MONGODB_URI || "",
    { maxPoolSize: maxPoolSize() }
  ).catch((error) => {
    // A failed connect is not cached: the next request tries again.
    globalForMongo._authMongoClient = undefined;
    throw error;
  });
  return globalForMongo._authMongoClient;
};

export default mongoClientPromise;
