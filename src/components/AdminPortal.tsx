import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  Building2,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Dumbbell,
  FileBarChart,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  Plus,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { CommunityHubPanel } from './shared/CommunityExtras';
import {
  AdminExpenseTrackerTab,
  AdminMaintenanceTab,
  AdminReportsTab,
} from './admin/AdminFinanceAndOps';
import {
  Modal,
  NotificationBell,
  SkeletonGrid,
  StatCard,
  StatusBadge,
} from './ui/Primitives';

type AdminTab =
  | 'overview'
  | 'flats'
  | 'security'
  | 'maintenance'
  | 'expenses'
  | 'notices'
  | 'complaints'
  | 'facilities'
  | 'reports'
  | 'settings';

const NAV_ITEMS: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'flats', label: 'Flats & Residents', icon: <Home className="h-4 w-4" /> },
  { id: 'security', label: 'Guards & Staff', icon: <ShieldCheck className="h-4 w-4" /> },
  { id: 'maintenance', label: 'Maintenance', icon: <CreditCard className="h-4 w-4" /> },
  { id: 'expenses', label: 'Expense Tracker', icon: <Wallet className="h-4 w-4" /> },
  { id: 'notices', label: 'Notices & Community', icon: <Megaphone className="h-4 w-4" /> },
  { id: 'complaints', label: 'Complaints', icon: <Wrench className="h-4 w-4" /> },
  { id: 'facilities', label: 'Facilities & Bookings', icon: <Dumbbell className="h-4 w-4" /> },
  { id: 'reports', label: 'Reports', icon: <FileBarChart className="h-4 w-4" /> },
  { id: 'settings', label: 'Settings & Audit', icon: <Settings className="h-4 w-4" /> },
];

