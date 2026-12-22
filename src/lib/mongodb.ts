import { MongoClient } from "mongodb";

if (!process.env.MONGODB_URI) {
  console.warn('Missing environment variable: "MONGODB_URI". MongoDB connection will fail.');
}

const uri = process.env.MONGODB_URI || "mongodb://localhost:27017";
const g = global as typeof globalThis & { _mongoClientPromise?: Promise<MongoClient> | null };

/** One shared client. A failed connect (e.g. a DNS blip) is forgotten, so the next request tries again
 *  instead of every later request failing until the server restarts. */
export default function getClient(): Promise<MongoClient> {
  if (!g._mongoClientPromise) {
    g._mongoClientPromise = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 }).connect().catch(err => {
      g._mongoClientPromise = null;
      throw err;
    });
  }
  return g._mongoClientPromise;
}
