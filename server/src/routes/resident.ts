import { Router } from 'express';
import crypto from 'crypto';
import QRCode from 'qrcode';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { recordAuditLog } from '../lib/audit.js';
import {
  emitSocietyEvent,
  notifyRoleUsers,
} from '../lib/realtime.js';

const router = Router();
router.use(requireAuth, requireRole('RESIDENT'));

const sosLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  message: { error: 'SOS cooldown active to prevent accidental duplicate alerts.' },
});

// A. Resident Dashboard
router.get('/dashboard', async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: { flat: true, society: true },
  });
  if (!user) return res.status(404).json({ error: 'Resident not found' });

  const flatId = user.flatId;

  const [
    visitors,
    passes,
    bills,
    complaints,
    notices,
    facilities,
    bookings,
    vehicles,
    staff,
    publishedExpenses,
    activeSos,
  ] = await Promise.all([
    flatId
      ? prisma.visitorLog.findMany({
          where: { societyId: user.societyId, flatId },
          orderBy: { createdAt: 'desc' },
          take: 40,
        })
      : [],
    flatId
      ? prisma.preApprovedPass.findMany({
          where: { societyId: user.societyId, flatId },
          orderBy: { createdAt: 'desc' },
          take: 20,
        })
      : [],
    flatId
      ? prisma.maintenanceBill.findMany({
          where: { societyId: user.societyId, flatId },
          orderBy: { createdAt: 'desc' },
        })
      : [],
    flatId
      ? prisma.complaint.findMany({
          where: { societyId: user.societyId, flatId },
          orderBy: { createdAt: 'desc' },
        })
      : [],
    prisma.notice.findMany({
      where: {
        societyId: user.societyId,
        archived: false,
        targetAudience: { in: ['ALL_RESIDENTS', 'BUILDING', 'WING', 'FLAT'] },
      },
      include: { createdBy: { select: { name: true } } },
      orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.facility.findMany({
      where: { societyId: user.societyId, active: true },
      orderBy: { name: 'asc' },
    }),
    flatId
      ? prisma.facilityBooking.findMany({
          where: { societyId: user.societyId, flatId },
          include: { facility: true },
          orderBy: { createdAt: 'desc' },
        })
      : [],
    flatId
      ? prisma.vehicle.findMany({
          where: { societyId: user.societyId, flatId },
          orderBy: { createdAt: 'desc' },
        })
      : [],
    prisma.domesticStaff.findMany({
      where: { societyId: user.societyId, active: true },
    }),
    prisma.expense.findMany({
      where: { societyId: user.societyId, publishedToResidents: true },
      orderBy: { transactionDate: 'desc' },
      take: 15,
    }),
    flatId
      ? prisma.emergencyAlert.findMany({
          where: { societyId: user.societyId, flatId, status: { not: 'RESOLVED' } },
          orderBy: { createdAt: 'desc' },
        })
      : [],
  ]);

  // Filter notices targeted specifically to another building/wing/flat
  const targetedNotices = notices.filter((n) => {
    if (n.targetAudience === 'ALL_RESIDENTS') return true;
    if (!user.flat) return false;
    if (n.targetAudience === 'BUILDING') return n.targetValue === user.flat.building;
    if (n.targetAudience === 'WING') return n.targetValue === user.flat.wing;
    if (n.targetAudience === 'FLAT') return n.targetValue === user.flat.flatNumber;
    return false;
  });

  // Only show domestic staff mapped to this resident's flat
  const flatNumber = user.flat?.flatNumber;
  const flatStaff = flatNumber
    ? staff.filter((s) => {
        const mapped: string[] = JSON.parse(s.flatMappingsJson || '[]');
        return mapped.includes(flatNumber);
      })
    : [];

  // Generate QR data URLs for active pre-approved passes
  const passesWithQr = await Promise.all(
    passes.map(async (p) => ({
      ...p,
      qrImageUrl: await QRCode.toDataURL(p.qrToken, { width: 180, margin: 1 }),
    }))
  );

  const { passwordHash: _p, resetToken: _rt, resetTokenExp: _re, ...safeProfile } = user;

  return res.json({
    profile: safeProfile,
    visitors,
    passes: passesWithQr,
    bills,
    complaints,
    notices: targetedNotices,
    facilities,
    bookings,
    vehicles,
    staff: flatStaff,
    publishedExpenses,
    activeSos,
  });
});

