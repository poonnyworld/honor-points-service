import mongoose, { Document, Schema } from 'mongoose';

export interface IUser extends Document {
  userId: string;
  username: string;
  honorPoints: number;
  lastMessageDate: Date;
  dailyPoints: number;
  lastMessagePointsReset: Date;
  dailyMessageCount: number;
  lastDailyReset: Date;
  dailyCheckinStreak: number;
  lastCheckinDate: Date;
  dailyLuckyDrawCount: number;
  lastLuckyDrawDate: Date;
  honorPointsAtMonthStart: number;
  lastMonthlySnapshotAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const UserSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    username: { type: String, required: true },
    honorPoints: { type: Number, default: 0 },
    lastMessageDate: { type: Date, default: Date.now },
    dailyPoints: { type: Number, default: 0 },
    lastMessagePointsReset: { type: Date, default: Date.now },
    dailyMessageCount: { type: Number, default: 0 },
    lastDailyReset: { type: Date, default: Date.now },
    dailyCheckinStreak: { type: Number, default: 0 },
    lastCheckinDate: { type: Date, default: new Date(0) },
    dailyLuckyDrawCount: { type: Number, default: 0 },
    lastLuckyDrawDate: { type: Date, default: new Date(0) },
    honorPointsAtMonthStart: { type: Number, default: 0 },
    lastMonthlySnapshotAt: { type: Date, default: new Date(0) },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', UserSchema);
