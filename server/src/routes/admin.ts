import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { recordAuditLog } from '../lib/audit.js';
import {
  dispatchNotifications,
  emitSocietyEvent,
  notifyFlatResidents,
  notifyRoleUsers,
} from '../lib/realtime.js';

const router = Router();
router.use(requireAuth, requireRole('ADMIN'));

// A. Admin Dashboard Summary
router.get('/dashboard', async (req, res) => {
  const societyId = req.user!.societyId;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [
    totalFlats,
    occupiedFlats,
    vacantFlats,
    totalResidents,
    totalGuards,
    todaysVisitors,
    pendingComplaints,
    pendingBills,
    paidBillsAgg,
    upcomingBookings,
    recentActivities,
    pendingBookingList,
    recentComplaints,
    latestNotices,
    activeAlerts,
    society,
  ] = await Promise.all([
    prisma.flat.count({ where: { societyId } }),
    prisma.flat.count({ where: { societyId, occupancyStatus: { not: 'VACANT' } } }),
    prisma.flat.count({ where: { societyId, occupancyStatus: 'VACANT' } }),
    prisma.user.count({ where: { societyId, role: 'RESIDENT', active: true } }),
    prisma.securityGuard.count({ where: { societyId } }),
    prisma.visitorLog.count({ where: { societyId, createdAt: { gte: startOfDay } } }),
    prisma.complaint.count({
      where: { societyId, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS'] } },
    }),
    prisma.maintenanceBill.count({
      where: { societyId, status: { in: ['PENDING', 'OVERDUE'] } },
    }),
    prisma.maintenanceBill.aggregate({
      where: { societyId, status: 'PAID' },
      _sum: { amount: true },
    }),
    prisma.facilityBooking.count({
      where: { societyId, status: { in: ['PENDING', 'APPROVED'] } },
    }),
    prisma.auditLog.findMany({
      where: { societyId },
      include: { actor: { select: { name: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 8,
    }),
    prisma.facilityBooking.findMany({
      where: { societyId, status: 'PENDING' },
      include: { facility: true, flat: true, user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
    prisma.complaint.findMany({
      where: { societyId },
      include: { flat: true, user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
    prisma.notice.findMany({
      where: { societyId, archived: false },
      orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }],
      take: 5,
    }),
    prisma.emergencyAlert.findMany({
      where: { societyId, status: { in: ['ACTIVE', 'ACKNOWLEDGED'] } },
      include: { flat: true, triggeredBy: { select: { name: true, role: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.society.findUnique({ where: { id: societyId } }),
  ]);

  return res.json({
    society,
    stats: {
      totalFlats,
      occupiedFlats,
      vacantFlats,
      totalResidents,
      totalGuards,
      todaysVisitors,
      pendingComplaints,
      pendingMaintenancePayments: pendingBills,
      totalMaintenanceCollected: paidBillsAgg._sum.amount || 0,
      upcomingFacilityBookings: upcomingBookings,
    },
    recentActivities,
    pendingApprovals: pendingBookingList,
    recentComplaints,
    latestNotices,
    activeAlerts,
  });
});

// B. Flats & Resident Management
router.get('/flats', async (req, res) => {
  const flats = await prisma.flat.findMany({
    where: { societyId: req.user!.societyId },
    include: {
      residents: {
        select: {
          id: true,
          name: true,
          email: true,
          mobile: true,
          residentType: true,
          active: true,
        },
      },
      bills: { orderBy: { createdAt: 'desc' }, take: 3 },
      vehicles: true,
    },
    orderBy: { flatNumber: 'asc' },
  });
  return res.json({ flats });
});

router.post('/flats', async (req, res) => {
  const { flatNumber, building, wing, floor, areaSqFt, occupancyStatus } = req.body;
  if (!flatNumber || !building || !wing) {
    return res.status(400).json({ error: 'Flat number, building, and wing are required.' });
  }
  const flat = await prisma.flat.create({
    data: {
      societyId: req.user!.societyId,
      flatNumber: String(flatNumber).trim().toUpperCase(),
      building: String(building).trim(),
      wing: String(wing).trim(),
      floor: Number(floor || 1),
      areaSqFt: Number(areaSqFt || 1450),
      occupancyStatus: occupancyStatus || 'VACANT',
    },
  });
  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'FLAT_CREATE',
    entityType: 'Flat',
    entityId: flat.id,
    details: `Created flat ${flat.flatNumber} in ${flat.building}`,
  });
  return res.status(201).json({ flat });
});

router.patch('/flats/:id', async (req, res) => {
  const flat = await prisma.flat.findUnique({ where: { id: req.params.id } });
  if (!flat || flat.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Flat not found' });
  }
  const { building, wing, floor, areaSqFt, occupancyStatus } = req.body;
  const updated = await prisma.flat.update({
    where: { id: flat.id },
    data: {
      building: building ?? flat.building,
      wing: wing ?? flat.wing,
      floor: floor !== undefined ? Number(floor) : flat.floor,
      areaSqFt: areaSqFt !== undefined ? Number(areaSqFt) : flat.areaSqFt,
      occupancyStatus: occupancyStatus ?? flat.occupancyStatus,
    },
  });
  return res.json({ flat: updated });
});

router.delete('/flats/:id', async (req, res) => {
  const flat = await prisma.flat.findUnique({ where: { id: req.params.id } });
  if (!flat || flat.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Flat not found' });
  }
  await prisma.flat.delete({ where: { id: flat.id } });
  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'FLAT_DELETE',
    entityType: 'Flat',
    entityId: flat.id,
    details: `Removed flat ${flat.flatNumber}`,
  });
  return res.json({ ok: true });
});

router.get('/residents', async (req, res) => {
  const residents = await prisma.user.findMany({
    where: { societyId: req.user!.societyId, role: 'RESIDENT' },
    include: { flat: true },
    orderBy: { createdAt: 'desc' },
  });
  const sanitized = residents.map(({ passwordHash: _p, resetToken: _rt, resetTokenExp: _re, ...r }) => r);
  return res.json({ residents: sanitized });
});

router.post('/residents', async (req, res) => {
  const { name, email, mobile, password, flatId, residentType } = req.body;
  if (!name || !email || !mobile || !password) {
    return res.status(400).json({ error: 'Name, email, mobile, and initial password are required.' });
  }
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: email.toLowerCase() }, { mobile }] },
  });
  if (existing) {
    return res.status(409).json({ error: 'A user with this email or mobile already exists.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const resident = await prisma.user.create({
    data: {
      societyId: req.user!.societyId,
      flatId: flatId || null,
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      mobile: String(mobile).trim(),
      passwordHash,
      role: 'RESIDENT',
      residentType: residentType || 'OWNER',
      active: true,
    },
    include: { flat: true },
  });

  if (flatId) {
    await prisma.flat.update({
      where: { id: flatId },
      data: { occupancyStatus: residentType === 'TENANT' ? 'TENANT' : 'OWNER_OCCUPIED' },
    });
  }

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'RESIDENT_CREATE',
    entityType: 'User',
    entityId: resident.id,
    details: `Created resident account for ${resident.name} (${resident.email})`,
  });

  const { passwordHash: _p, ...safe } = resident;
  return res.status(201).json({ resident: safe });
});

router.patch('/residents/:id', async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user || user.societyId !== req.user!.societyId || user.role !== 'RESIDENT') {
    return res.status(404).json({ error: 'Resident not found' });
  }
  const { active, flatId, residentType, name } = req.body;
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      active: active !== undefined ? Boolean(active) : user.active,
      flatId: flatId !== undefined ? flatId : user.flatId,
      residentType: residentType ?? user.residentType,
      name: name ?? user.name,
    },
    include: { flat: true },
  });

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'RESIDENT_UPDATE',
    entityType: 'User',
    entityId: updated.id,
    details: `Updated resident ${updated.name} (active=${updated.active})`,
  });

  const { passwordHash: _p, ...safe } = updated;
  return res.json({ resident: safe });
});

