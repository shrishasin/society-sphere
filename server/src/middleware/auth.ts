import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.js';

export type UserRole = 'ADMIN' | 'SECURITY' | 'RESIDENT';

export interface AuthenticatedUser {
  id: string;
  societyId: string;
  flatId: string | null;
  name: string;
  email: string;
  mobile: string;
  role: UserRole;
  residentType: string | null;
  active: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

const getJwtSecret = () => process.env.JWT_SECRET || 'societysphere-dev-jwt-secret';

export function signAuthToken(user: { id: string; role: string; societyId: string }) {
  return jwt.sign(
    { sub: user.id, role: user.role, societyId: user.societyId },
    getJwtSecret(),
    { expiresIn: '24h' }
  );
}

export function verifyAuthToken(token: string) {
  return jwt.verify(token, getJwtSecret()) as { sub: string; role: string; societyId: string };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const bearer = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : null;
    const token = bearer || req.cookies?.ss_token;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const decoded = verifyAuthToken(token);
    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        societyId: true,
        flatId: true,
        name: true,
        email: true,
        mobile: true,
        role: true,
        residentType: true,
        active: true,
      },
    });

    if (!dbUser) {
      return res.status(401).json({ error: 'Session invalid or user no longer exists' });
    }

    if (!dbUser.active) {
      return res.status(403).json({
        error: 'Your account has been deactivated by society administration.',
      });
    }

    // Always enforce the authenticated user's DB role, never client claims
    req.user = {
      ...dbUser,
      role: dbUser.role as UserRole,
    };
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    next();
  };
}
