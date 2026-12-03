import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { recordAuditLog } from '../lib/audit.js';

const router = Router();
router.use(requireAuth);

// Notifications strictly scoped to the authenticated user
router.get('/notifications', async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user!.id, societyId: req.user!.societyId },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });
  return res.json({ notifications });
});

router.patch('/notifications/:id/read', async (req, res) => {
  const notif = await prisma.notification.findUnique({ where: { id: req.params.id } });
  if (!notif || notif.userId !== req.user!.id) {
    return res.status(404).json({ error: 'Notification not found' });
  }
  const updated = await prisma.notification.update({
    where: { id: notif.id },
    data: { read: true },
  });
  return res.json({ notification: updated });
});

router.post('/notifications/read-all', async (req, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.user!.id, read: false },
    data: { read: true },
  });
  return res.json({ ok: true });
});

// Documents (Security cannot access Financial documents)
router.get('/documents', async (req, res) => {
  const where: any = { societyId: req.user!.societyId };
  if (req.user!.role === 'RESIDENT') {
    where.visibility = 'ALL';
  }
  if (req.user!.role === 'SECURITY') {
    where.visibility = 'ALL';
    where.category = { not: 'Financial' };
  }
  const documents = await prisma.document.findMany({
    where,
    include: { uploadedBy: { select: { name: true, role: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ documents });
});

// Community Marketplace (Residents & Admin)
router.get('/marketplace', async (req, res) => {
  if (req.user!.role === 'SECURITY') {
    return res.status(403).json({ error: 'Security accounts do not have marketplace access.' });
  }
  const listings = await prisma.marketplaceListing.findMany({
    where: { societyId: req.user!.societyId, status: { not: 'REMOVED' } },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ listings });
});

router.post('/marketplace', async (req, res) => {
  if (req.user!.role === 'SECURITY') {
    return res.status(403).json({ error: 'Security accounts cannot post marketplace listings.' });
  }
  const { title, listingType, category, price, condition, description } = req.body;
  if (!title || !category) {
    return res.status(400).json({ error: 'Title and category are required.' });
  }

  let flatNumber = 'Committee Office';
  if (req.user!.flatId) {
    const flat = await prisma.flat.findUnique({ where: { id: req.user!.flatId } });
    if (flat) flatNumber = flat.flatNumber;
  }

  const listing = await prisma.marketplaceListing.create({
    data: {
      societyId: req.user!.societyId,
      userId: req.user!.id,
      flatNumber,
      title: String(title).trim(),
      listingType: listingType || 'SELL',
      category,
      price: Number(price || 0),
      condition: condition || 'Good',
      description: String(description || ''),
    },
    include: { user: { select: { name: true } } },
  });

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: req.user!.role,
    action: 'MARKETPLACE_CREATE',
    entityType: 'MarketplaceListing',
    entityId: listing.id,
    details: `Published listing: ${listing.title}`,
  });

  return res.status(201).json({ listing });
});

router.patch('/marketplace/:id/close', async (req, res) => {
  const existing = await prisma.marketplaceListing.findUnique({ where: { id: req.params.id } });
  if (!existing || existing.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Listing not found' });
  }
  if (req.user!.role !== 'ADMIN' && existing.userId !== req.user!.id) {
    return res.status(403).json({ error: 'You can only update your own listings.' });
  }
  const updated = await prisma.marketplaceListing.update({
    where: { id: existing.id },
    data: { status: req.body?.status || 'CLOSED' },
  });
  return res.json({ listing: updated });
});

// Society Polls
router.get('/polls', async (req, res) => {
  if (req.user!.role === 'SECURITY') {
    return res.status(403).json({ error: 'Polls are restricted to residents and committee.' });
  }
  const polls = await prisma.poll.findMany({
    where: { societyId: req.user!.societyId },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ polls });
});

router.post('/polls/:id/vote', async (req, res) => {
  if (req.user!.role === 'SECURITY') {
    return res.status(403).json({ error: 'Security accounts cannot vote in resident polls.' });
  }
  const poll = await prisma.poll.findUnique({ where: { id: req.params.id } });
  if (!poll || poll.societyId !== req.user!.societyId || !poll.active) {
    return res.status(404).json({ error: 'Active poll not found' });
  }
  const voters: string[] = JSON.parse(poll.voterIdsJson || '[]');
  if (voters.includes(req.user!.id)) {
    return res.status(400).json({ error: 'You have already voted in this poll.' });
  }
  const options: { id: string; label: string; votes: number }[] = JSON.parse(poll.optionsJson);
  const optionId = req.body?.optionId;
  const target = options.find((o) => o.id === optionId);
  if (!target) {
    return res.status(400).json({ error: 'Invalid poll option.' });
  }
  target.votes += 1;
  voters.push(req.user!.id);

  const updated = await prisma.poll.update({
    where: { id: poll.id },
    data: {
      optionsJson: JSON.stringify(options),
      voterIdsJson: JSON.stringify(voters),
    },
  });
  return res.json({ poll: updated });
});

// Society Events
router.get('/events', async (req, res) => {
  const events = await prisma.societyEvent.findMany({
    where: { societyId: req.user!.societyId },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ events });
});

router.post('/events/:id/rsvp', async (req, res) => {
  const event = await prisma.societyEvent.findUnique({ where: { id: req.params.id } });
  if (!event || event.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Event not found' });
  }
  const rsvps: string[] = JSON.parse(event.rsvpUserIdsJson || '[]');
  const idx = rsvps.indexOf(req.user!.id);
  if (idx >= 0) rsvps.splice(idx, 1);
  else rsvps.push(req.user!.id);

  const updated = await prisma.societyEvent.update({
    where: { id: event.id },
    data: { rsvpUserIdsJson: JSON.stringify(rsvps) },
  });
  return res.json({ event: updated });
});

// Active Emergency Feed (Admin & Security see all; Resident sees own flat or global broadcasts)
router.get('/emergencies', async (req, res) => {
  const where: any = { societyId: req.user!.societyId };
  if (req.user!.role === 'RESIDENT') {
    where.OR = [
      { flatId: req.user!.flatId || 'NONE' },
      { sourceRole: { in: ['ADMIN', 'SECURITY'] } },
    ];
  }
  const emergencies = await prisma.emergencyAlert.findMany({
    where,
    include: {
      flat: { select: { flatNumber: true, building: true } },
      triggeredBy: { select: { name: true, role: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });
  return res.json({ emergencies });
});

export default router;
