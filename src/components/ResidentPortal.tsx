import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Car,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  Dumbbell,
  Home,
  LogOut,
  Megaphone,
  Plus,
  QrCode,
  Receipt,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Siren,
  Sparkles,
  UserCheck,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { CommunityHubPanel } from './shared/CommunityExtras';
import { Modal, NotificationBell, SkeletonGrid, StatusBadge } from './ui/Primitives';

type ResidentTab =
  | 'home'
  | 'visitors'
  | 'payments'
  | 'complaints'
  | 'amenities'
  | 'community'
  | 'directory';

const NAV_TABS: { id: ResidentTab; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Dashboard', icon: <Home className="h-3.5 w-3.5" /> },
  { id: 'visitors', label: 'Visitors', icon: <QrCode className="h-3.5 w-3.5" /> },
  { id: 'payments', label: 'Billing', icon: <CreditCard className="h-3.5 w-3.5" /> },
  { id: 'complaints', label: 'Complaints', icon: <Wrench className="h-3.5 w-3.5" /> },
  { id: 'amenities', label: 'Amenities', icon: <Dumbbell className="h-3.5 w-3.5" /> },
  { id: 'community', label: 'Community', icon: <ShoppingBag className="h-3.5 w-3.5" /> },
  { id: 'directory', label: 'Directory', icon: <Users className="h-3.5 w-3.5" /> },
];

