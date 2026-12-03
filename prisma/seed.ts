import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding SocietySphere database...');

  // Clear existing data in dependency order for idempotent seeding
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.emergencyAlert.deleteMany();
  await prisma.vehicleLog.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.staffAttendance.deleteMany();
  await prisma.domesticStaff.deleteMany();
  await prisma.visitorLog.deleteMany();
  await prisma.preApprovedPass.deleteMany();
  await prisma.facilityBooking.deleteMany();
  await prisma.facility.deleteMany();
  await prisma.complaint.deleteMany();
  await prisma.notice.deleteMany();
  await prisma.expenseAudit.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.maintenanceBill.deleteMany();
  await prisma.guardAttendance.deleteMany();
  await prisma.securityGuard.deleteMany();
  await prisma.marketplaceListing.deleteMany();
  await prisma.poll.deleteMany();
  await prisma.societyEvent.deleteMany();
  await prisma.document.deleteMany();
  await prisma.user.deleteMany();
  await prisma.flat.deleteMany();
  await prisma.society.deleteMany();

  const society = await prisma.society.create({
    data: {
      name: 'The Crestview Residences',
      address: '480 Horizon Boulevard, Financial District',
      city: 'Metropolitan Urban Zone',
      reraId: 'URB-REG-2025-8841',
      established: 2023,
      defaultMonthlyDue: 8450,
      directoryEnabled: true,
      bookingAutoApprove: false,
      emergencyOverride: true,
    },
  });

  // Flats
  const flatConfigs = [
    { flatNumber: 'A-1204', building: 'Tower A — Solstice', wing: 'North Wing', floor: 12, areaSqFt: 1850, occupancyStatus: 'OWNER_OCCUPIED' },
    { flatNumber: 'B-0802', building: 'Tower B — Meridian', wing: 'East Wing', floor: 8, areaSqFt: 1620, occupancyStatus: 'OWNER_OCCUPIED' },
    { flatNumber: 'C-1501', building: 'Tower C — Horizon', wing: 'South Wing', floor: 15, areaSqFt: 2240, occupancyStatus: 'OWNER_OCCUPIED' },
    { flatNumber: 'B-1103', building: 'Tower B — Meridian', wing: 'West Wing', floor: 11, areaSqFt: 1580, occupancyStatus: 'TENANT' },
    { flatNumber: 'A-0402', building: 'Tower A — Solstice', wing: 'North Wing', floor: 4, areaSqFt: 1450, occupancyStatus: 'OWNER_OCCUPIED' },
    { flatNumber: 'C-0604', building: 'Tower C — Horizon', wing: 'South Wing', floor: 6, areaSqFt: 1450, occupancyStatus: 'VACANT' },
  ];

  const flats: Record<string, any> = {};
  for (const fc of flatConfigs) {
    flats[fc.flatNumber] = await prisma.flat.create({
      data: { ...fc, societyId: society.id },
    });
  }

  const adminHash = await bcrypt.hash('Admin@123', 10);
  const securityHash = await bcrypt.hash('Security@123', 10);
  const residentHash = await bcrypt.hash('Resident@123', 10);

  const adminUser = await prisma.user.create({
    data: {
      societyId: society.id,
      name: 'Arjun Mehta',
      email: 'admin@societysphere.io',
      mobile: '+91 98200 10001',
      passwordHash: adminHash,
      role: 'ADMIN',
      active: true,
    },
  });

  const guardUser1 = await prisma.user.create({
    data: {
      societyId: society.id,
      name: 'Vikram Singh',
      email: 'security@societysphere.io',
      mobile: '+91 98200 20001',
      passwordHash: securityHash,
      role: 'SECURITY',
      active: true,
    },
  });

  const guardUser2 = await prisma.user.create({
    data: {
      societyId: society.id,
      name: 'Rajesh Kumar',
      email: 'rajesh.gate@societysphere.io',
      mobile: '+91 98200 20002',
      passwordHash: securityHash,
      role: 'SECURITY',
      active: true,
    },
  });

  const guard1 = await prisma.securityGuard.create({
    data: {
      societyId: society.id,
      userId: guardUser1.id,
      badgeNumber: 'GATE-01',
      shiftType: 'MORNING',
      shiftTiming: '06:00 AM – 02:00 PM',
      gateAssigned: 'North Plaza Gate',
      emergencyContact: '+91 98200 29991',
    },
  });

  const guard2 = await prisma.securityGuard.create({
    data: {
      societyId: society.id,
      userId: guardUser2.id,
      badgeNumber: 'GATE-02',
      shiftType: 'EVENING',
      shiftTiming: '02:00 PM – 10:00 PM',
      gateAssigned: 'Service Bay 1',
      emergencyContact: '+91 98200 29992',
    },
  });

  const todayStr = new Date().toISOString().slice(0, 10);
  await prisma.guardAttendance.createMany({
    data: [
      { guardId: guard1.id, date: todayStr, status: 'ON_DUTY' },
      { guardId: guard2.id, date: todayStr, status: 'COMPLETED', checkOut: new Date() },
    ],
  });

  // Residents
  const residentAnanya = await prisma.user.create({
    data: {
      societyId: society.id,
      flatId: flats['A-1204'].id,
      name: 'Ananya Sharma',
      email: 'ananya@crestview.in',
      mobile: '+91 98201 44102',
      passwordHash: residentHash,
      role: 'RESIDENT',
      residentType: 'OWNER',
      active: true,
      directoryOptIn: true,
      directoryShowName: true,
      directoryShowFlat: true,
      directoryShowAvatar: true,
      directoryContactPref: 'IN_APP_ONLY',
    },
  });

  const residentSiddharth = await prisma.user.create({
    data: {
      societyId: society.id,
      flatId: flats['B-0802'].id,
      name: 'Siddharth Rao',
      email: 'siddharth@crestview.in',
      mobile: '+91 98203 71820',
      passwordHash: residentHash,
      role: 'RESIDENT',
      residentType: 'OWNER',
      active: true,
      directoryOptIn: true,
      directoryShowName: true,
      directoryShowFlat: true,
      directoryShowAvatar: false,
      directoryContactPref: 'EMAIL',
    },
  });

  const residentNikhil = await prisma.user.create({
    data: {
      societyId: society.id,
      flatId: flats['C-1501'].id,
      name: 'Nikhil Kapoor',
      email: 'nikhil@crestview.in',
      mobile: '+91 99200 18944',
      passwordHash: residentHash,
      role: 'RESIDENT',
      residentType: 'OWNER',
      active: true,
      directoryOptIn: false,
    },
  });

  const residentMeera = await prisma.user.create({
    data: {
      societyId: society.id,
      flatId: flats['B-1103'].id,
      name: 'Meera Nair',
      email: 'meera@crestview.in',
      mobile: '+91 98198 60211',
      passwordHash: residentHash,
      role: 'RESIDENT',
      residentType: 'TENANT',
      active: true,
      directoryOptIn: false,
    },
  });

  // Maintenance Bills
  const breakdownDefault = JSON.stringify([
    { label: 'Common Area Upkeep & Landscaping', amount: 3400 },
    { label: '24x7 Security & Gate Automation', amount: 1850 },
    { label: 'Clubhouse & Pool Sinking Fund', amount: 1600 },
    { label: 'Water & DG Backup Reserve', amount: 1600 },
  ]);

  await prisma.maintenanceBill.createMany({
    data: [
      {
        societyId: society.id,
        flatId: flats['A-1204'].id,
        period: 'December 2026',
        dueDate: '2026-12-10',
        amount: 8450,
        status: 'PENDING',
        breakdownJson: breakdownDefault,
      },
      {
        societyId: society.id,
        flatId: flats['A-1204'].id,
        period: 'November 2026',
        dueDate: '2026-11-10',
        amount: 8450,
        status: 'PAID',
        breakdownJson: breakdownDefault,
        paidAt: new Date('2026-11-04T10:15:00Z'),
        paymentMode: 'RAZORPAY_ONLINE',
        transactionRef: 'pay_RZP_Nov88241',
        receiptNo: 'RCPT-88241',
      },
      {
        societyId: society.id,
        flatId: flats['B-0802'].id,
        period: 'December 2026',
        dueDate: '2026-12-10',
        amount: 8450,
        status: 'PAID',
        breakdownJson: breakdownDefault,
        paidAt: new Date('2026-12-01T14:20:00Z'),
        paymentMode: 'UPI',
        transactionRef: 'UPI-99401283',
        receiptNo: 'RCPT-90112',
      },
      {
        societyId: society.id,
        flatId: flats['B-1103'].id,
        period: 'November 2026',
        dueDate: '2026-11-10',
        amount: 8450,
        status: 'OVERDUE',
        breakdownJson: breakdownDefault,
      },
      {
        societyId: society.id,
        flatId: flats['C-1501'].id,
        period: 'December 2026',
        dueDate: '2026-12-10',
        amount: 9650,
        status: 'PAID',
        breakdownJson: breakdownDefault,
        paidAt: new Date('2026-12-02T09:10:00Z'),
        paymentMode: 'NEFT',
        transactionRef: 'NEFT-771204',
        receiptNo: 'RCPT-90204',
      },
    ],
  });

  // Society Expenses + Audit History
  const exp1 = await prisma.expense.create({
    data: {
      societyId: society.id,
      title: 'Tower A & B Common Corridor LED & Substation Power',
      category: 'Electricity',
      amount: 64200,
      transactionDate: '2026-12-01',
      paymentMethod: 'NEFT Bank Transfer',
      vendorName: 'Metro Grid Power Utility',
      vendorContact: 'billing@metrogrid.in',
      description: 'Monthly common area electricity consumption including basement ventilation and podium lighting.',
      publishedToResidents: true,
      createdById: adminUser.id,
    },
  });

  await prisma.expense.createMany({
    data: [
      {
        societyId: society.id,
        title: 'Gate Security Agency Monthly Retainer (12 Guards)',
        category: 'Security salaries',
        amount: 218000,
        transactionDate: '2026-12-01',
        paymentMethod: 'RTGS',
        vendorName: 'Sentinel Urban Guarding Pvt Ltd',
        vendorContact: '+91 22 4090 1100',
        description: '3-shift round-the-clock security staffing for North Plaza, Atrium, and Service Gates.',
        publishedToResidents: true,
        createdById: adminUser.id,
      },
      {
        societyId: society.id,
        title: 'Schindler High-Speed Lift Preventive Service',
        category: 'Lift maintenance',
        amount: 32500,
        transactionDate: '2026-11-28',
        paymentMethod: 'Corporate Cheque #4419',
        vendorName: 'Schindler India Elevators',
        vendorContact: 'service@schindler.in',
        description: 'Quarterly traction calibration and emergency brake certification across 6 passenger lifts.',
        publishedToResidents: false,
        createdById: adminUser.id,
      },
    ],
  });

  await prisma.expenseAudit.create({
    data: {
      expenseId: exp1.id,
      editedById: adminUser.id,
      summary: 'Approved & published monthly utility bill for resident transparency statement',
      previousData: JSON.stringify({ publishedToResidents: false }),
      newData: JSON.stringify({ publishedToResidents: true }),
    },
  });

  // Notices
  await prisma.notice.createMany({
    data: [
      {
        societyId: society.id,
        title: 'Annual Fire Safety & Evacuation Drill — Saturday 10:30 AM',
        category: 'Security',
        priority: 'Urgent',
        summary: 'Mandatory 20-minute fire alarm & assembly test across Towers A, B, and C. Elevators will briefly pause.',
        targetAudience: 'ALL_RESIDENTS',
        pinned: true,
        createdById: adminUser.id,
      },
      {
        societyId: society.id,
        title: 'EV Fast-Charging Bays Activated in Basement Level 1',
        category: 'Maintenance',
        priority: 'Normal',
        summary: 'Six new 22kW RFID-enabled EV charging points are now live near Pillar B-14. Activate via resident pass.',
        targetAudience: 'ALL_RESIDENTS',
        pinned: false,
        createdById: adminUser.id,
      },
      {
        societyId: society.id,
        title: 'Night Gate Protocol Update for Delivery Riders',
        category: 'Security',
        priority: 'Normal',
        summary: 'All post-11 PM deliveries require intercom verification at North Plaza Gate.',
        targetAudience: 'SECURITY',
        pinned: false,
        createdById: adminUser.id,
      },
    ],
  });

  // Complaints
  await prisma.complaint.createMany({
    data: [
      {
        societyId: society.id,
        flatId: flats['A-1204'].id,
        userId: residentAnanya.id,
        title: 'Master Bathroom Pressure Reducer Valve Noise',
        category: 'Plumbing',
        description: 'Audible humming sound from pressure valve when hot water line opens.',
        priority: 'Medium',
        status: 'IN_PROGRESS',
        assignee: 'Raju Plumbing Team',
        remarksJson: JSON.stringify([
          { by: 'Arjun Mehta (Admin)', text: 'Plumber scheduled for 4:30 PM inspection.', at: 'Today 11:20 AM' },
        ]),
      },
      {
        societyId: society.id,
        flatId: flats['B-0802'].id,
        userId: residentSiddharth.id,
        title: 'Tower B Lift #2 Leveling Alignment',
        category: 'Lift',
        description: 'Lift pauses 1 inch below floor threshold on Level 8.',
        priority: 'High',
        status: 'ASSIGNED',
        assignee: 'Schindler Onsite Engineer',
        remarksJson: JSON.stringify([
          { by: 'Arjun Mehta (Admin)', text: 'Escalated to Schindler priority SLA.', at: 'Today 09:45 AM' },
        ]),
      },
      {
        societyId: society.id,
        flatId: flats['B-1103'].id,
        userId: residentMeera.id,
        title: 'Basement Pillar B-18 Lighting Dim',
        category: 'Electrical',
        description: 'Overhead LED tube flickering near parking bay B1-B-18.',
        priority: 'Low',
        status: 'SUBMITTED',
        remarksJson: '[]',
      },
    ],
  });

  // Facilities & Bookings
  const fac1 = await prisma.facility.create({
    data: {
      societyId: society.id,
      name: 'Skyline Clubhouse & Pool Deck',
      type: 'Clubhouse',
      location: 'Podium Level 4',
      openHours: '06:00 AM – 10:00 PM',
      capacity: 40,
      hourlyCharge: 0,
      rules: 'Residents must carry digital pass. Max 2 guests per flat.',
      requiresAdminApproval: false,
    },
  });
  const fac2 = await prisma.facility.create({
    data: {
      societyId: society.id,
      name: 'Crestview Athletic Gym',
      type: 'Gym',
      location: 'Podium Level 2',
      openHours: '05:30 AM – 10:30 PM',
      capacity: 20,
      hourlyCharge: 0,
      rules: 'Clean indoor athletic shoes required.',
      requiresAdminApproval: false,
    },
  });
  const fac3 = await prisma.facility.create({
    data: {
      societyId: society.id,
      name: 'Meridian Grand Party Hall',
      type: 'Party Hall',
      location: 'Tower B Terrace, Level 28',
      openHours: '10:00 AM – 11:30 PM',
      capacity: 80,
      hourlyCharge: 2500,
      rules: 'Requires Admin committee approval 48 hrs in advance. Acoustic limit after 10 PM.',
      requiresAdminApproval: true,
    },
  });
  const fac4 = await prisma.facility.create({
    data: {
      societyId: society.id,
      name: 'Indoor Badminton Court A',
      type: 'Sports Facilities',
      location: 'Sports Pavilion, B1',
      openHours: '06:00 AM – 11:00 PM',
      capacity: 4,
      hourlyCharge: 250,
      rules: 'Non-marking gum sole shoes mandatory.',
      requiresAdminApproval: true,
    },
  });
  await prisma.facility.create({
    data: {
      societyId: society.id,
      name: 'Horizon Community Hall',
      type: 'Community Hall',
      location: 'Tower C Atrium',
      openHours: '08:00 AM – 10:00 PM',
      capacity: 60,
      hourlyCharge: 1200,
      rules: 'Suitable for workshops, AGM meetings, and resident gatherings.',
      requiresAdminApproval: true,
    },
  });

  await prisma.facilityBooking.createMany({
    data: [
      {
        societyId: society.id,
        facilityId: fac4.id,
        flatId: flats['A-1204'].id,
        userId: residentAnanya.id,
        date: '2026-12-05',
        startSlot: '19:00',
        endSlot: '20:00',
        purpose: 'Evening Badminton Doubles',
        status: 'APPROVED',
      },
      {
        societyId: society.id,
        facilityId: fac3.id,
        flatId: flats['B-0802'].id,
        userId: residentSiddharth.id,
        date: '2026-12-12',
        startSlot: '19:30',
        endSlot: '22:30',
        purpose: 'Family Anniversary Dinner',
        status: 'PENDING',
      },
    ],
  });

  // Pre-approved pass with valid QR token & OTP
  const qrToken1 = crypto.randomBytes(12).toString('hex');
  await prisma.preApprovedPass.create({
    data: {
      societyId: society.id,
      flatId: flats['A-1204'].id,
      createdById: residentAnanya.id,
      visitorName: 'Aarav Khanna',
      visitorMobile: '+91 98209 55110',
      category: 'Guest',
      expectedDate: todayStr,
      expectedTime: '07:30 PM',
      otpCode: '749201',
      qrToken: qrToken1,
      singleUse: true,
      used: false,
      status: 'ACTIVE',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  // Visitor logs
  await prisma.visitorLog.createMany({
    data: [
      {
        societyId: society.id,
        flatId: flats['A-1204'].id,
        name: 'Rohan Malhotra',
        mobile: '+91 98204 51290',
        category: 'Guest',
        vehicleNo: 'MH-02-EQ-4821',
        gate: 'North Plaza Gate',
        status: 'PENDING',
        passCode: '8492',
        loggedByGuardId: guard1.id,
      },
      {
        societyId: society.id,
        flatId: flats['A-1204'].id,
        name: 'Swiggy Instamart Dispatch',
        mobile: '+91 97651 22014',
        category: 'Delivery',
        subCategory: 'Grocery delivery',
        serviceProvider: 'Swiggy Instamart',
        gate: 'Service Bay 1',
        status: 'PENDING',
        passCode: '3107',
        loggedByGuardId: guard1.id,
      },
      {
        societyId: society.id,
        flatId: flats['B-0802'].id,
        name: 'Dr. Kavita Iyer',
        mobile: '+91 98192 88401',
        category: 'Family',
        vehicleNo: 'MH-01-DK-9902',
        gate: 'North Plaza Gate',
        status: 'APPROVED',
        passCode: '6724',
        loggedByGuardId: guard1.id,
      },
      {
        societyId: society.id,
        flatId: flats['C-1501'].id,
        name: 'Daikin Climate Engineer',
        mobile: '+91 99301 45011',
        category: 'Service provider',
        serviceProvider: 'Daikin Care',
        gate: 'Service Bay 1',
        status: 'CHECKED_IN',
        passCode: '5518',
        entryTime: new Date(Date.now() - 35 * 60 * 1000),
        loggedByGuardId: guard1.id,
      },
      {
        societyId: society.id,
        flatId: flats['B-1103'].id,
        name: 'Uber Premier Cab',
        mobile: '+91 91670 33120',
        category: 'Cab',
        subCategory: 'Taxi and cab',
        serviceProvider: 'Uber',
        vehicleNo: 'MH-03-AZ-7120',
        gate: 'North Plaza Gate',
        status: 'CHECKED_IN',
        passCode: '1940',
        entryTime: new Date(Date.now() - 18 * 60 * 1000),
        loggedByGuardId: guard1.id,
      },
    ],
  });

  // Domestic Staff
  const staff1 = await prisma.domesticStaff.create({
    data: {
      societyId: society.id,
      name: 'Sunita Devi',
      role: 'Maid',
      mobile: '+91 98219 11204',
      passCode: 'STAFF-2091',
      schedule: 'Daily • 08:30 AM – 11:30 AM',
      flatMappingsJson: JSON.stringify(['A-1204', 'A-0402']),
      inPremises: true,
    },
  });
  await prisma.domesticStaff.createMany({
    data: [
      {
        societyId: society.id,
        name: 'Ramesh Thakur',
        role: 'Driver',
        mobile: '+91 97682 40198',
        passCode: 'STAFF-1844',
        schedule: 'Mon–Sat • 09:00 AM – 07:00 PM',
        flatMappingsJson: JSON.stringify(['A-1204']),
        inPremises: false,
      },
      {
        societyId: society.id,
        name: 'Lakshmi Nair',
        role: 'Cook',
        mobile: '+91 99204 56710',
        passCode: 'STAFF-2308',
        schedule: 'Daily • 07:00 AM & 06:30 PM',
        flatMappingsJson: JSON.stringify(['A-1204', 'B-0802']),
        inPremises: false,
      },
    ],
  });
  await prisma.staffAttendance.create({
    data: {
      staffId: staff1.id,
      date: todayStr,
      verifiedByGuardId: guard1.id,
    },
  });

  // Vehicles
  await prisma.vehicle.createMany({
    data: [
      {
        societyId: society.id,
        flatId: flats['A-1204'].id,
        plateNumber: 'MH-01-ER-9042',
        model: 'Hyundai Ioniq 5 (White)',
        type: 'EV',
        parkingSlot: 'B1-A-104',
        rfidSticker: 'RFID-88412',
        insidePremises: true,
      },
      {
        societyId: society.id,
        flatId: flats['A-1204'].id,
        plateNumber: 'MH-02-DK-3318',
        model: 'BMW X1 sDrive (Midnight Blue)',
        type: 'Four Wheeler',
        parkingSlot: 'B1-A-105',
        rfidSticker: 'RFID-88413',
        insidePremises: true,
      },
      {
        societyId: society.id,
        flatId: flats['B-0802'].id,
        plateNumber: 'MH-01-CD-4410',
        model: 'Volvo XC40 Recharge',
        type: 'EV',
        parkingSlot: 'B1-B-202',
        rfidSticker: 'RFID-88501',
        insidePremises: false,
      },
    ],
  });

  // Marketplace, Polls, Events, Documents
  await prisma.marketplaceListing.createMany({
    data: [
      {
        societyId: society.id,
        userId: residentSiddharth.id,
        flatNumber: 'B-0802',
        title: 'Herman Miller Aeron Ergonomic Chair',
        listingType: 'SELL',
        category: 'Furniture',
        price: 42000,
        condition: 'Like New',
        description: 'Size B graphite mesh, purchased 8 months ago. Barely used.',
      },
      {
        societyId: society.id,
        userId: residentNikhil.id,
        flatNumber: 'C-1501',
        title: '3BHK Penthouse Corner Suite Available for Lease',
        listingType: 'RENT',
        category: 'Real Estate',
        price: 115000,
        condition: 'Semi-Furnished',
        description: 'Panoramic city views, 2 covered EV parking bays, modular kitchen.',
      },
      {
        societyId: society.id,
        userId: residentMeera.id,
        flatNumber: 'B-1103',
        title: 'Yonex Astrox 99 Badminton Racket Pair',
        listingType: 'SELL',
        category: 'Sports',
        price: 6800,
        condition: 'Like New',
        description: 'Freshly strung at 26 lbs with thermal cover bag.',
      },
    ],
  });

  await prisma.poll.create({
    data: {
      societyId: society.id,
      question: 'Preferred timing for Sunday Clubhouse Acoustic Evenings?',
      optionsJson: JSON.stringify([
        { id: 'opt1', label: '5:30 PM – 7:30 PM', votes: 18 },
        { id: 'opt2', label: '7:00 PM – 9:00 PM', votes: 31 },
        { id: 'opt3', label: 'Bi-weekly Saturday Evening', votes: 12 },
      ]),
      closesAt: '2026-12-15',
      createdById: adminUser.id,
    },
  });

  await prisma.societyEvent.create({
    data: {
      societyId: society.id,
      title: 'Winter Acoustic Jazz & Artisan Coffee Evening',
      date: '2026-12-07 • 06:30 PM',
      location: 'Skyline Courtyard & Pool Deck',
      description: 'Live acoustic trio, barista bar, and supervised kids creative corner.',
      rsvpUserIdsJson: JSON.stringify([residentAnanya.id, residentSiddharth.id]),
      createdById: adminUser.id,
    },
  });

  await prisma.document.createMany({
    data: [
      {
        societyId: society.id,
        title: 'Crestview Cooperative Housing Society Bylaws 2026',
        category: 'Bylaws',
        fileUrl: '/uploads/sample-bylaws.txt',
        visibility: 'ALL',
        uploadedById: adminUser.id,
      },
      {
        societyId: society.id,
        title: 'Q3 Audited Financial Statement & Sinking Fund Report',
        category: 'Financial',
        fileUrl: '/uploads/sample-financials.txt',
        visibility: 'ALL',
        uploadedById: adminUser.id,
      },
    ],
  });

  await prisma.auditLog.create({
    data: {
      societyId: society.id,
      actorId: adminUser.id,
      actorRole: 'ADMIN',
      action: 'SYSTEM_SEED',
      entityType: 'Society',
      entityId: society.id,
      details: 'Initialized SocietySphere production seed data for The Crestview Residences',
    },
  });

  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
