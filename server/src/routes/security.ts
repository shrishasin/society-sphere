import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { recordAuditLog } from '../lib/audit.js';
import {
  emitFlatEvent,
  emitSocietyEvent,
  notifyFlatResidents,
  notifyRoleUsers,
} from '../lib/realtime.js';

const router = Router();
router.use(requireAuth, requireRole('SECURITY'));

// A. Security Dashboard
router.get('/dashboard', async (req, res) => {
  const societyId = req.user!.societyId;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const todayStr = new Date().toISOString().slice(0, 10);

  const [
    guard,
    flats,
    visitors,
    expectedPasses,
    staff,
    vehicles,
    vehicleLogs,
    emergencies,
    notices,
  ] = await Promise.all([
    prisma.securityGuard.findUnique({
      where: { userId: req.user!.id },
      include: {
        attendance: { where: { date: todayStr }, orderBy: { checkIn: 'desc' }, take: 1 },
      },
    }),
    prisma.flat.findMany({
      where: { societyId },
      select: { id: true, flatNumber: true, building: true, wing: true, floor: true },
      orderBy: { flatNumber: 'asc' },
    }),
    prisma.visitorLog.findMany({
      where: { societyId },
      include: { flat: { select: { id: true, flatNumber: true, building: true } } },
      orderBy: { createdAt: 'desc' },
      take: 60,
    }),
    prisma.preApprovedPass.findMany({
      where: { societyId, status: 'ACTIVE', expiresAt: { gt: new Date() } },
      include: { flat: { select: { flatNumber: true, building: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.domesticStaff.findMany({
      where: { societyId, active: true },
      orderBy: { name: 'asc' },
    }),
    prisma.vehicle.findMany({
      where: { societyId },
      include: { flat: { select: { flatNumber: true } } },
      orderBy: { plateNumber: 'asc' },
    }),
    prisma.vehicleLog.findMany({
      where: { societyId },
      orderBy: { timestamp: 'desc' },
      take: 20,
    }),
    prisma.emergencyAlert.findMany({
      where: { societyId },
      include: {
        flat: { select: { flatNumber: true, building: true } },
        triggeredBy: { select: { name: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    prisma.notice.findMany({
      where: {
        societyId,
        archived: false,
        targetAudience: { in: ['SECURITY', 'ALL_RESIDENTS'] },
      },
      orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }],
      take: 5,
    }),
  ]);

  const todaysVisitors = visitors.filter((v) => v.createdAt >= startOfDay);
  const insideVisitors = visitors.filter((v) => v.status === 'CHECKED_IN');
  const pendingApprovals = visitors.filter((v) => v.status === 'PENDING');
  const todaysDeliveries = todaysVisitors.filter((v) => v.category === 'Delivery');
  const todaysCabs = todaysVisitors.filter((v) => v.category === 'Cab');
  const staffInside = staff.filter((s) => s.inPremises);

  return res.json({
    guard,
    flats,
    visitors,
    expectedPasses: expectedPasses.map(({ qrToken: _qr, ...p }) => p), // Do not expose raw QR token list
    staff,
    vehicles,
    vehicleLogs,
    emergencies,
    notices,
    stats: {
      todaysVisitorCount: todaysVisitors.length,
      insideCount: insideVisitors.length,
      pendingApprovalCount: pendingApprovals.length,
      expectedPassCount: expectedPasses.length,
      todaysDeliveryCount: todaysDeliveries.length,
      todaysCabCount: todaysCabs.length,
      staffInsideCount: staffInside.length,
      activeEmergencyCount: emergencies.filter((e) => e.status !== 'RESOLVED').length,
    },
  });
});

// Guard Shift Attendance
router.post('/shift/check-in', async (req, res) => {
  const guard = await prisma.securityGuard.findUnique({ where: { userId: req.user!.id } });
  if (!guard) return res.status(404).json({ error: 'Guard profile not found' });
  const todayStr = new Date().toISOString().slice(0, 10);
  const existingOpen = await prisma.guardAttendance.findFirst({
    where: { guardId: guard.id, date: todayStr, status: 'ON_DUTY' },
  });
  if (existingOpen) return res.json({ attendance: existingOpen });

  const attendance = await prisma.guardAttendance.create({
    data: { guardId: guard.id, date: todayStr, status: 'ON_DUTY' },
  });
  return res.status(201).json({ attendance });
});

router.post('/shift/check-out', async (req, res) => {
  const guard = await prisma.securityGuard.findUnique({ where: { userId: req.user!.id } });
  if (!guard) return res.status(404).json({ error: 'Guard profile not found' });
  const open = await prisma.guardAttendance.findFirst({
    where: { guardId: guard.id, status: 'ON_DUTY' },
    orderBy: { checkIn: 'desc' },
  });
  if (!open) return res.status(400).json({ error: 'No active shift check-in found.' });
  const updated = await prisma.guardAttendance.update({
    where: { id: open.id },
    data: { checkOut: new Date(), status: 'COMPLETED' },
  });
  return res.json({ attendance: updated });
});

// B & D. Register Visitor / Delivery / Cab (with optional photo upload)
router.post('/visitors', upload.single('photo'), async (req, res) => {
  const { name, mobile, flatId, category, subCategory, serviceProvider, vehicleNo, gate } = req.body;
  if (!name || !flatId || !category) {
    return res.status(400).json({ error: 'Visitor name, destination flat, and category are required.' });
  }

  const flat = await prisma.flat.findUnique({ where: { id: flatId } });
  if (!flat || flat.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Destination flat not found.' });
  }

  const guard = await prisma.securityGuard.findUnique({ where: { userId: req.user!.id } });
  const passCode = String(Math.floor(1000 + Math.random() * 9000));
  const photoUrl = req.file ? `/uploads/${req.file.filename}` : null;

  const visitor = await prisma.visitorLog.create({
    data: {
      societyId: req.user!.societyId,
      flatId: flat.id,
      name: String(name).trim(),
      mobile: String(mobile || 'Not Provided').trim(),
      category: String(category),
      subCategory: subCategory || null,
      serviceProvider: serviceProvider || null,
      vehicleNo: vehicleNo ? String(vehicleNo).trim().toUpperCase() : null,
      photoUrl,
      gate: gate || guard?.gateAssigned || 'North Plaza Gate',
      status: 'PENDING',
      passCode,
      loggedByGuardId: guard?.id || null,
    },
    include: { flat: { select: { id: true, flatNumber: true, building: true } } },
  });

  // Real-time targeted notification ONLY to destination flat residents
  const isDelivery = category === 'Delivery';
  await notifyFlatResidents(
    req.user!.societyId,
    flat.id,
    isDelivery ? `Delivery at Gate — ${visitor.name}` : `Visitor Approval Request — ${visitor.name}`,
    `${visitor.name} (${visitor.category}${visitor.serviceProvider ? ` • ${visitor.serviceProvider}` : ''}) is at ${visitor.gate} for flat ${flat.flatNumber}.`,
    isDelivery ? 'DELIVERY_ARRIVAL' : 'VISITOR_APPROVAL_REQUEST',
    { visitorId: visitor.id, passCode: visitor.passCode }
  );

  emitFlatEvent(flat.id, 'visitor_update', visitor);

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'SECURITY',
    action: 'VISITOR_REGISTERED',
    entityType: 'VisitorLog',
    entityId: visitor.id,
    details: `Registered ${visitor.category} "${visitor.name}" for flat ${flat.flatNumber}`,
  });

  return res.status(201).json({ visitor });
});

// Gate Check-in ONLY after resident authorization (unless documented emergency override)
router.post('/visitors/:id/check-in', async (req, res) => {
  const visitor = await prisma.visitorLog.findUnique({
    where: { id: req.params.id },
    include: { flat: true },
  });
  if (!visitor || visitor.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Visitor record not found.' });
  }

  const emergencyOverride = Boolean(req.body?.emergencyOverride);
  if (visitor.status !== 'APPROVED' && !emergencyOverride) {
    return res.status(403).json({
      error: 'Entry blocked: visitor must be approved by the resident first (or use documented emergency override).',
    });
  }

  if (emergencyOverride) {
    const society = await prisma.society.findUnique({ where: { id: req.user!.societyId } });
    if (!society?.emergencyOverride) {
      return res.status(403).json({ error: 'Emergency gate override is disabled by Admin settings.' });
    }
  }

  const updated = await prisma.visitorLog.update({
    where: { id: visitor.id },
    data: {
      status: 'CHECKED_IN',
      entryTime: new Date(),
      emergencyOverride,
    },
    include: { flat: { select: { id: true, flatNumber: true, building: true } } },
  });

  await notifyFlatResidents(
    req.user!.societyId,
    visitor.flatId,
    `${visitor.name} Checked In`,
    emergencyOverride
      ? `Emergency override entry permitted at ${visitor.gate}.`
      : `Visitor entered via ${visitor.gate}.`,
    'VISITOR_ARRIVAL',
    { visitorId: visitor.id }
  );
  emitFlatEvent(visitor.flatId, 'visitor_update', updated);

  if (emergencyOverride) {
    await notifyRoleUsers(
      req.user!.societyId,
      ['ADMIN'],
      'Security Gate Emergency Override Used',
      `Guard ${req.user!.name} allowed emergency entry for ${visitor.name} to ${visitor.flat.flatNumber}.`,
      'SECURITY_OVERRIDE',
      { visitorId: visitor.id }
    );
  }

  return res.json({ visitor: updated });
});

// E. Visitor Exit
router.post('/visitors/:id/exit', async (req, res) => {
  const visitor = await prisma.visitorLog.findUnique({
    where: { id: req.params.id },
    include: { flat: true },
  });
  if (!visitor || visitor.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Visitor record not found.' });
  }
  if (visitor.status !== 'CHECKED_IN') {
    return res.status(400).json({ error: 'Only currently checked-in visitors can be marked as exited.' });
  }

  const updated = await prisma.visitorLog.update({
    where: { id: visitor.id },
    data: {
      status: 'CHECKED_OUT',
      exitTime: new Date(),
    },
    include: { flat: { select: { id: true, flatNumber: true, building: true } } },
  });

  await notifyFlatResidents(
    req.user!.societyId,
    visitor.flatId,
    `${visitor.name} Exited Society`,
    `Exit recorded at ${visitor.gate} for flat ${visitor.flat.flatNumber}.`,
    'VISITOR_EXIT',
    { visitorId: visitor.id }
  );
  emitFlatEvent(visitor.flatId, 'visitor_update', updated);

  return res.json({ visitor: updated });
});

// C. Pre-approved Visitor OTP / QR Verification
router.post('/passes/verify', async (req, res) => {
  const { otpOrQr, flatNumber } = req.body;
  const code = String(otpOrQr || '').trim();
  if (!code) {
    return res.status(400).json({ error: 'Enter a 6-digit OTP or scan a QR pass token.' });
  }

  const pass = await prisma.preApprovedPass.findFirst({
    where: {
      societyId: req.user!.societyId,
      OR: [{ otpCode: code }, { qrToken: code }],
    },
    include: { flat: true },
  });

  if (!pass) {
    return res.status(404).json({ error: 'Invalid OTP or QR pass reference.' });
  }
  if (flatNumber && pass.flat.flatNumber.toLowerCase() !== String(flatNumber).trim().toLowerCase()) {
    return res.status(400).json({ error: `Pass belongs to flat ${pass.flat.flatNumber}, not ${flatNumber}.` });
  }
  if (pass.status === 'CANCELLED') {
    return res.status(403).json({ error: 'This pre-approved pass was cancelled by the resident.' });
  }
  if (pass.singleUse && pass.used) {
    return res.status(403).json({ error: 'Single-use pass has already been redeemed.' });
  }
  if (pass.expiresAt < new Date() || pass.status === 'EXPIRED') {
    await prisma.preApprovedPass.update({ where: { id: pass.id }, data: { status: 'EXPIRED' } });
    return res.status(403).json({ error: 'Pre-approved pass has expired.' });
  }

  const guard = await prisma.securityGuard.findUnique({ where: { userId: req.user!.id } });

  if (pass.singleUse) {
    await prisma.preApprovedPass.update({
      where: { id: pass.id },
      data: { used: true, status: 'USED' },
    });
  }

  const visitor = await prisma.visitorLog.create({
    data: {
      societyId: req.user!.societyId,
      flatId: pass.flatId,
      name: pass.visitorName,
      mobile: pass.visitorMobile,
      category: pass.category,
      gate: guard?.gateAssigned || 'North Plaza Gate',
      status: 'CHECKED_IN',
      passCode: pass.otpCode,
      prePassId: pass.id,
      loggedByGuardId: guard?.id || null,
      entryTime: new Date(),
    },
    include: { flat: { select: { id: true, flatNumber: true, building: true } } },
  });

  await notifyFlatResidents(
    req.user!.societyId,
    pass.flatId,
    `Pre-Approved Guest Arrived — ${pass.visitorName}`,
    `Verified via ${code === pass.qrToken ? 'QR Code' : 'OTP'} at ${visitor.gate}.`,
    'VISITOR_ARRIVAL',
    { visitorId: visitor.id }
  );
  emitFlatEvent(pass.flatId, 'visitor_update', visitor);

  await recordAuditLog({
    societyId: req.user!.societyId,
    actorId: req.user!.id,
    actorRole: 'SECURITY',
    action: 'PREPASS_VERIFIED',
    entityType: 'PreApprovedPass',
    entityId: pass.id,
    details: `Verified pass for ${pass.visitorName} (${pass.flat.flatNumber})`,
  });

  return res.json({ verified: true, visitor, pass });
});

// F. Staff Entry & Daily Attendance (cannot modify permanent staff registry)
router.get('/staff', async (req, res) => {
  const staff = await prisma.domesticStaff.findMany({
    where: { societyId: req.user!.societyId, active: true },
    include: { attendance: { orderBy: { checkIn: 'desc' }, take: 5 } },
    orderBy: { name: 'asc' },
  });
  return res.json({ staff });
});

router.post('/staff/:id/attendance', async (req, res) => {
  const staff = await prisma.domesticStaff.findUnique({ where: { id: req.params.id } });
  if (!staff || staff.societyId !== req.user!.societyId || !staff.active) {
    return res.status(404).json({ error: 'Active staff member not found.' });
  }

  const guard = await prisma.securityGuard.findUnique({ where: { userId: req.user!.id } });
  const todayStr = new Date().toISOString().slice(0, 10);
  const entering = !staff.inPremises;

  if (entering) {
    await prisma.staffAttendance.create({
      data: { staffId: staff.id, date: todayStr, verifiedByGuardId: guard?.id || null },
    });
  } else {
    const open = await prisma.staffAttendance.findFirst({
      where: { staffId: staff.id, checkOut: null },
      orderBy: { checkIn: 'desc' },
    });
    if (open) {
      await prisma.staffAttendance.update({
        where: { id: open.id },
        data: { checkOut: new Date() },
      });
    }
  }

  const updated = await prisma.domesticStaff.update({
    where: { id: staff.id },
    data: { inPremises: entering },
  });

  // Notify mapped flats
  const flatNumbers: string[] = JSON.parse(staff.flatMappingsJson || '[]');
  if (flatNumbers.length > 0) {
    const mappedFlats = await prisma.flat.findMany({
      where: { societyId: req.user!.societyId, flatNumber: { in: flatNumbers } },
    });
    for (const flat of mappedFlats) {
      await notifyFlatResidents(
        req.user!.societyId,
        flat.id,
        `${staff.name} (${staff.role}) ${entering ? 'Entered' : 'Exited'}`,
        `Staff pass ${staff.passCode} logged ${entering ? 'in' : 'out'} at gate.`,
        'STAFF_ATTENDANCE',
        { staffId: staff.id }
      );
    }
  }

  return res.json({ staff: updated });
});

// G. Vehicle Entry & Exit Logging
router.post('/vehicles/log', async (req, res) => {
  const { plateNumber, action, gate } = req.body;
  const cleanPlate = String(plateNumber || '').trim().toUpperCase();
  if (!cleanPlate || !['ENTRY', 'EXIT'].includes(action)) {
    return res.status(400).json({ error: 'Vehicle plate number and ENTRY/EXIT action are required.' });
  }

  const guard = await prisma.securityGuard.findUnique({ where: { userId: req.user!.id } });
  const vehicle = await prisma.vehicle.findFirst({
    where: { societyId: req.user!.societyId, plateNumber: cleanPlate },
    include: { flat: true },
  });

  const log = await prisma.vehicleLog.create({
    data: {
      societyId: req.user!.societyId,
      vehicleId: vehicle?.id || null,
      plateNumber: cleanPlate,
      isVisitorVehicle: !vehicle,
      action,
      gate: gate || guard?.gateAssigned || 'North Plaza Gate',
      recordedByGuardId: guard?.id || null,
    },
  });

  if (vehicle) {
    await prisma.vehicle.update({
      where: { id: vehicle.id },
      data: { insidePremises: action === 'ENTRY' },
    });

    await notifyFlatResidents(
      req.user!.societyId,
      vehicle.flatId,
      `Vehicle ${action === 'ENTRY' ? 'Entered' : 'Exited'} Gate`,
      `${vehicle.model} (${vehicle.plateNumber}) ${action === 'ENTRY' ? 'entered' : 'exited'} via ${log.gate}.`,
      action === 'ENTRY' ? 'VEHICLE_ENTRY' : 'VEHICLE_EXIT',
      { vehicleId: vehicle.id }
    );
  }

  return res.status(201).json({ log, registeredVehicle: vehicle });
});

// H. Emergency Alerts & Incident Reporting
router.post('/emergency', async (req, res) => {
  const { category, description, flatId } = req.body;
  if (!category || !description) {
    return res.status(400).json({ error: 'Emergency category and description are required.' });
  }

  const alert = await prisma.emergencyAlert.create({
    data: {
      societyId: req.user!.societyId,
      flatId: flatId || null,
      triggeredById: req.user!.id,
      sourceRole: 'SECURITY',
      category: String(category),
      description: String(description).trim(),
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
    `SECURITY ALERT: ${alert.category}`,
    `${alert.description} — Reported by ${req.user!.name}`,
    'EMERGENCY_ALERT',
    { alertId: alert.id }
  );

  if (flatId) {
    await notifyFlatResidents(
      req.user!.societyId,
      flatId,
      `Security Alert for Your Residence`,
      alert.description,
      'EMERGENCY_ALERT',
      { alertId: alert.id }
    );
  }

  emitSocietyEvent(req.user!.societyId, 'emergency_alert', alert, ['ADMIN', 'SECURITY']);

  return res.status(201).json({ emergency: alert });
});

router.patch('/emergency/:id', async (req, res) => {
  const alert = await prisma.emergencyAlert.findUnique({ where: { id: req.params.id } });
  if (!alert || alert.societyId !== req.user!.societyId) {
    return res.status(404).json({ error: 'Alert not found' });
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
