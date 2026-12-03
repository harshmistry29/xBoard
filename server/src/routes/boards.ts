import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { Board } from '../models/Board';
import { AuthRequest, optionalAuth } from '../middleware/auth';
import { BoardElement, BoardVersion } from '../types/board';

const router = Router();

const generateRoomKey = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `XB-${part(4)}-${part(2)}`;
};

const isDbConnected = (): boolean => mongoose.connection.readyState === 1;

// List boards for Workspace Dashboard
router.get('/', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!isDbConnected()) {
      res.json([]);
      return;
    }

    const filter = String(req.query.filter || 'all');
    const folder = String(req.query.folder || '').trim();
    const q = String(req.query.q || '').trim();

    const query: Record<string, unknown> = {};

    if (req.user) {
      if (filter === 'shared') {
        query.sharedWithEmails = req.user.email.toLowerCase();
        query.isTrashed = { $ne: true };
      } else {
        query.$or = [
          { ownerId: new mongoose.Types.ObjectId(req.user.userId) },
          { sharedWithEmails: req.user.email.toLowerCase() },
        ];
      }
    }

    if (filter === 'trash') {
      query.isTrashed = true;
    } else {
      query.isTrashed = { $ne: true };
    }

    if (filter === 'favorites') {
      query.isFavorite = true;
    }

    if (folder && folder !== 'All') {
      query.folder = folder;
    }

    if (q) {
      query.name = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    }

    const boards = await Board.find(query)
      .select(
        'roomKey name ownerId ownerName folder isFavorite isTrashed trashedAt sharedWithEmails defaultPermission thumbnail lastEditedBy lastActiveAt updatedAt createdAt elements'
      )
      .sort({ lastActiveAt: -1, updatedAt: -1 })
      .limit(100)
      .lean();

    const summaries = boards.map((b) => ({
      roomKey: b.roomKey,
      name: b.name,
      ownerName: b.ownerName || 'Workspace',
      folder: b.folder || 'General',
      isFavorite: Boolean(b.isFavorite),
      isTrashed: Boolean(b.isTrashed),
      trashedAt: b.trashedAt || null,
      sharedWithEmails: b.sharedWithEmails || [],
      defaultPermission: b.defaultPermission || 'editor',
      thumbnail: b.thumbnail || '',
      lastEditedBy: b.lastEditedBy || '',
      elementCount: Array.isArray(b.elements) ? b.elements.length : 0,
      lastActiveAt: b.lastActiveAt || b.updatedAt,
      updatedAt: b.updatedAt,
      createdAt: b.createdAt,
    }));

    res.json(summaries);
  } catch (error) {
    console.error('Error listing boards:', error);
    res.status(500).json({ message: 'Failed to list boards' });
  }
});

// Create a new live room / board
router.post('/', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const requestedKey =
      typeof req.body?.roomKey === 'string' ? req.body.roomKey.trim().toUpperCase() : '';
    const name =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim().slice(0, 80)
        : 'Untitled xBoard';
    const folder =
      typeof req.body?.folder === 'string' && req.body.folder.trim()
        ? req.body.folder.trim().slice(0, 40)
        : 'General';
    const elements: BoardElement[] = Array.isArray(req.body?.elements) ? req.body.elements : [];
    const thumbnail = typeof req.body?.thumbnail === 'string' ? req.body.thumbnail : '';

    let roomKey = requestedKey || generateRoomKey();

    if (isDbConnected()) {
      if (!requestedKey) {
        let attempts = 0;
        while (attempts < 5) {
          const existing = await Board.findOne({ roomKey }).lean();
          if (!existing) break;
          roomKey = generateRoomKey();
          attempts += 1;
        }
      }

      const board = await Board.findOneAndUpdate(
        { roomKey },
        {
          $setOnInsert: {
            roomKey,
            name,
            folder,
            ownerId: req.user ? new mongoose.Types.ObjectId(req.user.userId) : null,
            ownerName: req.user?.name || 'Workspace Guest',
            lastEditedBy: req.user?.name || 'Guest',
            elements,
            thumbnail,
          },
          $set: { lastActiveAt: new Date() },
        },
        { upsert: true, new: true }
      ).lean();

      res.status(201).json({
        roomKey: board.roomKey,
        name: board.name,
        folder: board.folder,
        elements: board.elements,
        comments: board.comments || [],
        versions: board.versions || [],
        defaultPermission: board.defaultPermission || 'editor',
        persisted: true,
      });
      return;
    }

    res.status(201).json({
      roomKey,
      name,
      folder,
      elements,
      comments: [],
      versions: [],
      defaultPermission: 'editor',
      persisted: false,
    });
  } catch (error) {
    console.error('Error creating board:', error);
    res.status(500).json({ message: 'Failed to create board room' });
  }
});

// Get room state by roomKey
router.get('/:roomKey', async (req: AuthRequest, res: Response) => {
  try {
    const roomKey = String(req.params.roomKey || '').trim().toUpperCase();
    if (!roomKey) {
      res.status(400).json({ message: 'Room key is required' });
      return;
    }

    if (!isDbConnected()) {
      res.json({
        roomKey,
        name: 'Live Room',
        elements: [],
        comments: [],
        versions: [],
        persisted: false,
      });
      return;
    }

    const board = await Board.findOne({ roomKey }).lean();
    if (!board) {
      res.status(404).json({ message: 'Room not found' });
      return;
    }

    res.json({
      roomKey: board.roomKey,
      name: board.name,
      folder: board.folder,
      isFavorite: board.isFavorite,
      isTrashed: board.isTrashed,
      defaultPermission: board.defaultPermission || 'editor',
      sharedWithEmails: board.sharedWithEmails || [],
      elements: board.elements,
      comments: board.comments || [],
      versions: board.versions || [],
      persisted: true,
    });
  } catch (error) {
    console.error('Error fetching board:', error);
    res.status(500).json({ message: 'Failed to fetch board' });
  }
});