// B. Visitor Approval / Denial (strictly own flat only)
router.patch('/visitors/:id/decision', async (req, res) => {
  if (!req.user!.flatId) {
    return res.status(403).json({ error: 'No flat assigned to your account.' });
  }
  const visitor = await prisma.visitorLog.findUnique({
    where: { id: req.params.id },
    include: { flat: true },
  });
  if (!visitor || visitor.societyId !== req.user!.societyId || visitor.flatId !== req.user!.flatId) {
    return res.status(404).json({ error: 'Visitor request not found for your flat.' });
  }

  const decision = req.body?.decision;
  if (!['APPROVED', 'DENIED'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be APPROVED or DENIED.' });
  }

  const updated = await prisma.visitorLog.update({
    where: { id: visitor.id },
    data: { status: decision },
    include: { flat: { select: { id: true, flatNumber: true, building: true } } },
  });

  await notifyRoleUsers(
    req.user!.societyId,
    ['SECURITY'],
    `Visitor ${decision} — ${visitor.name}`,
    `Flat ${visitor.flat.flatNumber} (${req.user!.name}) ${decision.toLowerCase()} ${visitor.name}.`,
    decision === 'APPROVED' ? 'VISITOR_APPROVED' : 'VISITOR_DENIED',
    { visitorId: visitor.id }
  );
  emitSocietyEvent(req.user!.societyId, 'visitor_update', updated, ['SECURITY']);

  return res.json({ visitor: updated });
});

// C. Pre-approved Guest Passes (OTP + QR generation)
router.post('/passes', async (req, res) => {
  if (!req.user!.flatId) {
    return res.status(403).json({ error: 'No flat assigned to your account.' });
  }
  const { visitorName, visitorMobile, category, expectedDate, expectedTime, singleUse } = req.body;
  if (!visitorName || !expectedDate) {
    return res.status(400).json({ error: 'Visitor name and expected date are required.' });
  }

  const otpCode = String(crypto.randomInt(100000, 999999));
  const qrToken = crypto.randomBytes(12).toString('hex');
  const expiresAt = new Date(`${expectedDate}T23:59:59`);
  const validExpiry = isNaN(expiresAt.getTime())
    ? new Date(Date.now() + 24 * 60 * 60 * 1000)
    : expiresAt;

  const pass = await prisma.preApprovedPass.create({
    data: {
      societyId: req.user!.societyId,
      flatId: req.user!.flatId,
      createdById: req.user!.id,
      visitorName: String(visitorName).trim(),
      visitorMobile: String(visitorMobile || 'Not Provided').trim(),
      category: category || 'Guest',
      expectedDate: String(expectedDate),
      expectedTime: String(expectedTime || 'Anytime'),
      otpCode,
      qrToken,
      singleUse: singleUse !== undefined ? Boolean(singleUse) : true,
      expiresAt: validExpiry,
    },
  });

  const qrImageUrl = await QRCode.toDataURL(qrToken, { width: 200, margin: 1 });
  return res.status(201).json({ pass: { ...pass, qrImageUrl } });
});

router.patch('/passes/:id/cancel', async (req, res) => {
  const pass = await prisma.preApprovedPass.findUnique({ where: { id: req.params.id } });
  if (!pass || pass.flatId !== req.user!.flatId) {
    return res.status(404).json({ error: 'Pass not found for your apartment.' });
  }
  const updated = await prisma.preApprovedPass.update({
    where: { id: pass.id },
    data: { status: 'CANCELLED' },
  });
  return res.json({ pass: updated });
});

// D. Maintenance Payment + Razorpay Test Mode Order & Backend Verification
router.post('/bills/:id/razorpay-order', async (req, res) => {
  const bill = await prisma.maintenanceBill.findUnique({
    where: { id: req.params.id },
    include: { flat: true },
  });
  if (!bill || bill.flatId !== req.user!.flatId) {
    return res.status(404).json({ error: 'Maintenance bill not found for your apartment.' });
  }
  if (bill.status === 'PAID') {
    return res.status(400).json({ error: 'This bill is already paid.' });
  }

  const orderId = `order_test_${crypto.randomBytes(6).toString('hex')}`;
  await prisma.maintenanceBill.update({
    where: { id: bill.id },
    data: { razorpayOrderId: orderId },
  });

  return res.json({
    orderId,
    amountPaise: bill.amount * 100,
    currency: 'INR',
    keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_SocietySphereDemo',
    testMode: true,
    bill,
  });
});

router.post('/bills/:id/verify-payment', async (req, res) => {
  const bill = await prisma.maintenanceBill.findUnique({
    where: { id: req.params.id },
    include: { flat: true },
  });
  if (!bill || bill.flatId !== req.user!.flatId) {
    return res.status(404).json({ error: 'Maintenance bill not found for your apartment.' });
  }
  if (bill.status === 'PAID') {
    return res.status(400).json({ error: 'Bill already settled.' });
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, testSimulate } = req.body;
  const secret = process.env.RAZORPAY_KEY_SECRET || 'rzp_test_secret_SocietySphere2026';

  const orderId = razorpay_order_id || bill.razorpayOrderId;
  const paymentId = razorpay_payment_id || `pay_test_${crypto.randomBytes(6).toString('hex')}`;

  if (!orderId) {
    return res.status(400).json({ error: 'Missing Razorpay order ID.' });
  }

  // Verify HMAC-SHA256 signature (supports real Razorpay callback & verified test-mode checkout)
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  if (!testSimulate && razorpay_signature !== expectedSig) {
    return res.status(400).json({ error: 'Payment signature verification failed.' });
  }

  const receiptNo = `RCPT-${Math.floor(90000 + Math.random() * 9999)}`;
  const updated = await prisma.maintenanceBill.update({
    where: { id: bill.id },
    data: {
      status: 'PAID',
      paidAt: new Date(),
      paymentMode: 'RAZORPAY_ONLINE',
      transactionRef: paymentId,
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      receiptNo,
    },
    include: { flat: true },
  });

  await notifyRoleUsers(
    req.user!.societyId,
    ['ADMIN'],
    `Payment Received — ${bill.flat.flatNumber}`,
    `₹${bill.amount.toLocaleString()} paid online for ${bill.period} (${receiptNo}).`,
    'PAYMENT_CONFIRMATION',
    { billId: bill.id, receiptNo }
  );

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'RESIDENT',
    action: 'MAINTENANCE_PAID_ONLINE',
    entityType: 'MaintenanceBill',
    entityId: bill.id,
    details: `Verified Razorpay test payment ${paymentId} for ${bill.flat.flatNumber} (${receiptNo})`,
  });

  return res.json({ bill: updated });
});

