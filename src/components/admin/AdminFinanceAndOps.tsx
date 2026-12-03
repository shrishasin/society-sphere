import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  History,
  Plus,
  Receipt,
  Search,
  Send,
  ShieldCheck,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { Modal, StatusBadge } from '../ui/Primitives';

const EXPENSE_CATEGORIES = [
  'Electricity',
  'Water',
  'Security salaries',
  'Cleaning',
  'Lift maintenance',
  'Plumbing',
  'Repairs',
  'Garden maintenance',
  'Emergency expenses',
  'Other expenses',
];

export const AdminMaintenanceTab: React.FC<{ flats: any[] }> = ({ flats }) => {
  const { pushToast } = useAuth();
  const [bills, setBills] = useState<any[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'PAID' | 'PENDING' | 'OVERDUE'>('ALL');
  const [genOpen, setGenOpen] = useState(false);
  const [payModalBill, setPayModalBill] = useState<any | null>(null);
  const [period, setPeriod] = useState('January 2027');
  const [dueDate, setDueDate] = useState('2027-01-10');
  const [amount, setAmount] = useState('8450');
  const [targetFlatId, setTargetFlatId] = useState('');
  const [payMode, setPayMode] = useState('UPI');
  const [payRef, setPayRef] = useState('');

  const loadBills = async () => {
    const res = await apiFetch<{ bills: any[] }>('/api/admin/bills');
    setBills(res.bills);
  };

  useEffect(() => {
    loadBills();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ count: number }>('/api/admin/bills/generate', {
        method: 'POST',
        body: JSON.stringify({
          period,
          dueDate,
          amount: Number(amount),
          flatId: targetFlatId || undefined,
        }),
      });
      pushToast({ title: `Generated ${res.count} bill(s)`, variant: 'success' });
      setGenOpen(false);
      loadBills();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalBill) return;
    try {
      await apiFetch(`/api/admin/bills/${payModalBill.id}/record-payment`, {
        method: 'POST',
        body: JSON.stringify({ paymentMode: payMode, transactionRef: payRef }),
      });
      pushToast({ title: 'Payment recorded & receipt issued', variant: 'success' });
      setPayModalBill(null);
      setPayRef('');
      loadBills();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleRemind = async (id: string) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/bills/${id}/remind`, {
        method: 'POST',
      });
      pushToast({ title: res.message, variant: 'info' });
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const filtered = filter === 'ALL' ? bills : bills.filter((b) => b.status === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h2 className="font-display text-lg font-bold text-[#172033]">
            Maintenance Billing & Collections
          </h2>
          <p className="text-xs text-[#64748B]">
            Generate monthly bills, record offline/online payments, send reminders, and issue receipts
          </p>
        </div>
        <button
          onClick={() => setGenOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#3B82F6]"
        >
          <Plus className="h-4 w-4" /> Generate Monthly Bills
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['ALL', 'PENDING', 'OVERDUE', 'PAID'] as const).map((st) => (
          <button
            key={st}
            onClick={() => setFilter(st)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
              filter === st
                ? 'bg-[#101C35] text-white'
                : 'border border-slate-200 bg-white text-[#64748B]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-5 py-3.5">Flat</th>
                <th className="px-5 py-3.5">Billing Period</th>
                <th className="px-5 py-3.5">Due Date</th>
                <th className="px-5 py-3.5">Amount</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Receipt / Mode</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3.5 font-bold text-[#172033]">{b.flat?.flatNumber}</td>
                  <td className="px-5 py-3.5">{b.period}</td>
                  <td className="px-5 py-3.5 text-xs text-[#64748B]">{b.dueDate}</td>
                  <td className="px-5 py-3.5 font-bold text-[#172033]">
                    ₹{Number(b.amount).toLocaleString()}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge
                      label={b.status}
                      tone={
                        b.status === 'PAID'
                          ? 'emerald'
                          : b.status === 'OVERDUE'
                          ? 'red'
                          : 'orange'
                      }
                    />
                  </td>
                  <td className="px-5 py-3.5 text-xs text-[#64748B]">
                    {b.receiptNo ? (
                      <span className="font-mono font-semibold text-[#172033]">
                        {b.receiptNo} ({b.paymentMode})
                      </span>
                    ) : (
                      'Unpaid'
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {b.status !== 'PAID' ? (
                      <div className="inline-flex gap-2">
                        <button
                          onClick={() => handleRemind(b.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#64748B] hover:text-[#172033]"
                        >
                          <Send className="h-3 w-3" /> Remind
                        </button>
                        <button
                          onClick={() => setPayModalBill(b)}
                          className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                        >
                          Record Payment
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669]">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Settled
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={genOpen} onClose={() => setGenOpen(false)} title="Generate Maintenance Bills">
        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Billing Period</label>
              <input
                required
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Due Date</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Amount (₹)</label>
              <input
                type="number"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Target Flat</label>
              <select
                value={targetFlatId}
                onChange={(e) => setTargetFlatId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">All Occupied Flats</option>
                {flats.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.flatNumber} ({f.building})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setGenOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">
              Generate Bills
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(payModalBill)}
        onClose={() => setPayModalBill(null)}
        title={`Record Payment — ${payModalBill?.flat?.flatNumber ?? ''}`}
        subtitle={`₹${payModalBill?.amount?.toLocaleString()} • ${payModalBill?.period}`}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">Payment Method</label>
            <select
              value={payMode}
              onChange={(e) => setPayMode(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            >
              <option value="UPI">UPI</option>
              <option value="CASH">Cash</option>
              <option value="CHEQUE">Cheque</option>
              <option value="NEFT">NEFT / IMPS</option>
              <option value="RAZORPAY_ONLINE">Online Transfer</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Transaction / Cheque Ref</label>
            <input
              placeholder="e.g. UTR882104 or Cheque #341"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="submit" className="rounded-xl bg-[#059669] px-5 py-2.5 text-xs font-bold text-white">
              Confirm & Generate Receipt
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const AdminExpenseTrackerTab: React.FC = () => {
  const { pushToast } = useAuth();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<any | null>(null);
  const [auditExpense, setAuditExpense] = useState<any | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [transactionDate, setTransactionDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState('NEFT Bank Transfer');
  const [vendorName, setVendorName] = useState('');
  const [description, setDescription] = useState('');
  const [published, setPublished] = useState(true);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const loadExpenses = async () => {
    const res = await apiFetch<{ expenses: any[] }>('/api/admin/expenses');
    setExpenses(res.expenses);
  };

  useEffect(() => {
    loadExpenses();
  }, []);

  const openNew = () => {
    setEditingExpense(null);
    setTitle('');
    setCategory(EXPENSE_CATEGORIES[0]);
    setAmount('');
    setVendorName('');
    setDescription('');
    setPublished(true);
    setReceiptFile(null);
    setModalOpen(true);
  };

  const openEdit = (exp: any) => {
    setEditingExpense(exp);
    setTitle(exp.title);
    setCategory(exp.category);
    setAmount(String(exp.amount));
    setTransactionDate(exp.transactionDate);
    setPaymentMethod(exp.paymentMethod);
    setVendorName(exp.vendorName);
    setDescription(exp.description);
    setPublished(exp.publishedToResidents);
    setReceiptFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('category', category);
      fd.append('amount', amount);
      fd.append('transactionDate', transactionDate);
      fd.append('paymentMethod', paymentMethod);
      fd.append('vendorName', vendorName);
      fd.append('description', description);
      fd.append('publishedToResidents', String(published));
      if (receiptFile) fd.append('receipt', receiptFile);

      if (editingExpense) {
        await apiFetch(`/api/admin/expenses/${editingExpense.id}`, { method: 'PATCH', body: fd });
        pushToast({ title: 'Expense updated with audit entry', variant: 'success' });
      } else {
        await apiFetch('/api/admin/expenses', { method: 'POST', body: fd });
        pushToast({ title: 'Expense logged', variant: 'success' });
      }
      setModalOpen(false);
      loadExpenses();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const totalSpent = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h2 className="font-display text-lg font-bold text-[#172033]">
            Society Expense Tracker
          </h2>
          <p className="text-xs text-[#64748B]">
            Track society vendors, upload receipts, publish committee-approved statements, and audit edits
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="rounded-xl border border-slate-200 bg-[#F4F6FA] px-4 py-2 text-right">
            <p className="text-[10px] font-bold uppercase text-[#64748B]">Total Recorded</p>
            <p className="font-display text-lg font-extrabold text-[#172033]">
              ₹{totalSpent.toLocaleString()}
            </p>
          </div>
          <button
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#3B82F6]"
          >
            <Plus className="h-4 w-4" /> Add Expense
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {expenses.map((exp) => (
          <div
            key={exp.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge label={exp.category} tone="navy" dot={false} />
                  <StatusBadge
                    label={exp.publishedToResidents ? 'Published to Residents' : 'Committee Internal'}
                    tone={exp.publishedToResidents ? 'emerald' : 'slate'}
                  />
                  <span className="text-xs text-[#64748B]">{exp.transactionDate}</span>
                </div>
                <h3 className="mt-2 font-display text-base font-bold text-[#172033]">
                  {exp.title}
                </h3>
                <p className="mt-1 text-xs text-[#64748B]">{exp.description}</p>
                <p className="mt-2 text-xs font-medium text-[#172033]">
                  Vendor: <strong>{exp.vendorName}</strong> • Method: {exp.paymentMethod}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <p className="font-display text-xl font-extrabold text-[#172033]">
                  ₹{Number(exp.amount).toLocaleString()}
                </p>
                <div className="flex flex-wrap gap-2">
                  {exp.receiptUrl && (
                    <a
                      href={exp.receiptUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#2563EB]"
                    >
                      <Receipt className="h-3.5 w-3.5" /> Receipt
                    </a>
                  )}
                  <button
                    onClick={() => setAuditExpense(exp)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#64748B] hover:text-[#172033]"
                  >
                    <History className="h-3.5 w-3.5" /> Audit ({exp.audits?.length || 0})
                  </button>
                  <button
                    onClick={() => openEdit(exp)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#101C35] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingExpense ? 'Edit Expense (Audited)' : 'Add Society Expense'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <input
            required
            placeholder="Expense title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              placeholder="Amount (₹)"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="date"
              required
              value={transactionDate}
              onChange={(e) => setTransactionDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            />
            <input
              required
              placeholder="Payment method (NEFT, Cheque)"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            />
          </div>
          <input
            required
            placeholder="Vendor name"
            value={vendorName}
            onChange={(e) => setVendorName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
          <div>
            <label className="mb-1 block text-xs font-semibold">Upload Bill / Receipt (Optional)</label>
            <input
              type="file"
              onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
              className="w-full text-xs"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#172033]">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
              className="h-4 w-4 accent-[#2563EB]"
            />
            Publish in Resident financial transparency summary
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="submit" className="rounded-xl bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white">
              {editingExpense ? 'Save Changes' : 'Record Expense'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(auditExpense)}
        onClose={() => setAuditExpense(null)}
        title="Expense Audit Trail"
        subtitle={auditExpense?.title}
      >
        <div className="space-y-3">
          {(auditExpense?.audits || []).map((a: any) => (
            <div key={a.id} className="rounded-xl border border-slate-200 p-3 text-xs">
              <div className="flex justify-between font-bold text-[#172033]">
                <span>{a.summary}</span>
                <span className="text-[#64748B]">{new Date(a.createdAt).toLocaleString()}</span>
              </div>
              <p className="mt-1 text-[#64748B]">By: {a.editedBy?.name || 'Admin'}</p>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
};

export const AdminReportsTab: React.FC = () => {
  const [reportType, setReportType] = useState<'bills' | 'visitors' | 'complaints' | 'attendance'>('bills');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [flat, setFlat] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ rows: any[]; total: number; totalPages: number }>({
    rows: [],
    total: 0,
    totalPages: 1,
  });

  const loadReport = async () => {
    const qs = new URLSearchParams({
      type: reportType,
      search,
      status,
      flat,
      page: String(page),
      limit: '8',
    });
    const res = await apiFetch<{ rows: any[]; total: number; totalPages: number }>(
      `/api/admin/reports?${qs.toString()}`
    );
    setData(res);
  };

  useEffect(() => {
    loadReport();
  }, [reportType, search, status, flat, page]);

  const handleDownloadCsv = async () => {
    const qs = new URLSearchParams({
      type: reportType,
      search,
      status,
      flat,
      format: 'csv',
    });
    const token = localStorage.getItem('ss_auth_token');
    const res = await fetch(`/api/admin/reports?${qs.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `societysphere-${reportType}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = data.rows.length > 0 ? Object.keys(data.rows[0]) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h2 className="font-display text-lg font-bold text-[#172033]">
            Operational Reports & Exports
          </h2>
          <p className="text-xs text-[#64748B]">
            Filter, paginate, and export maintenance dues, visitor logs, complaints, and guard attendance
          </p>
        </div>
        <button
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2.5 text-xs font-bold text-white hover:opacity-95"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'bills', label: 'Maintenance Bills', icon: <Wallet className="h-3.5 w-3.5" /> },
              { id: 'visitors', label: 'Visitor Entry/Exit', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
              { id: 'complaints', label: 'Complaints', icon: <Wrench className="h-3.5 w-3.5" /> },
              { id: 'attendance', label: 'Guard Attendance', icon: <FileSpreadsheet className="h-3.5 w-3.5" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setReportType(t.id);
                setStatus('ALL');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                reportType === t.id
                  ? 'bg-[#101C35] text-white'
                  : 'border border-slate-200 text-[#64748B]'
              }`}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              placeholder="Search records..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-[#F4F6FA] py-2 pl-8 pr-3 text-xs outline-none focus:border-[#2563EB]"
            />
          </div>
          <input
            placeholder="Flat filter (e.g. A-1204)"
            value={flat}
            onChange={(e) => {
              setFlat(e.target.value);
              setPage(1);
            }}
            className="w-36 rounded-xl border border-slate-200 bg-[#F4F6FA] px-3 py-2 text-xs outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 font-semibold uppercase tracking-wider text-[#64748B]">
                {columns.map((col) => (
                  <th key={col} className="px-5 py-3">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length)} className="px-5 py-8 text-center text-[#64748B]">
                    No matching records found.
                  </td>
                </tr>
              ) : (
                data.rows.map((row, idx) => (
                  <tr key={row.id || idx} className="hover:bg-slate-50">
                    {columns.map((col) => (
                      <td key={col} className="px-5 py-3 text-[#172033]">
                        {String(row[col] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-[#64748B]">
          <span>Total Records: {data.total}</span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
            >
              Prev
            </button>
            <span>
              Page {page} / {data.totalPages}
            </span>
            <button
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