router.delete('/residents/:id', async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user || user.societyId !== req.user!.societyId || user.role !== 'RESIDENT') {
    return res.status(404).json({ error: 'Resident not found' });
  }
  await prisma.user.delete({ where: { id: user.id } });
  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'RESIDENT_DELETE',
    entityType: 'User',
    entityId: user.id,
    details: `Removed resident ${user.name}`,
  });
  return res.json({ ok: true });
});

// C. Security Guard Management
router.get('/guards', async (req, res) => {
  const guards = await prisma.securityGuard.findMany({
    where: { societyId: req.user!.societyId },
    include: {
      user: { select: { id: true, name: true, email: true, mobile: true, active: true } },
      attendance: { orderBy: { checkIn: 'desc' }, take: 5 },
    },
    orderBy: { badgeNumber: 'asc' },
  });
  return res.json({ guards });
});

router.post('/guards', async (req, res) => {
  const { name, email, mobile, password, badgeNumber, shiftType, shiftTiming, gateAssigned, emergencyContact } = req.body;
  if (!name || !email || !mobile || !password || !badgeNumber) {
    return res.status(400).json({ error: 'All guard details and initial password are required.' });
  }
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: email.toLowerCase() }, { mobile }] },
  });
  if (existing) {
    return res.status(409).json({ error: 'Email or mobile already registered.' });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      societyId: req.user!.societyId,
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      mobile: String(mobile).trim(),
      passwordHash,
      role: 'SECURITY',
      active: true,
    },
  });

  const guard = await prisma.securityGuard.create({
    data: {
      societyId: req.user!.societyId,
      userId: user.id,
      badgeNumber: String(badgeNumber).trim().toUpperCase(),
      shiftType: shiftType || 'MORNING',
      shiftTiming: shiftTiming || '06:00 AM – 02:00 PM',
      gateAssigned: gateAssigned || 'North Plaza Gate',
      emergencyContact: emergencyContact || null,
    },
    include: {
      user: { select: { id: true, name: true, email: true, mobile: true, active: true } },
      attendance: true,
    },
  });

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'GUARD_CREATE',
    entityType: 'SecurityGuard',
    entityId: guard.id,
    details: `Created guard account ${user.name} (${guard.badgeNumber})`,
  });

  return res.status(201).json({ guard });
});

