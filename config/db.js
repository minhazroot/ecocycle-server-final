import mongoose from "mongoose";
import { MongoClient } from "mongodb";
export let authClient;
export let authDb;
export default async function connectDB() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required");
  const dbName = process.env.MONGODB_DB || "ecocycleDB";
  await mongoose.connect(process.env.MONGODB_URI, { dbName });
  authClient = new MongoClient(process.env.MONGODB_URI);
  await authClient.connect();
  authDb = authClient.db(dbName);
  await authDb
    .collection("user")
    .createIndex({ email: 1 }, { unique: true, name: "user_email_uidx" });
  console.log("MongoDB Connected");
}
export async function disconnectDB() {
  await Promise.all([mongoose.disconnect(), authClient?.close()]);
}
