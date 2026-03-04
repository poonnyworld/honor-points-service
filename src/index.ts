import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import { Client, GatewayIntentBits } from 'discord.js';
import { connectDB } from './utils/connectDB';
import pointsRoutes from './routes/points';
import { createBackupRouter } from './routes/backup';
import { BackupSchedulerService } from './services/BackupSchedulerService';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const backupScheduler = new BackupSchedulerService();
app.use('/api', pointsRoutes);
app.use('/api', createBackupRouter(backupScheduler));

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'honor-points-service' });
});

const PORT = Number(process.env.PORT) || 3001;

async function main() {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`[HonorPoints] API listening on port ${PORT}`);
  });

  const token = process.env.DISCORD_TOKEN;
  const backupChannelId = process.env.BACKUP_DATABASE_CHANNEL_ID;
  if (token && backupChannelId && /^\d{17,19}$/.test(backupChannelId)) {
    const client = new Client({ intents: [GatewayIntentBits.Guilds] });
    client.once('ready', () => {
      console.log(`[HonorPoints] Discord logged in as ${client.user?.tag}`);
      backupScheduler.start(client);
    });
    client.login(token).catch((err) => {
      console.error('[HonorPoints] Discord login failed:', err);
    });
  } else {
    console.log('[HonorPoints] DISCORD_TOKEN or BACKUP_DATABASE_CHANNEL_ID not set — backup scheduler disabled.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