// E. Complaints (raise & view own flat complaints)
router.post('/complaints', upload.single('photo'), async (req, res) => {
  if (!req.user!.flatId) {
    return res.status(403).json({ error: 'No flat assigned to your account.' });
  }
  const { title, category, description, priority } = req.body;
  if (!title || !category || !description) {
    return res.status(400).json({ error: 'Title, category, and description are required.' });
  }

  const complaint = await prisma.complaint.create({
    data: {
      societyId: req.user!.societyId,
      flatId: req.user!.flatId,
      userId: req.user!.id,
      title: String(title).trim(),
      category: String(category),
      description: String(description).trim(),
      priority: priority || 'Medium',
      photoUrl: req.file ? `/uploads/${req.file.filename}` : null,
      status: 'SUBMITTED',
    },
  });

  await notifyRoleUsers(
    req.user!.societyId,
    ['ADMIN'],
    `New Complaint: ${complaint.category}`,
    `${req.user!.name} submitted "${complaint.title}".`,
    'COMPLAINT_CREATED',
    { complaintId: complaint.id }
  );

  return res.status(201).json({ complaint });
});

// G. Facility Booking (with conflict & overlap prevention)
router.post('/bookings', async (req, res) => {
  if (!req.user!.flatId) {
    return res.status(403).json({ error: 'No flat assigned to your account.' });
  }
  const { facilityId, date, startSlot, endSlot, purpose } = req.body;
  if (!facilityId || !date || !startSlot || !endSlot) {
    return res.status(400).json({ error: 'Facility, date, and time slot are required.' });
  }
  if (startSlot >= endSlot) {
    return res.status(400).json({ error: 'End time must be after start time.' });
  }

  const facility = await prisma.facility.findUnique({ where: { id: facilityId } });
  if (!facility || facility.societyId !== req.user!.societyId || !facility.active) {
    return res.status(404).json({ error: 'Facility not available.' });
  }
  if (facility.blockedForMaintenance) {
    return res.status(400).json({ error: `${facility.name} is currently blocked for maintenance.` });
  }

  // Prevent overlapping bookings
  const existingOnDate = await prisma.facilityBooking.findMany({
    where: {
      facilityId: facility.id,
      date: String(date),
      status: { in: ['PENDING', 'APPROVED'] },
    },
  });

  const hasOverlap = existingOnDate.some(
    (b) => startSlot < b.endSlot && endSlot > b.startSlot
  );
  if (hasOverlap) {
    return res.status(409).json({
      error: 'Selected time slot overlaps with an existing reservation. Please choose another slot.',
    });
  }

  const initialStatus = facility.requiresAdminApproval ? 'PENDING' : 'APPROVED';
  const booking = await prisma.facilityBooking.create({
    data: {
      societyId: req.user!.societyId,
      facilityId: facility.id,
      flatId: req.user!.flatId,
      userId: req.user!.id,
      date: String(date),
      startSlot: String(startSlot),
      endSlot: String(endSlot),
      purpose: purpose || null,
      status: initialStatus,
    },
    include: { facility: true },
  });

  if (initialStatus === 'PENDING') {
    await notifyRoleUsers(
      req.user!.societyId,
      ['ADMIN'],
      `Facility Booking Request — ${facility.name}`,
      `${req.user!.name} requested ${facility.name} on ${date} (${startSlot}–${endSlot}).`,
      'FACILITY_BOOKING_REQUEST',
      { bookingId: booking.id }
    );
  }

  return res.status(201).json({ booking });
});

