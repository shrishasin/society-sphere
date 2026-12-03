import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useAuth, type AuthRole } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { Modal } from './ui/Primitives';

interface RoleMeta {
  id: AuthRole;
  label: string;
  shortDesc: string;
  demoEmail: string;
  demoPass: string;
  idLabel: string;
  badgeText: string;
  icon: React.ReactNode;
}

const ROLE_CONFIGS: RoleMeta[] = [
  {
    id: 'ADMIN',
    label: 'Admin',
    shortDesc: 'Committee governance, billing & operations',
    demoEmail: 'admin@societysphere.io',
    demoPass: 'Admin@123',
    idLabel: 'Committee Email or Mobile',
    badgeText: 'Society Committee Access',
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    id: 'SECURITY',
    label: 'Security',
    shortDesc: 'Gate entry/exit, QR/OTP & alerts',
    demoEmail: 'security@societysphere.io',
    demoPass: 'Security@123',
    idLabel: 'Guard Email, Mobile, or Badge (GATE-01)',
    badgeText: 'Gate Security Command',
    icon: <ShieldCheck className="h-4 w-4" />,
  },
  {
    id: 'RESIDENT',
    label: 'Resident',
    shortDesc: 'Approvals, Razorpay dues, amenities & SOS',
    demoEmail: 'ananya@crestview.in',
    demoPass: 'Resident@123',
    idLabel: 'Resident Email or Mobile',
    badgeText: 'Flat Owners & Tenants',
    icon: <Home className="h-4 w-4" />,
  },
];