export const ResidentPortal: React.FC = () => {
  const { user, logout, pushToast, socket } = useAuth();
  const [activeTab, setActiveTab] = useState<ResidentTab>('home');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [directoryData, setDirectoryData] = useState<{ enabled: boolean; members: any[] }>({
    enabled: true,
    members: [],
  });

  // Modals
  const [passModalOpen, setPassModalOpen] = useState(false);
  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [razorpayOrder, setRazorpayOrder] = useState<any | null>(null);
  const [complaintModalOpen, setComplaintModalOpen] = useState(false);
  const [bookingFacility, setBookingFacility] = useState<any | null>(null);
  const [noticeSearch, setNoticeSearch] = useState('');

  // Forms
  const [passForm, setPassForm] = useState({
    visitorName: '',
    visitorMobile: '',
    category: 'Guest',
    expectedDate: new Date().toISOString().slice(0, 10),
    expectedTime: '06:30 PM',
    singleUse: true,
  });
  const [sosForm, setSosForm] = useState({
    category: 'Medical',
    description: '',
    confirmed: false,
  });
  const [compForm, setCompForm] = useState({
    title: '',
    category: 'Plumbing',
    priority: 'Medium',
    description: '',
  });
  const [compPhoto, setCompPhoto] = useState<File | null>(null);
  const [bookForm, setBookForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    startSlot: '18:00',
    endSlot: '19:00',
    purpose: '',
  });
  const [dirSettings, setDirSettings] = useState({
    directoryOptIn: false,
    directoryShowName: true,
    directoryShowFlat: true,
    directoryShowAvatar: false,
    directoryContactPref: 'IN_APP_ONLY',
  });

  const loadDashboard = useCallback(async () => {
    try {
      const [res, dir] = await Promise.all([
        apiFetch('/api/resident/dashboard'),
        apiFetch<{ enabled: boolean; members: any[] }>('/api/resident/directory'),
      ]);
      setData(res);
      setDirectoryData(dir);
      if (res.profile) {
        setDirSettings({
          directoryOptIn: Boolean(res.profile.directoryOptIn),
          directoryShowName: Boolean(res.profile.directoryShowName),
          directoryShowFlat: Boolean(res.profile.directoryShowFlat),
          directoryShowAvatar: Boolean(res.profile.directoryShowAvatar),
          directoryContactPref: res.profile.directoryContactPref || 'IN_APP_ONLY',
        });
      }
    } catch (err: any) {
      pushToast({ title: 'Unable to load dashboard', description: err.message, variant: 'danger' });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!socket) return;
    const onVisitor = () => loadDashboard();
    socket.on('visitor_update', onVisitor);
    return () => {
      socket.off('visitor_update', onVisitor);
    };
  }, [socket, loadDashboard]);

  const handleVisitorDecision = async (id: string, decision: 'APPROVED' | 'DENIED') => {
    try {
      await apiFetch(`/api/resident/visitors/${id}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      pushToast({
        title: decision === 'APPROVED' ? 'Visitor approved & gate notified' : 'Visitor denied',
        variant: decision === 'APPROVED' ? 'success' : 'warning',
      });
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleCreatePass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/resident/passes', {
        method: 'POST',
        body: JSON.stringify(passForm),
      });
      pushToast({ title: 'QR & OTP guest pass generated', variant: 'success' });
      setPassModalOpen(false);
      setPassForm({ ...passForm, visitorName: '', visitorMobile: '' });
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleCancelPass = async (id: string) => {
    await apiFetch(`/api/resident/passes/${id}/cancel`, { method: 'PATCH' });
    pushToast({ title: 'Guest pass cancelled', variant: 'info' });
    loadDashboard();
  };

  const handleStartRazorpay = async (bill: any) => {
    try {
      const order = await apiFetch(`/api/resident/bills/${bill.id}/razorpay-order`, {
        method: 'POST',
      });
      setRazorpayOrder(order);
    } catch (err: any) {
      pushToast({ title: 'Payment init failed', description: err.message, variant: 'danger' });
    }
  };

  const handleCompleteRazorpayTest = async () => {
    if (!razorpayOrder) return;
    try {
      const res = await apiFetch<{ bill: any }>(
        `/api/resident/bills/${razorpayOrder.bill.id}/verify-payment`,
        {
          method: 'POST',
          body: JSON.stringify({
            razorpay_order_id: razorpayOrder.orderId,
            testSimulate: true,
          }),
        }
      );
      pushToast({
        title: `Payment Verified! Receipt ${res.bill.receiptNo}`,
        description: `₹${res.bill.amount.toLocaleString()} settled via Razorpay Test Mode`,
        variant: 'success',
      });
      setRazorpayOrder(null);
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Verification failed', description: err.message, variant: 'danger' });
    }
  };

  const handleDownloadReceipt = (bill: any) => {
    const content = `SOCIETYSPHERE PAYMENT RECEIPT\nReceipt No: ${bill.receiptNo}\nFlat: ${data?.profile?.flat?.flatNumber}\nResident: ${data?.profile?.name}\nPeriod: ${bill.period}\nAmount Paid: Rs. ${bill.amount}\nMode: ${bill.paymentMode}\nRef: ${bill.transactionRef}\nPaid At: ${bill.paidAt}`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bill.receiptNo || bill.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRaiseComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('title', compForm.title);
      fd.append('category', compForm.category);
      fd.append('priority', compForm.priority);
      fd.append('description', compForm.description);
      if (compPhoto) fd.append('photo', compPhoto);
      await apiFetch('/api/resident/complaints', { method: 'POST', body: fd });
      pushToast({ title: 'Complaint submitted to Committee', variant: 'success' });
      setComplaintModalOpen(false);
      setCompForm({ title: '', category: 'Plumbing', priority: 'Medium', description: '' });
      setCompPhoto(null);
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleBookFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingFacility) return;
    try {
      await apiFetch('/api/resident/bookings', {
        method: 'POST',
        body: JSON.stringify({ facilityId: bookingFacility.id, ...bookForm }),
      });
      pushToast({ title: 'Facility booking request submitted', variant: 'success' });
      setBookingFacility(null);
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Booking unavailable', description: err.message, variant: 'danger' });
    }
  };

  const handleCancelBooking = async (id: string) => {
    await apiFetch(`/api/resident/bookings/${id}/cancel`, { method: 'PATCH' });
    pushToast({ title: 'Booking cancelled', variant: 'info' });
    loadDashboard();
  };

  const handleTriggerSos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sosForm.confirmed) {
      pushToast({ title: 'Please confirm SOS before sending', variant: 'warning' });
      return;
    }
    try {
      await apiFetch('/api/resident/sos', {
        method: 'POST',
        body: JSON.stringify({
          category: sosForm.category,
          description: sosForm.description || `${sosForm.category} emergency assistance requested`,
        }),
      });
      pushToast({
        title: 'SOS Dispatched to Security & Admin!',
        description: 'Gate team and committee alerted with your flat details.',
        variant: 'danger',
      });
      setSosModalOpen(false);
      setSosForm({ category: 'Medical', description: '', confirmed: false });
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'SOS Error', description: err.message, variant: 'danger' });
    }
  };

  const handleSaveDirectorySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/resident/directory-settings', {
        method: 'PATCH',
        body: JSON.stringify(dirSettings),
      });
      pushToast({ title: 'Directory privacy preferences saved', variant: 'success' });
      loadDashboard();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const visitors: any[] = data?.visitors || [];
  const pendingVisitors = visitors.filter((v) => v.status === 'PENDING');
  const currentVisitors = visitors.filter((v) => v.status === 'CHECKED_IN' || v.status === 'APPROVED');
  const passes: any[] = data?.passes || [];
  const bills: any[] = data?.bills || [];
  const unpaidBills = bills.filter((b) => b.status !== 'PAID');
  const complaints: any[] = data?.complaints || [];
  const notices: any[] = (data?.notices || []).filter((n: any) =>
    noticeSearch
      ? n.title.toLowerCase().includes(noticeSearch.toLowerCase()) ||
        n.summary.toLowerCase().includes(noticeSearch.toLowerCase())
      : true
  );

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-[#172033]">
      {/* Dark Navy Top Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#101C35] text-white shadow-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex shrink-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] shadow-md">
              <Home className="h-4 w-4 text-white" />
            </div>
            <div className="whitespace-nowrap">
              <span className="font-display text-lg font-bold tracking-tight">
                Society<span className="text-[#3B82F6]">Sphere</span>
              </span>
              <p className="hidden text-[11px] text-slate-300 sm:block">
                {user?.society?.name || 'The Crestview Residences'} • Flat {data?.profile?.flat?.flatNumber || user?.flat?.flatNumber}
              </p>
            </div>
          </div>

          <nav className="hidden items-center gap-0.5 rounded-xl bg-[#172B4D]/80 p-1 xl:flex">
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                    active ? 'text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId="res-nav-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-lg bg-[#2563EB]"
                    />
                  )}
                  <span className="relative z-10">{tab.icon}</span>
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => setSosModalOpen(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#DC2626] px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700"
            >
              <Siren className="h-3.5 w-3.5" /> SOS
            </button>

            <button
              onClick={() => setPassModalOpen(true)}
              className="hidden items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white hover:bg-[#3B82F6] sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" /> Guest Pass
            </button>

            <NotificationBell />

            <button
              onClick={logout}
              aria-label="Sign out"
              className="shrink-0 rounded-xl border border-white/15 bg-[#172B4D] p-2 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tablet/Mobile Tab Bar */}
        <div className="flex gap-1 overflow-x-auto border-t border-white/10 px-4 py-2 xl:hidden">
          {NAV_TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeTab === tab.id ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
        {loading ? (
          <SkeletonGrid count={4} />
        ) : (
          <>
            {/* Welcome Clubhouse Hero */}
            <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-[#101C35] shadow-lg">
              <img
                src="/images/resident-clubhouse.jpg"
                alt="Society Clubhouse"
                className="absolute inset-0 h-full w-full object-cover opacity-70"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(98deg, rgba(16, 28, 53, 0.94) 0%, rgba(16, 28, 53, 0.72) 52%, rgba(16, 28, 53, 0.35) 100%)',
                }}
              />
              <div className="relative z-10 flex flex-col justify-between gap-5 p-6 text-white sm:p-8 lg:flex-row lg:items-end">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium backdrop-blur-md">
                    <Sparkles className="h-3.5 w-3.5 text-[#3B82F6]" />
                    {data?.profile?.flat?.building} • Flat {data?.profile?.flat?.flatNumber} ({data?.profile?.residentType || 'OWNER'})
                  </div>
                  <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight sm:text-4xl">
                    Welcome home, {data?.profile?.name?.split(' ')[0]}
                  </h1>
                  <p className="mt-1.5 text-sm text-slate-200">
                    {pendingVisitors.length > 0
                      ? `${pendingVisitors.length} visitor waiting at the gate for your approval.`
                      : 'All visitor passes synchronized. Check upcoming clubhouse events and notices below.'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => setActiveTab('payments')}
                    className="rounded-2xl border border-white/20 bg-[#101C35]/80 px-4 py-3 text-left backdrop-blur-md hover:bg-[#172B4D]"
                  >
                    <p className="text-[11px] font-semibold uppercase text-slate-300">Maintenance Dues</p>
                    <p className="font-display text-lg font-bold">
                      {unpaidBills.length > 0
                        ? `₹${unpaidBills.reduce((s, b) => s + b.amount, 0).toLocaleString()} Due`
                        : 'All Paid ✓'}
                    </p>
                  </button>
                  <button
                    onClick={() => setSosModalOpen(true)}
                    className="rounded-2xl border border-[#DC2626]/60 bg-[#DC2626]/90 px-4 py-3 text-left text-white backdrop-blur-md hover:bg-[#DC2626]"
                  >
                    <p className="text-[11px] font-semibold uppercase text-red-100">24×7 Emergency</p>
                    <p className="font-display text-lg font-bold">Trigger SOS</p>
                  </button>
                </div>
              </div>
            </section>

            {/* Active SOS Indicator */}
            {(data?.activeSos || []).length > 0 && (
              <div className="flex items-center justify-between rounded-2xl border border-[#DC2626]/40 bg-white p-4 shadow-xs">
                <div className="flex items-center gap-3">
                  <ShieldAlert className="h-5 w-5 text-[#DC2626]" />
                  <div>
                    <p className="text-sm font-bold text-[#DC2626]">
                      Active SOS Alert ({data.activeSos[0].category}) — Status: {data.activeSos[0].status}
                    </p>
                    <p className="text-xs text-[#64748B]">{data.activeSos[0].description}</p>
                  </div>
                </div>
                <StatusBadge label={data.activeSos[0].status} tone="red" pulse />
              </div>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-6"
              >
                {activeTab === 'home' && (
                  <>
                    {/* Pending Visitor Approvals */}
                    <section className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="font-display text-lg font-bold">Visitor Approvals & Gate Activity</h2>
                          <p className="text-xs text-[#64748B]">Real-time approvals for Flat {data?.profile?.flat?.flatNumber}</p>
                        </div>
                        <button
                          onClick={() => setPassModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-bold text-white"
                        >
                          <QrCode className="h-3.5 w-3.5" /> Create Pre-Approved Pass
                        </button>
                      </div>

                      {pendingVisitors.length === 0 && currentVisitors.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-[#64748B]">
                          No active gate visitors right now.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                          {[...pendingVisitors, ...currentVisitors].map((v) => (
                            <div
                              key={v.id}
                              className={`rounded-2xl border bg-white p-5 shadow-xs ${
                                v.status === 'PENDING' ? 'border-[#EA580C]/40 ring-1 ring-[#EA580C]/15' : 'border-slate-200'
                              }`}
                            >
                              <div className="flex items-start justify-between">
                                <StatusBadge
                                  label={v.status.replace('_', ' ')}
                                  tone={v.status === 'PENDING' ? 'orange' : v.status === 'APPROVED' ? 'blue' : 'emerald'}
                                  pulse={v.status === 'PENDING'}
                                />
                                <span className="font-mono text-xs font-bold">#{v.passCode}</span>
                              </div>
                              <div className="mt-3 flex items-center gap-3">
                                {v.photoUrl && (
                                  <img src={v.photoUrl} alt={v.name} className="h-12 w-12 rounded-xl object-cover border border-slate-200" />
                                )}
                                <div>
                                  <h3 className="font-display text-base font-bold text-[#172033]">{v.name}</h3>
                                  <p className="text-xs text-[#64748B]">
                                    {v.category} {v.serviceProvider ? `• ${v.serviceProvider}` : ''} • {v.gate}
                                  </p>
                                </div>
                              </div>
                              {v.status === 'PENDING' && (
                                <div className="mt-4 flex gap-2">
                                  <button
                                    onClick={() => handleVisitorDecision(v.id, 'APPROVED')}
                                    className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#059669] py-2.5 text-xs font-bold text-white"
                                  >
                                    <Check className="h-3.5 w-3.5" /> Approve Entry
                                  </button>
                                  <button
                                    onClick={() => handleVisitorDecision(v.id, 'DENIED')}
                                    className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#DC2626]/30 py-2.5 text-xs font-bold text-[#DC2626] hover:bg-[#DC2626] hover:text-white"
                                  >
                                    <X className="h-3.5 w-3.5" /> Deny
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    {/* Split: Maintenance + Notice Board */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
                      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-base font-bold">Maintenance Summary</h3>
                          <Receipt className="h-5 w-5 text-[#2563EB]" />
                        </div>
                        {unpaidBills.length > 0 ? (
                          <div className="mt-4 space-y-3">
                            <div className="rounded-xl border border-slate-200 bg-[#F4F6FA] p-4">
                              <p className="text-xs text-[#64748B]">{unpaidBills[0].period} • Due {unpaidBills[0].dueDate}</p>
                              <p className="mt-1 font-display text-3xl font-extrabold text-[#172033]">
                                ₹{unpaidBills[0].amount.toLocaleString()}
                              </p>
                            </div>
                            <button
                              onClick={() => handleStartRazorpay(unpaidBills[0])}
                              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-3 text-sm font-bold text-white hover:bg-[#3B82F6]"
                            >
                              <CreditCard className="h-4 w-4" /> Pay via Razorpay
                            </button>
                          </div>
                        ) : (
                          <div className="mt-5 rounded-xl border border-[#059669]/25 p-5 text-center">
                            <CheckCircle2 className="mx-auto h-8 w-8 text-[#059669]" />
                            <p className="mt-2 font-bold text-[#172033]">Zero Pending Dues</p>
                          </div>
                        )}
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                          <div className="flex items-center gap-2">
                            <Megaphone className="h-4 w-4 text-[#2563EB]" />
                            <h3 className="font-display text-base font-bold">Society Notice Board</h3>
                          </div>
                          <input
                            placeholder="Search notices..."
                            value={noticeSearch}
                            onChange={(e) => setNoticeSearch(e.target.value)}
                            className="rounded-xl border border-slate-200 bg-[#F4F6FA] px-3 py-1.5 text-xs outline-none focus:border-[#2563EB]"
                          />
                        </div>
                        <div className="mt-4 space-y-3">
                          {notices.slice(0, 4).map((n: any) => (
                            <div key={n.id} className="rounded-xl border border-slate-200 p-3.5">
                              <div className="flex items-center justify-between gap-2">
                                <StatusBadge label={n.category} tone={n.priority === 'Urgent' ? 'red' : 'blue'} />
                                <span className="text-[11px] text-[#64748B]">
                                  {new Date(n.createdAt).toLocaleDateString()}
                                </span>
                              </div>
                              <h4 className="mt-2 text-sm font-bold text-[#172033]">{n.title}</h4>
                              <p className="mt-1 text-xs text-[#64748B]">{n.summary}</p>
                              {n.attachmentUrl && (
                                <a href={n.attachmentUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB]">
                                  <Download className="h-3 w-3" /> Download Attachment
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Quick Household & Complaints Snapshot */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <h3 className="font-display text-base font-bold">My Vehicles & Domestic Help</h3>
                        <div className="mt-3 space-y-2.5">
                          {(data?.vehicles || []).map((veh: any) => (
                            <div key={veh.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                              <div className="flex items-center gap-2.5">
                                <Car className="h-4 w-4 text-[#2563EB]" />
                                <div>
                                  <p className="font-mono font-bold text-[#172033]">{veh.plateNumber}</p>
                                  <p className="text-[#64748B]">{veh.model} • Bay {veh.parkingSlot}</p>
                                </div>
                              </div>
                              <StatusBadge label={veh.insidePremises ? 'Inside' : 'Out'} tone={veh.insidePremises ? 'emerald' : 'slate'} />
                            </div>
                          ))}
                          {(data?.staff || []).map((st: any) => (
                            <div key={st.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                              <div className="flex items-center gap-2.5">
                                <UserCheck className="h-4 w-4 text-[#059669]" />
                                <div>
                                  <p className="font-bold text-[#172033]">{st.name} ({st.role})</p>
                                  <p className="text-[#64748B]">{st.passCode} • {st.schedule}</p>
                                </div>
                              </div>
                              <StatusBadge label={st.inPremises ? 'In Society' : 'Outside'} tone={st.inPremises ? 'emerald' : 'slate'} />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-base font-bold">Open Complaints & Bookings</h3>
                          <button onClick={() => setComplaintModalOpen(true)} className="text-xs font-semibold text-[#2563EB]">
                            + Raise Complaint
                          </button>
                        </div>
                        <div className="mt-3 space-y-2.5">
                          {complaints.slice(0, 2).map((c) => (
                            <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                              <div>
                                <p className="font-bold text-[#172033]">{c.title}</p>
                                <p className="text-[#64748B]">{c.category} • {c.assignee || 'Pending assignment'}</p>
                              </div>
                              <StatusBadge label={c.status} tone={c.status === 'RESOLVED' ? 'emerald' : 'orange'} />
                            </div>
                          ))}
                          {(data?.bookings || []).slice(0, 2).map((b: any) => (
                            <div key={b.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                              <div>
                                <p className="font-bold text-[#172033]">{b.facility?.name}</p>
                                <p className="text-[#64748B]">{b.date} • {b.startSlot}–{b.endSlot}</p>
                              </div>
                              <StatusBadge label={b.status} tone={b.status === 'APPROVED' ? 'emerald' : 'orange'} />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {activeTab === 'visitors' && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <div>
                        <h2 className="font-display text-lg font-bold">Pre-Approved Guest Passes (OTP & QR)</h2>
                        <p className="text-xs text-[#64748B]">Generate scannable QR & 6-digit OTP passes for instant gate verification</p>
                      </div>
                      <button
                        onClick={() => setPassModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white"
                      >
                        <Plus className="h-4 w-4" /> New Guest Pass
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {passes.map((p) => (
                        <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                          <div className="flex items-center justify-between">
                            <StatusBadge
                              label={p.status}
                              tone={p.status === 'ACTIVE' ? 'emerald' : p.status === 'USED' ? 'blue' : 'slate'}
                            />
                            <span className="text-xs font-semibold text-[#64748B]">{p.category}</span>
                          </div>
                          <h3 className="mt-2 font-display text-base font-bold text-[#172033]">{p.visitorName}</h3>
                          <p className="text-xs text-[#64748B]">{p.expectedDate} • {p.expectedTime}</p>

                          <div className="mt-4 flex items-center gap-4 rounded-xl border border-slate-200 bg-[#F4F6FA] p-3">
                            {p.qrImageUrl && (
                              <img src={p.qrImageUrl} alt="QR Pass" className="h-20 w-20 rounded-lg bg-white p-1" />
                            )}
                            <div>
                              <p className="text-[10px] font-bold uppercase text-[#64748B]">Gate OTP</p>
                              <p className="font-mono text-2xl font-extrabold tracking-widest text-[#101C35]">
                                {p.otpCode}
                              </p>
                              <p className="text-[10px] text-[#64748B]">{p.singleUse ? 'Single-use' : 'Multi-use'}</p>
                            </div>
                          </div>

                          {p.status === 'ACTIVE' && (
                            <div className="mt-3 flex gap-2">
                              <button
                                onClick={() => {
                                  navigator.clipboard?.writeText(`SocietySphere Gate Pass for ${p.visitorName}: OTP ${p.otpCode} (Token: ${p.qrToken})`);
                                  pushToast({ title: 'Pass details copied to clipboard', variant: 'info' });
                                }}
                                className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-[#172033]"
                              >
                                <Share2 className="h-3.5 w-3.5" /> Share Pass
                              </button>
                              <button
                                onClick={() => handleCancelPass(p.id)}
                                className="rounded-xl border border-[#DC2626]/30 px-3 py-2 text-xs font-semibold text-[#DC2626]"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Private Visitor History (Own Apartment Only) */}
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                      <div className="border-b border-slate-100 px-6 py-4">
                        <h3 className="font-display text-base font-bold">Apartment Visitor History ({data?.profile?.flat?.flatNumber})</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50 font-bold uppercase text-[#64748B]">
                              <th className="px-5 py-3">Visitor</th>
                              <th className="px-5 py-3">Category</th>
                              <th className="px-5 py-3">Entry Time</th>
                              <th className="px-5 py-3">Exit Time</th>
                              <th className="px-5 py-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {visitors.map((v) => (
                              <tr key={v.id}>
                                <td className="px-5 py-3 font-bold text-[#172033]">{v.name}</td>
                                <td className="px-5 py-3">{v.category}</td>
                                <td className="px-5 py-3">{v.entryTime ? new Date(v.entryTime).toLocaleString() : '—'}</td>
                                <td className="px-5 py-3">{v.exitTime ? new Date(v.exitTime).toLocaleString() : '—'}</td>
                                <td className="px-5 py-3">
                                  <StatusBadge label={v.status} tone={v.status === 'CHECKED_OUT' || v.status === 'APPROVED' ? 'emerald' : v.status === 'DENIED' ? 'red' : 'orange'} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'payments' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                      {bills.map((bill) => {
                        const breakdown: { label: string; amount: number }[] = JSON.parse(bill.breakdownJson || '[]');
                        return (
                          <div key={bill.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                            <div className="flex items-start justify-between">
                              <div>
                                <p className="text-xs font-bold uppercase text-[#64748B]">{bill.period}</p>
                                <h3 className="mt-1 font-display text-2xl font-extrabold text-[#172033]">
                                  ₹{bill.amount.toLocaleString()}
                                </h3>
                                <p className="text-xs text-[#64748B]">Due: {bill.dueDate}</p>
                              </div>
                              <StatusBadge
                                label={bill.status}
                                tone={bill.status === 'PAID' ? 'emerald' : bill.status === 'OVERDUE' ? 'red' : 'orange'}
                                variant={bill.status === 'PAID' ? 'outline' : 'solid'}
                              />
                            </div>
                            <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                              {breakdown.map((b) => (
                                <div key={b.label} className="flex justify-between text-[#64748B]">
                                  <span>{b.label}</span>
                                  <span className="font-semibold text-[#172033]">₹{b.amount.toLocaleString()}</span>
                                </div>
                              ))}
                            </div>
                            <div className="mt-5">
                              {bill.status !== 'PAID' ? (
                                <button
                                  onClick={() => handleStartRazorpay(bill)}
                                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-3 text-xs font-bold uppercase text-white hover:bg-[#3B82F6]"
                                >
                                  <CreditCard className="h-4 w-4" /> Pay Online (Razorpay Test Mode)
                                </button>
                              ) : (
                                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F4F6FA] px-4 py-2.5 text-xs">
                                  <span className="font-semibold text-[#059669]">
                                    Paid ({bill.receiptNo})
                                  </span>
                                  <button
                                    onClick={() => handleDownloadReceipt(bill)}
                                    className="inline-flex items-center gap-1 font-bold text-[#2563EB] hover:underline"
                                  >
                                    <Download className="h-3.5 w-3.5" /> Receipt
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Published Society Expense Statements */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                        <Wallet className="h-5 w-5 text-[#059669]" />
                        <div>
                          <h3 className="font-display text-base font-bold">Committee-Published Society Expense Statements</h3>
                          <p className="text-xs text-[#64748B]">Expenses explicitly approved by the Society Committee for resident review</p>
                        </div>
                      </div>
                      <div className="mt-4 space-y-3">
                        {(data?.publishedExpenses || []).map((exp: any) => (
                          <div key={exp.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 text-xs">
                            <div>
                              <StatusBadge label={exp.category} tone="navy" dot={false} />
                              <p className="mt-1.5 text-sm font-bold text-[#172033]">{exp.title}</p>
                              <p className="text-[#64748B]">
                                {exp.transactionDate} • Vendor: {exp.vendorName}
                              </p>
                            </div>
                            <p className="font-display text-lg font-extrabold text-[#172033]">
                              ₹{Number(exp.amount).toLocaleString()}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'complaints' && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <div>
                        <h2 className="font-display text-lg font-bold">My Apartment Complaints</h2>
                        <p className="text-xs text-[#64748B]">Raise issues with photos and track resolution updates</p>
                      </div>
                      <button
                        onClick={() => setComplaintModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white"
                      >
                        <Plus className="h-4 w-4" /> Raise Complaint
                      </button>
                    </div>
                    <div className="space-y-3">
                      {complaints.map((c) => {
                        const remarks: any[] = JSON.parse(c.remarksJson || '[]');
                        return (
                          <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <StatusBadge label={c.category} tone="blue" dot={false} />
                                <StatusBadge label={c.status.replace('_', ' ')} tone={c.status === 'RESOLVED' ? 'emerald' : 'orange'} />
                              </div>
                              <span className="text-xs text-[#64748B]">
                                {c.assignee ? `Assigned: ${c.assignee}` : 'Awaiting Assignment'}
                              </span>
                            </div>
                            <h3 className="mt-2 font-display text-base font-bold">{c.title}</h3>
                            <p className="mt-1 text-xs text-[#64748B]">{c.description}</p>
                            {remarks.length > 0 && (
                              <div className="mt-3 rounded-xl bg-[#F4F6FA] p-3 text-xs">
                                <p className="font-bold text-[#172033]">Committee Remarks:</p>
                                {remarks.map((r, i) => (
                                  <p key={i} className="mt-1 text-[#64748B]">
                                    <strong>{r.by}:</strong> {r.text}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeTab === 'amenities' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {(data?.facilities || []).map((f: any) => (
                        <div key={f.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                          <div className="flex items-center justify-between">
                            <StatusBadge label={f.blockedForMaintenance ? 'Under Maintenance' : 'Available'} tone={f.blockedForMaintenance ? 'red' : 'emerald'} />
                            <span className="text-xs font-bold text-[#172033]">
                              {f.hourlyCharge === 0 ? 'Complimentary' : `₹${f.hourlyCharge} / hr`}
                            </span>
                          </div>
                          <h3 className="mt-3 font-display text-lg font-bold">{f.name}</h3>
                          <p className="text-xs text-[#64748B]">{f.location} • {f.openHours} • Cap {f.capacity}</p>
                          <p className="mt-2 text-xs text-[#64748B]">{f.rules}</p>
                          <button
                            disabled={f.blockedForMaintenance}
                            onClick={() => setBookingFacility(f)}
                            className="mt-4 w-full rounded-xl bg-[#2563EB] py-2.5 text-xs font-bold text-white disabled:bg-slate-300"
                          >
                            {f.blockedForMaintenance ? 'Blocked for Maintenance' : 'Request Time Slot'}
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <h3 className="font-display text-base font-bold">My Booking History</h3>
                      <div className="mt-3 space-y-2.5">
                        {(data?.bookings || []).map((b: any) => (
                          <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-xs">
                            <div className="flex items-center gap-3">
                              <Calendar className="h-4 w-4 text-[#2563EB]" />
                              <div>
                                <p className="font-bold text-[#172033]">{b.facility?.name}</p>
                                <p className="text-[#64748B]">{b.date} • {b.startSlot}–{b.endSlot}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge label={b.status} tone={b.status === 'APPROVED' ? 'emerald' : b.status === 'PENDING' ? 'orange' : 'slate'} />
                              {['PENDING', 'APPROVED'].includes(b.status) && (
                                <button onClick={() => handleCancelBooking(b.id)} className="font-semibold text-[#DC2626] hover:underline">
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

                {activeTab === 'community' && <CommunityHubPanel />}

                {activeTab === 'directory' && (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <form onSubmit={handleSaveDirectorySettings} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                      <h3 className="font-display text-base font-bold">Opt-In Directory Privacy</h3>
                      <p className="text-xs text-[#64748B]">
                        Mobile numbers are never exposed by default. Control exactly what neighbors can see.
                      </p>
                      <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs font-semibold">
                        <span>Appear in Resident Directory</span>
                        <input
                          type="checkbox"
                          checked={dirSettings.directoryOptIn}
                          onChange={(e) => setDirSettings({ ...dirSettings, directoryOptIn: e.target.checked })}
                          className="h-4 w-4 accent-[#2563EB]"
                        />
                      </label>
                      <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs font-semibold">
                        <span>Show My Name</span>
                        <input
                          type="checkbox"
                          checked={dirSettings.directoryShowName}
                          onChange={(e) => setDirSettings({ ...dirSettings, directoryShowName: e.target.checked })}
                          className="h-4 w-4 accent-[#2563EB]"
                        />
                      </label>
                      <label className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs font-semibold">
                        <span>Show Flat Number</span>
                        <input
                          type="checkbox"
                          checked={dirSettings.directoryShowFlat}
                          onChange={(e) => setDirSettings({ ...dirSettings, directoryShowFlat: e.target.checked })}
                          className="h-4 w-4 accent-[#2563EB]"
                        />
                      </label>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Contact Preference</label>
                        <select
                          value={dirSettings.directoryContactPref}
                          onChange={(e) => setDirSettings({ ...dirSettings, directoryContactPref: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        >
                          <option value="IN_APP_ONLY">In-App Only (Hide Email)</option>
                          <option value="EMAIL">Show Email</option>
                          <option value="NONE">Do Not Contact</option>
                        </select>
                      </div>
                      <button type="submit" className="w-full rounded-xl bg-[#2563EB] py-2.5 text-xs font-bold text-white">
                        Save Privacy Preferences
                      </button>
                    </form>

                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
                      <h3 className="font-display text-base font-bold">Crestview Opt-In Resident Directory</h3>
                      {!directoryData.enabled ? (
                        <p className="mt-4 text-xs text-[#64748B]">Directory is currently disabled by society administration.</p>
                      ) : (
                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {directoryData.members.map((m) => (
                            <div key={m.id} className="rounded-xl border border-slate-200 p-4">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-[#172033]">{m.name}</span>
                                <StatusBadge label={m.flatNumber} tone="blue" dot={false} />
                              </div>
                              <p className="mt-1 text-xs text-[#64748B]">{m.building || 'Residence Verified'}</p>
                              <p className="mt-2 text-[11px] font-medium text-[#2563EB]">
                                {m.email ? m.email : `Contact: ${m.contactPreference.replace('_', ' ')}`}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </>
        )}
      </main>

      {/* Pre-approved Pass Modal */}
      <Modal open={passModalOpen} onClose={() => setPassModalOpen(false)} title="Create Pre-Approved Guest Pass">
        <form onSubmit={handleCreatePass} className="space-y-3.5">
          <input required placeholder="Guest Name" value={passForm.visitorName} onChange={(e) => setPassForm({ ...passForm, visitorName: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Mobile Number" value={passForm.visitorMobile} onChange={(e) => setPassForm({ ...passForm, visitorMobile: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <select value={passForm.category} onChange={(e) => setPassForm({ ...passForm, category: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option>Guest</option><option>Family</option><option>Delivery</option><option>Service provider</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="date" required value={passForm.expectedDate} onChange={(e) => setPassForm({ ...passForm, expectedDate: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input placeholder="Expected Time" value={passForm.expectedTime} onChange={(e) => setPassForm({ ...passForm, expectedTime: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={passForm.singleUse} onChange={(e) => setPassForm({ ...passForm, singleUse: e.target.checked })} className="accent-[#2563EB]" /> Single-use OTP/QR Pass
          </label>
          <button type="submit" className="w-full rounded-xl bg-[#2563EB] py-2.5 text-xs font-bold text-white">
            Generate OTP & QR Code
          </button>
        </form>
      </Modal>

      {/* Razorpay Test Mode Checkout Modal */}
      <Modal
        open={Boolean(razorpayOrder)}
        onClose={() => setRazorpayOrder(null)}
        title="Razorpay Checkout (Test Mode)"
        subtitle={`Order ${razorpayOrder?.orderId || ''}`}
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-[#101C35] p-5 text-white">
            <p className="text-xs text-slate-300">Payable to {user?.society?.name || 'SocietySphere'}</p>
            <p className="mt-1 font-display text-3xl font-extrabold">
              ₹{razorpayOrder?.bill?.amount?.toLocaleString()}
            </p>
            <p className="mt-1 font-mono text-[11px] text-[#3B82F6]">
              Key: {razorpayOrder?.keyId} • Flat {razorpayOrder?.bill?.flat?.flatNumber}
            </p>
          </div>
          <p className="text-xs text-[#64748B]">
            Simulated Razorpay Test Mode gateway with server-side HMAC verification and instant receipt issuance.
          </p>
          <button
            onClick={handleCompleteRazorpayTest}
            className="w-full rounded-xl bg-[#059669] py-3 text-sm font-bold text-white hover:opacity-95"
          >
            Authorize & Complete Test Payment
          </button>
        </div>
      </Modal>

      {/* Emergency SOS Confirmation Modal */}
      <Modal
        open={sosModalOpen}
        onClose={() => setSosModalOpen(false)}
        title="Emergency SOS Dispatch"
        subtitle="Alerts Society Security & Committee immediately with your flat number"
      >
        <form onSubmit={handleTriggerSos} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(['Medical', 'Fire', 'Security', 'Other'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSosForm({ ...sosForm, category: cat })}
                className={`rounded-xl py-2.5 text-xs font-bold ${
                  sosForm.category === cat
                    ? 'bg-[#DC2626] text-white'
                    : 'border border-slate-200 text-[#172033]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <textarea
            rows={2}
            placeholder="Brief details (optional)..."
            value={sosForm.description}
            onChange={(e) => setSosForm({ ...sosForm, description: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
          <label className="flex items-center gap-2 rounded-xl border border-[#DC2626]/30 bg-[#F4F6FA] p-3 text-xs font-bold text-[#172033]">
            <input
              type="checkbox"
              checked={sosForm.confirmed}
              onChange={(e) => setSosForm({ ...sosForm, confirmed: e.target.checked })}
              className="h-4 w-4 accent-[#DC2626]"
            />
            Confirm real emergency for Flat {data?.profile?.flat?.flatNumber}
          </label>
          <button type="submit" className="w-full rounded-xl bg-[#DC2626] py-3 text-xs font-bold uppercase text-white">
            Dispatch Emergency SOS Now
          </button>
        </form>
      </Modal>

      {/* Raise Complaint Modal */}
      <Modal open={complaintModalOpen} onClose={() => setComplaintModalOpen(false)} title="Raise Maintenance Complaint">
        <form onSubmit={handleRaiseComplaint} className="space-y-3.5">
          <input required placeholder="Complaint Subject" value={compForm.title} onChange={(e) => setCompForm({ ...compForm, title: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={compForm.category} onChange={(e) => setCompForm({ ...compForm, category: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option>Plumbing</option><option>Electrical</option><option>Lift</option><option>Cleaning</option><option>Security</option><option>Parking</option><option>Water supply</option><option>Other</option>
            </select>
            <select value={compForm.priority} onChange={(e) => setCompForm({ ...compForm, priority: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option>Low</option><option>Medium</option><option>High</option>
            </select>
          </div>
          <textarea required rows={3} placeholder="Describe the issue..." value={compForm.description} onChange={(e) => setCompForm({ ...compForm, description: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
          <div>
            <label className="mb-1 block text-xs font-semibold">Attach Photo (Optional)</label>
            <input type="file" accept="image/*" onChange={(e) => setCompPhoto(e.target.files?.[0] || null)} className="w-full text-xs" />
          </div>
          <button type="submit" className="w-full rounded-xl bg-[#2563EB] py-2.5 text-xs font-bold text-white">
            Submit Complaint
          </button>
        </form>
      </Modal>

      {/* Book Facility Modal */}
      <Modal open={Boolean(bookingFacility)} onClose={() => setBookingFacility(null)} title={`Book ${bookingFacility?.name ?? ''}`}>
        <form onSubmit={handleBookFacility} className="space-y-3.5">
          <input type="date" required value={bookForm.date} onChange={(e) => setBookForm({ ...bookForm, date: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Start Time</label>
              <input type="time" required value={bookForm.startSlot} onChange={(e) => setBookForm({ ...bookForm, startSlot: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">End Time</label>
              <input type="time" required value={bookForm.endSlot} onChange={(e) => setBookForm({ ...bookForm, endSlot: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </div>
          </div>
          <input placeholder="Purpose (e.g. Family Dinner)" value={bookForm.purpose} onChange={(e) => setBookForm({ ...bookForm, purpose: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm" />
          <button type="submit" className="w-full rounded-xl bg-[#2563EB] py-2.5 text-xs font-bold text-white">
            Confirm Booking Request
          </button>
        </form>
      </Modal>
    </div>
  );
};
