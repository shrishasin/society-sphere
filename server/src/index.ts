import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { Server as SocketIOServer } from 'socket.io';
import { prisma } from './lib/prisma.js';
import { setIO } from './lib/realtime.js';
import { verifyAuthToken } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import securityRoutes from './routes/security.js';
import residentRoutes from './routes/resident.js';
import sharedRoutes from './routes/shared.js';

const app = express();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  },
});

setIO(io);

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Unauthorized socket'));
    const decoded = verifyAuthToken(token);
    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: { id: true, role: true, societyId: true, flatId: true, active: true },
    });
    if (!user || !user.active) return next(new Error('Inactive user'));
    socket.data.user = user;
    next();
  } catch {
    next(new Error('Invalid socket token'));
  }
});

io.on('connection', (socket) => {
  const user = socket.data.user;
  if (!user) return;
  socket.join(`user:${user.id}`);
  socket.join(`society:${user.societyId}`);
  socket.join(`role:${user.societyId}:${user.role}`);
  if (user.flatId) {
    socket.join(`flat:${user.flatId}`);
  }
});

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// Serve uploaded receipts, photos, and documents
app.use('/uploads', express.static(path.resolve(process.cwd(), 'server', 'uploads')));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'SocietySphere API' });
});

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/security', securityRoutes);
app.use('/api/resident', residentRoutes);
app.use('/api/shared', sharedRoutes);

// Error handler for Multer & unhandled errors
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled API error:', err.message);
  res.status(400).json({ error: err.message || 'Request failed' });
});

const PORT = Number(process.env.PORT || 4000);
server.listen(PORT, () => {
  console.log(`SocietySphere backend API & Socket.IO listening on http://localhost:${PORT}`);
});
