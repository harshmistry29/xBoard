import http from 'http';
import path from 'path';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { Server } from 'socket.io';
import authRoutes from './routes/auth';
import boardRoutes from './routes/boards';
import { registerRoomHandlers } from './socket/roomHandler';

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const app = express();
const PORT = Number(process.env.PORT || 5050);

app.use(
  cors({
    origin: (_origin, callback) => callback(null, true),
    credentials: true,
  })
);

app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'xBoard Server',
    dbConnected: mongoose.connection.readyState === 1,
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/boards', boardRoutes);

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  maxHttpBufferSize: 10 * 1024 * 1024,
});

registerRoomHandlers(io);

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB_NAME || 'xboard';

  if (!uri) {
    console.warn('[xBoard] MONGODB_URI not set; running with in-memory rooms only.');
    return;
  }

  try {
    const conn = await mongoose.connect(uri, { dbName });
    console.log(`[xBoard] MongoDB connected: ${conn.connection.host} (db: ${dbName})`);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[xBoard] MongoDB connection error:', msg);
    console.warn('[xBoard] Server continuing with in-memory live rooms.');
  }
};

connectDB();

httpServer.listen(PORT, () => {
  console.log(`[xBoard] Server listening on http://localhost:${PORT}`);
});
