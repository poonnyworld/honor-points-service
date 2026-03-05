import * as cron from 'node-cron';
import { Client, TextChannel, AttachmentBuilder } from 'discord.js';
import { BackupService } from './BackupService';

export class BackupSchedulerService {
  private cronJob: cron.ScheduledTask | null = null;
  private client: Client | null = null;

  public start(client: Client): void {
    this.client = client;
    const channelId = process.env.BACKUP_DATABASE_CHANNEL_ID;
    if (!channelId || !/^\d{17,19}$/.test(channelId)) {
      console.warn('[BackupScheduler] BACKUP_DATABASE_CHANNEL_ID not set or invalid. Scheduled backup disabled.');
      return;
    }
    const intervalMin = this.getIntervalMinutes();
    const cronExpr = intervalMin >= 60 ? '0 * * * *' : `*/${intervalMin} * * * *`;
    this.cronJob = cron.schedule(
      cronExpr,
      () => this.runScheduledBackup(),
      { timezone: 'Asia/Bangkok' }
    );
    console.log(`[BackupScheduler] Started. Backup every ${intervalMin} min (Asia/Bangkok) → channel`, channelId);
  }

  /** อ่าน BACKUP_INTERVAL_MINUTES จาก env; ใช้ได้ 15, 30, 60 (ค่าเริ่มต้น 30 เพื่อไม่ให้หนักเกินไป) */
  private getIntervalMinutes(): number {
    const raw = process.env.BACKUP_INTERVAL_MINUTES;
    if (raw == null || raw === '') return 30;
    const n = parseInt(raw, 10);
    if (n === 15 || n === 30 || n === 60) return n;
    return 30;
  }

  public stop(): void {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob = null;
    }
    this.client = null;
  }

  /** รัน backup ครั้งเดียว (ใช้ทั้ง cron และ API /api/backup/export) คืน Promise ให้รอผลได้ */
  public runBackupNow(options?: { label?: string }): Promise<{ success: boolean; count?: number; error?: string }> {
    const channelId = process.env.BACKUP_DATABASE_CHANNEL_ID;
    const client = this.client;
    const label = options?.label ?? 'Scheduled';
    if (!client || !channelId) {
      return Promise.resolve({ success: false, error: 'Discord client or BACKUP_DATABASE_CHANNEL_ID not ready' });
    }
    console.log(`[BackupScheduler] Running backup (${label})...`);
    return BackupService.exportDatabase()
      .then(({ jsonData, count }) => {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
        const filename = `phantom_backup_${timestamp}.json`;
        const isEmpty = count === 0;
        return client.channels.fetch(channelId).then((ch) => ({ ch, jsonData, filename, count, isEmpty }));
      })
      .then(({ ch, jsonData, filename, count, isEmpty }) => {
        if (!ch?.isTextBased()) {
          console.error('[BackupScheduler] Channel not found or not text channel:', channelId);
          return { success: false, count, error: 'Channel not found' };
        }
        const attachment = new AttachmentBuilder(Buffer.from(jsonData, 'utf-8'), { name: filename });
        const warning = isEmpty
          ? '\n⚠️ **Backup is empty (0 users).** Check `MONGO_URI` on this server.'
          : '';
        const intervalMin = this.getIntervalMinutes();
        const intervalText = intervalMin >= 60 ? 'ทุกชั่วโมง' : `ทุก ${intervalMin} นาที`;
        const content = label === 'On-demand'
          ? `📦 **Database Backup** (Honor Points Service – on-demand)\n\`${filename}\`\n📊 **ข้อมูลล่าสุดจาก DB ตอน export:** ${count} users${warning}`
          : `📦 **Scheduled Database Backup** (Honor Points Service)\n\`${filename}\`\n*${intervalText} (เวลาไทย)*\n📊 **ข้อมูลล่าสุดจาก DB ตอน export:** ${count} users${warning}`;
        return (ch as TextChannel).send({ content, files: [attachment] }).then(() => ({ success: true, count }));
      })
      .then((out) => {
        if (out.success) console.log('[BackupScheduler] ✓ Backup sent to channel', channelId);
        return out;
      })
      .catch((err) => {
        console.error('[BackupScheduler] ❌ Backup failed:', err);
        return { success: false, error: err instanceof Error ? err.message : String(err) };
      });
  }

  /** @deprecated ใช้ runBackupNow() แทน */
  public runScheduledBackup(): void {
    this.runBackupNow({ label: 'Scheduled' });
  }
}
