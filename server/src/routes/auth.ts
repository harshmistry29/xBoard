import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { AuthRequest, getJwtSecret, requireAuth } from '../middleware/auth';

const router = Router();
const isDbConnected = (): boolean => mongoose.connection.readyState === 1;

const signToken = (user: { _id: unknown; email: string; name: string }) =>
  jwt.sign(
    { userId: String(user._id), email: user.email, name: user.name },
    getJwtSecret(),
    { expiresIn: '30d' }
  );

router.post('/register', async (req: AuthRequest, res: Response) => {
  try {
    if (!isDbConnected()) {
      res.status(503).json({ message: 'Database unavailable right now' });
      return;
    }

    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const avatarColor = String(req.body?.avatarColor || '#6366f1');

    if (!name || !email || password.length < 4) {
      res.status(400).json({ message: 'Name, email, and password (4+ chars) are required' });
      return;
    }

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      res.status(409).json({ message: 'An account with this email already exists' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash, avatarColor });

    res.status(201).json({
      token: signToken(user),
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        avatarColor: user.avatarColor,
        bio: user.bio,
      },
    });
  } catch (err) {
    console.error('[xBoard Auth] Register error:', err);
    res.status(500).json({ message: 'Registration failed' });
  }
});

router.post('/login', async (req: AuthRequest, res: Response) => {
  try {
    if (!isDbConnected()) {
      res.status(503).json({ message: 'Database unavailable right now' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const user = await User.findOne({ email });
    if (!user) {
      res.status(401).json({ message: 'Invalid email or password' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ message: 'Invalid email or password' });
      return;
    }

    res.json({
      token: signToken(user),
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        avatarColor: user.avatarColor,
        bio: user.bio,
      },
    });
  } catch (err) {
    console.error('[xBoard Auth] Login error:', err);
    res.status(500).json({ message: 'Login failed' });
  }
});

router.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!isDbConnected() || !req.user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    const user = await User.findById(req.user.userId).select('-passwordHash').lean();
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    res.json({
      id: String(user._id),
      name: user.name,
      email: user.email,
      avatarColor: user.avatarColor,
      bio: user.bio,
    });
  } catch {
    res.status(500).json({ message: 'Failed to load profile' });
  }
});

router.put('/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!isDbConnected() || !req.user) {
      res.status(503).json({ message: 'Database unavailable' });
      return;
    }
    const update: Record<string, string> = {};
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      update.name = req.body.name.trim().slice(0, 40);
    }
    if (typeof req.body?.avatarColor === 'string') {
      update.avatarColor = req.body.avatarColor;
    }
    if (typeof req.body?.bio === 'string') {
      update.bio = req.body.bio.slice(0, 160);
    }
    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { $set: update },
      { new: true }
    )
      .select('-passwordHash')
      .lean();
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    res.json({
      id: String(user._id),
      name: user.name,
      email: user.email,
      avatarColor: user.avatarColor,
      bio: user.bio,
    });
  } catch {
    res.status(500).json({ message: 'Failed to update profile' });
  }
});

export default router;