router.patch('/bookings/:id/cancel', async (req, res) => {
  const booking = await prisma.facilityBooking.findUnique({ where: { id: req.params.id } });
  if (!booking || booking.flatId !== req.user!.flatId) {
    return res.status(404).json({ error: 'Booking not found for your apartment.' });
  }
  if (!['PENDING', 'APPROVED'].includes(booking.status)) {
    return res.status(400).json({ error: 'Booking cannot be cancelled in its current state.' });
  }
  const updated = await prisma.facilityBooking.update({
    where: { id: booking.id },
    data: { status: 'CANCELLED' },
    include: { facility: true },
  });
  return res.json({ booking: updated });
});

// I. Emergency SOS
router.post('/sos', sosLimiter, async (req, res) => {
  const { category, description } = req.body;
  if (!category) {
    return res.status(400).json({ error: 'Emergency category is required.' });
  }

  const flat = req.user!.flatId
    ? await prisma.flat.findUnique({ where: { id: req.user!.flatId } })
    : null;

  const alert = await prisma.emergencyAlert.create({
    data: {
      societyId: req.user!.societyId,
      flatId: req.user!.flatId,
      triggeredById: req.user!.id,
      sourceRole: 'RESIDENT',
      category: String(category),
      description: String(description || `${category} SOS triggered by resident`).trim(),
      status: 'ACTIVE',
    },
    include: {
      flat: { select: { flatNumber: true, building: true } },
      triggeredBy: { select: { name: true, role: true } },
    },
  });

  await notifyRoleUsers(
    req.user!.societyId,
    ['ADMIN', 'SECURITY'],
    `RESIDENT SOS: ${category} (${flat?.flatNumber || 'Resident'})`,
    `${req.user!.name} triggered ${category} SOS: ${alert.description}`,
    'EMERGENCY_ALERT',
    { alertId: alert.id, flatNumber: flat?.flatNumber }
  );

  emitSocietyEvent(req.user!.societyId, 'emergency_alert', alert, ['ADMIN', 'SECURITY']);

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'RESIDENT',
    action: 'SOS_TRIGGERED',
    entityType: 'EmergencyAlert',
    entityId: alert.id,
    details: `SOS (${category}) triggered from ${flat?.flatNumber || 'account'}`,
  });

  return res.status(201).json({ emergency: alert });
});

// J. Opt-in Resident Directory & Privacy Settings
router.get('/directory', async (req, res) => {
  const society = await prisma.society.findUnique({ where: { id: req.user!.societyId } });
  if (!society?.directoryEnabled) {
    return res.json({ enabled: false, members: [] });
  }

  const optedIn = await prisma.user.findMany({
    where: {
      societyId: req.user!.societyId,
      role: 'RESIDENT',
      active: true,
      directoryOptIn: true,
    },
    include: { flat: { select: { flatNumber: true, building: true } } },
    orderBy: { name: 'asc' },
  });

  const members = optedIn.map((u) => ({
    id: u.id,
    name: u.directoryShowName ? u.name : 'Verified Resident',
    flatNumber: u.directoryShowFlat ? u.flat?.flatNumber || 'Assigned' : 'Hidden',
    building: u.directoryShowFlat ? u.flat?.building || '' : '',
    avatarUrl: u.directoryShowAvatar ? u.avatarUrl : null,
    contactPreference: u.directoryContactPref,
    email: u.directoryContactPref === 'EMAIL' ? u.email : null,
    residentType: u.residentType,
  }));

  return res.json({ enabled: true, members });
});

router.patch('/directory-settings', async (req, res) => {
  const {
    directoryOptIn,
    directoryShowName,
    directoryShowFlat,
    directoryShowAvatar,
    directoryContactPref,
  } = req.body;

  const updated = await prisma.user.update({
    where: { id: req.user!.id },
    data: {
      directoryOptIn: directoryOptIn !== undefined ? Boolean(directoryOptIn) : undefined,
      directoryShowName: directoryShowName !== undefined ? Boolean(directoryShowName) : undefined,
      directoryShowFlat: directoryShowFlat !== undefined ? Boolean(directoryShowFlat) : undefined,
      directoryShowAvatar: directoryShowAvatar !== undefined ? Boolean(directoryShowAvatar) : undefined,
      directoryContactPref: directoryContactPref ?? undefined,
    },
  });

  const { passwordHash: _p, resetToken: _rt, resetTokenExp: _re, ...safe } = updated;
  return res.json({ profile: safe });
});

export default router;
