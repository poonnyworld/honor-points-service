import mongoose from 'mongoose';

const MONGODB_CONNECTED = 1;

export async function connectDB(): Promise<void> {
  const mongoURI = process.env.MONGO_URI;
  if (!mongoURI) {
    throw new Error('MONGO_URI is required');
  }
  if (mongoose.connection.readyState === MONGODB_CONNECTED) {
    return;
  }
  await mongoose.connect(mongoURI, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
  });
  console.log('[HonorPoints] MongoDB connected');
}
