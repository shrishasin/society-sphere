import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { recordAuditLog } from '../lib/audit.js';
import { requireAuth, signAuthToken } from '../middleware/auth.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

const loginSchema = z.object({
  identifier: z.string().min(3),
  password: z.string().min(4),
  selectedRole: z.enum(['ADMIN', 'SECURITY', 'RESIDENT']).optional(),
});

router.post('/login', authLimiter, async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter valid credentials.' });
    }

    const { identifier, password, selectedRole } = parsed.data;
    const trimmed = identifier.trim();

    // Allow email, mobile, or security guard badge number
    let user = await prisma.user.findFirst({
      where: {
        OR: [{ email: trimmed.toLowerCase() }, { mobile: trimmed }],
      },
      include: {
        flat: true,
        guardProfile: true,
        society: true,
      },
    });

    if (!user) {
      const guard = await prisma.securityGuard.findFirst({
        where: { badgeNumber: trimmed.toUpperCase() },
        include: {
          user: {
            include: { flat: true, guardProfile: true, society: true },
          },
        },
      });
      if (guard) user = guard.user;
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid email, mobile, badge, or password.' });
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) {
      return res.status(401).json({ error: 'Invalid email, mobile, badge, or password.' });
    }

    if (!user.active) {
      return res.status(403).json({
        error: 'Account deactivated. Contact your society administrator.',
      });
    }

    // Never trust selectedRole for authorization; verify user's real DB role matches portal choice if provided
    if (selectedRole && user.role !== selectedRole) {
      return res.status(403).json({
        error: `This account is registered as ${user.role}, not ${selectedRole}. Please select the ${user.role} login tab.`,
      });
    }

    const token = signAuthToken({ id: user.id, role: user.role, societyId: user.societyId });

    res.cookie('ss_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000,
    });

    await recordAuditLog({
      societyId: user.societyId,
      actorId: user.id,
      actorRole: user.role,
      action: 'LOGIN',
      entityType: 'User',
      entityId: user.id,
      details: `${user.name} signed into ${user.role} portal`,
      ipAddress: req.ip,
    });

    const { passwordHash: _p, resetToken: _rt, resetTokenExp: _rte, ...safeUser } = user;
    return res.json({ token, user: safeUser });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Internal authentication error' });
  }
});

router.post('/logout', requireAuth, async (req, res) => {
  res.clearCookie('ss_token');
  if (req.user) {
    await recordAuditLog({
      societyId: req.user.societyId,
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'LOGOUT',
      entityType: 'User',
      entityId: req.user.id,
      details: `${req.user.name} signed out`,
      ipAddress: req.ip,
    });
  }
  return res.json({ ok: true });
});

router.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: { flat: true, guardProfile: true, society: true },
  });
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { passwordHash: _p, resetToken: _rt, resetTokenExp: _rte, ...safeUser } = user;
  return res.json({ user: safeUser });
});

router.post('/forgot-password', authLimiter, async (req, res) => {
  try {
    const emailOrMobile = String(req.body?.identifier || '').trim();
    if (!emailOrMobile) {
      return res.status(400).json({ error: 'Email or mobile is required' });
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: emailOrMobile.toLowerCase() }, { mobile: emailOrMobile }],
      },
    });

    if (!user) {
      return res.json({
        message: 'If a matching active account exists, a password reset token has been generated.',
      });
    }

    const resetToken = String(crypto.randomInt(100000, 999999));
    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetToken,
        resetTokenExp: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    await recordAuditLog({
      societyId: user.societyId,
      actorId: user.id,
      actorRole: user.role,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'User',
      entityId: user.id,
      details: `Reset OTP generated for ${user.email}`,
    });

    return res.json({
      message: 'Password reset code generated (valid for 15 minutes).',
      // Exposed only in local dev mode when SMTP/SMS gateway is not configured
      devResetCode: process.env.NODE_ENV === 'production' ? undefined : resetToken,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Unable to process forgot password request' });
  }
});

router.post('/reset-password', authLimiter, async (req, res) => {
  try {
    const schema = z.object({
      identifier: z.string().min(3),
      code: z.string().min(4),
      newPassword: z.string().min(6),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid input. Password must be at least 6 characters.' });
    }

    const { identifier, code, newPassword } = parsed.data;
    const trimmed = identifier.trim();

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: trimmed.toLowerCase() }, { mobile: trimmed }],
      },
    });

    if (!user || !user.resetToken || user.resetToken !== code.trim()) {
      return res.status(400).json({ error: 'Invalid reset code or account.' });
    }

    if (!user.resetTokenExp || user.resetTokenExp < new Date()) {
      return res.status(400).json({ error: 'Reset code has expired. Please request a new one.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, resetToken: null, resetTokenExp: null },
    });

    await recordAuditLog({
      societyId: user.societyId,
      actorId: user.id,
      actorRole: user.role,
      action: 'PASSWORD_RESET_COMPLETED',
      entityType: 'User',
      entityId: user.id,
      details: `Password reset completed for ${user.email}`,
    });

    return res.json({ message: 'Password updated successfully. You can now sign in.' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to reset password' });
  }
});

export default router;
