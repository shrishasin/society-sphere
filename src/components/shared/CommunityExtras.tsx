import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart2,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  MapPin,
  Plus,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { Modal, StatusBadge } from '../ui/Primitives';

export const CommunityHubPanel: React.FC<{ isAdmin?: boolean }> = ({ isAdmin = false }) => {
  const { user, pushToast } = useAuth();
  const [subTab, setSubTab] = useState<'marketplace' | 'polls' | 'events' | 'documents'>('marketplace');
  const [listings, setListings] = useState<any[]>([]);
  const [polls, setPolls] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'SELL' | 'BUY' | 'RENT' | 'SERVICE'>('ALL');

  const [postOpen, setPostOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [listingType, setListingType] = useState<'SELL' | 'BUY' | 'RENT' | 'SERVICE'>('SELL');
  const [category, setCategory] = useState('Furniture');
  const [price, setPrice] = useState('');
  const [condition, setCondition] = useState('Like New');
  const [description, setDescription] = useState('');

  const [pollOpen, setPollOpen] = useState(false);
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState('Option A, Option B, Option C');

  const [eventOpen, setEventOpen] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [eventDesc, setEventDesc] = useState('');

  const [docOpen, setDocOpen] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('Circular');
  const [docVisibility, setDocVisibility] = useState('ALL');
  const [docFile, setDocFile] = useState<File | null>(null);

  const loadAll = async () => {
    try {
      const [mRes, pRes, eRes, dRes] = await Promise.all([
        apiFetch<{ listings: any[] }>('/api/shared/marketplace'),
        apiFetch<{ polls: any[] }>('/api/shared/polls'),
        apiFetch<{ events: any[] }>('/api/shared/events'),
        apiFetch<{ documents: any[] }>('/api/shared/documents'),
      ]);
      setListings(mRes.listings);
      setPolls(pRes.polls);
      setEvents(eRes.events);
      setDocuments(dRes.documents);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/shared/marketplace', {
        method: 'POST',
        body: JSON.stringify({
          title,
          listingType,
          category,
          price: Number(price || 0),
          condition,
          description,
        }),
      });
      pushToast({ title: 'Listing published', variant: 'success' });
      setTitle('');
      setPrice('');
      setDescription('');
      setPostOpen(false);
      loadAll();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleCloseListing = async (id: string, status: string) => {
    try {
      await apiFetch(`/api/shared/marketplace/${id}/close`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      pushToast({ title: `Listing marked ${status}`, variant: 'info' });
      loadAll();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleVote = async (pollId: string, optionId: string) => {
    try {
      await apiFetch(`/api/shared/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      pushToast({ title: 'Vote recorded', variant: 'success' });
      loadAll();
    } catch (err: any) {
      pushToast({ title: 'Vote not counted', description: err.message, variant: 'warning' });
    }
  };

  const handleRsvp = async (eventId: string) => {
    try {
      await apiFetch(`/api/shared/events/${eventId}/rsvp`, { method: 'POST' });
      pushToast({ title: 'RSVP status updated', variant: 'success' });
      loadAll();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const options = pollOpts
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiFetch('/api/admin/polls', {
        method: 'POST',
        body: JSON.stringify({ question: pollQ, options }),
      });
      pushToast({ title: 'Poll published', variant: 'success' });
      setPollOpen(false);
      setPollQ('');
      loadAll();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/events', {
        method: 'POST',
        body: JSON.stringify({
          title: eventTitle,
          date: eventDate,
          location: eventLocation,
          description: eventDesc,
        }),
      });
      pushToast({ title: 'Event created', variant: 'success' });
      setEventOpen(false);
      setEventTitle('');
      loadAll();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) return;
    try {
      const fd = new FormData();
      fd.append('title', docTitle);
      fd.append('category', docCategory);
      fd.append('visibility', docVisibility);
      fd.append('file', docFile);
      await apiFetch('/api/admin/documents', { method: 'POST', body: fd });
      pushToast({ title: 'Document uploaded', variant: 'success' });
      setDocOpen(false);
      setDocTitle('');
      setDocFile(null);
      loadAll();
    } catch (err: any) {
      pushToast({ title: 'Error', description: err.message, variant: 'danger' });
    }
  };

  const filteredListings =
    typeFilter === 'ALL' ? listings : listings.filter((l) => l.listingType === typeFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'marketplace', label: 'Marketplace & Rentals', icon: <ShoppingBag className="h-3.5 w-3.5" /> },
              { id: 'polls', label: 'Society Polls', icon: <BarChart2 className="h-3.5 w-3.5" /> },
              { id: 'events', label: 'Community Events', icon: <Calendar className="h-3.5 w-3.5" /> },
              { id: 'documents', label: 'Society Documents', icon: <FileText className="h-3.5 w-3.5" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                subTab === t.id
                  ? 'bg-[#101C35] text-white'
                  : 'border border-slate-200 bg-white text-[#64748B] hover:text-[#172033]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          {subTab === 'marketplace' && (
            <button
              onClick={() => setPostOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3B82F6]"
            >
              <Plus className="h-3.5 w-3.5" /> Post Ad / Listing
            </button>
          )}
          {subTab === 'polls' && isAdmin && (
            <button
              onClick={() => setPollOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> New Poll
            </button>
          )}
          {subTab === 'events' && isAdmin && (
            <button
              onClick={() => setEventOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> New Event
            </button>
          )}
          {subTab === 'documents' && isAdmin && (
            <button
              onClick={() => setDocOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Upload Document
            </button>
          )}
        </div>
      </div>

      {subTab === 'marketplace' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['ALL', 'SELL', 'BUY', 'RENT', 'SERVICE'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                  typeFilter === t
                    ? 'bg-[#2563EB] text-white'
                    : 'border border-slate-200 bg-white text-[#64748B]'
                }`}
              >
                {t === 'ALL' ? 'All Ads' : t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredListings.map((item) => (
              <motion.div
                key={item.id}
                whileHover={{ y: -2 }}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge
                      label={item.listingType}
                      tone={item.listingType === 'RENT' ? 'emerald' : 'blue'}
                    />
                    <StatusBadge
                      label={item.status}
                      tone={item.status === 'ACTIVE' ? 'emerald' : 'slate'}
                      dot={false}
                    />
                  </div>
                  <h4 className="mt-3 font-display text-base font-bold text-[#172033]">
                    {item.title}
                  </h4>
                  <p className="mt-1 font-display text-lg font-extrabold text-[#2563EB]">
                    ₹{Number(item.price).toLocaleString()}
                    {item.listingType === 'RENT' && (
                      <span className="text-xs font-medium text-[#64748B]"> / mo</span>
                    )}
                  </p>
                  <p className="mt-2 text-xs text-[#64748B]">{item.description}</p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <span className="font-medium text-[#172033]">
                    {item.user?.name} • {item.flatNumber}
                  </span>
                  {(isAdmin || item.userId === user?.id) && item.status === 'ACTIVE' && (
                    <button
                      onClick={() => handleCloseListing(item.id, isAdmin ? 'REMOVED' : 'CLOSED')}
                      className="font-semibold text-[#DC2626] hover:underline"
                    >
                      {isAdmin ? 'Moderate' : 'Mark Closed'}
                    </button>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'polls' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {polls.map((poll) => {
            const options: { id: string; label: string; votes: number }[] = JSON.parse(
              poll.optionsJson || '[]'
            );
            const voters: string[] = JSON.parse(poll.voterIdsJson || '[]');
            const totalVotes = options.reduce((sum, o) => sum + o.votes, 0) || 1;
            const hasVoted = user ? voters.includes(user.id) : false;

            return (
              <div
                key={poll.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <StatusBadge label={poll.active ? 'Open Poll' : 'Closed'} tone="blue" />
                  <span className="text-xs text-[#64748B]">Closes {poll.closesAt}</span>
                </div>
                <h4 className="mt-3 font-display text-base font-bold text-[#172033]">
                  {poll.question}
                </h4>
                <div className="mt-4 space-y-2.5">
                  {options.map((opt) => {
                    const pct = Math.round((opt.votes / totalVotes) * 100);
                    return (
                      <button
                        key={opt.id}
                        disabled={hasVoted}
                        onClick={() => handleVote(poll.id, opt.id)}
                        className="w-full rounded-xl border border-slate-200 p-3 text-left transition-colors hover:border-[#2563EB] disabled:cursor-default"
                      >
                        <div className="flex justify-between text-xs font-semibold text-[#172033]">
                          <span>{opt.label}</span>
                          <span>
                            {opt.votes} ({pct}%)
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-[#2563EB]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
                {hasVoted && (
                  <p className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#059669]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Your vote is recorded
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'events' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {events.map((ev) => {
            const rsvps: string[] = JSON.parse(ev.rsvpUserIdsJson || '[]');
            const going = user ? rsvps.includes(user.id) : false;
            return (
              <div
                key={ev.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <StatusBadge label="Society Event" tone="emerald" />
                  <h4 className="mt-3 font-display text-base font-bold text-[#172033]">
                    {ev.title}
                  </h4>
                  <p className="mt-1 text-xs font-semibold text-[#2563EB]">{ev.date}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-[#64748B]">
                    <MapPin className="h-3.5 w-3.5" /> {ev.location}
                  </p>
                  <p className="mt-2 text-xs text-[#64748B]">{ev.description}</p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B]">
                    <Users className="h-3.5 w-3.5" /> {rsvps.length} attending
                  </span>
                  <button
                    onClick={() => handleRsvp(ev.id)}
                    className={`rounded-xl px-4 py-2 text-xs font-bold ${
                      going
                        ? 'bg-[#059669] text-white'
                        : 'bg-[#2563EB] text-white hover:bg-[#3B82F6]'
                    }`}
                  >
                    {going ? 'Going ✓' : 'RSVP Now'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'documents' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="min-w-0">
                <StatusBadge label={doc.category} tone="navy" dot={false} />
                <h4 className="mt-2 truncate font-display text-sm font-bold text-[#172033]">
                  {doc.title}
                </h4>
                <p className="text-xs text-[#64748B]">
                  Uploaded {new Date(doc.createdAt).toLocaleDateString()} • {doc.visibility}
                </p>
              </div>
              <a
                href={doc.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#2563EB] hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> Download
              </a>
            </div>
          ))}
        </div>
      )}

      {/* Modals */}
      <Modal open={postOpen} onClose={() => setPostOpen(false)} title="Publish Community Listing">
        <form onSubmit={handleCreateListing} className="space-y-3.5">
          <input
            required
            placeholder="Listing title (e.g. Study Desk or 2BHK Rental)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#2563EB]"
          />
          <div className="grid grid-cols-3 gap-2">
            <select
              value={listingType}
              onChange={(e) => setListingType(e.target.value as any)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="SELL">Sell</option>
              <option value="BUY">Buy Request</option>
              <option value="RENT">Rental / Sale</option>
              <option value="SERVICE">Service</option>
            </select>
            <input
              placeholder="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="number"
              required
              placeholder="Price (₹)"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <input
            placeholder="Condition (e.g. Like New)"
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">
              Publish
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={pollOpen} onClose={() => setPollOpen(false)} title="Create Society Poll">
        <form onSubmit={handleCreatePoll} className="space-y-3.5">
          <input
            required
            placeholder="Poll question"
            value={pollQ}
            onChange={(e) => setPollQ(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
          />
          <input
            required
            placeholder="Comma-separated options"
            value={pollOpts}
            onChange={(e) => setPollOpts(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
          />
          <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">
            Launch Poll
          </button>
        </form>
      </Modal>

      <Modal open={eventOpen} onClose={() => setEventOpen(false)} title="Create Society Event">
        <form onSubmit={handleCreateEvent} className="space-y-3.5">
          <input
            required
            placeholder="Event Title"
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              placeholder="Date & Time"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Location"
              value={eventLocation}
              onChange={(e) => setEventLocation(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <textarea
            rows={2}
            placeholder="Description"
            value={eventDesc}
            onChange={(e) => setEventDesc(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
          <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">
            Create Event
          </button>
        </form>
      </Modal>

      <Modal open={docOpen} onClose={() => setDocOpen(false)} title="Upload Society Document">
        <form onSubmit={handleUploadDoc} className="space-y-3.5">
          <input
            required
            placeholder="Document Title"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option>Circular</option>
              <option>Bylaws</option>
              <option>Financial</option>
              <option>Safety</option>
              <option>Minutes</option>
            </select>
            <select
              value={docVisibility}
              onChange={(e) => setDocVisibility(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="ALL">All Residents</option>
              <option value="ADMIN_ONLY">Committee Only</option>
            </select>
          </div>
          <input
            type="file"
            required
            onChange={(e) => setDocFile(e.target.files?.[0] || null)}
            className="w-full text-xs"
          />
          <button type="submit" className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white">
            Upload File
          </button>
        </form>
      </Modal>
    </div>
  );
};
