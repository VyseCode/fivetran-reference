import mongoose from "mongoose";

const mongoUri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/fivetran_ref";

declare global {
  // eslint-disable-next-line no-var
  var fivetranMongo: { promise: Promise<typeof mongoose> | null; connection: typeof mongoose | null } | undefined;
}

const cache = global.fivetranMongo ?? { promise: null, connection: null };
global.fivetranMongo = cache;

export async function connectDb() {
  if (cache.connection) return cache.connection;
  if (!cache.promise) {
    cache.promise = mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  }
  try {
    cache.connection = await cache.promise;
    return cache.connection;
  } catch (error) {
    cache.promise = null;
    throw error;
  }
}
