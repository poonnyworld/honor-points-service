import { Router, Request, Response } from 'express';
import { User } from '../models/User';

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

/** GET /api/users/:userId/points – get balance */
router.get('/users/:userId/points', async (req: Request, res: Response) => {
  try {
    const userId = req.params.userId;
    if (!userId || !/^\d{17,19}$/.test(userId)) {
      return res.status(400).json({ success: false, error: 'Invalid userId' });
    }
    const user = await User.findOne({ userId }).select('userId username honorPoints').lean();
    if (!user) {
      return res.json({ success: true, userId, username: null, honorPoints: 0 });
    }
    res.json({
      success: true,
      userId: user.userId,
      username: user.username,
      honorPoints: user.honorPoints ?? 0,
    });
  } catch (e) {
    console.error('[Points] GET error:', e);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
});

/** POST /api/users/:userId/points/add – add points (atomic $inc) */
router.post('/users/:userId/points/add', async (req: Request, res: Response) => {
  try {
    const userId = req.params.userId;
    const { amount, username } = req.body as { amount?: number; username?: string };
    if (!userId || !/^\d{17,19}$/.test(userId)) {
      return res.status(400).json({ success: false, error: 'Invalid userId' });
    }
    const amt = typeof amount === 'number' && Number.isFinite(amount) && amount > 0
      ? Math.min(Math.floor(amount), Number.MAX_SAFE_INTEGER) : 0;
    if (amt === 0) {
      return res.status(400).json({ success: false, error: 'Invalid amount' });
    }
    const update: Record<string, unknown> = { $inc: { honorPoints: amt } };
    const safeName = (username && typeof username === 'string' && username.length <= 100)
      ? username.substring(0, 100) : 'Unknown';
    update.$set = { username: safeName };
    const user = await User.findOneAndUpdate(
      { userId },
      update,
      { new: true, upsert: true }
    ).select('userId username honorPoints').lean();
    res.json({
      success: true,
      userId: user!.userId,
      username: user!.username,
      honorPoints: user!.honorPoints ?? 0,
    });
  } catch (e) {
    console.error('[Points] ADD error:', e);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
});

/** POST /api/users/:userId/points/deduct – deduct points (atomic $inc negative) */
router.post('/users/:userId/points/deduct', async (req: Request, res: Response) => {
  try {
    const userId = req.params.userId;
    const { amount } = req.body as { amount?: number };
    if (!userId || !/^\d{17,19}$/.test(userId)) {
      return res.status(400).json({ success: false, error: 'Invalid userId' });
    }
    const amt = typeof amount === 'number' && Number.isFinite(amount) && amount > 0
      ? Math.min(Math.floor(amount), Number.MAX_SAFE_INTEGER) : 0;
    if (amt === 0) {
      return res.status(400).json({ success: false, error: 'Invalid amount' });
    }
    const user = await User.findOneAndUpdate(
      { userId, honorPoints: { $gte: amt } },
      { $inc: { honorPoints: -amt } },
      { new: true }
    ).select('userId username honorPoints').lean();
    if (!user) {
      const current = await User.findOne({ userId }).select('honorPoints').lean();
      return res.status(400).json({
        success: false,
        error: 'Insufficient balance',
        currentPoints: current?.honorPoints ?? 0,
      });
    }
    res.json({
      success: true,
      userId: user.userId,
      username: user.username,
      honorPoints: user.honorPoints ?? 0,
    });
  } catch (e) {
    console.error('[Points] DEDUCT error:', e);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
});

/** POST /api/transfer – move points from one user to another (atomic) */
router.post('/transfer', async (req: Request, res: Response) => {
  try {
    const { fromUserId, toUserId, amount } = req.body as {
      fromUserId?: string;
      toUserId?: string;
      amount?: number;
    };
    if (!fromUserId || !/^\d{17,19}$/.test(fromUserId) || !toUserId || !/^\d{17,19}$/.test(toUserId)) {
      return res.status(400).json({ success: false, error: 'Invalid fromUserId or toUserId' });
    }
    if (fromUserId === toUserId) {
      return res.status(400).json({ success: false, error: 'Cannot transfer to self' });
    }
    const amt = typeof amount === 'number' && Number.isFinite(amount) && amount > 0
      ? Math.min(Math.floor(amount), Number.MAX_SAFE_INTEGER) : 0;
    if (amt === 0) {
      return res.status(400).json({ success: false, error: 'Invalid amount' });
    }
    const from = await User.findOneAndUpdate(
      { userId: fromUserId, honorPoints: { $gte: amt } },
      { $inc: { honorPoints: -amt } },
      { new: true }
    ).lean();
    if (!from) {
      const cur = await User.findOne({ userId: fromUserId }).select('honorPoints').lean();
      return res.status(400).json({
        success: false,
        error: 'Insufficient balance',
        currentPoints: cur?.honorPoints ?? 0,
      });
    }
    const to = await User.findOneAndUpdate(
      { userId: toUserId },
      { $inc: { honorPoints: amt } },
      { new: true, upsert: true }
    ).select('userId username honorPoints').lean();
    res.json({
      success: true,
      fromUserId,
      toUserId,
      amount: amt,
      fromNewBalance: from.honorPoints ?? 0,
      toNewBalance: to!.honorPoints ?? 0,
    });
  } catch (e) {
    console.error('[Points] TRANSFER error:', e);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
});

export default router;
