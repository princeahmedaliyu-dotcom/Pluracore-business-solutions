import React, { useEffect, useMemo, useState } from 'react';
import {
  Mail,
  MessageCircle,
  Send,
  ExternalLink,
  Search,
  CheckCircle2,
  Trash2,
  Plus,
  Inbox,
  Clock,
} from 'lucide-react';
import { deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { usePlatform } from '../../context/PlatformContext';
import { buildMailtoLink, buildWhatsAppLink, formatDateTime } from '../../lib/format';
import { formatStatusLabel, Modal, statusTextStyle } from '../../components/BrandUI';
import { SupportTicket } from '../../types/pluracore';

interface Props {
  tickets: SupportTicket[];
  onRefresh: () => Promise<void>;
}

type ChannelFilter = 'all' | 'direct_email' | 'whatsapp_widget' | 'other';

export const CommunicationsTab: React.FC<Props> = ({ tickets, onRefresh }) => {
  const { settings, firebaseUser, profile, logAudit, notify } = usePlatform();
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'in_review' | 'resolved'>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(tickets[0]?.id || null);
  const [replyDraft, setReplyDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const [emailStatus, setEmailStatus] = useState<{ configured: boolean; provider: string; from?: string } | null>(null);

  // Outbound compose modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeForm, setComposeForm] = useState({ to: '', subject: '', body: '' });
  const [composeBusy, setComposeBusy] = useState(false);

  useEffect(() => {
    fetch('/api/integrations/status')
      .then((r) => r.json())
      .then((d: { email?: { configured: boolean; provider: string; from?: string } }) => {
        if (d.email) setEmailStatus(d.email);
      })
      .catch(() => null);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (channelFilter === 'direct_email' && t.channel !== 'direct_email') return false;
      if (channelFilter === 'whatsapp_widget' && t.channel !== 'whatsapp_widget') return false;
      if (channelFilter === 'other' && (t.channel === 'direct_email' || t.channel === 'whatsapp_widget')) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (q) {
        const hay = `${t.name} ${t.email} ${t.phone || ''} ${t.subject} ${t.message} ${t.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, channelFilter, statusFilter, search]);

  const selected = filtered.find((t) => t.id === selectedId) || filtered[0] || null;

  useEffect(() => {
    if (selected) {
      setReplyDraft(selected.response || '');
    }
  }, [selected?.id]);

  const directEmailCount = tickets.filter((t) => t.channel === 'direct_email').length;
  const whatsappCount = tickets.filter((t) => t.channel === 'whatsapp_widget').length;
  const openCount = tickets.filter((t) => t.status === 'open').length;

  const saveReply = async (nextStatus: SupportTicket['status']) => {
    if (!selected) return;
    const text = replyDraft.trim();
    if (!text) {
      notify('Write a reply message before saving.', 'error');
      return;
    }
    setBusy(true);
    try {
      await updateDoc(doc(db, 'supportTickets', selected.id), {
        response: text,
        status: nextStatus,
        repliedBy: profile?.email || settings.officialEmail,
        repliedAt: new Date().toISOString(),
      });
      await logAudit('COMM_REPLIED', selected.id, `Replied to ${selected.name} (${nextStatus})`);
      await onRefresh();
      notify(`Reply saved & marked ${formatStatusLabel(nextStatus)}.`, 'success');
    } catch {
      notify('Failed to save reply.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const dispatchEmailReply = async () => {
    if (!selected?.email || !selected.email.includes('@')) {
      notify('This sender did not provide an email address.', 'error');
      return;
    }
    const text = replyDraft.trim();
    if (!text) {
      notify('Write your email reply first.', 'error');
      return;
    }
    setBusy(true);
    try {
      const idToken = await firebaseUser?.getIdToken();
      const res = await fetch('/api/email/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          to: selected.email,
          subject: selected.subject.startsWith('Re:') ? selected.subject : `Re: ${selected.subject}`,
          body: text,
          replyTo: settings.officialEmail,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; configured?: boolean; message?: string; error?: string };
      if (data.ok) {
        await saveReply('resolved');
        notify(data.message || `Email reply sent to ${selected.email}.`, 'success');
      } else if (data.configured === false) {
        notify('Automated email API is not set up yet — use "Open in Email App" beside this button to send immediately.', 'info');
      } else {
        notify(data.error || 'Could not dispatch email.', 'error');
      }
    } catch {
      notify('Network error while dispatching email.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const sendOutboundCompose = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposeBusy(true);
    try {
      const idToken = await firebaseUser?.getIdToken();
      const res = await fetch('/api/email/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          to: composeForm.to.trim(),
          subject: composeForm.subject.trim(),
          body: composeForm.body.trim(),
          replyTo: settings.officialEmail,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; configured?: boolean; message?: string; error?: string };
      if (data.ok) {
        notify(data.message || `Email sent to ${composeForm.to}.`, 'success');
        setComposeOpen(false);
        setComposeForm({ to: '', subject: '', body: '' });
      } else if (data.configured === false) {
        notify('Resend API is not configured yet — click "Open in Email App" to send via your mail client.', 'info');
      } else {
        notify(data.error || 'Could not send email.', 'error');
      }
    } finally {
      setComposeBusy(false);
    }
  };

  const updateStatusOnly = async (t: SupportTicket, status: SupportTicket['status']) => {
    await updateDoc(doc(db, 'supportTickets', t.id), { status });
    await onRefresh();
    notify(`Status changed to ${formatStatusLabel(status)}.`, 'info');
  };

  const removeTicket = async (t: SupportTicket) => {
    await deleteDoc(doc(db, 'supportTickets', t.id));
    await logAudit('COMM_DELETED', t.id, t.subject);
    if (selectedId === t.id) setSelectedId(null);
    await onRefresh();
    notify('Message deleted.', 'info');
  };

  const channelLabel = (t: SupportTicket) => {
    if (t.channel === 'direct_email') return 'Direct Email';
    if (t.channel === 'whatsapp_widget') return 'WhatsApp Desk';
    if (t.channel === 'password_reset') return 'Password Reset';
    return 'Contact Form';
  };

  const channelBadgeClass = (t: SupportTicket) => {
    if (t.channel === 'whatsapp_widget') return 'bg-emerald-50 text-[#15803D] border-emerald-200';
    if (t.channel === 'direct_email') return 'bg-[#F5F3FF] text-[#4C1D95] border-[#DDD6FE]';
    return 'bg-zinc-100 text-zinc-700 border-zinc-200';
  };

  return (
    <div className="space-y-6">
      {/* Header & Compose */}
      <div className="bg-white rounded-xl border border-zinc-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-zinc-900">
            Direct Email & WhatsApp Communications Desk
          </h2>
          <p className="text-xs text-zinc-500 mt-1">
            Official Inbox: <strong className="text-[#4C1D95] break-all">{settings.officialEmail}</strong> · Linked WhatsApp:{' '}
            <strong className="text-[#15803D] tabular-nums">{settings.whatsappNumber}</strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`mailto:${settings.officialEmail}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-zinc-300 text-zinc-800 text-xs font-semibold rounded-lg hover:bg-zinc-50"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open Mail Client
          </a>
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Compose Email
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-zinc-200 p-4">
          <p className="text-xs text-zinc-500">Total Messages</p>
          <p className="font-mono text-2xl font-bold text-zinc-900 mt-1 tabular-nums">{tickets.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-zinc-200 p-4">
          <p className="text-xs text-zinc-500">Direct Emails</p>
          <p className="font-mono text-2xl font-bold text-[#4C1D95] mt-1 tabular-nums">{directEmailCount}</p>
        </div>
        <div className="bg-white rounded-xl border border-zinc-200 p-4">
          <p className="text-xs text-zinc-500">WhatsApp Desk</p>
          <p className="font-mono text-2xl font-bold text-[#15803D] mt-1 tabular-nums">{whatsappCount}</p>
        </div>
        <div className="bg-white rounded-xl border border-zinc-200 p-4">
          <p className="text-xs text-zinc-500">Awaiting Reply</p>
          <p className="font-mono text-2xl font-bold text-amber-700 mt-1 tabular-nums">{openCount}</p>
        </div>
      </div>

      {emailStatus && !emailStatus.configured && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <strong>Email Delivery Note:</strong> Direct emails and WhatsApp desk messages appear live below from Cloud Firestore. To activate automated outbound sending from this dashboard, set <span className="font-mono">EMAIL_PROVIDER=resend</span> and <span className="font-mono">EMAIL_API_KEY</span> in server secrets. Until then, use <strong>Open in Email App</strong> or <strong>Reply on WhatsApp</strong> on any message.
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap gap-1 p-1 bg-zinc-200/75 rounded-lg">
          {[
            { id: 'all' as const, label: `All (${tickets.length})` },
            { id: 'direct_email' as const, label: `Direct Email (${directEmailCount})` },
            { id: 'whatsapp_widget' as const, label: `WhatsApp (${whatsappCount})` },
            { id: 'other' as const, label: 'Other' },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setChannelFilter(c.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                channelFilter === c.id ? 'bg-white text-[#4C1D95] shadow-xs' : 'text-zinc-600'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search sender or subject..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
          >
            <option value="all">All Status</option>
            <option value="open">Open</option>
            <option value="in_review">In Review</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
      </div>

      {/* Master-Detail Split Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 bg-white rounded-xl border border-zinc-200 overflow-hidden max-h-[620px] flex flex-col">
          <div className="px-4 py-3 border-b border-zinc-100 bg-zinc-50 text-xs font-semibold text-zinc-600 flex items-center gap-2">
            <Inbox className="w-3.5 h-3.5" /> Messages ({filtered.length})
          </div>
          <div className="divide-y divide-zinc-100 overflow-y-auto flex-1">
            {filtered.length === 0 ? (
              <p className="p-6 text-xs text-zinc-500 text-center">No messages match your filter.</p>
            ) : (
              filtered.map((t) => {
                const isActive = selected?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isActive ? 'bg-[#F5F3FF]/80 border-l-4 border-[#4C1D95]' : 'hover:bg-zinc-50 border-l-4 border-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border ${channelBadgeClass(t)}`}>
                        {t.channel === 'whatsapp_widget' ? <MessageCircle className="w-2.5 h-2.5" /> : <Mail className="w-2.5 h-2.5" />}
                        {channelLabel(t)}
                      </span>
                      <span className={`text-[10px] ${statusTextStyle(t.status)}`}>
                        {formatStatusLabel(t.status)}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-zinc-900 truncate">{t.name}</p>
                    <p className="text-xs font-medium text-zinc-700 truncate mt-0.5">{t.subject}</p>
                    <p className="text-[11px] text-zinc-500 line-clamp-1 mt-1">{t.message}</p>
                    <p className="text-[10px] text-zinc-400 mt-1.5 flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5" /> {formatDateTime(t.createdAt)}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-xl border border-zinc-200 p-6 space-y-5">
          {!selected ? (
            <div className="py-16 text-center text-sm text-zinc-500">
              Select a message from the left to read and reply.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-100">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${channelBadgeClass(selected)}`}>
                      {selected.channel === 'whatsapp_widget' ? <MessageCircle className="w-3 h-3" /> : <Mail className="w-3 h-3" />}
                      {channelLabel(selected)}
                    </span>
                    <span className="text-xs text-zinc-500">{selected.category}</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-zinc-900">{selected.subject}</h3>
                  <p className="text-xs text-zinc-600">
                    From <strong>{selected.name}</strong>
                    {selected.email ? ` · ${selected.email}` : ''}
                    {selected.phone ? ` · ${selected.phone}` : ''}
                  </p>
                  <p className="text-[11px] text-zinc-400">Received {formatDateTime(selected.createdAt)}</p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={selected.status}
                    onChange={(e) => updateStatusOnly(selected, e.target.value as SupportTicket['status'])}
                    className="px-2.5 py-1.5 text-xs border border-zinc-300 rounded-lg bg-white"
                  >
                    <option value="open">Open</option>
                    <option value="in_review">In Review</option>
                    <option value="resolved">Resolved</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => removeTicket(selected)}
                    aria-label="Delete message"
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 text-sm text-zinc-800 whitespace-pre-line leading-relaxed">
                {selected.message}
              </div>

              {selected.response && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                    Previous Reply{selected.repliedAt ? ` · ${formatDateTime(selected.repliedAt)}` : ''}
                  </p>
                  <p className="whitespace-pre-line">{selected.response}</p>
                </div>
              )}

              <div className="space-y-3 pt-2 border-t border-zinc-100">
                <label className="block text-xs font-semibold text-zinc-700">
                  Draft Reply to {selected.name}
                </label>
                <textarea
                  rows={4}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder="Write your official Pluracore response..."
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => saveReply('resolved')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Save Reply & Resolve
                  </button>

                  {selected.email && selected.email.includes('@') && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={dispatchEmailReply}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F172A] hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                      >
                        <Send className="w-3.5 h-3.5" /> Send Email via API
                      </button>
                      <a
                        href={buildMailtoLink(
                          selected.email,
                          selected.subject.startsWith('Re:') ? selected.subject : `Re: ${selected.subject}`,
                          replyDraft || `Hello ${selected.name},\n\nThank you for contacting Pluracore Business Solutions.\n`
                        )}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#4C1D95] text-[#4C1D95] hover:bg-[#F5F3FF] text-xs font-semibold rounded-lg"
                      >
                        <Mail className="w-3.5 h-3.5" /> Open in Email App
                      </a>
                    </>
                  )}

                  {selected.phone && (
                    <a
                      href={buildWhatsAppLink(
                        selected.phone,
                        replyDraft || `Hello ${selected.name}, this is Pluracore Business Solutions replying to your message.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Reply on WhatsApp
                    </a>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Outbound Compose Modal */}
      <Modal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="Compose Outbound Email"
        subtitle={`Replies direct to ${settings.officialEmail}`}
      >
        <form onSubmit={sendOutboundCompose} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Recipient Email *</label>
            <input
              required
              type="email"
              value={composeForm.to}
              onChange={(e) => setComposeForm({ ...composeForm, to: e.target.value })}
              placeholder="client@example.com"
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Subject *</label>
            <input
              required
              type="text"
              value={composeForm.subject}
              onChange={(e) => setComposeForm({ ...composeForm, subject: e.target.value })}
              placeholder="Official update from Pluracore Business Solutions"
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Message *</label>
            <textarea
              required
              rows={6}
              value={composeForm.body}
              onChange={(e) => setComposeForm({ ...composeForm, body: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
            />
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              disabled={composeBusy}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" /> {composeBusy ? 'Sending...' : 'Send via Email API'}
            </button>
            <a
              href={buildMailtoLink(composeForm.to || '', composeForm.subject, composeForm.body)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#4C1D95] text-[#4C1D95] text-xs font-semibold rounded-lg"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Open in Email App
            </a>
          </div>
        </form>
      </Modal>
    </div>
  );
};
