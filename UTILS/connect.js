import crypto from "crypto";
import { MongoClient } from "mongodb";
import { decryptData } from "./encrypt";

const options = {
  maxPoolSize: 10,
  socketTimeoutMS: 30000,
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 5000,
};

let client;
let lastConnectionTime = 0;
const TTL = 5 * 60 * 1000; // 5 minutes

async function connect() {
  const rawUri = String(process.env.MONGODB_URI || "").trim();
  if (!rawUri) {
    throw new Error("MONGODB_URI environment variable is required");
  }
  let resolvedUri = rawUri;
  if (!/^mongodb(\+srv)?:\/\//i.test(rawUri)) {
    const ENCRYPTION_KEY = crypto
      .createHash("sha256")
      .update(process.env.SEK)
      .digest();
    resolvedUri = decryptData(rawUri, ENCRYPTION_KEY);
  }

  const now = Date.now();
  const isStale = !client || now - lastConnectionTime > TTL;

  if (isStale) {
    if (client) {
      try {
        await client.close();
      } catch (err) {
        console.error("Error closing stale MongoDB client:", err);
      }
    }

    try {
      client = new MongoClient(resolvedUri, options);
      await client.connect();
      lastConnectionTime = now;
      // Connection successful
    } catch (err) {
      console.error("❌ Failed to connect to MongoDB:", err);
      throw err;
    }
  }

  return client;
}

export default connect;