// Update board metadata, thumbnail, folder, favorite, trash, permissions, or elements
router.put('/:roomKey', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const roomKey = String(req.params.roomKey || '').trim().toUpperCase();
    if (!isDbConnected()) {
      res.json({ roomKey, persisted: false });
      return;
    }

    const update: Record<string, unknown> = { lastActiveAt: new Date() };
    if (Array.isArray(req.body?.elements)) update.elements = req.body.elements;
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      update.name = req.body.name.trim().slice(0, 80);
    }
    if (typeof req.body?.folder === 'string' && req.body.folder.trim()) {
      update.folder = req.body.folder.trim().slice(0, 40);
    }
    if (typeof req.body?.isFavorite === 'boolean') update.isFavorite = req.body.isFavorite;
    if (typeof req.body?.isTrashed === 'boolean') {
      update.isTrashed = req.body.isTrashed;
      update.trashedAt = req.body.isTrashed ? new Date() : null;
    }
    if (req.body?.defaultPermission === 'editor' || req.body?.defaultPermission === 'viewer') {
      update.defaultPermission = req.body.defaultPermission;
    }
    if (typeof req.body?.thumbnail === 'string') update.thumbnail = req.body.thumbnail;
    if (req.user?.name) update.lastEditedBy = req.user.name;

    const board = await Board.findOneAndUpdate(
      { roomKey },
      { $set: update, $setOnInsert: { roomKey } },
      { upsert: true, new: true }
    ).lean();

    res.json({
      roomKey: board.roomKey,
      name: board.name,
      folder: board.folder,
      isFavorite: board.isFavorite,
      isTrashed: board.isTrashed,
      defaultPermission: board.defaultPermission,
      persisted: true,
    });
  } catch (error) {
    console.error('Error updating board:', error);
    res.status(500).json({ message: 'Failed to update board' });
  }
});

// Duplicate a board
router.post('/:roomKey/duplicate', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const sourceKey = String(req.params.roomKey || '').trim().toUpperCase();
    if (!isDbConnected()) {
      res.status(503).json({ message: 'Database unavailable' });
      return;
    }

    const source = await Board.findOne({ roomKey: sourceKey }).lean();
    if (!source) {
      res.status(404).json({ message: 'Source board not found' });
      return;
    }

    const newKey = generateRoomKey();
    const cloned = await Board.create({
      roomKey: newKey,
      name: `${source.name} (Copy)`,
      folder: source.folder || 'General',
      ownerId: req.user ? new mongoose.Types.ObjectId(req.user.userId) : source.ownerId,
      ownerName: req.user?.name || source.ownerName,
      lastEditedBy: req.user?.name || source.lastEditedBy,
      elements: source.elements || [],
      thumbnail: source.thumbnail || '',
      lastActiveAt: new Date(),
    });

    res.status(201).json({
      roomKey: cloned.roomKey,
      name: cloned.name,
      folder: cloned.folder,
      thumbnail: cloned.thumbnail,
    });
  } catch (error) {
    console.error('Error duplicating board:', error);
    res.status(500).json({ message: 'Failed to duplicate board' });
  }
});

// Invite user via email
router.post('/:roomKey/invite', async (req: AuthRequest, res: Response) => {
  try {
    const roomKey = String(req.params.roomKey || '').trim().toUpperCase();
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ message: 'Valid email address required' });
      return;
    }
    if (isDbConnected()) {
      await Board.findOneAndUpdate(
        { roomKey },
        { $addToSet: { sharedWithEmails: email }, $setOnInsert: { roomKey } },
        { upsert: true }
      );
    }
    res.json({ ok: true, email, roomKey });
  } catch {
    res.status(500).json({ message: 'Failed to invite user' });
  }
});

// Save a named version snapshot
router.post('/:roomKey/versions', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const roomKey = String(req.params.roomKey || '').trim().toUpperCase();
    const name = String(req.body?.name || '').trim() || `Snapshot ${new Date().toLocaleTimeString()}`;
    const elements: BoardElement[] = Array.isArray(req.body?.elements) ? req.body.elements : [];

    const version: BoardVersion = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      elements,
      createdBy: req.user?.name || String(req.body?.createdBy || 'User'),
      createdAt: Date.now(),
    };

    if (isDbConnected()) {
      await Board.findOneAndUpdate(
        { roomKey },
        {
          $push: { versions: { $each: [version], $slice: -25 } },
          $setOnInsert: { roomKey },
        },
        { upsert: true }
      );
    }

    res.status(201).json(version);
  } catch {
    res.status(500).json({ message: 'Failed to save version' });
  }
});

// Soft-delete (Trash) or permanent delete
router.delete('/:roomKey', async (req: AuthRequest, res: Response) => {
  try {
    const roomKey = String(req.params.roomKey || '').trim().toUpperCase();
    const permanent = req.query.permanent === 'true';

    if (!isDbConnected()) {
      res.json({ ok: true });
      return;
    }

    if (permanent) {
      await Board.deleteOne({ roomKey });
      res.json({ ok: true, deleted: true });
      return;
    }

    await Board.findOneAndUpdate(
      { roomKey },
      { $set: { isTrashed: true, trashedAt: new Date() } }
    );
    res.json({ ok: true, trashed: true });
  } catch {
    res.status(500).json({ message: 'Failed to delete board' });
  }
});

export default router;