router.patch('/guards/:id', async (req, res) => {
  const guard = await prisma.securityGuard.findUnique({
    where: { id: req.params.id },
    include: { user: true },
  });
  if (!guard || guard.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Security guard not found' });
  }
  const { shiftType, shiftTiming, gateAssigned, emergencyContact, active, mobile } = req.body;

  if (active !== undefined || mobile !== undefined) {
    await prisma.user.update({
      where: { id: guard.userId },
      data: {
        active: active !== undefined ? Boolean(active) : guard.user.active,
        mobile: mobile ?? guard.user.mobile,
      },
    });
  }

  const updated = await prisma.securityGuard.update({
    where: { id: guard.id },
    data: {
      shiftType: shiftType ?? guard.shiftType,
      shiftTiming: shiftTiming ?? guard.shiftTiming,
      gateAssigned: gateAssigned ?? guard.gateAssigned,
      emergencyContact: emergencyContact !== undefined ? emergencyContact : guard.emergencyContact,
    },
    include: {
      user: { select: { id: true, name: true, email: true, mobile: true, active: true } },
      attendance: { orderBy: { checkIn: 'desc' }, take: 5 },
    },
  });

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'GUARD_UPDATE',
    entityType: 'SecurityGuard',
    entityId: guard.id,
    details: `Updated shift/status for ${updated.user.name} (${updated.shiftType} @ ${updated.gateAssigned})`,
  });

  return res.json({ guard: updated });
});

// D. Maintenance Management
router.get('/bills', async (req, res) => {
  const bills = await prisma.maintenanceBill.findMany({
    where: { societyId: req.user!.societyId },
    include: { flat: true },
    orderBy: [{ createdAt: 'desc' }],
  });
  return res.json({ bills });
});

router.post('/bills/generate', async (req, res) => {
  const { period, dueDate, amount, flatId, breakdown } = req.body;
  if (!period || !dueDate || !amount) {
    return res.status(400).json({ error: 'Period, due date, and amount are required.' });
  }

  const targetFlats = flatId
    ? await prisma.flat.findMany({ where: { id: flatId, societyId: req.user!.societyId } })
    : await prisma.flat.findMany({
        where: { societyId: req.user!.societyId, occupancyStatus: { not: 'VACANT' } },
      });

  const breakdownJson = JSON.stringify(
    breakdown && Array.isArray(breakdown) && breakdown.length > 0
      ? breakdown
      : [{ label: 'Monthly Society Maintenance Charges', amount: Number(amount) }]
  );

  const created = [];
  for (const flat of targetFlats) {
    const bill = await prisma.maintenanceBill.create({
      data: {
        societyId: req.user!.societyId,
        flatId: flat.id,
        period: String(period).trim(),
        dueDate: String(dueDate),
        amount: Number(amount),
        status: 'PENDING',
        breakdownJson,
      },
      include: { flat: true },
    });
    created.push(bill);
    await notifyFlatResidents(
      req.user!.societyId,
      flat.id,
      `Maintenance Bill Generated — ${period}`,
      `₹${Number(amount).toLocaleString()} due by ${dueDate} for flat ${flat.flatNumber}.`,
      'MAINTENANCE_BILL_GENERATED',
      { billId: bill.id }
    );
  }

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'BILLS_GENERATED',
    entityType: 'MaintenanceBill',
    details: `Generated ${created.length} bill(s) for ${period} (₹${amount})`,
  });

  return res.status(201).json({ bills: created, count: created.length });
});

router.post('/bills/:id/record-payment', async (req, res) => {
  const bill = await prisma.maintenanceBill.findUnique({
    where: { id: req.params.id },
    include: { flat: true },
  });
  if (!bill || bill.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Maintenance bill not found' });
  }

  const paymentMode = req.body?.paymentMode || 'CASH';
  const transactionRef = req.body?.transactionRef || `ADM-${Date.now().toString().slice(-6)}`;
  const receiptNo = `RCPT-${Math.floor(90000 + Math.random() * 9999)}`;

  const updated = await prisma.maintenanceBill.update({
    where: { id: bill.id },
    data: {
      status: 'PAID',
      paidAt: new Date(),
      paymentMode,
      transactionRef,
      receiptNo,
    },
    include: { flat: true },
  });

  await notifyFlatResidents(
    req.user!.societyId,
    bill.flatId,
    `Payment Receipt ${receiptNo}`,
    `Maintenance bill for ${bill.period} (₹${bill.amount.toLocaleString()}) recorded as PAID via ${paymentMode}.`,
    'PAYMENT_CONFIRMATION',
    { billId: bill.id, receiptNo }
  );

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'BILL_PAYMENT_RECORDED',
    entityType: 'MaintenanceBill',
    entityId: bill.id,
    details: `Recorded ${paymentMode} payment for ${bill.flat.flatNumber} (${receiptNo})`,
  });

  return res.json({ bill: updated });
});

