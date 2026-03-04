import { User } from '../models/User';

export class BackupService {
  static async exportDatabase(): Promise<{ jsonData: string; count: number }> {
    const users = await User.find({}).lean();
    const jsonData = JSON.stringify(users, null, 2);
    return { jsonData, count: users.length };
  }
}
