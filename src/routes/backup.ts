import { Router, Request, Response } from 'express';
import { BackupSchedulerService } from '../services/BackupSchedulerService';

export function createBackupRouter(backupScheduler: BackupSchedulerService): Router {
  const router = Router();

  function authMiddleware(req: Request, res: Response, next: () => void) {
    const key = req.headers['x-api-key'] || req.headers['authorization']?.replace('Bearer ', '');
    const expected = process.env.API_KEY;
    if (!expected) {
      return res.status(503).json({ success: false, error: 'API_KEY not configured' });
    }
    if (key !== expected) {
      return res.status(401).json({ success: false, error: 'Invalid or missing API key' });
    }
    next();
  }

  router.use(authMiddleware);

  /** POST /api/backup/export – trigger backup ทันที แล้วส่งไปช่อง BACKUP_DATABASE_CHANNEL_ID */
  router.post('/backup/export', async (_req: Request, res: Response) => {
    try {
      const result = await backupScheduler.runBackupNow({ label: 'On-demand' });
      if (result.success) {
        return res.json({ success: true, message: 'Backup sent to channel', count: result.count });
      }
      return res.status(500).json({ success: false, error: result.error ?? 'Backup failed' });
    } catch (e) {
      console.error('[Backup] export error:', e);
      return res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Internal error' });
    }
  });

  return router;
}
