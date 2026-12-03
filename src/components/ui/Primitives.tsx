import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { useAuth, type ToastItem } from '../../context/AuthContext';

type BadgeTone = 'blue' | 'emerald' | 'orange' | 'red' | 'navy' | 'slate';

const BADGE_STYLES: Record<BadgeTone, string> = {
  blue: 'bg-[#2563EB] text-white border-[#2563EB]',
  emerald: 'bg-[#059669] text-white border-[#059669]',
  orange: 'bg-[#EA580C] text-white border-[#EA580C]',
  red: 'bg-[#DC2626] text-white border-[#DC2626]',
  navy: 'bg-[#101C35] text-white border-[#101C35]',
  slate: 'bg-white text-[#172033] border-slate-300',
};

const BADGE_OUTLINE_STYLES: Record<BadgeTone, string> = {
  blue: 'bg-white text-[#2563EB] border-[#2563EB]/35',
  emerald: 'bg-white text-[#059669] border-[#059669]/35',
  orange: 'bg-white text-[#EA580C] border-[#EA580C]/35',
  red: 'bg-white text-[#DC2626] border-[#DC2626]/35',
  navy: 'bg-white text-[#101C35] border-[#101C35]/30',
  slate: 'bg-white text-[#64748B] border-slate-300',
};

export const StatusBadge: React.FC<{
  label: string;
  tone?: BadgeTone;
  variant?: 'solid' | 'outline';
  dot?: boolean;
  pulse?: boolean;
}> = ({ label, tone = 'slate', variant = 'outline', dot = true, pulse = false }) => {
  const dotColor: Record<BadgeTone, string> = {
    blue: variant === 'solid' ? 'bg-white' : 'bg-[#2563EB]',
    emerald: variant === 'solid' ? 'bg-white' : 'bg-[#059669]',
    orange: variant === 'solid' ? 'bg-white' : 'bg-[#EA580C]',
    red: variant === 'solid' ? 'bg-white' : 'bg-[#DC2626]',
    navy: variant === 'solid' ? 'bg-white' : 'bg-[#101C35]',
    slate: 'bg-[#64748B]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight ${
        variant === 'solid' ? BADGE_STYLES[tone] : BADGE_OUTLINE_STYLES[tone]
      }`}
    >
      {dot && (
        <span className="relative flex h-1.5 w-1.5">
          {pulse && (
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${dotColor[tone]}`}
            />
          )}
          <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${dotColor[tone]}`} />
        </span>
      )}
      {label}
    </span>
  );
};

const ICON_BG: Record<'blue' | 'emerald' | 'orange' | 'red' | 'navy', string> = {
  blue: 'bg-[#2563EB] text-white shadow-sm shadow-[#2563EB]/25',
  emerald: 'bg-[#059669] text-white shadow-sm shadow-[#059669]/25',
  orange: 'bg-[#EA580C] text-white shadow-sm shadow-[#EA580C]/25',
  red: 'bg-[#DC2626] text-white shadow-sm shadow-[#DC2626]/25',
  navy: 'bg-[#101C35] text-white shadow-sm shadow-[#101C35]/25',
};

export const StatCard: React.FC<{
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ReactNode;
  accent?: 'blue' | 'emerald' | 'orange' | 'red' | 'navy';
  trend?: string;
  trendPositive?: boolean;
}> = ({ title, value, subtitle, icon, accent = 'blue', trend, trendPositive = true }) => {
  return (
    <motion.div
      whileHover={{ y: -2, transition: { duration: 0.18 } }}
      className="group relative rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_2px_10px_-3px_rgba(16,28,53,0.06)] transition-shadow hover:shadow-[0_12px_28px_-8px_rgba(16,28,53,0.12)] sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase leading-snug tracking-wider text-[#64748B]">
            {title}
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#172033] sm:text-3xl">
            {value}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${ICON_BG[accent]}`}
        >
          {icon}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
        <span className="truncate text-[#64748B]">{subtitle}</span>
        {trend && (
          <span
            className={`shrink-0 font-semibold ${
              trendPositive ? 'text-[#059669]' : 'text-[#EA580C]'
            }`}
          >
            {trend}
          </span>
        )}
      </div>
    </motion.div>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}> = ({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) => {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#101C35]/60 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={`relative z-10 w-full ${maxWidth} overflow-hidden rounded-2xl border border-slate-200 bg-white text-[#172033] shadow-2xl`}
          >
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#172033]">{title}</h3>
                {subtitle && <p className="mt-0.5 text-xs text-[#64748B]">{subtitle}</p>}
              </div>
              <button
                onClick={onClose}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-slate-100 hover:text-[#172033]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[80vh] overflow-y-auto px-6 py-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export const NotificationBell: React.FC = () => {
  const { notifications, unreadCount, markNotificationRead, markAllNotificationsRead } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        className="relative rounded-xl border border-white/15 bg-[#172B4D] p-2 text-slate-200 transition-colors hover:bg-white/10"
      >
        <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#EA580C] text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white text-[#172033] shadow-2xl sm:w-96"
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <span className="font-display text-sm font-bold">Real-Time Notifications</span>
                {unreadCount > 0 && (
                  <button
                    onClick={markAllNotificationsRead}
                    className="text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#64748B]">
                    No notifications yet.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => markNotificationRead(n.id)}
                      className={`block w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                        !n.read ? 'bg-[#F4F6FA]' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-[#172033]">{n.title}</p>
                        {!n.read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#2563EB]" />}
                      </div>
                      <p className="mt-0.5 text-xs text-[#64748B]">{n.body}</p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {new Date(n.createdAt).toLocaleString()}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

export const SkeletonGrid: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex items-start justify-between">
          <div className="space-y-2.5">
            <div className="skeleton-shimmer h-3 w-24 rounded" />
            <div className="skeleton-shimmer h-8 w-20 rounded" />
          </div>
          <div className="skeleton-shimmer h-11 w-11 rounded-xl" />
        </div>
        <div className="mt-5 border-t border-slate-100 pt-3">
          <div className="skeleton-shimmer h-3 w-36 rounded" />
        </div>
      </div>
    ))}
  </div>
);

const TOAST_ICONS: Record<ToastItem['variant'], React.ReactNode> = {
  success: <CheckCircle2 className="h-4 w-4 text-[#059669]" />,
  info: <Info className="h-4 w-4 text-[#2563EB]" />,
  warning: <AlertCircle className="h-4 w-4 text-[#EA580C]" />,
  danger: <ShieldAlert className="h-4 w-4 text-[#DC2626]" />,
};

const TOAST_BORDER: Record<ToastItem['variant'], string> = {
  success: 'border-l-4 border-l-[#059669]',
  info: 'border-l-4 border-l-[#2563EB]',
  warning: 'border-l-4 border-l-[#EA580C]',
  danger: 'border-l-4 border-l-[#DC2626]',
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useAuth();
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 24, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl ${TOAST_BORDER[t.variant]}`}
          >
            <div className="mt-0.5 shrink-0">{TOAST_ICONS[t.variant]}</div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#172033]">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-xs text-[#64748B]">{t.description}</p>
              )}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
