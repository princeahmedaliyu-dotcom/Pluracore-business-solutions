import React, { useCallback, useEffect, useState } from 'react';
import {
  Mail,
  MessageCircle,
  Send,
  ExternalLink,
  CheckCircle2,
  Copy,
  Check,
  Inbox,
  LogIn,
} from 'lucide-react';
import { collection, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { db, makeSafeId } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { buildMailtoLink, buildWhatsAppLink, formatDateTime } from '../lib/format';
import { formatStatusLabel, statusTextStyle } from './BrandUI';
import { SupportTicket } from '../types/pluracore';

interface DirectContactDeskProps {
  heading?: string;
  subtitle?: string;
  defaultCategory?: string;
  defaultSubject?: string;
  defaultMessage?: string;
  defaultTab?: 'email' | 'whatsapp' | 'sent';
  showSentTab?: boolean;
  compact?: boolean;
  contextTag?: string;
}

export const DirectContactDesk: React.FC<DirectContactDeskProps> = ({
  heading = 'Direct Email & WhatsApp Desk',
  subtitle,
  defaultCategory = 'General Enquiry',
  defaultSubject = '',
  defaultMessage = '',
  defaultTab = 'email',
  showSentTab = true,
  compact = false,
  contextTag,
}) => {
  const { settings, profile, firebaseUser, openAuthModal, notify } = usePlatform();
  const [tab, setTab] = useState<'email' | 'whatsapp' | 'sent'>(defaultTab);
  const [copiedAddr, setCopiedAddr] = useState(false);

  const [emailForm, setEmailForm] = useState({
    name: profile?.fullName || '',
    email: profile?.email || '',
    phone: profile?.phone || '',
    category: defaultCategory,
    subject: defaultSubject,
    message: defaultMessage,
  });
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState('');

  const [waForm, setWaForm] = useState({
    name: profile?.fullName || '',
    phone: profile?.phone || '',
    email: profile?.email || '',
    category: defaultCategory,
    message:
      defaultMessage ||
      'Hello Pluracore Business Solutions, I would like to make an enquiry.',
  });
  const [waBusy, setWaBusy] = useState(false);
  const [waSuccess, setWaSuccess] = useState('');

  const [sentMessages, setSentMessages] = useState<SupportTicket[]>([]);
  const [loadingSent, setLoadingSent] = useState(false);

  useEffect(() => {
    if (profile) {
      setEmailForm((p) => ({
        ...p,
        name: p.name || profile.fullName || '',
        email: p.email || profile.email || '',
        phone: p.phone || profile.phone || '',
      }));
      setWaForm((p) => ({
        ...p,
        name: p.name || profile.fullName || '',
        phone: p.phone || profile.phone || '',
        email: p.email || profile.email || '',
      }));
    }
  }, [profile]);

  useEffect(() => {
    if (defaultSubject) {
      setEmailForm((p) => ({ ...p, subject: defaultSubject }));
    }
  }, [defaultSubject]);

  useEffect(() => {
    if (defaultCategory) {
      setEmailForm((p) => ({ ...p, category: defaultCategory }));
      setWaForm((p) => ({ ...p, category: defaultCategory }));
    }
  }, [defaultCategory]);

  const loadSent = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingSent(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'supportTickets'), where('userId', '==', firebaseUser.uid), limit(40))
      );
      setSentMessages(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    } catch {
      setSentMessages([]);
    } finally {
      setLoadingSent(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (tab === 'sent' && firebaseUser) {
      loadSent();
    }
  }, [tab, firebaseUser, loadSent]);

  const sendDirectEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailBusy(true);
    setEmailSuccess('');
    try {
      const id = makeSafeId('eml');
      const fullSubject = contextTag
        ? `[${contextTag}] ${emailForm.subject.trim()}`
        : emailForm.subject.trim();
      const payload = {
        userId: profile?.uid || '',
        name: emailForm.name.trim(),
        email: emailForm.email.trim(),
        phone: emailForm.phone.trim(),
        category: emailForm.category,
        subject: fullSubject,
        message: emailForm.message.trim(),
        channel: 'direct_email' as const,
        recipientEmail: settings.officialEmail,
        status: 'open' as const,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'supportTickets', id), payload);
      const res = await fetch('/api/contact/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      setEmailSuccess(
        data.message || `Direct email sent to ${settings.officialEmail} and logged in Pluracore Desk.`
      );
      setEmailForm((p) => ({ ...p, subject: defaultSubject, message: '' }));
      if (firebaseUser) loadSent();
      notify(`Direct email sent to ${settings.officialEmail}.`, 'success');
    } catch {
      notify('Could not send right now. Use "Open in My Email App" instead.', 'error');
    } finally {
      setEmailBusy(false);
    }
  };

  const sendWhatsAppInApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = waForm.phone.trim();
    const cleanEmail = waForm.email.trim();
    if (!cleanEmail && cleanPhone.length < 7) {
      notify('Provide your WhatsApp phone number or email address so Pluracore can reply.', 'error');
      return;
    }
    setWaBusy(true);
    setWaSuccess('');
    try {
      const id = makeSafeId('wa');
      const subject = contextTag
        ? `WhatsApp Direct [${contextTag}]: ${waForm.category}`
        : `WhatsApp Direct: ${waForm.category}`;
      const payload = {
        userId: profile?.uid || '',
        name: waForm.name.trim() || 'Website Visitor',
        email: cleanEmail,
        phone: cleanPhone,
        category: waForm.category,
        subject,
        message: waForm.message.trim(),
        channel: 'whatsapp_widget' as const,
        recipientEmail: settings.officialEmail,
        status: 'open' as const,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'supportTickets', id), payload);
      const res = await fetch('/api/contact/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      setWaSuccess(
        data.message ||
          `Message delivered directly to Pluracore's WhatsApp Desk (${settings.whatsappNumber}) without opening WhatsApp.`
      );
      if (firebaseUser) loadSent();
      notify('Message delivered to Pluracore WhatsApp Desk.', 'success');
    } catch {
      notify('Could not send on-site. Use "Move to WhatsApp" instead.', 'error');
    } finally {
      setWaBusy(false);
    }
  };

  const copyOfficialEmail = async () => {
    try {
      await navigator.clipboard.writeText(settings.officialEmail);
      setCopiedAddr(true);
      setTimeout(() => setCopiedAddr(false), 1800);
    } catch {
      notify('Copy is unavailable in this browser.', 'info');
    }
  };

  const mailtoHref = buildMailtoLink(
    settings.officialEmail,
    contextTag
      ? `[${contextTag}] ${emailForm.subject || emailForm.category}`
      : emailForm.subject || `[${emailForm.category}] Enquiry for Pluracore`,
    [
      emailForm.message || '',
      '',
      emailForm.name ? `Name: ${emailForm.name}` : '',
      emailForm.phone ? `Phone / WhatsApp: ${emailForm.phone}` : '',
    ].join('\n')
  );

  const waHref = buildWhatsAppLink(
    settings.whatsappNumber,
    [
      contextTag ? `[${contextTag}] ` : '',
      waForm.message.trim(),
      waForm.name.trim() ? `\n— ${waForm.name.trim()}` : '',
      waForm.phone.trim() ? ` (${waForm.phone.trim()})` : '',
    ].join('')
  );

  return (
    <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
      {/* Header Bar */}
      <div className="bg-[#0F172A] text-white px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#C9A24B]/30">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold leading-tight">{heading}</h2>
          <p className="text-xs text-zinc-300 mt-0.5 leading-relaxed">
            {subtitle ||
              `Email directly to ${settings.officialEmail} or message ${settings.whatsappNumber} on-site without opening WhatsApp.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={copyOfficialEmail}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
          >
            {copiedAddr ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
            {copiedAddr ? 'Email Copied' : 'Copy Email'}
          </button>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-semibold"
          >
            <ExternalLink className="w-3 h-3" /> Open WhatsApp
          </a>
        </div>
      </div>

      <div className={compact ? 'p-4 sm:p-5 space-y-4' : 'p-5 sm:p-6 space-y-5'}>
        {/* Switcher */}
        <div className="flex flex-wrap gap-1.5 p-1 bg-zinc-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('email')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              tab === 'email' ? 'bg-white text-[#4C1D95] shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Mail className="w-3.5 h-3.5" /> Direct Email
          </button>
          <button
            type="button"
            onClick={() => setTab('whatsapp')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              tab === 'whatsapp' ? 'bg-white text-[#15803D] shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Message
          </button>
          {showSentTab && (
            <button
              type="button"
              onClick={() => setTab('sent')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                tab === 'sent' ? 'bg-white text-[#4C1D95] shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" /> Sent & Replies {sentMessages.length > 0 ? `(${sentMessages.length})` : ''}
            </button>
          )}
        </div>

        {/* Direct Email Form */}
        {tab === 'email' && (
          <form onSubmit={sendDirectEmail} className="space-y-3.5">
            <div className="px-3 py-2 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] text-xs text-[#4C1D95] font-medium break-all">
              To: {settings.officialEmail}
              {contextTag ? `  ·  Ref: ${contextTag}` : ''}
            </div>

            {emailSuccess && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#15803D]" />
                <span>{emailSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                type="text"
                placeholder="Your full name *"
                value={emailForm.name}
                onChange={(e) => setEmailForm({ ...emailForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
              <input
                required
                type="email"
                placeholder="Your reply-to email *"
                value={emailForm.email}
                onChange={(e) => setEmailForm({ ...emailForm, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="tel"
                placeholder="Phone / WhatsApp (optional)"
                value={emailForm.phone}
                onChange={(e) => setEmailForm({ ...emailForm, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
              <select
                value={emailForm.category}
                onChange={(e) => setEmailForm({ ...emailForm, category: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
              >
                <option>General Enquiry</option>
                <option>Domain Registration</option>
                <option>Business Services</option>
                <option>Digital Services</option>
                <option>Educational Services</option>
                <option>Pluracore Digital Academy</option>
                <option>Billing & Payment Support</option>
              </select>
            </div>
            <input
              required
              type="text"
              placeholder="Subject *"
              value={emailForm.subject}
              onChange={(e) => setEmailForm({ ...emailForm, subject: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
            />
            <textarea
              required
              rows={compact ? 3 : 4}
              placeholder={`Write your direct email to ${settings.officialEmail}...`}
              value={emailForm.message}
              onChange={(e) => setEmailForm({ ...emailForm, message: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
            />
            <div className="flex flex-wrap gap-2.5">
              <button
                type="submit"
                disabled={emailBusy}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {emailBusy ? 'Sending Email...' : 'Send Direct Email'}
              </button>
              <a
                href={mailtoHref}
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#4C1D95] text-[#4C1D95] hover:bg-[#F5F3FF] text-xs font-semibold rounded-lg"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Open in My Email App
              </a>
            </div>
          </form>
        )}

        {/* WhatsApp Direct Message Form */}
        {tab === 'whatsapp' && (
          <form onSubmit={sendWhatsAppInApp} className="space-y-3.5">
            <p className="text-xs text-zinc-600">
              Send a customized message straight to <strong className="tabular-nums text-[#15803D]">{settings.whatsappNumber}</strong> inside this dashboard without opening WhatsApp, or click <strong>Move to WhatsApp</strong> to continue in WhatsApp.
            </p>

            {waSuccess && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#15803D]" />
                <span>{waSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Your name"
                value={waForm.name}
                onChange={(e) => setWaForm({ ...waForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
              <input
                type="tel"
                placeholder="Your WhatsApp phone *"
                value={waForm.phone}
                onChange={(e) => setWaForm({ ...waForm, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="email"
                placeholder="Email address (optional)"
                value={waForm.email}
                onChange={(e) => setWaForm({ ...waForm, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
              <select
                value={waForm.category}
                onChange={(e) => setWaForm({ ...waForm, category: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
              >
                <option>General Enquiry</option>
                <option>Domain Registration</option>
                <option>Business Services</option>
                <option>Digital Services</option>
                <option>Educational Services</option>
                <option>Pluracore Digital Academy</option>
                <option>Billing & Payment Support</option>
              </select>
            </div>
            <textarea
              required
              rows={compact ? 3 : 4}
              placeholder="Write your customized WhatsApp message..."
              value={waForm.message}
              onChange={(e) => setWaForm({ ...waForm, message: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
            />
            <div className="flex flex-wrap gap-2.5">
              <button
                type="submit"
                disabled={waBusy}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {waBusy ? 'Sending...' : 'Send Here (Do Not Open WhatsApp)'}
              </button>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Move to WhatsApp With Message
              </a>
            </div>
          </form>
        )}

        {/* Sent Messages Tracker */}
        {showSentTab && tab === 'sent' && (
          <div>
            {!firebaseUser ? (
              <div className="py-6 text-center space-y-2">
                <LogIn className="w-7 h-7 text-[#4C1D95] mx-auto opacity-80" />
                <p className="text-xs font-semibold text-zinc-900">Sign in to view your sent emails & replies</p>
                <button
                  type="button"
                  onClick={() => openAuthModal('customer')}
                  className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            ) : loadingSent ? (
              <p className="text-xs text-zinc-500 py-4">Loading your messages...</p>
            ) : sentMessages.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4">No direct emails or WhatsApp desk messages sent yet.</p>
            ) : (
              <div className="divide-y divide-zinc-100 max-h-[360px] overflow-y-auto">
                {sentMessages.map((m) => (
                  <div key={m.id} className="py-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            m.channel === 'whatsapp_widget'
                              ? 'bg-emerald-50 text-[#15803D]'
                              : 'bg-[#F5F3FF] text-[#4C1D95]'
                          }`}
                        >
                          {m.channel === 'whatsapp_widget' ? 'WhatsApp' : 'Direct Email'}
                        </span>
                        <span className="text-xs font-bold text-zinc-900">{m.subject}</span>
                      </div>
                      <span className={`text-[11px] ${statusTextStyle(m.status)}`}>
                        {formatStatusLabel(m.status)}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500">{m.category} · {formatDateTime(m.createdAt)}</p>
                    <p className="text-xs text-zinc-700 whitespace-pre-line">{m.message}</p>
                    {m.response && (
                      <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                        <span className="font-semibold">Reply: </span>
                        {m.response}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