router.post('/bills/:id/remind', async (req, res) => {
  const bill = await prisma.maintenanceBill.findUnique({
    where: { id: req.params.id },
    include: { flat: true },
  });
  if (!bill || bill.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Bill not found' });
  }

  await prisma.maintenanceBill.update({
    where: { id: bill.id },
    data: { reminderSentAt: new Date() },
  });

  await notifyFlatResidents(
    req.user!.societyId,
    bill.flatId,
    `Maintenance Payment Reminder (${bill.flat.flatNumber})`,
    `Friendly reminder: ₹${bill.amount.toLocaleString()} for ${bill.period} is due by ${bill.dueDate}.`,
    'PAYMENT_REMINDER',
    { billId: bill.id }
  );

  return res.json({ ok: true, message: `Reminder sent to ${bill.flat.flatNumber}` });
});

// E. Society Expense Tracker (with receipt upload + audit history)
router.get('/expenses', async (req, res) => {
  const expenses = await prisma.expense.findMany({
    where: { societyId: req.user!.societyId },
    include: {
      createdBy: { select: { name: true } },
      audits: {
        include: { editedBy: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      },
    },
    orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
  });
  return res.json({ expenses });
});

router.post('/expenses', upload.single('receipt'), async (req, res) => {
  const { title, category, amount, transactionDate, paymentMethod, vendorName, vendorContact, description, publishedToResidents } = req.body;
  if (!title || !category || !amount || !vendorName) {
    return res.status(400).json({ error: 'Title, category, amount, and vendor name are required.' });
  }

  const receiptUrl = req.file ? `/uploads/${req.file.filename}` : null;
  const expense = await prisma.expense.create({
    data: {
      societyId: req.user!.societyId,
      title: String(title).trim(),
      category: String(category).trim(),
      amount: Number(amount),
      transactionDate: transactionDate || new Date().toISOString().slice(0, 10),
      paymentMethod: paymentMethod || 'NEFT',
      vendorName: String(vendorName).trim(),
      vendorContact: vendorContact || null,
      description: String(description || ''),
      receiptUrl,
      publishedToResidents: publishedToResidents === 'true' || publishedToResidents === true,
      createdById: req.user!.id,
    },
    include: { audits: true, createdBy: { select: { name: true } } },
  });

  await prisma.expenseAudit.create({
    data: {
      expenseId: expense.id,
      editedById: req.user!.id,
      summary: 'Created expense entry',
      previousData: '{}',
      newData: JSON.stringify({ title: expense.title, amount: expense.amount, category: expense.category }),
    },
  });

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'EXPENSE_CREATE',
    entityType: 'Expense',
    entityId: expense.id,
    details: `Logged society expense "${expense.title}" (₹${expense.amount})`,
  });

  return res.status(201).json({ expense });
});

router.patch('/expenses/:id', upload.single('receipt'), async (req, res) => {
  const existing = await prisma.expense.findUnique({ where: { id: req.params.id } });
  if (!existing || existing.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Expense not found' });
  }

  const { title, category, amount, transactionDate, paymentMethod, vendorName, description, publishedToResidents } = req.body;
  const receiptUrl = req.file ? `/uploads/${req.file.filename}` : existing.receiptUrl;

  const updated = await prisma.expense.update({
    where: { id: existing.id },
    data: {
      title: title ?? existing.title,
      category: category ?? existing.category,
      amount: amount !== undefined ? Number(amount) : existing.amount,
      transactionDate: transactionDate ?? existing.transactionDate,
      paymentMethod: paymentMethod ?? existing.paymentMethod,
      vendorName: vendorName ?? existing.vendorName,
      description: description ?? existing.description,
      receiptUrl,
      publishedToResidents:
        publishedToResidents !== undefined
          ? publishedToResidents === 'true' || publishedToResidents === true
          : existing.publishedToResidents,
    },
    include: {
      createdBy: { select: { name: true } },
      audits: { include: { editedBy: { select: { name: true } } }, orderBy: { createdAt: 'desc' } },
    },
  });

  await prisma.expenseAudit.create({
    data: {
      expenseId: existing.id,
      editedById: req.user!.id,
      summary: 'Edited expense record',
      previousData: JSON.stringify({
        title: existing.title,
        amount: existing.amount,
        category: existing.category,
        publishedToResidents: existing.publishedToResidents,
      }),
      newData: JSON.stringify({
        title: updated.title,
        amount: updated.amount,
        category: updated.category,
        publishedToResidents: updated.publishedToResidents,
      }),
    },
  });

  return res.json({ expense: updated });
});