export const AdminPortal: React.FC = () => {
  const { user, logout, pushToast, socket } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [dashboard, setDashboard] = useState<any>(null);
  const [flats, setFlats] = useState<any[]>([]);
  const [residents, setResidents] = useState<any[]>([]);
  const [guards, setGuards] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [notices, setNotices] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [facilities, setFacilities] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);

  // Modals
  const [flatModalOpen, setFlatModalOpen] = useState(false);
  const [residentModalOpen, setResidentModalOpen] = useState(false);
  const [guardModalOpen, setGuardModalOpen] = useState(false);
  const [shiftModalGuard, setShiftModalGuard] = useState<any | null>(null);
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [complaintModal, setComplaintModal] = useState<any | null>(null);
  const [facilityModalOpen, setFacilityModalOpen] = useState(false);

  // Forms
  const [flatForm, setFlatForm] = useState({
    flatNumber: '',
    building: 'Tower A — Solstice',
    wing: 'North Wing',
    floor: '1',
    areaSqFt: '1450',
    occupancyStatus: 'VACANT',
  });
  const [resForm, setResForm] = useState({
    name: '',
    email: '',
    mobile: '',
    password: 'Resident@123',
    flatId: '',
    residentType: 'OWNER',
  });
  const [guardForm, setGuardForm] = useState({
    name: '',
    email: '',
    mobile: '',
    password: 'Security@123',
    badgeNumber: '',
    shiftType: 'MORNING',
    shiftTiming: '06:00 AM – 02:00 PM',
    gateAssigned: 'North Plaza Gate',
  });
  const [shiftForm, setShiftForm] = useState({
    shiftType: 'MORNING',
    shiftTiming: '06:00 AM – 02:00 PM',
    gateAssigned: 'North Plaza Gate',
  });
  const [staffForm, setStaffForm] = useState({
    name: '',
    role: 'Maid',
    mobile: '',
    schedule: 'Daily • 08:30 AM – 12:30 PM',
    flatNumbers: 'A-1204',
  });
  const [noticeForm, setNoticeForm] = useState({
    title: '',
    category: 'Maintenance',
    priority: 'Normal',
    summary: '',
    targetAudience: 'ALL_RESIDENTS',
    targetValue: '',
    pinned: false,
  });
  const [noticeFile, setNoticeFile] = useState<File | null>(null);
  const [compUpdate, setCompUpdate] = useState({ status: 'IN_PROGRESS', assignee: '', remark: '' });
  const [facForm, setFacForm] = useState({
    name: '',
    type: 'Clubhouse',
    location: '',
    openHours: '06:00 AM – 10:00 PM',
    capacity: '30',
    hourlyCharge: '0',
    rules: 'Standard society rules apply.',
    requiresAdminApproval: true,
  });

  const loadDashboard = useCallback(async () => {
    try {
      const [dash, fl] = await Promise.all([
        apiFetch('/api/admin/dashboard'),
        apiFetch<{ flats: any[] }>('/api/admin/flats'),
      ]);
      setDashboard(dash);
      setFlats(fl.flats);
      setSettings(dash.society);
    } catch (err: any) {
      pushToast({ title: 'Load failed', description: err.message, variant: 'danger' });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  const loadTabDetails = useCallback(async (tab: AdminTab) => {
    try {
      if (tab === 'flats') {
        const [fl, res] = await Promise.all([
          apiFetch<{ flats: any[] }>('/api/admin/flats'),
          apiFetch<{ residents: any[] }>('/api/admin/residents'),
        ]);
        setFlats(fl.flats);
        setResidents(res.residents);
      } else if (tab === 'security') {
        const [g, s] = await Promise.all([
          apiFetch<{ guards: any[] }>('/api/admin/guards'),
          apiFetch<{ staff: any[] }>('/api/admin/staff'),
        ]);
        setGuards(g.guards);
        setStaffList(s.staff);
      } else if (tab === 'notices') {
        const n = await apiFetch<{ notices: any[] }>('/api/admin/notices');
        setNotices(n.notices);
      } else if (tab === 'complaints') {
        const c = await apiFetch<{ complaints: any[] }>('/api/admin/complaints');
        setComplaints(c.complaints);
      } else if (tab === 'facilities') {
        const f = await apiFetch<{ facilities: any[]; bookings: any[] }>('/api/admin/facilities');
        setFacilities(f.facilities);
        setBookings(f.bookings);
      } else if (tab === 'settings') {
        const [s, a] = await Promise.all([
          apiFetch<{ society: any }>('/api/admin/settings'),
          apiFetch<{ logs: any[] }>('/api/admin/audit-logs'),
        ]);
        setSettings(s.society);
        setAuditLogs(a.logs);
      }
    } catch (err: any) {
      pushToast({ title: 'Data error', description: err.message, variant: 'danger' });
    }
  }, [pushToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    loadTabDetails(activeTab);
  }, [activeTab, loadTabDetails]);

  useEffect(() => {
    if (!socket) return;
    const onEmergency = () => loadDashboard();
    socket.on('emergency_alert', onEmergency);
    socket.on('emergency_updated', onEmergency);
    return () => {
      socket.off('emergency_alert', onEmergency);
      socket.off('emergency_updated', onEmergency);
    };
  }, [socket, loadDashboard]);

  // Actions
  const handleCreateFlat = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/flats', { method: 'POST', body: JSON.stringify(flatForm) });
      pushToast({ title: `Flat ${flatForm.flatNumber} added`, variant: 'success' });
      setFlatModalOpen(false);
      loadTabDetails('flats');
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleDeleteFlat = async (id: string) => {
    try {
      await apiFetch(`/api/admin/flats/${id}`, { method: 'DELETE' });
      pushToast({ title: 'Flat removed', variant: 'info' });
      loadTabDetails('flats');
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleCreateResident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/residents', { method: 'POST', body: JSON.stringify(resForm) });
      pushToast({ title: 'Resident account created', variant: 'success' });
      setResidentModalOpen(false);
      setResForm({ name: '', email: '', mobile: '', password: 'Resident@123', flatId: '', residentType: 'OWNER' });
      loadTabDetails('flats');
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleToggleResident = async (r: any) => {
    try {
      await apiFetch(`/api/admin/residents/${r.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !r.active }),
      });
      pushToast({
        title: `${r.name} ${r.active ? 'deactivated' : 'activated'}`,
        variant: r.active ? 'warning' : 'success',
      });
      loadTabDetails('flats');
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleCreateGuard = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/guards', { method: 'POST', body: JSON.stringify(guardForm) });
      pushToast({ title: 'Security guard account created', variant: 'success' });
      setGuardModalOpen(false);
      loadTabDetails('security');
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleUpdateShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftModalGuard) return;
    try {
      await apiFetch(`/api/admin/guards/${shiftModalGuard.id}`, {
        method: 'PATCH',
        body: JSON.stringify(shiftForm),
      });
      pushToast({ title: 'Shift schedule updated', variant: 'success' });
      setShiftModalGuard(null);
      loadTabDetails('security');
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleToggleGuardActive = async (g: any) => {
    try {
      await apiFetch(`/api/admin/guards/${g.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !g.user.active }),
      });
      pushToast({ title: `Guard ${g.user.active ? 'deactivated' : 'activated'}`, variant: 'info' });
      loadTabDetails('security');
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/staff', { method: 'POST', body: JSON.stringify(staffForm) });
      pushToast({ title: 'Domestic staff pass created', variant: 'success' });
      setStaffModalOpen(false);
      loadTabDetails('security');
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      Object.entries(noticeForm).forEach(([k, v]) => fd.append(k, String(v)));
      if (noticeFile) fd.append('attachment', noticeFile);
      await apiFetch('/api/admin/notices', { method: 'POST', body: fd });
      pushToast({ title: 'Notice broadcast sent', variant: 'success' });
      setNoticeModalOpen(false);
      setNoticeForm({
        title: '',
        category: 'Maintenance',
        priority: 'Normal',
        summary: '',
        targetAudience: 'ALL_RESIDENTS',
        targetValue: '',
        pinned: false,
      });
      setNoticeFile(null);
      loadTabDetails('notices');
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleUpdateNotice = async (id: string, patch: Record<string, unknown>) => {
    await apiFetch(`/api/admin/notices/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    loadTabDetails('notices');
  };

  const handleDeleteNotice = async (id: string) => {
    await apiFetch(`/api/admin/notices/${id}`, { method: 'DELETE' });
    pushToast({ title: 'Notice deleted', variant: 'info' });
    loadTabDetails('notices');
  };

  const handleUpdateComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintModal) return;
    try {
      await apiFetch(`/api/admin/complaints/${complaintModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify(compUpdate),
      });
      pushToast({ title: 'Complaint updated & resident notified', variant: 'success' });
      setComplaintModal(null);
      loadTabDetails('complaints');
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleCreateFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/facilities', { method: 'POST', body: JSON.stringify(facForm) });
      pushToast({ title: 'Facility added', variant: 'success' });
      setFacilityModalOpen(false);
      loadTabDetails('facilities');
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleToggleFacilityBlock = async (f: any) => {
    await apiFetch(`/api/admin/facilities/${f.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ blockedForMaintenance: !f.blockedForMaintenance }),
    });
    loadTabDetails('facilities');
  };

  const handleBookingDecision = async (id: string, status: 'APPROVED' | 'REJECTED' | 'CANCELLED') => {
    await apiFetch(`/api/admin/bookings/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    pushToast({ title: `Booking ${status.toLowerCase()}`, variant: status === 'APPROVED' ? 'success' : 'warning' });
    loadTabDetails('facilities');
    loadDashboard();
  };

  const handleEmergencyAction = async (id: string, status: 'ACKNOWLEDGED' | 'RESOLVED') => {
    await apiFetch(`/api/admin/emergencies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    pushToast({ title: `Emergency ${status.toLowerCase()}`, variant: 'success' });
    loadDashboard();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      const res = await apiFetch<{ society: any }>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      });
      setSettings(res.society);
      pushToast({ title: 'Society settings saved', variant: 'success' });
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const SidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#101C35] text-white">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] shadow-md shadow-[#2563EB]/30">
            <Building2 className="h-5 w-5 text-white" />
          </div>
          {(!sidebarCollapsed || isMobile) && (
            <div className="truncate">
              <span className="font-display text-base font-bold tracking-tight">
                Society<span className="text-[#3B82F6]">Sphere</span>
              </span>
              <p className="text-[10px] font-medium uppercase tracking-widest text-slate-400">
                Admin Committee
              </p>
            </div>
          )}
        </div>
        {!isMobile ? (
          <button
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
            className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:inline-flex"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        ) : (
          <button onClick={() => setMobileNavOpen(false)} className="rounded-lg p-1.5 text-slate-400">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                active ? 'text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              {active && (
                <motion.div
                  layoutId={isMobile ? 'adm-mob' : 'adm-desk'}
                  transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                  className="absolute inset-0 rounded-xl bg-[#2563EB] shadow-md shadow-[#2563EB]/25"
                />
              )}
              <span className="relative z-10 shrink-0">{item.icon}</span>
              {(!sidebarCollapsed || isMobile) && (
                <span className="relative z-10 truncate">{item.label}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl bg-[#172B4D]/80 p-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-xs font-bold">
            {user?.name?.slice(0, 2).toUpperCase()}
          </div>
          {(!sidebarCollapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">{user?.name}</p>
              <p className="truncate text-[10px] text-slate-400">{user?.email}</p>
            </div>
          )}
          <button onClick={logout} title="Sign out" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  const stats = dashboard?.stats;

  return (
    <div className="flex min-h-screen bg-[#F4F6FA] text-[#172033]">
      <motion.aside
        animate={{ width: sidebarCollapsed ? 76 : 256 }}
        transition={{ duration: 0.22 }}
        className="hidden shrink-0 lg:block"
      >
        <div className="sticky top-0 h-screen">{SidebarContent(false)}</div>
      </motion.aside>

      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="fixed inset-0 bg-[#101C35]/60" onClick={() => setMobileNavOpen(false)} />
            <motion.div initial={{ x: -270 }} animate={{ x: 0 }} exit={{ x: -270 }} className="relative z-10 h-full w-72">
              {SidebarContent(true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileNavOpen(true)} className="rounded-lg border border-slate-200 p-2 lg:hidden">
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="font-display text-lg font-bold text-[#172033] sm:text-xl">
              {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {dashboard?.activeAlerts?.length > 0 && (
              <StatusBadge label={`${dashboard.activeAlerts.length} ACTIVE SOS`} tone="red" variant="solid" pulse />
            )}
            <button
              onClick={() => setNoticeModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3B82F6]"
            >
              <Plus className="h-3.5 w-3.5" /> Publish Notice
            </button>
            <NotificationBell />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-8">
          {loading ? (
            <SkeletonGrid count={4} />
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
              >
                {activeTab === 'overview' && dashboard && (
                  <>
                    {/* Architectural Welcome Banner */}
                    <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-[#101C35] shadow-lg">
                      <img
                        src="/images/society-complex.jpg"
                        alt="Society Complex"
                        className="absolute inset-0 h-full w-full object-cover opacity-55"
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(95deg, rgba(16, 28, 53, 0.95) 0%, rgba(16, 28, 53, 0.78) 55%, rgba(16, 28, 53, 0.45) 100%)',
                        }}
                      />
                      <div className="relative z-10 flex flex-col justify-between gap-4 p-6 text-white sm:p-8 lg:flex-row lg:items-end">
                        <div>
                          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium backdrop-blur-md">
                            <span className="h-2 w-2 rounded-full bg-[#059669]" />
                            {dashboard.society?.name} • RERA {dashboard.society?.reraId}
                          </span>
                          <h2 className="mt-3 font-display text-2xl font-extrabold sm:text-3xl">
                            Committee Command Center
                          </h2>
                          <p className="mt-1 text-sm text-slate-200">
                            {dashboard.society?.address}, {dashboard.society?.city}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-3">
                          <div className="rounded-2xl border border-white/15 bg-[#101C35]/75 px-4 py-3 backdrop-blur-md">
                            <p className="text-[11px] uppercase text-slate-300">Collected</p>
                            <p className="font-display text-xl font-bold text-[#3B82F6]">
                              ₹{Number(stats.totalMaintenanceCollected).toLocaleString()}
                            </p>
                          </div>
                          <div className="rounded-2xl border border-white/15 bg-[#101C35]/75 px-4 py-3 backdrop-blur-md">
                            <p className="text-[11px] uppercase text-slate-300">Occupancy</p>
                            <p className="font-display text-xl font-bold">
                              {stats.occupiedFlats}/{stats.totalFlats} Flats
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Important Alerts if active */}
                    {dashboard.activeAlerts?.length > 0 && (
                      <div className="space-y-2">
                        {dashboard.activeAlerts.map((al: any) => (
                          <div
                            key={al.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DC2626]/40 bg-white p-4 shadow-xs ring-1 ring-[#DC2626]/20"
                          >
                            <div className="flex items-center gap-3">
                              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DC2626] text-white">
                                <ShieldAlert className="h-5 w-5" />
                              </span>
                              <div>
                                <div className="flex items-center gap-2">
                                  <StatusBadge label={`${al.category} ALERT`} tone="red" variant="solid" pulse />
                                  <span className="text-xs font-semibold text-[#64748B]">
                                    {al.flat?.flatNumber || al.sourceRole} • {al.triggeredBy?.name}
                                  </span>
                                </div>
                                <p className="mt-1 text-sm font-bold text-[#172033]">{al.description}</p>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              {al.status === 'ACTIVE' && (
                                <button
                                  onClick={() => handleEmergencyAction(al.id, 'ACKNOWLEDGED')}
                                  className="rounded-xl bg-[#EA580C] px-3 py-2 text-xs font-bold text-white"
                                >
                                  Acknowledge
                                </button>
                              )}
                              <button
                                onClick={() => handleEmergencyAction(al.id, 'RESOLVED')}
                                className="rounded-xl bg-[#059669] px-3 py-2 text-xs font-bold text-white"
                              >
                                Resolve
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* 10 Operational Summary Cards */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                      <StatCard title="Total Flats" value={stats.totalFlats} subtitle="Registered units" icon={<Building2 className="h-4 w-4" />} accent="navy" />
                      <StatCard title="Occupied Flats" value={stats.occupiedFlats} subtitle="Owners & tenants" icon={<Home className="h-4 w-4" />} accent="emerald" />
                      <StatCard title="Vacant Flats" value={stats.vacantFlats} subtitle="Ready for occupancy" icon={<Home className="h-4 w-4" />} accent="blue" />
                      <StatCard title="Total Residents" value={stats.totalResidents} subtitle="Active accounts" icon={<Users className="h-4 w-4" />} accent="blue" />
                      <StatCard title="Security Guards" value={stats.totalGuards} subtitle="Active gate staff" icon={<ShieldCheck className="h-4 w-4" />} accent="navy" />
                      <StatCard title="Today's Visitors" value={stats.todaysVisitors} subtitle="Gate log entries" icon={<UserCheck className="h-4 w-4" />} accent="emerald" />
                      <StatCard title="Pending Complaints" value={stats.pendingComplaints} subtitle="Open & assigned" icon={<Wrench className="h-4 w-4" />} accent="orange" />
                      <StatCard title="Pending Payments" value={stats.pendingMaintenancePayments} subtitle="Unpaid & overdue bills" icon={<AlertTriangle className="h-4 w-4" />} accent="red" />
                      <StatCard title="Total Collected" value={`₹${Number(stats.totalMaintenanceCollected).toLocaleString()}`} subtitle="Verified receipts" icon={<CreditCard className="h-4 w-4" />} accent="emerald" />
                      <StatCard title="Upcoming Bookings" value={stats.upcomingFacilityBookings} subtitle="Facility schedule" icon={<CalendarCheck className="h-4 w-4" />} accent="blue" />
                    </div>

                    {/* Operational Queues */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                      {/* Pending Administrative Approvals */}
                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                          <h3 className="font-display text-base font-bold">Pending Approvals</h3>
                          <StatusBadge label={`${dashboard.pendingApprovals.length} Pending`} tone="orange" />
                        </div>
                        <div className="mt-4 space-y-3">
                          {dashboard.pendingApprovals.length === 0 ? (
                            <p className="text-xs text-[#64748B]">No pending booking approvals.</p>
                          ) : (
                            dashboard.pendingApprovals.map((b: any) => (
                              <div key={b.id} className="rounded-xl border border-slate-200 p-3.5">
                                <p className="text-sm font-bold text-[#172033]">{b.facility?.name}</p>
                                <p className="text-xs text-[#64748B]">
                                  Flat {b.flat?.flatNumber} ({b.user?.name}) • {b.date} ({b.startSlot}–{b.endSlot})
                                </p>
                                <div className="mt-3 flex gap-2">
                                  <button
                                    onClick={() => handleBookingDecision(b.id, 'APPROVED')}
                                    className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-bold text-white"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={() => handleBookingDecision(b.id, 'REJECTED')}
                                    className="rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-bold text-white"
                                  >
                                    Reject
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Recent Complaints */}
                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                          <h3 className="font-display text-base font-bold">Recent Complaints</h3>
                          <button onClick={() => setActiveTab('complaints')} className="text-xs font-semibold text-[#2563EB]">
                            Manage →
                          </button>
                        </div>
                        <div className="mt-4 space-y-3">
                          {dashboard.recentComplaints.map((c: any) => (
                            <div key={c.id} className="rounded-xl border border-slate-200 p-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#2563EB]">{c.flat?.flatNumber} • {c.category}</span>
                                <StatusBadge label={c.status} tone={c.status === 'RESOLVED' ? 'emerald' : 'orange'} dot={false} />
                              </div>
                              <p className="mt-1 text-sm font-semibold text-[#172033]">{c.title}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Recent Activities & Notices */}
                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                          <h3 className="font-display text-base font-bold">Recent Society Activity</h3>
                          <Activity className="h-4 w-4 text-[#2563EB]" />
                        </div>
                        <div className="mt-4 space-y-2.5">
                          {dashboard.recentActivities.slice(0, 6).map((act: any) => (
                            <div key={act.id} className="border-b border-slate-100 pb-2 text-xs last:border-none">
                              <p className="font-semibold text-[#172033]">{act.details}</p>
                              <p className="text-[11px] text-[#64748B]">
                                {act.actor?.name} ({act.actorRole}) • {new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {activeTab === 'flats' && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <div>
                        <h2 className="font-display text-lg font-bold">Flats & Resident Directory</h2>
                        <p className="text-xs text-[#64748B]">Manage apartments, owners/tenants, and activate or deactivate resident accounts</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setFlatModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-[#172033] hover:bg-slate-50"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Flat
                        </button>
                        <button
                          onClick={() => setResidentModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#3B82F6]"
                        >
                          <UserPlus className="h-3.5 w-3.5" /> Create Resident Account
                        </button>
                      </div>
                    </div>

                    {/* Flats Grid */}
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {flats.map((f) => (
                        <div key={f.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                          <div className="flex items-start justify-between">
                            <div>
                              <h3 className="font-display text-lg font-bold text-[#172033]">{f.flatNumber}</h3>
                              <p className="text-xs text-[#64748B]">
                                {f.building} • {f.wing} • Floor {f.floor}
                              </p>
                            </div>
                            <StatusBadge
                              label={f.occupancyStatus.replace('_', ' ')}
                              tone={f.occupancyStatus === 'VACANT' ? 'slate' : 'emerald'}
                            />
                          </div>
                          <div className="mt-3 border-t border-slate-100 pt-3 text-xs">
                            <p className="font-semibold text-[#64748B]">
                              Residents: {f.residents?.map((r: any) => r.name).join(', ') || 'Unassigned'}
                            </p>
                            <div className="mt-3 flex items-center justify-between">
                              <span className="text-[#64748B]">{f.areaSqFt} sq.ft</span>
                              <button
                                onClick={() => handleDeleteFlat(f.id)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] hover:underline"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Resident Accounts Table */}
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                      <div className="border-b border-slate-100 px-6 py-4">
                        <h3 className="font-display text-base font-bold">Resident Accounts (RBAC Controlled)</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-semibold uppercase text-[#64748B]">
                              <th className="px-5 py-3">Name</th>
                              <th className="px-5 py-3">Flat</th>
                              <th className="px-5 py-3">Type</th>
                              <th className="px-5 py-3">Contact</th>
                              <th className="px-5 py-3">Account</th>
                              <th className="px-5 py-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {residents.map((r) => (
                              <tr key={r.id} className="hover:bg-slate-50">
                                <td className="px-5 py-3.5 font-semibold">{r.name}</td>
                                <td className="px-5 py-3.5 font-bold text-[#2563EB]">{r.flat?.flatNumber || 'Unassigned'}</td>
                                <td className="px-5 py-3.5 text-xs">{r.residentType || 'OWNER'}</td>
                                <td className="px-5 py-3.5 text-xs text-[#64748B]">
                                  <p>{r.email}</p>
                                  <p>{r.mobile}</p>
                                </td>
                                <td className="px-5 py-3.5">
                                  <StatusBadge label={r.active ? 'Active' : 'Deactivated'} tone={r.active ? 'emerald' : 'red'} />
                                </td>
                                <td className="px-5 py-3.5 text-right">
                                  <button
                                    onClick={() => handleToggleResident(r)}
                                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                                      r.active
                                        ? 'border border-[#DC2626]/30 text-[#DC2626] hover:bg-[#DC2626] hover:text-white'
                                        : 'bg-[#059669] text-white'
                                    }`}
                                  >
                                    {r.active ? 'Deactivate' : 'Activate'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'security' && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <div>
                        <h2 className="font-display text-lg font-bold">Security Guard & Shift Management</h2>
                        <p className="text-xs text-[#64748B]">Create guard accounts, assign shifts, track attendance, and manage permanent domestic staff</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setStaffModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-[#172033]"
                        >
                          <Plus className="h-3.5 w-3.5" /> Register Domestic Staff
                        </button>
                        <button
                          onClick={() => setGuardModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-bold text-white"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Security Guard
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {guards.map((g) => (
                        <div key={g.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                          <div className="flex items-start justify-between">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="rounded-lg bg-[#101C35] px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                                  {g.badgeNumber}
                                </span>
                                <StatusBadge label={g.shiftType} tone="blue" dot={false} />
                                <StatusBadge label={g.user?.active ? 'Active' : 'Inactive'} tone={g.user?.active ? 'emerald' : 'red'} />
                              </div>
                              <h3 className="mt-2 font-display text-base font-bold text-[#172033]">{g.user?.name}</h3>
                              <p className="text-xs text-[#64748B]">
                                {g.gateAssigned} • {g.shiftTiming}
                              </p>
                              <p className="mt-1 text-xs text-[#64748B]">
                                {g.user?.email} • {g.user?.mobile}
                              </p>
                            </div>
                          </div>
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                            <span className="text-xs text-[#64748B]">
                              Latest Attendance: {g.attendance?.[0]?.status || 'No check-in today'}
                            </span>
                            <div className="flex gap-2">
                              <button
                                onClick={() => {
                                  setShiftModalGuard(g);
                                  setShiftForm({
                                    shiftType: g.shiftType,
                                    shiftTiming: g.shiftTiming,
                                    gateAssigned: g.gateAssigned,
                                  });
                                }}
                                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#172033]"
                              >
                                Edit Shift
                              </button>
                              <button
                                onClick={() => handleToggleGuardActive(g)}
                                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                                  g.user?.active ? 'bg-[#DC2626] text-white' : 'bg-[#059669] text-white'
                                }`}
                              >
                                {g.user?.active ? 'Deactivate' : 'Activate'}
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Permanent Domestic Staff Registry */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <h3 className="font-display text-base font-bold">Permanent Domestic Help Registry</h3>
                      <p className="text-xs text-[#64748B]">Admin-controlled staff employment & flat mappings (Security records attendance only)</p>
                      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                        {staffList.map((s) => (
                          <div key={s.id} className="rounded-xl border border-slate-200 p-4">
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-xs font-bold text-[#2563EB]">{s.passCode}</span>
                              <StatusBadge label={s.inPremises ? 'Inside' : 'Outside'} tone={s.inPremises ? 'emerald' : 'slate'} />
                            </div>
                            <p className="mt-2 font-bold text-[#172033]">{s.name}</p>
                            <p className="text-xs text-[#64748B]">{s.role} • {s.mobile}</p>
                            <p className="mt-1 text-[11px] text-[#64748B]">
                              Flats: {(JSON.parse(s.flatMappingsJson || '[]') as string[]).join(', ') || 'None'}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'maintenance' && <AdminMaintenanceTab flats={flats} />}
                {activeTab === 'expenses' && <AdminExpenseTrackerTab />}

                {activeTab === 'notices' && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <div>
                        <h2 className="font-display text-lg font-bold">Official Notices & Announcements</h2>
                        <p className="text-xs text-[#64748B]">Target all residents, specific towers/wings/flats, or security personnel</p>
                      </div>
                      <button
                        onClick={() => setNoticeModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white"
                      >
                        <Plus className="h-4 w-4" /> Create Notice
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {notices.map((n) => (
                        <div key={n.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <StatusBadge label={n.targetAudience} tone="navy" dot={false} />
                              {n.pinned && <StatusBadge label="PINNED" tone="orange" />}
                            </div>
                            <h3 className="mt-3 font-display text-base font-bold text-[#172033]">{n.title}</h3>
                            <p className="mt-1 text-xs text-[#64748B]">{n.summary}</p>
                            {n.attachmentUrl && (
                              <a href={n.attachmentUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-semibold text-[#2563EB] hover:underline">
                                View Attachment →
                              </a>
                            )}
                          </div>
                          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                            <button
                              onClick={() => handleUpdateNotice(n.id, { pinned: !n.pinned })}
                              className="font-semibold text-[#2563EB]"
                            >
                              {n.pinned ? 'Unpin' : 'Pin'}
                            </button>
                            <button
                              onClick={() => handleUpdateNotice(n.id, { archived: !n.archived })}
                              className="font-semibold text-[#64748B]"
                            >
                              {n.archived ? 'Restore' : 'Archive'}
                            </button>
                            <button
                              onClick={() => handleDeleteNotice(n.id)}
                              className="font-semibold text-[#DC2626]"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <CommunityHubPanel isAdmin />
                  </div>
                )}

                {activeTab === 'complaints' && (
                  <div className="space-y-4">
                    {complaints.map((c) => (
                      <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge label={c.category} tone="blue" dot={false} />
                              <StatusBadge
                                label={c.status.replace('_', ' ')}
                                tone={c.status === 'RESOLVED' ? 'emerald' : c.status === 'REJECTED' ? 'red' : 'orange'}
                              />
                              <span className="text-xs font-semibold text-[#64748B]">
                                Flat {c.flat?.flatNumber} • {c.user?.name}
                              </span>
                            </div>
                            <h3 className="mt-2 font-display text-base font-bold text-[#172033]">{c.title}</h3>
                            <p className="mt-1 text-xs text-[#64748B]">{c.description}</p>
                            {c.photoUrl && (
                              <a href={c.photoUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-semibold text-[#2563EB]">
                                View Uploaded Photo →
                              </a>
                            )}
                          </div>
                          <button
                            onClick={() => {
                              setComplaintModal(c);
                              setCompUpdate({
                                status: c.status,
                                assignee: c.assignee || '',
                                remark: '',
                              });
                            }}
                            className="rounded-xl bg-[#101C35] px-4 py-2 text-xs font-bold text-white"
                          >
                            Assign / Update Status
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'facilities' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <div>
                        <h2 className="font-display text-lg font-bold">Society Facilities & Booking Rules</h2>
                        <p className="text-xs text-[#64748B]">Configure charges, hours, maintenance blocks, and approve resident reservations</p>
                      </div>
                      <button
                        onClick={() => setFacilityModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white"
                      >
                        <Plus className="h-4 w-4" /> Add Facility
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {facilities.map((f) => (
                        <div key={f.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                          <div className="flex items-center justify-between">
                            <StatusBadge label={f.type} tone="navy" dot={false} />
                            <StatusBadge
                              label={f.blockedForMaintenance ? 'Blocked' : 'Operational'}
                              tone={f.blockedForMaintenance ? 'red' : 'emerald'}
                            />
                          </div>
                          <h3 className="mt-3 font-display text-base font-bold text-[#172033]">{f.name}</h3>
                          <p className="text-xs text-[#64748B]">{f.location} • {f.openHours}</p>
                          <p className="mt-1 text-xs font-semibold text-[#2563EB]">
                            {f.hourlyCharge === 0 ? 'Complimentary' : `₹${f.hourlyCharge} / hr`} • Cap {f.capacity}
                          </p>
                          <p className="mt-2 text-[11px] text-[#64748B]">{f.rules}</p>
                          <button
                            onClick={() => handleToggleFacilityBlock(f)}
                            className={`mt-4 w-full rounded-xl py-2 text-xs font-bold ${
                              f.blockedForMaintenance
                                ? 'bg-[#059669] text-white'
                                : 'border border-[#EA580C]/40 text-[#EA580C]'
                            }`}
                          >
                            {f.blockedForMaintenance ? 'Unblock Facility' : 'Block for Maintenance'}
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <h3 className="font-display text-base font-bold">Booking Requests Queue</h3>
                      <div className="mt-4 space-y-3">
                        {bookings.map((b) => (
                          <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                            <div>
                              <p className="text-sm font-bold text-[#172033]">
                                {b.facility?.name} — Flat {b.flat?.flatNumber} ({b.user?.name})
                              </p>
                              <p className="text-xs text-[#64748B]">
                                {b.date} • {b.startSlot}–{b.endSlot} • {b.purpose || 'Resident Booking'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge
                                label={b.status}
                                tone={
                                  b.status === 'APPROVED'
                                    ? 'emerald'
                                    : b.status === 'PENDING'
                                    ? 'orange'
                                    : 'red'
                                }
                              />
                              {b.status === 'PENDING' && (
                                <>
                                  <button
                                    onClick={() => handleBookingDecision(b.id, 'APPROVED')}
                                    className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-bold text-white"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={() => handleBookingDecision(b.id, 'REJECTED')}
                                    className="rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-bold text-white"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {b.status === 'APPROVED' && (
                                <button
                                  onClick={() => handleBookingDecision(b.id, 'CANCELLED')}
                                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#64748B]"
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'reports' && <AdminReportsTab />}

                {activeTab === 'settings' && settings && (
                  <div className="space-y-6">
                    {/* Architectural Society Profile + Settings */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                        <div className="relative h-48">
                          <img src="/images/society-complex.jpg" alt="Society Complex" className="h-full w-full object-cover" />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#101C35]/85 via-transparent to-transparent" />
                          <div className="absolute bottom-4 left-5 text-white">
                            <h3 className="font-display text-xl font-bold">{settings.name}</h3>
                            <p className="flex items-center gap-1 text-xs text-slate-200">
                              <MapPin className="h-3.5 w-3.5" /> {settings.address}
                            </p>
                          </div>
                        </div>
                        <form onSubmit={handleSaveSettings} className="space-y-3.5 p-5">
                          <h4 className="font-display text-sm font-bold">Society Configuration & Privacy</h4>
                          <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs font-semibold">
                            <span>Enable Opt-in Resident Directory</span>
                            <input
                              type="checkbox"
                              checked={settings.directoryEnabled}
                              onChange={(e) => setSettings({ ...settings, directoryEnabled: e.target.checked })}
                              className="h-4 w-4 accent-[#2563EB]"
                            />
                          </label>
                          <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs font-semibold">
                            <span>Allow Emergency Gate Override by Security</span>
                            <input
                              type="checkbox"
                              checked={settings.emergencyOverride}
                              onChange={(e) => setSettings({ ...settings, emergencyOverride: e.target.checked })}
                              className="h-4 w-4 accent-[#2563EB]"
                            />
                          </label>
                          <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">
                            Save Configuration
                          </button>
                        </form>
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <h3 className="font-display text-base font-bold">System Audit Logs</h3>
                        <p className="text-xs text-[#64748B]">Immutable trace of admin, security, and payment events</p>
                        <div className="mt-4 max-h-96 space-y-2.5 overflow-y-auto">
                          {auditLogs.map((log) => (
                            <div key={log.id} className="rounded-xl border border-slate-100 bg-[#F4F6FA] p-3 text-xs">
                              <div className="flex justify-between font-bold text-[#172033]">
                                <span>{log.action}</span>
                                <span className="text-[11px] text-[#64748B]">
                                  {new Date(log.createdAt).toLocaleString()}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[#172033]">{log.details}</p>
                              <p className="text-[11px] text-[#64748B]">
                                Actor: {log.actor?.name} ({log.actorRole})
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>

      {/* Modals */}
      <Modal open={flatModalOpen} onClose={() => setFlatModalOpen(false)} title="Add Apartment Flat">
        <form onSubmit={handleCreateFlat} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Flat Number (e.g. A-1402)" value={flatForm.flatNumber} onChange={(e) => setFlatForm({ ...flatForm, flatNumber: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input required placeholder="Building / Tower" value={flatForm.building} onChange={(e) => setFlatForm({ ...flatForm, building: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input required placeholder="Wing" value={flatForm.wing} onChange={(e) => setFlatForm({ ...flatForm, wing: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input type="number" placeholder="Floor" value={flatForm.floor} onChange={(e) => setFlatForm({ ...flatForm, floor: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <select value={flatForm.occupancyStatus} onChange={(e) => setFlatForm({ ...flatForm, occupancyStatus: e.target.value })} className="rounded-xl border border-slate-200 px-2 py-2 text-xs">
              <option value="VACANT">Vacant</option>
              <option value="OWNER_OCCUPIED">Owner Occupied</option>
              <option value="TENANT">Tenant</option>
            </select>
          </div>
          <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">Create Flat</button>
        </form>
      </Modal>

      <Modal open={residentModalOpen} onClose={() => setResidentModalOpen(false)} title="Create Resident Account">
        <form onSubmit={handleCreateResident} className="space-y-3">
          <input required placeholder="Full Name" value={resForm.name} onChange={(e) => setResForm({ ...resForm, name: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input required type="email" placeholder="Email" value={resForm.email} onChange={(e) => setResForm({ ...resForm, email: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input required placeholder="Mobile" value={resForm.mobile} onChange={(e) => setResForm({ ...resForm, mobile: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select value={resForm.flatId} onChange={(e) => setResForm({ ...resForm, flatId: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option value="">Select Flat</option>
              {flats.map((f) => <option key={f.id} value={f.id}>{f.flatNumber}</option>)}
            </select>
            <select value={resForm.residentType} onChange={(e) => setResForm({ ...resForm, residentType: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option value="OWNER">Flat Owner</option>
              <option value="TENANT">Tenant</option>
            </select>
          </div>
          <input required placeholder="Initial Password" value={resForm.password} onChange={(e) => setResForm({ ...resForm, password: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">Create Resident</button>
        </form>
      </Modal>

      <Modal open={guardModalOpen} onClose={() => setGuardModalOpen(false)} title="Create Security Guard Account">
        <form onSubmit={handleCreateGuard} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Guard Full Name" value={guardForm.name} onChange={(e) => setGuardForm({ ...guardForm, name: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input required placeholder="Badge (e.g. GATE-03)" value={guardForm.badgeNumber} onChange={(e) => setGuardForm({ ...guardForm, badgeNumber: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input required type="email" placeholder="Email" value={guardForm.email} onChange={(e) => setGuardForm({ ...guardForm, email: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input required placeholder="Mobile" value={guardForm.mobile} onChange={(e) => setGuardForm({ ...guardForm, mobile: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select value={guardForm.shiftType} onChange={(e) => setGuardForm({ ...guardForm, shiftType: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option value="MORNING">Morning</option>
              <option value="EVENING">Evening</option>
              <option value="NIGHT">Night</option>
              <option value="CUSTOM">Custom Shift</option>
            </select>
            <input placeholder="Gate Assigned" value={guardForm.gateAssigned} onChange={(e) => setGuardForm({ ...guardForm, gateAssigned: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <input required placeholder="Initial Password" value={guardForm.password} onChange={(e) => setGuardForm({ ...guardForm, password: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">Create Guard</button>
        </form>
      </Modal>

      <Modal open={Boolean(shiftModalGuard)} onClose={() => setShiftModalGuard(null)} title={`Edit Shift — ${shiftModalGuard?.user?.name}`}>
        <form onSubmit={handleUpdateShift} className="space-y-3">
          <select value={shiftForm.shiftType} onChange={(e) => setShiftForm({ ...shiftForm, shiftType: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
            <option value="MORNING">Morning</option>
            <option value="EVENING">Evening</option>
            <option value="NIGHT">Night</option>
            <option value="CUSTOM">Custom</option>
          </select>
          <input value={shiftForm.shiftTiming} onChange={(e) => setShiftForm({ ...shiftForm, shiftTiming: e.target.value })} placeholder="Timing" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <input value={shiftForm.gateAssigned} onChange={(e) => setShiftForm({ ...shiftForm, gateAssigned: e.target.value })} placeholder="Gate" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">Save Shift</button>
        </form>
      </Modal>

      <Modal open={staffModalOpen} onClose={() => setStaffModalOpen(false)} title="Register Permanent Domestic Staff">
        <form onSubmit={handleCreateStaff} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Full Name" value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option>Maid</option><option>Driver</option><option>Cook</option><option>Cleaner</option><option>Nanny</option>
            </select>
          </div>
          <input required placeholder="Mobile" value={staffForm.mobile} onChange={(e) => setStaffForm({ ...staffForm, mobile: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <input placeholder="Mapped Flats (comma separated e.g. A-1204, B-0802)" value={staffForm.flatNumbers} onChange={(e) => setStaffForm({ ...staffForm, flatNumbers: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">Register Staff</button>
        </form>
      </Modal>

      <Modal open={noticeModalOpen} onClose={() => setNoticeModalOpen(false)} title="Publish Notice">
        <form onSubmit={handlePublishNotice} className="space-y-3">
          <input required placeholder="Notice Title" value={noticeForm.title} onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <select value={noticeForm.category} onChange={(e) => setNoticeForm({ ...noticeForm, category: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
              <option>Maintenance</option><option>Security</option><option>Event</option><option>Policy</option>
            </select>
            <select value={noticeForm.targetAudience} onChange={(e) => setNoticeForm({ ...noticeForm, targetAudience: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
              <option value="ALL_RESIDENTS">All Residents</option>
              <option value="BUILDING">Specific Building</option>
              <option value="WING">Specific Wing</option>
              <option value="FLAT">Selected Flat</option>
              <option value="SECURITY">Security Personnel</option>
            </select>
          </div>
          {['BUILDING', 'WING', 'FLAT'].includes(noticeForm.targetAudience) && (
            <input placeholder="Target (e.g. A-1204 or Tower A — Solstice)" value={noticeForm.targetValue} onChange={(e) => setNoticeForm({ ...noticeForm, targetValue: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          )}
          <textarea required rows={3} placeholder="Details" value={noticeForm.summary} onChange={(e) => setNoticeForm({ ...noticeForm, summary: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <input type="file" onChange={(e) => setNoticeFile(e.target.files?.[0] || null)} className="w-full text-xs" />
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={noticeForm.pinned} onChange={(e) => setNoticeForm({ ...noticeForm, pinned: e.target.checked })} className="accent-[#2563EB]" /> Pin to top
          </label>
          <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">Publish Notice</button>
        </form>
      </Modal>

      <Modal open={Boolean(complaintModal)} onClose={() => setComplaintModal(null)} title={`Manage Complaint — ${complaintModal?.title}`}>
        <form onSubmit={handleUpdateComplaint} className="space-y-3">
          <select value={compUpdate.status} onChange={(e) => setCompUpdate({ ...compUpdate, status: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
            <option value="SUBMITTED">Submitted</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <input placeholder="Assign Staff / Vendor" value={compUpdate.assignee} onChange={(e) => setCompUpdate({ ...compUpdate, assignee: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <textarea rows={2} placeholder="Admin remark to resident" value={compUpdate.remark} onChange={(e) => setCompUpdate({ ...compUpdate, remark: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">Save Update</button>
        </form>
      </Modal>

      <Modal open={facilityModalOpen} onClose={() => setFacilityModalOpen(false)} title="Add Society Facility">
        <form onSubmit={handleCreateFacility} className="space-y-3">
          <input required placeholder="Facility Name" value={facForm.name} onChange={(e) => setFacForm({ ...facForm, name: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <select value={facForm.type} onChange={(e) => setFacForm({ ...facForm, type: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
              <option>Clubhouse</option><option>Gym</option><option>Community Hall</option><option>Party Hall</option><option>Sports Facilities</option>
            </select>
            <input required placeholder="Location" value={facForm.location} onChange={(e) => setFacForm({ ...facForm, location: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" placeholder="Hourly Charge (₹)" value={facForm.hourlyCharge} onChange={(e) => setFacForm({ ...facForm, hourlyCharge: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            <input type="number" placeholder="Capacity" value={facForm.capacity} onChange={(e) => setFacForm({ ...facForm, capacity: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">Add Facility</button>
        </form>
      </Modal>
    </div>
  );
};
