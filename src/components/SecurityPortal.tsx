import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Car,
  Clock,
  KeyRound,
  LogOut,
  Package,
  Phone,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Truck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { Modal, NotificationBell, SkeletonGrid, StatusBadge } from './ui/Primitives';

type SecurityTab = 'visitors' | 'deliveries' | 'staff' | 'vehicles' | 'emergencies';

export const SecurityPortal: React.FC = () => {
  const { user, logout, pushToast, socket } = useAuth();
  const [activeTab, setActiveTab] = useState<SecurityTab>('visitors');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'CHECKED_IN' | 'CHECKED_OUT'>('ALL');

  // OTP / QR Pass Verification
  const [otpInput, setOtpInput] = useState('');
  const [verifyingPass, setVerifyingPass] = useState(false);

  // Register Visitor Modal
  const [entryOpen, setEntryOpen] = useState(false);
  const [vForm, setVForm] = useState({
    name: '',
    mobile: '',
    flatId: '',
    category: 'Guest',
    subCategory: 'Food delivery',
    serviceProvider: '',
    vehicleNo: '',
    gate: 'North Plaza Gate',
  });
  const [vPhoto, setVPhoto] = useState<File | null>(null);

  // Vehicle Log Form
  const [vehPlate, setVehPlate] = useState('');
  const [vehAction, setVehAction] = useState<'ENTRY' | 'EXIT'>('ENTRY');

  // Emergency Modal
  const [sosOpen, setSosOpen] = useState(false);
  const [sosCategory, setSosCategory] = useState('Suspicious');
  const [sosDesc, setSosDesc] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch('/api/security/dashboard');
      setData(res);
      if (res.flats?.length > 0 && !vForm.flatId) {
        setVForm((prev) => ({ ...prev, flatId: res.flats[0].id }));
      }
    } catch (err: any) {
      pushToast({ title: 'Gate sync error', description: err.message, variant: 'danger' });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadDashboard();
    socket.on('visitor_update', refresh);
    socket.on('emergency_alert', refresh);
    socket.on('emergency_updated', refresh);
    return () => {
      socket.off('visitor_update', refresh);
      socket.off('emergency_alert', refresh);
      socket.off('emergency_updated', refresh);
    };
  }, [socket, loadDashboard]);

  const handleShiftToggle = async () => {
    const onDuty = data?.guard?.attendance?.[0]?.status === 'ON_DUTY';
    try {
      await apiFetch(onDuty ? '/api/security/shift/check-out' : '/api/security/shift/check-in', {
        method: 'POST',
      });
      pushToast({ title: onDuty ? 'Shift checked out' : 'Shift checked in', variant: 'success' });
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Shift error', description: err.message, variant: 'danger' });
    }
  };

  const handleRegisterVisitor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('name', vForm.name);
      fd.append('mobile', vForm.mobile);
      fd.append('flatId', vForm.flatId);
      fd.append('category', vForm.category);
      if (vForm.category === 'Delivery' || vForm.category === 'Cab') {
        fd.append('subCategory', vForm.subCategory);
        fd.append('serviceProvider', vForm.serviceProvider);
      }
      if (vForm.vehicleNo) fd.append('vehicleNo', vForm.vehicleNo);
      fd.append('gate', vForm.gate);
      if (vPhoto) fd.append('photo', vPhoto);

      await apiFetch('/api/security/visitors', { method: 'POST', body: fd });
      pushToast({
        title: 'Approval request sent to resident',
        description: `${vForm.name} logged at ${vForm.gate}`,
        variant: 'info',
      });
      setEntryOpen(false);
      setVForm({ ...vForm, name: '', mobile: '', serviceProvider: '', vehicleNo: '' });
      setVPhoto(null);
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Registration failed', description: err.message, variant: 'danger' });
    }
  };

  const handleCheckIn = async (id: string, emergencyOverride = false) => {
    try {
      await apiFetch(`/api/security/visitors/${id}/check-in`, {
        method: 'POST',
        body: JSON.stringify({ emergencyOverride }),
      });
      pushToast({
        title: emergencyOverride ? 'Emergency override entry logged' : 'Visitor checked in',
        variant: emergencyOverride ? 'warning' : 'success',
      });
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Entry blocked', description: err.message, variant: 'danger' });
    }
  };

  const handleExit = async (id: string) => {
    try {
      await apiFetch(`/api/security/visitors/${id}/exit`, { method: 'POST' });
      pushToast({ title: 'Visitor exit recorded & resident notified', variant: 'success' });
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleVerifyPrePass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpInput.trim()) return;
    setVerifyingPass(true);
    try {
      const res = await apiFetch<{ visitor: any }>('/api/security/passes/verify', {
        method: 'POST',
        body: JSON.stringify({ otpOrQr: otpInput.trim() }),
      });
      pushToast({
        title: `Pass Verified — ${res.visitor.name}`,
        description: `Checked in to Flat ${res.visitor.flat?.flatNumber}`,
        variant: 'success',
      });
      setOtpInput('');
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Pass Invalid', description: err.message, variant: 'danger' });
    } finally {
      setVerifyingPass(false);
    }
  };

  const handleStaffToggle = async (staffId: string) => {
    try {
      await apiFetch(`/api/security/staff/${staffId}/attendance`, { method: 'POST' });
      pushToast({ title: 'Staff gate attendance updated', variant: 'success' });
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleVehicleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ registeredVehicle: any }>('/api/security/vehicles/log', {
        method: 'POST',
        body: JSON.stringify({ plateNumber: vehPlate, action: vehAction }),
      });
      pushToast({
        title: `Vehicle ${vehAction} recorded`,
        description: res.registeredVehicle
          ? `Resident notified (${res.registeredVehicle.flat?.flatNumber})`
          : 'Visitor vehicle logged',
        variant: 'success',
      });
      setVehPlate('');
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleTriggerEmergency = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/security/emergency', {
        method: 'POST',
        body: JSON.stringify({ category: sosCategory, description: sosDesc }),
      });
      pushToast({ title: 'Emergency alert broadcast to Admin & Security', variant: 'danger' });
      setSosOpen(false);
      setSosDesc('');
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleEmergencyAction = async (id: string, status: 'ACKNOWLEDGED' | 'RESOLVED') => {
    await apiFetch(`/api/security/emergency/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    pushToast({ title: `Alert ${status.toLowerCase()}`, variant: 'success' });
    loadDashboard();
  };

  const stats = data?.stats;
  const visitors: any[] = data?.visitors || [];
  const filteredVisitors = visitors.filter((v) => {
    const matchStatus = statusFilter === 'ALL' || v.status === statusFilter;
    const matchSearch =
      v.name.toLowerCase().includes(search.toLowerCase()) ||
      (v.flat?.flatNumber || '').toLowerCase().includes(search.toLowerCase()) ||
      v.passCode.includes(search);
    return matchStatus && matchSearch;
  });

  const deliveryAndCabLogs = visitors.filter((v) => v.category === 'Delivery' || v.category === 'Cab');
  const activeEmergencies = (data?.emergencies || []).filter((e: any) => e.status !== 'RESOLVED');
  const onDuty = data?.guard?.attendance?.[0]?.status === 'ON_DUTY';

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-[#172033]">
      {/* High-Contrast Dark Navy Gate Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#101C35] text-white shadow-lg">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563EB] shadow-md">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-lg font-bold tracking-tight">
                  Society<span className="text-[#3B82F6]">Sphere</span>
                </span>
                <span className="rounded-md bg-[#172B4D] px-2 py-0.5 font-mono text-[10px] font-bold text-[#3B82F6]">
                  {data?.guard?.badgeNumber || 'GATE'}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                {user?.name} • {data?.guard?.shiftType || 'SHIFT'} ({data?.guard?.gateAssigned || 'Main Gate'})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <button
              onClick={handleShiftToggle}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                onDuty ? 'bg-[#059669] text-white' : 'border border-white/20 bg-[#172B4D] text-white'
              }`}
            >
              {onDuty ? 'On Duty • End Shift' : 'Start Shift'}
            </button>

            <button
              onClick={() => setEntryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold uppercase tracking-wide text-white shadow-md hover:bg-[#3B82F6]"
            >
              <UserPlus className="h-4 w-4" /> Register Visitor
            </button>

            <button
              onClick={() => setSosOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-bold uppercase tracking-wide text-white hover:bg-red-700"
            >
              <Siren className="h-4 w-4" /> Report Emergency
            </button>

            <NotificationBell />

            <button
              onClick={logout}
              aria-label="Sign out"
              className="rounded-xl border border-white/15 bg-[#172B4D] p-2 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Active Emergency Banner */}
      {activeEmergencies.length > 0 && (
        <div className="bg-[#DC2626] text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-5 w-5 shrink-0 animate-pulse" />
              <p className="text-xs font-bold sm:text-sm">
                {activeEmergencies.length} ACTIVE EMERGENCY ALERT(S): {activeEmergencies[0].category} —{' '}
                {activeEmergencies[0].flat?.flatNumber || activeEmergencies[0].sourceRole} (
                {activeEmergencies[0].description})
              </p>
            </div>
            <button
              onClick={() => setActiveTab('emergencies')}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#DC2626]"
            >
              Open Incident Console
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
        {loading ? (
          <SkeletonGrid count={4} />
        ) : (
          <>
            {/* Tactical Operational KPIs */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              {[
                { label: "Today's", val: stats?.todaysVisitorCount, tone: 'text-[#172033]' },
                { label: 'Inside Now', val: stats?.insideCount, tone: 'text-[#059669]' },
                { label: 'Pending', val: stats?.pendingApprovalCount, tone: 'text-[#EA580C]' },
                { label: 'Expected', val: stats?.expectedPassCount, tone: 'text-[#2563EB]' },
                { label: 'Deliveries', val: stats?.todaysDeliveryCount, tone: 'text-[#172033]' },
                { label: 'Cabs', val: stats?.todaysCabCount, tone: 'text-[#172033]' },
                { label: 'Staff In', val: stats?.staffInsideCount, tone: 'text-[#059669]' },
                { label: 'Alerts', val: stats?.activeEmergencyCount, tone: 'text-[#DC2626]' },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">{kpi.label}</p>
                  <p className={`mt-1 font-display text-2xl font-extrabold ${kpi.tone}`}>{kpi.val ?? 0}</p>
                </div>
              ))}
            </div>

            {/* Fast OTP / QR Pass Verification Bar */}
            <form
              onSubmit={handleVerifyPrePass}
              className="flex flex-col gap-3 rounded-2xl border-2 border-[#2563EB]/25 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-2.5 text-[#101C35]">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white">
                  <QrCode className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-display text-sm font-bold">Pre-Approved OTP / QR Verification</p>
                  <p className="text-xs text-[#64748B]">Verify resident guest passes (expected: {stats?.expectedPassCount})</p>
                </div>
              </div>
              <div className="flex flex-1 gap-2">
                <input
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  placeholder="Enter 6-digit OTP (e.g. 749201) or QR pass token..."
                  className="flex-1 rounded-xl border border-slate-300 bg-[#F4F6FA] px-4 py-2.5 text-sm font-semibold outline-none focus:border-[#2563EB] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={verifyingPass}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-5 py-2.5 text-xs font-bold uppercase tracking-wide text-white hover:opacity-95"
                >
                  <KeyRound className="h-4 w-4" />
                  {verifyingPass ? 'Checking...' : 'Verify & Admit'}
                </button>
              </div>
            </form>

            {/* Operational Tabs */}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'visitors', label: 'Visitor Gate', icon: <UserCheck className="h-4 w-4" /> },
                  { id: 'deliveries', label: 'Deliveries & Cabs', icon: <Truck className="h-4 w-4" /> },
                  { id: 'staff', label: 'Staff Attendance', icon: <Clock className="h-4 w-4" /> },
                  { id: 'vehicles', label: 'Vehicle Gate', icon: <Car className="h-4 w-4" /> },
                  { id: 'emergencies', label: `Emergencies (${activeEmergencies.length})`, icon: <AlertTriangle className="h-4 w-4" /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
                    activeTab === tab.id
                      ? 'bg-[#101C35] text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-[#172033] hover:bg-slate-50'
                  }`}
                >
                  {tab.icon} {tab.label}
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-4"
              >
                {activeTab === 'visitors' && (
                  <>
                    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                        <input
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Search visitor name, flat (A-1204), or pass code..."
                          className="w-full rounded-xl border border-slate-200 bg-[#F4F6FA] py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#2563EB] focus:bg-white"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(['ALL', 'PENDING', 'APPROVED', 'CHECKED_IN', 'CHECKED_OUT'] as const).map((st) => (
                          <button
                            key={st}
                            onClick={() => setStatusFilter(st)}
                            className={`rounded-xl px-3 py-2 text-xs font-bold ${
                              statusFilter === st ? 'bg-[#2563EB] text-white' : 'border border-slate-200 text-[#64748B]'
                            }`}
                          >
                            {st.replace('_', ' ')}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3">
                      {filteredVisitors.map((v) => (
                        <div key={v.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
                          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                            <div className="flex items-start gap-3.5">
                              {v.photoUrl && (
                                <img src={v.photoUrl} alt={v.name} className="h-14 w-14 rounded-xl object-cover border border-slate-200" />
                              )}
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-lg bg-[#101C35] px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                                    #{v.passCode}
                                  </span>
                                  <StatusBadge
                                    label={v.status.replace('_', ' ')}
                                    tone={
                                      v.status === 'CHECKED_IN'
                                        ? 'emerald'
                                        : v.status === 'APPROVED'
                                        ? 'blue'
                                        : v.status === 'PENDING'
                                        ? 'orange'
                                        : v.status === 'DENIED'
                                        ? 'red'
                                        : 'slate'
                                    }
                                    variant="solid"
                                    pulse={v.status === 'PENDING'}
                                  />
                                  <span className="text-xs font-semibold text-[#64748B]">
                                    {v.category} {v.serviceProvider ? `• ${v.serviceProvider}` : ''}
                                  </span>
                                </div>
                                <h3 className="mt-1.5 font-display text-lg font-bold text-[#172033]">{v.name}</h3>
                                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#64748B]">
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#172033]">
                                    <Building2 className="h-3.5 w-3.5 text-[#2563EB]" /> Flat {v.flat?.flatNumber}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <Phone className="h-3.5 w-3.5" /> {v.mobile}
                                  </span>
                                  {v.vehicleNo && (
                                    <span className="inline-flex items-center gap-1 font-mono text-[#172033]">
                                      <Car className="h-3.5 w-3.5" /> {v.vehicleNo}
                                    </span>
                                  )}
                                  <span>{v.gate}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {v.status === 'PENDING' && (
                                <>
                                  <span className="rounded-xl border border-[#EA580C]/30 px-3 py-2 text-xs font-bold text-[#EA580C]">
                                    Awaiting Resident Decision
                                  </span>
                                  <button
                                    onClick={() => handleCheckIn(v.id, true)}
                                    className="rounded-xl border border-[#DC2626]/40 px-3 py-2 text-xs font-bold text-[#DC2626] hover:bg-[#DC2626] hover:text-white"
                                  >
                                    Emergency Entry
                                  </button>
                                </>
                              )}
                              {v.status === 'APPROVED' && (
                                <button
                                  onClick={() => handleCheckIn(v.id)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-5 py-3 text-xs font-bold uppercase text-white hover:bg-[#3B82F6]"
                                >
                                  <ArrowDownLeft className="h-4 w-4" /> Admit at Gate
                                </button>
                              )}
                              {v.status === 'CHECKED_IN' && (
                                <button
                                  onClick={() => handleExit(v.id)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#101C35] px-5 py-3 text-xs font-bold uppercase text-white hover:bg-[#172B4D]"
                                >
                                  <ArrowUpRight className="h-4 w-4" /> Mark Exited
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {activeTab === 'deliveries' && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                      <div>
                        <h2 className="font-display text-lg font-bold">Delivery & Cab Entry Log</h2>
                        <p className="text-xs text-[#64748B]">Food, Grocery, Courier, E-commerce, and Taxi/Cab entries</p>
                      </div>
                      <button
                        onClick={() => {
                          setVForm({ ...vForm, category: 'Delivery', subCategory: 'Food delivery' });
                          setEntryOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white"
                      >
                        <Package className="h-4 w-4" /> Log Delivery / Cab
                      </button>
                    </div>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50 font-bold uppercase text-[#64748B]">
                            <th className="px-4 py-3">Provider / Driver</th>
                            <th className="px-4 py-3">Type</th>
                            <th className="px-4 py-3">Flat</th>
                            <th className="px-4 py-3">Vehicle</th>
                            <th className="px-4 py-3">Entry / Exit</th>
                            <th className="px-4 py-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {deliveryAndCabLogs.map((d) => (
                            <tr key={d.id}>
                              <td className="px-4 py-3 font-bold text-[#172033]">
                                {d.name} {d.serviceProvider ? `(${d.serviceProvider})` : ''}
                              </td>
                              <td className="px-4 py-3">{d.subCategory || d.category}</td>
                              <td className="px-4 py-3 font-bold text-[#2563EB]">{d.flat?.flatNumber}</td>
                              <td className="px-4 py-3 font-mono">{d.vehicleNo || '—'}</td>
                              <td className="px-4 py-3">
                                {d.entryTime ? new Date(d.entryTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'} /{' '}
                                {d.exitTime ? new Date(d.exitTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge label={d.status} tone={d.status === 'CHECKED_IN' ? 'emerald' : 'orange'} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeTab === 'staff' && (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {(data?.staff || []).map((s: any) => (
                      <div key={s.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="flex items-center justify-between">
                          <span className="rounded-lg bg-[#101C35] px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                            {s.passCode}
                          </span>
                          <StatusBadge label={s.inPremises ? 'Inside Premises' : 'Outside'} tone={s.inPremises ? 'emerald' : 'slate'} />
                        </div>
                        <h3 className="mt-3 font-display text-base font-bold">{s.name}</h3>
                        <p className="text-xs text-[#64748B]">{s.role} • {s.schedule}</p>
                        <p className="mt-1 text-xs font-semibold text-[#172033]">
                          Authorized Flats: {(JSON.parse(s.flatMappingsJson || '[]') as string[]).join(', ')}
                        </p>
                        <button
                          onClick={() => handleStaffToggle(s.id)}
                          className={`mt-4 w-full rounded-xl py-2.5 text-xs font-bold text-white ${
                            s.inPremises ? 'bg-[#101C35]' : 'bg-[#059669]'
                          }`}
                        >
                          {s.inPremises ? 'Record Staff Exit' : 'Verify & Check In'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'vehicles' && (
                  <div className="space-y-4">
                    <form onSubmit={handleVehicleLog} className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <input
                        required
                        value={vehPlate}
                        onChange={(e) => setVehPlate(e.target.value)}
                        placeholder="Enter Vehicle Plate (e.g. MH-01-ER-9042)"
                        className="min-w-[220px] flex-1 rounded-xl border border-slate-300 bg-[#F4F6FA] px-4 py-2.5 text-sm font-mono uppercase outline-none focus:border-[#2563EB]"
                      />
                      <select
                        value={vehAction}
                        onChange={(e) => setVehAction(e.target.value as any)}
                        className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold"
                      >
                        <option value="ENTRY">Gate ENTRY</option>
                        <option value="EXIT">Gate EXIT</option>
                      </select>
                      <button type="submit" className="rounded-xl bg-[#2563EB] px-5 py-2.5 text-xs font-bold uppercase text-white">
                        Record Vehicle
                      </button>
                    </form>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <h3 className="font-display text-base font-bold">Registered Society Vehicles</h3>
                        <div className="mt-3 space-y-2.5">
                          {(data?.vehicles || []).map((v: any) => (
                            <div key={v.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                              <div>
                                <p className="font-mono text-sm font-bold text-[#172033]">{v.plateNumber}</p>
                                <p className="text-[#64748B]">
                                  Flat {v.flat?.flatNumber} • {v.model} • Bay {v.parkingSlot}
                                </p>
                              </div>
                              <StatusBadge label={v.insidePremises ? 'Inside' : 'Out'} tone={v.insidePremises ? 'emerald' : 'slate'} />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <h3 className="font-display text-base font-bold">Recent Vehicle Gate Logs</h3>
                        <div className="mt-3 space-y-2.5">
                          {(data?.vehicleLogs || []).map((l: any) => (
                            <div key={l.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-[#F4F6FA] p-3 text-xs">
                              <div>
                                <span className="font-mono font-bold text-[#172033]">{l.plateNumber}</span>
                                <span className="ml-2 text-[#64748B]">{l.isVisitorVehicle ? '(Visitor)' : '(Registered)'}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <StatusBadge label={l.action} tone={l.action === 'ENTRY' ? 'emerald' : 'navy'} dot={false} />
                                <span className="text-[#64748B]">
                                  {new Date(l.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'emergencies' && (
                  <div className="space-y-3">
                    {(data?.emergencies || []).map((al: any) => (
                      <div key={al.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div>
                          <div className="flex items-center gap-2">
                            <StatusBadge
                              label={al.status}
                              tone={al.status === 'RESOLVED' ? 'emerald' : al.status === 'ACKNOWLEDGED' ? 'orange' : 'red'}
                              variant={al.status === 'ACTIVE' ? 'solid' : 'outline'}
                            />
                            <span className="text-xs font-bold text-[#172033]">
                              {al.category} • {al.flat?.flatNumber || al.sourceRole}
                            </span>
                          </div>
                          <p className="mt-2 text-sm font-bold">{al.description}</p>
                          <p className="text-xs text-[#64748B]">
                            Reported by {al.triggeredBy?.name} • {new Date(al.createdAt).toLocaleString()}
                          </p>
                        </div>
                        {al.status !== 'RESOLVED' && (
                          <div className="flex gap-2">
                            {al.status === 'ACTIVE' && (
                              <button
                                onClick={() => handleEmergencyAction(al.id, 'ACKNOWLEDGED')}
                                className="rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-bold text-white"
                              >
                                Acknowledge
                              </button>
                            )}
                            <button
                              onClick={() => handleEmergencyAction(al.id, 'RESOLVED')}
                              className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white"
                            >
                              Mark Resolved
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </>
        )}
      </main>

      {/* Register Visitor Modal */}
      <Modal open={entryOpen} onClose={() => setEntryOpen(false)} title="Register Gate Visitor / Delivery / Cab">
        <form onSubmit={handleRegisterVisitor} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Visitor / Driver Name" value={vForm.name} onChange={(e) => setVForm({ ...vForm, name: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm" />
            <input placeholder="Mobile Number" value={vForm.mobile} onChange={(e) => setVForm({ ...vForm, mobile: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select value={vForm.category} onChange={(e) => setVForm({ ...vForm, category: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm">
              <option>Guest</option>
              <option>Family</option>
              <option>Delivery</option>
              <option>Cab</option>
              <option>Service provider</option>
              <option>Other</option>
            </select>
            <select required value={vForm.flatId} onChange={(e) => setVForm({ ...vForm, flatId: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm">
              {(data?.flats || []).map((f: any) => (
                <option key={f.id} value={f.id}>{f.flatNumber} ({f.building})</option>
              ))}
            </select>
          </div>
          {(vForm.category === 'Delivery' || vForm.category === 'Cab') && (
            <div className="grid grid-cols-2 gap-3">
              <select value={vForm.subCategory} onChange={(e) => setVForm({ ...vForm, subCategory: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option>Food delivery</option>
                <option>Grocery delivery</option>
                <option>Courier delivery</option>
                <option>E-commerce delivery</option>
                <option>Taxi and cab</option>
              </select>
              <input placeholder="Service Provider (Swiggy, Uber)" value={vForm.serviceProvider} onChange={(e) => setVForm({ ...vForm, serviceProvider: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Vehicle Plate (optional)" value={vForm.vehicleNo} onChange={(e) => setVForm({ ...vForm, vehicleNo: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase" />
            <input placeholder="Gate" value={vForm.gate} onChange={(e) => setVForm({ ...vForm, gate: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Visitor Photo (Optional)</label>
            <input type="file" accept="image/*" onChange={(e) => setVPhoto(e.target.files?.[0] || null)} className="w-full text-xs" />
          </div>
          <button type="submit" className="w-full rounded-xl bg-[#2563EB] py-3 text-xs font-bold uppercase text-white">
            Send Approval Request to Resident
          </button>
        </form>
      </Modal>

      {/* Emergency Report Modal */}
      <Modal open={sosOpen} onClose={() => setSosOpen(false)} title="Report Emergency or Suspicious Activity">
        <form onSubmit={handleTriggerEmergency} className="space-y-3.5">
          <select value={sosCategory} onChange={(e) => setSosCategory(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm">
            <option value="Suspicious">Suspicious Activity</option>
            <option value="Security">Security Incident</option>
            <option value="Fire">Fire Hazard</option>
            <option value="Medical">Medical Emergency</option>
            <option value="Other">Other</option>
          </select>
          <textarea required rows={3} placeholder="Describe location and details..." value={sosDesc} onChange={(e) => setSosDesc(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm" />
          <button type="submit" className="w-full rounded-xl bg-[#DC2626] py-3 text-xs font-bold uppercase text-white">
            Broadcast Emergency Alert
          </button>
        </form>
      </Modal>
    </div>
  );
};