export const LoginPage: React.FC = () => {
  const { login, pushToast } = useAuth();
  const [selectedRole, setSelectedRole] = useState<AuthRole>('ADMIN');
  const [identifier, setIdentifier] = useState(ROLE_CONFIGS[0].demoEmail);
  const [password, setPassword] = useState(ROLE_CONFIGS[0].demoPass);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Forgot / Reset Password Modal
  const [resetOpen, setResetOpen] = useState(false);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devResetHint, setDevResetHint] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  const activeConfig = ROLE_CONFIGS.find((r) => r.id === selectedRole) ?? ROLE_CONFIGS[0];

  const handleRoleSwitch = (role: AuthRole) => {
    setSelectedRole(role);
    setErrorMsg(null);
    const next = ROLE_CONFIGS.find((r) => r.id === role);
    if (next) {
      setIdentifier(next.demoEmail);
      setPassword(next.demoPass);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      await login(identifier, password, selectedRole);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to sign in. Check credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetBusy(true);
    try {
      const res = await apiFetch<{ message: string; devResetCode?: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ identifier: resetIdentifier }),
        }
      );
      setDevResetHint(res.devResetCode || null);
      setResetStep('confirm');
      pushToast({ title: 'Reset OTP generated', description: res.message, variant: 'info' });
    } catch (err: any) {
      pushToast({ title: 'Reset failed', description: err.message, variant: 'danger' });
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetBusy(true);
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ identifier: resetIdentifier, code: resetCode, newPassword }),
      });
      pushToast({
        title: 'Password reset successful',
        description: 'Sign in with your new password.',
        variant: 'success',
      });
      setResetOpen(false);
      setResetStep('request');
      setResetCode('');
      setNewPassword('');
      setDevResetHint(null);
    } catch (err: any) {
      pushToast({ title: 'Reset error', description: err.message, variant: 'danger' });
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#101C35] text-white">
      <div className="absolute inset-0">
        <img
          src="/images/login-towers.jpg"
          alt="Luxury modern high-rise residential towers at dusk"
          className="h-full w-full scale-[1.02] object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(108deg, rgba(16, 28, 53, 0.94) 0%, rgba(16, 28, 53, 0.72) 45%, rgba(16, 28, 53, 0.86) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(16, 28, 53, 0.45) 0%, rgba(16, 28, 53, 0.1) 45%, rgba(16, 28, 53, 0.82) 100%)',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto flex min-h-screen max-w-7xl flex-col justify-center gap-8 px-5 py-6 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:px-12 lg:py-8">
        {/* Left Branding */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="flex max-w-xl flex-col justify-center"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-[#2563EB] shadow-lg shadow-[#2563EB]/30">
              <Building2 className="h-6 w-6 text-white" />
            </div>
            <div>
              <span className="font-display text-2xl font-bold tracking-tight text-white">
                Society<span className="text-[#3B82F6]">Sphere</span>
              </span>
              <p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-300">
                Smart Society Platform
              </p>
            </div>
          </div>

          <div className="mt-7 inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-[#059669]" />
            The Crestview Residences • Role-Verified Backend
          </div>

          <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-[3.25rem]">
            Smarter Living.
            <br />
            <span className="text-[#3B82F6]">Better Communities.</span>
          </h1>

          <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-300">
            Centralized database and real-time Socket.IO command layer connecting Society
            Committees, Gate Security Guards, and Flat Residents with strict RBAC security.
          </p>

          <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { label: 'Gate Pass Verify', value: 'OTP & QR', sub: 'Single-use encrypted' },
              { label: 'Maintenance Pay', value: 'Razorpay', sub: 'Verified receipts' },
              { label: 'Access Control', value: 'Strict RBAC', sub: 'Server-enforced' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-white/12 bg-[#101C35]/55 px-4 py-3 backdrop-blur-md"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {stat.label}
                </p>
                <p className="mt-1 font-display text-lg font-bold text-white">{stat.value}</p>
                <p className="text-[11px] text-slate-300">{stat.sub}</p>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Right Glassmorphic Login Panel */}
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[465px] self-center lg:self-auto"
        >
          <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-[#101C35]/80 p-6 shadow-[0_24px_70px_-15px_rgba(0,0,0,0.65)] backdrop-blur-2xl sm:p-8">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#3B82F6]/60 to-transparent" />

            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Portal Sign In</h2>
                <p className="mt-0.5 text-xs text-slate-300">
                  Authenticated with bcrypt & server-verified role
                </p>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-[#3B82F6]">
                <KeyRound className="h-4 w-4" />
              </div>
            </div>

            {/* Three Profile Selection Tabs */}
            <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-[#0B1426]/80 p-1.5">
              {ROLE_CONFIGS.map((roleItem) => {
                const active = selectedRole === roleItem.id;
                return (
                  <button
                    key={roleItem.id}
                    type="button"
                    onClick={() => handleRoleSwitch(roleItem.id)}
                    className={`relative flex flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-semibold transition-colors ${
                      active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {active && (
                      <motion.div
                        layoutId="login-role-pill"
                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                        className="absolute inset-0 rounded-xl bg-[#2563EB] shadow-md shadow-[#2563EB]/30"
                      />
                    )}
                    <span className="relative z-10">{roleItem.icon}</span>
                    <span className="relative z-10">{roleItem.label}</span>
                  </button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              <motion.form
                key={selectedRole}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleSubmit}
                className="mt-5 space-y-4"
              >
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#3B82F6]/20 text-[#3B82F6]">
                      <UserCheck className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-white">{activeConfig.badgeText}</p>
                      <p className="text-[11px] text-slate-400">{activeConfig.shortDesc}</p>
                    </div>
                  </div>
                </div>

                {errorMsg && (
                  <div className="flex items-start gap-2 rounded-xl border border-[#DC2626]/50 bg-[#DC2626]/20 p-3 text-xs text-red-100">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    {activeConfig.idLabel}
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      required
                      className="w-full rounded-xl border border-white/15 bg-[#0D172B]/80 py-3 pl-10 pr-4 text-sm text-white placeholder-slate-400 outline-none transition-all hover:border-white/25 focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/30"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetIdentifier(identifier);
                        setResetOpen(true);
                      }}
                      className="text-[11px] font-medium text-[#3B82F6] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="w-full rounded-xl border border-white/15 bg-[#0D172B]/80 py-3 pl-10 pr-11 text-sm text-white placeholder-slate-400 outline-none transition-all hover:border-white/25 focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/30"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  type="submit"
                  disabled={isSubmitting}
                  className="group mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-[#2563EB]/30 transition-all hover:bg-[#3B82F6] disabled:opacity-75"
                >
                  {isSubmitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      Verifying {activeConfig.label} Credentials...
                    </>
                  ) : (
                    <>
                      Sign In to {activeConfig.label} Portal
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </>
                  )}
                </motion.button>

                <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                    Bcrypt + JWT Session
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <Sparkles className="h-3 w-3 text-[#3B82F6]" />
                    Demo credentials pre-filled
                  </span>
                </div>
              </motion.form>
            </AnimatePresence>
          </div>
        </motion.div>
      </div>

      {/* Forgot / Reset Password Modal */}
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset Account Password"
        subtitle="Verify your registered email or mobile to reset your password"
      >
        {resetStep === 'request' ? (
          <form onSubmit={handleRequestReset} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#172033]">
                Registered Email or Mobile
              </label>
              <input
                type="text"
                required
                value={resetIdentifier}
                onChange={(e) => setResetIdentifier(e.target.value)}
                placeholder="e.g. ananya@crestview.in"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-[#172033] outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetBusy}
                className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white"
              >
                {resetBusy ? 'Sending...' : 'Request Reset Code'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            {devResetHint && (
              <div className="rounded-xl border border-[#2563EB]/30 bg-[#F4F6FA] p-3 text-xs text-[#172033]">
                Dev Mode Reset Code: <strong className="font-mono text-[#2563EB]">{devResetHint}</strong>
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#172033]">6-Digit Reset Code</label>
              <input
                type="text"
                required
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                placeholder="Enter 6-digit code"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-[#172033] outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#172033]">New Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-[#172033] outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetStep('request')}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#64748B]"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={resetBusy}
                className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white"
              >
                {resetBusy ? 'Updating...' : 'Confirm Password Reset'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