// F. Notices & Announcements
router.get('/notices', async (req, res) => {
  const notices = await prisma.notice.findMany({
    where: { societyId: req.user!.societyId },
    include: { createdBy: { select: { name: true } } },
    orderBy: [{ archived: 'asc' }, { pinned: 'desc' }, { createdAt: 'desc' }],
  });
  return res.json({ notices });
});

router.post('/notices', upload.single('attachment'), async (req, res) => {
  const { title, category, priority, summary, targetAudience, targetValue, pinned, scheduledFor } = req.body;
  if (!title || !summary) {
    return res.status(400).json({ error: 'Title and summary are required.' });
  }

  const notice = await prisma.notice.create({
    data: {
      societyId: req.user!.societyId,
      title: String(title).trim(),
      category: category || 'Maintenance',
      priority: priority || 'Normal',
      summary: String(summary).trim(),
      targetAudience: targetAudience || 'ALL_RESIDENTS',
      targetValue: targetValue || null,
      attachmentUrl: req.file ? `/uploads/${req.file.filename}` : null,
      pinned: pinned === 'true' || pinned === true,
      scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
      createdById: req.user!.id,
    },
    include: { createdBy: { select: { name: true } } },
  });

  // Notify intended audience only
  if (notice.targetAudience === 'SECURITY') {
    await notifyRoleUsers(
      req.user!.societyId,
      ['SECURITY'],
      `Security Notice: ${notice.title}`,
      notice.summary,
      'NOTICE_PUBLISHED',
      { noticeId: notice.id }
    );
  } else if (notice.targetAudience === 'FLAT' && notice.targetValue) {
    const flat = await prisma.flat.findFirst({
      where: { societyId: req.user!.societyId, flatNumber: notice.targetValue },
    });
    if (flat) {
      await notifyFlatResidents(
        req.user!.societyId,
        flat.id,
        `Notice: ${notice.title}`,
        notice.summary,
        'NOTICE_PUBLISHED',
        { noticeId: notice.id }
      );
    }
  } else {
    await notifyRoleUsers(
      req.user!.societyId,
      ['RESIDENT'],
      `Society Notice: ${notice.title}`,
      notice.summary,
      'NOTICE_PUBLISHED',
      { noticeId: notice.id }
    );
  }

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'NOTICE_PUBLISH',
    entityType: 'Notice',
    entityId: notice.id,
    details: `Published "${notice.title}" to ${notice.targetAudience}`,
  });

  return res.status(201).json({ notice });
});

router.patch('/notices/:id', async (req, res) => {
  const existing = await prisma.notice.findUnique({ where: { id: req.params.id } });
  if (!existing || existing.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Notice not found' });
  }
  const { title, summary, pinned, archived, priority } = req.body;
  const updated = await prisma.notice.update({
    where: { id: existing.id },
    data: {
      title: title ?? existing.title,
      summary: summary ?? existing.summary,
      pinned: pinned !== undefined ? Boolean(pinned) : existing.pinned,
      archived: archived !== undefined ? Boolean(archived) : existing.archived,
      priority: priority ?? existing.priority,
    },
  });
  return res.json({ notice: updated });
});

router.delete('/notices/:id', async (req, res) => {
  const existing = await prisma.notice.findUnique({ where: { id: req.params.id } });
  if (!existing || existing.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Notice not found' });
  }
  await prisma.notice.delete({ where: { id: existing.id } });
  return res.json({ ok: true });
});

// G. Complaint Management
router.get('/complaints', async (req, res) => {
  const complaints = await prisma.complaint.findMany({
    where: { societyId: req.user!.societyId },
    include: { flat: true, user: { select: { id: true, name: true, mobile: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ complaints });
});

router.patch('/complaints/:id', async (req, res) => {
  const complaint = await prisma.complaint.findUnique({
    where: { id: req.params.id },
    include: { flat: true },
  });
  if (!complaint || complaint.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Complaint not found' });
  }

  const { status, assignee, remark, priority } = req.body;
  const remarks = JSON.parse(complaint.remarksJson || '[]');
  if (remark && String(remark).trim()) {
    remarks.push({
      by: `${req.user!.name} (Admin)`,
      text: String(remark).trim(),
      at: new Date().toLocaleString(),
    });
  }

  const updated = await prisma.complaint.update({
    where: { id: complaint.id },
    data: {
      status: status ?? complaint.status,
      assignee: assignee !== undefined ? assignee : complaint.assignee,
      priority: priority ?? complaint.priority,
      remarksJson: JSON.stringify(remarks),
    },
    include: { flat: true, user: { select: { id: true, name: true, mobile: true } } },
  });

  await dispatchNotifications({
    societyId: req.user!.societyId,
    userIds: [complaint.userId],
    title: `Complaint Update — ${updated.status.replace('_', ' ')}`,
    body: `"${updated.title}" is now ${updated.status.replace('_', ' ')}${updated.assignee ? ` (Assigned: ${updated.assignee})` : ''}.`,
    eventType: 'COMPLAINT_STATUS_CHANGED',
    metadata: { complaintId: updated.id },
  });

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'COMPLAINT_UPDATE',
    entityType: 'Complaint',
    entityId: updated.id,
    details: `Complaint "${updated.title}" updated to ${updated.status}`,
  });

  return res.json({ complaint: updated });
});

// H. Facilities & Booking Management
router.get('/facilities', async (req, res) => {
  const facilities = await prisma.facility.findMany({
    where: { societyId: req.user!.societyId },
    orderBy: { name: 'asc' },
  });
  const bookings = await prisma.facilityBooking.findMany({
    where: { societyId: req.user!.societyId },
    include: { facility: true, flat: true, user: { select: { name: true, mobile: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ facilities, bookings });
});

router.post('/facilities', async (req, res) => {
  const { name, type, location, openHours, capacity, hourlyCharge, rules, requiresAdminApproval } = req.body;
  if (!name || !type || !location) {
    return res.status(400).json({ error: 'Facility name, type, and location are required.' });
  }
  const facility = await prisma.facility.create({
    data: {
      societyId: req.user!.societyId,
      name: String(name).trim(),
      type,
      location: String(location).trim(),
      openHours: openHours || '06:00 AM – 10:00 PM',
      capacity: Number(capacity || 20),
      hourlyCharge: Number(hourlyCharge || 0),
      rules: rules || 'Standard society decorum applies.',
      requiresAdminApproval: requiresAdminApproval !== undefined ? Boolean(requiresAdminApproval) : true,
    },
  });
  return res.status(201).json({ facility });
});

router.patch('/facilities/:id', async (req, res) => {
  const fac = await prisma.facility.findUnique({ where: { id: req.params.id } });
  if (!fac || fac.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Facility not found' });
  }
  const { openHours, hourlyCharge, rules, blockedForMaintenance, active, requiresAdminApproval } = req.body;
  const updated = await prisma.facility.update({
    where: { id: fac.id },
    data: {
      openHours: openHours ?? fac.openHours,
      hourlyCharge: hourlyCharge !== undefined ? Number(hourlyCharge) : fac.hourlyCharge,
      rules: rules ?? fac.rules,
      blockedForMaintenance:
        blockedForMaintenance !== undefined ? Boolean(blockedForMaintenance) : fac.blockedForMaintenance,
      active: active !== undefined ? Boolean(active) : fac.active,
      requiresAdminApproval:
        requiresAdminApproval !== undefined ? Boolean(requiresAdminApproval) : fac.requiresAdminApproval,
    },
  });
  return res.json({ facility: updated });
});

router.patch('/bookings/:id', async (req, res) => {
  const booking = await prisma.facilityBooking.findUnique({
    where: { id: req.params.id },
    include: { facility: true, flat: true },
  });
  if (!booking || booking.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Booking not found' });
  }
  const { status, adminNote } = req.body;
  if (!['APPROVED', 'REJECTED', 'CANCELLED'].includes(status)) {
    return res.status(400).json({ error: 'Invalid booking status' });
  }

  const updated = await prisma.facilityBooking.update({
    where: { id: booking.id },
    data: { status, adminNote: adminNote || null },
    include: { facility: true, flat: true, user: { select: { name: true, mobile: true } } },
  });

  await dispatchNotifications({
    societyId: req.user!.societyId,
    userIds: [booking.userId],
    title: `Facility Booking ${status}`,
    body: `${booking.facility.name} on ${booking.date} (${booking.startSlot}–${booking.endSlot}) was ${status.toLowerCase()}.`,
    eventType: 'BOOKING_STATUS_CHANGED',
    metadata: { bookingId: updated.id },
  });

  return res.json({ booking: updated });
});

// I. Operational Reports Dashboard (search, filter, pagination, CSV export)
router.get('/reports', async (req, res) => {
  const societyId = req.user!.societyId;
  const type = String(req.query.type || 'bills');
  const search = String(req.query.search || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || 'ALL');
  const flatFilter = String(req.query.flat || '').trim().toLowerCase();
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(5, Number(req.query.limit || 10)));
  const format = String(req.query.format || 'json');

  let rows: Record<string, unknown>[] = [];

  if (type === 'bills') {
    const bills = await prisma.maintenanceBill.findMany({
      where: { societyId },
      include: { flat: true },
      orderBy: { createdAt: 'desc' },
    });
    rows = bills
      .filter((b) => (statusFilter === 'ALL' ? true : b.status === statusFilter))
      .filter((b) => (flatFilter ? b.flat.flatNumber.toLowerCase().includes(flatFilter) : true))
      .filter((b) =>
        search
          ? b.flat.flatNumber.toLowerCase().includes(search) ||
            b.period.toLowerCase().includes(search) ||
            (b.receiptNo || '').toLowerCase().includes(search)
          : true
      )
      .map((b) => ({
        id: b.id,
        flat: b.flat.flatNumber,
        period: b.period,
        amount: b.amount,
        status: b.status,
        dueDate: b.dueDate,
        paymentMode: b.paymentMode || '—',
        receiptNo: b.receiptNo || '—',
      }));
  } else if (type === 'visitors') {
    const visitors = await prisma.visitorLog.findMany({
      where: { societyId },
      include: { flat: true },
      orderBy: { createdAt: 'desc' },
    });
    rows = visitors
      .filter((v) => (statusFilter === 'ALL' ? true : v.status === statusFilter))
      .filter((v) => (flatFilter ? v.flat.flatNumber.toLowerCase().includes(flatFilter) : true))
      .filter((v) =>
        search
          ? v.name.toLowerCase().includes(search) ||
            v.flat.flatNumber.toLowerCase().includes(search) ||
            v.category.toLowerCase().includes(search)
          : true
      )
      .map((v) => ({
        id: v.id,
        visitor: v.name,
        category: v.category,
        flat: v.flat.flatNumber,
        gate: v.gate,
        status: v.status,
        entryTime: v.entryTime ? v.entryTime.toISOString() : '—',
        exitTime: v.exitTime ? v.exitTime.toISOString() : '—',
      }));
  } else if (type === 'complaints') {
    const complaints = await prisma.complaint.findMany({
      where: { societyId },
      include: { flat: true, user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    rows = complaints
      .filter((c) => (statusFilter === 'ALL' ? true : c.status === statusFilter))
      .filter((c) => (flatFilter ? c.flat.flatNumber.toLowerCase().includes(flatFilter) : true))
      .filter((c) =>
        search
          ? c.title.toLowerCase().includes(search) ||
            c.category.toLowerCase().includes(search) ||
            c.flat.flatNumber.toLowerCase().includes(search)
          : true
      )
      .map((c) => ({
        id: c.id,
        title: c.title,
        category: c.category,
        flat: c.flat.flatNumber,
        resident: c.user.name,
        status: c.status,
        assignee: c.assignee || 'Unassigned',
        createdAt: c.createdAt.toISOString().slice(0, 10),
      }));
  } else if (type === 'attendance') {
    const logs = await prisma.guardAttendance.findMany({
      where: { guard: { societyId } },
      include: { guard: { include: { user: { select: { name: true } } } } },
      orderBy: { checkIn: 'desc' },
    });
    rows = logs
      .filter((l) => (statusFilter === 'ALL' ? true : l.status === statusFilter))
      .filter((l) =>
        search
          ? l.guard.user.name.toLowerCase().includes(search) ||
            l.guard.badgeNumber.toLowerCase().includes(search)
          : true
      )
      .map((l) => ({
        id: l.id,
        guard: l.guard.user.name,
        badge: l.guard.badgeNumber,
        shift: l.guard.shiftType,
        date: l.date,
        status: l.status,
        checkIn: l.checkIn.toISOString(),
        checkOut: l.checkOut ? l.checkOut.toISOString() : '—',
      }));
  }

  if (format === 'csv') {
    const headers = rows.length > 0 ? Object.keys(rows[0]) : ['no_data'];
    const csvLines = [
      headers.join(','),
      ...rows.map((row) =>
        headers.map((h) => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(',')
      ),
    ];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="societysphere-${type}-report.csv"`);
    return res.send(csvLines.join('\n'));
  }

  const total = rows.length;
  const paginated = rows.slice((page - 1) * limit, page * limit);
  return res.json({ rows: paginated, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) });
});

// J. Additional Admin: Staff Registry, Documents, Audit Logs, Settings, Polls, Events, Emergencies
router.get('/staff', async (req, res) => {
  const staff = await prisma.domesticStaff.findMany({
    where: { societyId: req.user!.societyId },
    include: { attendance: { orderBy: { checkIn: 'desc' }, take: 3 } },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ staff });
});

router.post('/staff', upload.single('photo'), async (req, res) => {
  const { name, role, mobile, schedule, flatNumbers } = req.body;
  if (!name || !role || !mobile) {
    return res.status(400).json({ error: 'Name, role, and mobile are required.' });
  }
  const passCode = `STAFF-${Math.floor(2500 + Math.random() * 7400)}`;
  const flatMappings = Array.isArray(flatNumbers)
    ? flatNumbers
    : String(flatNumbers || '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);

  const member = await prisma.domesticStaff.create({
    data: {
      societyId: req.user!.societyId,
      name: String(name).trim(),
      role: String(role).trim(),
      mobile: String(mobile).trim(),
      schedule: schedule || 'Daily • 08:00 AM – 06:00 PM',
      passCode,
      photoUrl: req.file ? `/uploads/${req.file.filename}` : null,
      flatMappingsJson: JSON.stringify(flatMappings),
    },
  });

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'DOMESTIC_STAFF_REGISTER',
    entityType: 'DomesticStaff',
    entityId: member.id,
    details: `Registered permanent staff ${member.name} (${member.role} • ${member.passCode})`,
  });

  return res.status(201).json({ staff: member });
});

router.patch('/staff/:id', async (req, res) => {
  const member = await prisma.domesticStaff.findUnique({ where: { id: req.params.id } });
  if (!member || member.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Staff record not found' });
  }
  const { active, schedule, flatMappings } = req.body;
  const updated = await prisma.domesticStaff.update({
    where: { id: member.id },
    data: {
      active: active !== undefined ? Boolean(active) : member.active,
      schedule: schedule ?? member.schedule,
      flatMappingsJson: flatMappings ? JSON.stringify(flatMappings) : member.flatMappingsJson,
    },
  });
  return res.json({ staff: updated });
});

router.post('/documents', upload.single('file'), async (req, res) => {
  const { title, category, visibility } = req.body;
  if (!title || !req.file) {
    return res.status(400).json({ error: 'Document title and file are required.' });
  }
  const document = await prisma.document.create({
    data: {
      societyId: req.user!.societyId,
      title: String(title).trim(),
      category: category || 'Circular',
      fileUrl: `/uploads/${req.file.filename}`,
      visibility: visibility || 'ALL',
      uploadedById: req.user!.id,
    },
  });
  return res.status(201).json({ document });
});

router.delete('/documents/:id', async (req, res) => {
  const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (!doc || doc.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Document not found' });
  }
  await prisma.document.delete({ where: { id: doc.id } });
  return res.json({ ok: true });
});

router.get('/audit-logs', async (req, res) => {
  const logs = await prisma.auditLog.findMany({
    where: { societyId: req.user!.societyId },
    include: { actor: { select: { name: true, email: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  return res.json({ logs });
});

router.get('/settings', async (req, res) => {
  const society = await prisma.society.findUnique({ where: { id: req.user!.societyId } });
  return res.json({ society });
});

router.patch('/settings', async (req, res) => {
  const { name, address, defaultMonthlyDue, directoryEnabled, bookingAutoApprove, emergencyOverride } = req.body;
  const updated = await prisma.society.update({
    where: { id: req.user!.societyId },
    data: {
      name: name ?? undefined,
      address: address ?? undefined,
      defaultMonthlyDue: defaultMonthlyDue !== undefined ? Number(defaultMonthlyDue) : undefined,
      directoryEnabled: directoryEnabled !== undefined ? Boolean(directoryEnabled) : undefined,
      bookingAutoApprove: bookingAutoApprove !== undefined ? Boolean(bookingAutoApprove) : undefined,
      emergencyOverride: emergencyOverride !== undefined ? Boolean(emergencyOverride) : undefined,
    },
  });
  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'ADMIN',
    action: 'SETTINGS_UPDATE',
    entityType: 'Society',
    entityId: updated.id,
    details: 'Updated society configuration & directory policies',
  });
  return res.json({ society: updated });
});

router.post('/polls', async (req, res) => {
  const { question, options, closesAt } = req.body;
  if (!question || !Array.isArray(options) || options.length < 2) {
    return res.status(400).json({ error: 'Question and at least 2 options are required.' });
  }
  const poll = await prisma.poll.create({
    data: {
      societyId: req.user!.societyId,
      question: String(question).trim(),
      optionsJson: JSON.stringify(
        options.map((label: string, idx: number) => ({ id: `opt${idx + 1}`, label, votes: 0 }))
      ),
      closesAt: closesAt || '2026-12-31',
      createdById: req.user!.id,
    },
  });
  return res.status(201).json({ poll });
});

router.post('/events', async (req, res) => {
  const { title, date, location, description } = req.body;
  if (!title || !date || !location) {
    return res.status(400).json({ error: 'Title, date, and location are required.' });
  }
  const event = await prisma.societyEvent.create({
    data: {
      societyId: req.user!.societyId,
      title: String(title).trim(),
      date: String(date).trim(),
      location: String(location).trim(),
      description: String(description || ''),
      createdById: req.user!.id,
    },
  });
  return res.status(201).json({ event });
});

router.patch('/emergencies/:id', async (req, res) => {
  const alert = await prisma.emergencyAlert.findUnique({ where: { id: req.params.id } });
  if (!alert || alert.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Emergency alert not found' });
  }
  const status = req.body?.status === 'RESOLVED' ? 'RESOLVED' : 'ACKNOWLEDGED';
  const updated = await prisma.emergencyAlert.update({
    where: { id: alert.id },
    data: {
      status,
      acknowledgedById: status === 'ACKNOWLEDGED' ? req.user!.id : alert.acknowledgedById,
      acknowledgedAt: status === 'ACKNOWLEDGED' ? new Date() : alert.acknowledgedAt,
      resolvedById: status === 'RESOLVED' ? req.user!.id : alert.resolvedById,
      resolvedAt: status === 'RESOLVED' ? new Date() : alert.resolvedAt,
    },
  });
  emitSocietyEvent(req.user!.societyId, 'emergency_updated', updated, ['ADMIN', 'SECURITY']);
  return res.json({ emergency: updated });
});

export default router;
