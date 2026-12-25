import React, { useCallback, useEffect, useState } from 'react';
import {
  Mail,
  MessageCircle,
  MapPin,
  CheckCircle2,
  Send,
  ExternalLink,
  Copy,
  Check,
  Inbox,
  LogIn,
} from 'lucide-react';
import { collection, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { db, makeSafeId } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { buildMailtoLink, buildWhatsAppLink, formatDateTime } from '../lib/format';
import { formatStatusLabel, statusTextStyle } from '../components/BrandUI';
import { SupportTicket } from '../types/pluracore';

const EMAIL_PRESETS = [
  { label: 'General Enquiry', category: 'General Enquiry', subject: 'General Enquiry — Pluracore Business Solutions' },
  { label: 'Domain Setup', category: 'Domain Registration', subject: 'Domain Registration & DNS Support Request' },
  { label: 'Business Consulting', category: 'Business Services', subject: 'Proposal Request — Business / Corporate Services' },
  { label: 'Digital Academy', category: 'Pluracore Digital Academy', subject: 'Academy Enrollment & Training Enquiry' },
  { label: 'Payment Verification', category: 'Billing & Payment Support', subject: 'Payment Reference Verification Follow-Up' },
  { label: 'Partnership', category: 'General Enquiry', subject: 'Corporate Partnership / Outsourcing Proposal' },
];

export const ContactPage: React.FC = () => {
  const { settings, profile, firebaseUser, openAuthModal, notify } = usePlatform();
  const [activeTab, setActiveTab] = useState<'compose' | 'whatsapp' | 'sent'>('compose');
  const [emailStatus, setEmailStatus] = useState<{ configured: boolean; provider: string } | null>(null);

  const [form, setForm] = useState({
    name: profile?.fullName || '',
    email: profile?.email || '',
    phone: profile?.phone || '',
    category: 'General Enquiry',
    subject: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedDraft, setCopiedDraft] = useState(false);

  // Embedded direct WhatsApp composer (stay on site OR move to WhatsApp)
  const [waForm, setWaForm] = useState({
    name: profile?.fullName || '',
    phone: profile?.phone || '',
    email: profile?.email || '',
    category: 'General Enquiry',
    message: 'Hello Pluracore Business Solutions, I would like to discuss your services.',
  });
  const [waSubmitting, setWaSubmitting] = useState(false);
  const [waSuccess, setWaSuccess] = useState('');

  // Sent messages history for signed-in users
  const [sentMessages, setSentMessages] = useState<SupportTicket[]>([]);
  const [loadingSent, setLoadingSent] = useState(false);

  useEffect(() => {
    if (profile) {
      setForm((prev) => ({
        ...prev,
        name: prev.name || profile.fullName || '',
        email: prev.email || profile.email || '',
        phone: prev.phone || profile.phone || '',
      }));
      setWaForm((prev) => ({
        ...prev,
        name: prev.name || profile.fullName || '',
        phone: prev.phone || profile.phone || '',
        email: prev.email || profile.email || '',
      }));
    }
  }, [profile]);

  useEffect(() => {
    fetch('/api/integrations/status')
      .then((r) => r.json())
      .then((d: { email?: { configured: boolean; provider: string } }) => {
        if (d.email) setEmailStatus(d.email);
      })
      .catch(() => null);
  }, []);

  const loadSent = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingSent(true);
    try {
      const q = query(
        collection(db, 'supportTickets'),
        where('userId', '==', firebaseUser.uid),
        limit(50)
      );
      const snap = await getDocs(q);
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setSentMessages(rows);
    } catch {
      setSentMessages([]);
    } finally {
      setLoadingSent(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (activeTab === 'sent' && firebaseUser) {
      loadSent();
    }
  }, [activeTab, firebaseUser, loadSent]);

  const handleSubmitDirectEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmittedMsg('');
    try {
      const id = makeSafeId('eml');
      const payload = {
        userId: profile?.uid || '',
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        category: form.category,
        subject: form.subject.trim(),
        message: form.message.trim(),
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
      setSubmittedMsg(
        data.message || `Your direct email has been routed to ${settings.officialEmail}.`
      );
      setForm({
        name: profile?.fullName || '',
        email: profile?.email || '',
        phone: profile?.phone || '',
        category: 'General Enquiry',
        subject: '',
        message: '',
      });
      if (firebaseUser) loadSent();
      notify(`Direct email submitted to ${settings.officialEmail}.`, 'success');
    } catch {
      notify('Failed to submit email. You can use "Open in Email App" directly.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendWhatsAppInApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = waForm.phone.trim();
    const cleanEmail = waForm.email.trim();
    if (!cleanEmail && cleanPhone.length < 7) {
      notify('Enter your WhatsApp phone number or email address so our team can reply.', 'error');
      return;
    }
    setWaSubmitting(true);
    setWaSuccess('');
    try {
      const id = makeSafeId('wa');
      const payload = {
        userId: profile?.uid || '',
        name: waForm.name.trim() || 'Website Visitor',
        email: cleanEmail,
        phone: cleanPhone,
        category: waForm.category,
        subject: `WhatsApp Direct: ${waForm.category}`,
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
        data.message || `Message delivered to Pluracore's WhatsApp Desk (${settings.whatsappNumber}).`
      );
      if (firebaseUser) loadSent();
      notify('Message delivered directly to Pluracore WhatsApp Desk.', 'success');
    } catch {
      notify('Could not deliver inside site. Use "Move to WhatsApp" instead.', 'error');
    } finally {
      setWaSubmitting(false);
    }
  };

  const copyText = async (val: string, kind: 'addr' | 'draft') => {
    try {
      await navigator.clipboard.writeText(val);
      if (kind === 'addr') {
        setCopiedAddr(true);
        setTimeout(() => setCopiedAddr(false), 1800);
      } else {
        setCopiedDraft(true);
        setTimeout(() => setCopiedDraft(false), 1800);
      }
    } catch {
      notify('Copy is not supported in this browser.', 'info');
    }
  };

  const mailtoDraftHref = buildMailtoLink(
    settings.officialEmail,
    form.subject || `[${form.category}] Enquiry for Pluracore`,
    [
      form.message || '',
      '',
      form.name ? `Name: ${form.name}` : '',
      form.phone ? `Phone / WhatsApp: ${form.phone}` : '',
    ]
      .filter((line) => line !== undefined)
      .join('\n')
  );

  const waComposedHref = buildWhatsAppLink(
    settings.whatsappNumber,
    [
      waForm.message.trim(),
      waForm.name.trim() ? `\n— ${waForm.name.trim()}` : '',
      waForm.phone.trim() ? ` (${waForm.phone.trim()})` : '',
    ].join('')
  );

  return (
    <div className="bg-[#FAFAFC] py-12 min-h-[80vh]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-10">
          <p className="text-xs font-semibold text-[#4C1D95] uppercase tracking-wider mb-2">
            Direct Communication Dashboard
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-zinc-900 tracking-tight">
            Direct Email & WhatsApp Desk
          </h1>
          <p className="text-sm sm:text-base text-zinc-600 mt-2">
            Send a direct email straight to{' '}
            <strong className="text-[#4C1D95] break-all">{settings.officialEmail}</strong>, message our linked WhatsApp desk without leaving the website, or open your own Email / WhatsApp app with your custom draft pre-filled.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Directory Panel */}
          <div className="lg:col-span-4 space-y-5">
            <div className="bg-[#0F172A] text-white rounded-xl p-6 space-y-5 border border-[#C9A24B]/30">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#4C1D95] flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-[#E5C97B] uppercase tracking-wider">
                    Official Direct Email
                  </p>
                  <p className="text-sm font-medium text-white break-all mt-0.5">
                    {settings.officialEmail}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() => copyText(settings.officialEmail, 'addr')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
                    >
                      {copiedAddr ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                      {copiedAddr ? 'Copied' : 'Copy Address'}
                    </button>
                    <a
                      href={`mailto:${settings.officialEmail}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#C9A24B] text-[#0F172A] text-[11px] font-semibold hover:bg-[#E5C97B]"
                    >
                      <ExternalLink className="w-3 h-3" /> Open Mail App
                    </a>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-white/10 flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#15803D] flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider">
                    Linked WhatsApp Desk
                  </p>
                  <p className="text-sm font-semibold text-white tabular-nums mt-0.5">
                    {settings.whatsappNumber}
                  </p>
                  <p className="text-xs text-zinc-300 mt-1">
                    Send directly on-site without opening WhatsApp, or launch WhatsApp with your customized message.
                  </p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('whatsapp')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
                    >
                      Message Here
                    </button>
                    <a
                      href={buildWhatsAppLink(settings.whatsappNumber)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-semibold"
                    >
                      <ExternalLink className="w-3 h-3" /> Open WhatsApp
                    </a>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-white/10 flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#C9A24B] shrink-0 mt-0.5" />
                <div>
                  <p className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
                    Operations Hub
                  </p>
                  <p className="text-xs text-zinc-300 mt-0.5 leading-relaxed">
                    {settings.officeAddress}
                  </p>
                </div>
              </div>
            </div>

            {emailStatus && (
              <div className="bg-white rounded-xl border border-zinc-200 p-4 text-xs text-zinc-600 leading-relaxed">
                <p className="font-semibold text-zinc-900 mb-1">Delivery Mode</p>
                {emailStatus.configured ? (
                  <p className="text-emerald-700">
                    Automated email delivery active via <strong>{emailStatus.provider}</strong>. Every direct email is sent to {settings.officialEmail} and logged inside Management → Email & WhatsApp Desk.
                  </p>
                ) : (
                  <p>
                    Messages are saved instantly inside Pluracore’s Management <strong>Email & WhatsApp Desk</strong>. Use <strong>Open in My Email App</strong> if you also want a copy sent via your personal mail client.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right Interactive Dashboard */}
          <div className="lg:col-span-8 space-y-5">
            <div className="flex flex-wrap gap-1.5 p-1 bg-zinc-200/75 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('compose')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                  activeTab === 'compose' ? 'bg-white text-[#4C1D95] shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Mail className="w-4 h-4" /> Direct Email to Pluracore
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('whatsapp')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                  activeTab === 'whatsapp' ? 'bg-white text-[#15803D] shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <MessageCircle className="w-4 h-4" /> WhatsApp Message Desk
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sent')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                  activeTab === 'sent' ? 'bg-white text-[#4C1D95] shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Inbox className="w-4 h-4" /> My Sent Messages {sentMessages.length > 0 ? `(${sentMessages.length})` : ''}
              </button>
            </div>

            {/* Direct Email Composer */}
            {activeTab === 'compose' && (
              <div className="bg-white rounded-xl border border-zinc-200 p-6 sm:p-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-zinc-100">
                  <div>
                    <h2 className="font-display text-xl font-bold text-zinc-900">Compose Direct Email</h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Addressed straight to Pluracore’s official inbox & Management Desk.
                    </p>
                  </div>
                  <div className="px-3 py-1.5 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] text-xs font-medium text-[#4C1D95] break-all">
                    To: {settings.officialEmail}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">Quick Subject Templates</p>
                  <div className="flex flex-wrap gap-1.5">
                    {EMAIL_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            category: p.category,
                            subject: p.subject,
                          }))
                        }
                        className="px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 bg-zinc-50 hover:border-[#4C1D95] hover:text-[#4C1D95] cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {submittedMsg && (
                  <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-sm text-emerald-900">
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#15803D]" />
                    <span>{submittedMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSubmitDirectEmail} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Full Name *</label>
                      <input
                        required
                        type="text"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Your Reply-To Email *</label>
                      <input
                        required
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Phone / WhatsApp (Optional)</label>
                      <input
                        type="tel"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Department</label>
                      <select
                        value={form.category}
                        onChange={(e) => setForm({ ...form, category: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white"
                      >
                        <option>General Enquiry</option>
                        <option>Domain Registration</option>
                        <option>Business Services</option>
                        <option>Digital Services</option>
                        <option>Pluracore Digital Academy</option>
                        <option>Billing & Payment Support</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Subject *</label>
                    <input
                      required
                      type="text"
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                      placeholder="Brief subject line for your email"
                      className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-zinc-700">Message *</label>
                      <button
                        type="button"
                        onClick={() => copyText(`${form.subject}\n\n${form.message}`, 'draft')}
                        className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-[#4C1D95] cursor-pointer"
                      >
                        {copiedDraft ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedDraft ? 'Draft Copied' : 'Copy Draft'}
                      </button>
                    </div>
                    <textarea
                      required
                      rows={6}
                      value={form.message}
                      onChange={(e) => setForm({ ...form, message: e.target.value })}
                      placeholder={`Write your message to ${settings.officialEmail}...`}
                      className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div className="flex flex-wrap gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-4 h-4" />
                      {submitting ? 'Sending Email...' : 'Send Direct Email'}
                    </button>

                    <a
                      href={mailtoDraftHref}
                      className="inline-flex items-center gap-2 px-5 py-3 border border-[#4C1D95] text-[#4C1D95] hover:bg-[#F5F3FF] text-sm font-semibold rounded-lg transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Open in My Email App
                    </a>
                  </div>
                </form>
              </div>
            )}

            {/* Embedded WhatsApp Direct Desk */}
            {activeTab === 'whatsapp' && (
              <div className="bg-white rounded-xl border border-zinc-200 p-6 sm:p-8 space-y-5">
                <div className="pb-4 border-b border-zinc-100">
                  <h2 className="font-display text-xl font-bold text-zinc-900">Direct WhatsApp Message Desk</h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Linked Number: <strong className="tabular-nums text-[#15803D]">{settings.whatsappNumber}</strong>. Send your customized message right here without opening WhatsApp, or choose to move directly to WhatsApp.
                  </p>
                </div>

                {waSuccess && (
                  <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-sm text-emerald-900">
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#15803D]" />
                    <span>{waSuccess}</span>
                  </div>
                )}

                <form onSubmit={handleSendWhatsAppInApp} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Your Name</label>
                      <input
                        type="text"
                        value={waForm.name}
                        onChange={(e) => setWaForm({ ...waForm, name: e.target.value })}
                        placeholder="Full name"
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Your WhatsApp Phone *</label>
                      <input
                        type="tel"
                        value={waForm.phone}
                        onChange={(e) => setWaForm({ ...waForm, phone: e.target.value })}
                        placeholder="+234..."
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Email (Optional)</label>
                      <input
                        type="email"
                        value={waForm.email}
                        onChange={(e) => setWaForm({ ...waForm, email: e.target.value })}
                        placeholder="For email reply backup"
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Topic</label>
                      <select
                        value={waForm.category}
                        onChange={(e) => setWaForm({ ...waForm, category: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white"
                      >
                        <option>General Enquiry</option>
                        <option>Domain Registration</option>
                        <option>Business Services</option>
                        <option>Digital Services</option>
                        <option>Pluracore Digital Academy</option>
                        <option>Billing & Payment Support</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Customized Message *</label>
                    <textarea
                      required
                      rows={5}
                      value={waForm.message}
                      onChange={(e) => setWaForm({ ...waForm, message: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={waSubmitting}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-4 h-4" />
                      {waSubmitting ? 'Sending...' : 'Send Here (Do Not Open WhatsApp)'}
                    </button>

                    <a
                      href={waComposedHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-3 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold rounded-lg transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Move to WhatsApp With Message
                    </a>
                  </div>
                </form>
              </div>
            )}

            {/* User Sent Messages Tracker */}
            {activeTab === 'sent' && (
              <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-lg font-bold text-zinc-900">My Sent Messages & Replies</h2>
                    <p className="text-xs text-zinc-500">Track direct emails and WhatsApp desk messages sent from your account.</p>
                  </div>
                  {firebaseUser && (
                    <button
                      type="button"
                      onClick={loadSent}
                      className="text-xs font-semibold text-[#4C1D95] hover:underline cursor-pointer"
                    >
                      Refresh
                    </button>
                  )}
                </div>

                {!firebaseUser ? (
                  <div className="p-10 text-center space-y-3">
                    <LogIn className="w-8 h-8 text-[#4C1D95] mx-auto opacity-80" />
                    <p className="text-sm font-semibold text-zinc-900">Sign in to view your message history & replies</p>
                    <p className="text-xs text-zinc-500 max-w-md mx-auto">
                      Anyone can send messages above, and signed-in customers or students can track every reply from Management right here.
                    </p>
                    <button
                      type="button"
                      onClick={() => openAuthModal('customer')}
                      className="px-5 py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Sign In
                    </button>
                  </div>
                ) : loadingSent ? (
                  <p className="p-8 text-sm text-zinc-500">Loading your messages...</p>
                ) : sentMessages.length === 0 ? (
                  <p className="p-8 text-sm text-zinc-500">You have not sent any direct emails or WhatsApp desk messages yet.</p>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {sentMessages.map((m) => (
                      <div key={m.id} className="p-5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                                m.channel === 'whatsapp_widget'
                                  ? 'bg-emerald-50 text-[#15803D]'
                                  : 'bg-[#F5F3FF] text-[#4C1D95]'
                              }`}
                            >
                              {m.channel === 'whatsapp_widget' ? 'WhatsApp Desk' : 'Direct Email'}
                            </span>
                            <h3 className="text-sm font-bold text-zinc-900">{m.subject}</h3>
                          </div>
                          <span className={`text-xs ${statusTextStyle(m.status)}`}>
                            {formatStatusLabel(m.status)}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500">
                          {m.category} · {formatDateTime(m.createdAt)}
                        </p>
                        <p className="text-sm text-zinc-700 whitespace-pre-line">{m.message}</p>
                        {m.response && (
                          <div className="mt-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                            <p className="font-semibold mb-0.5">
                              Pluracore Reply{m.repliedAt ? ` · ${formatDateTime(m.repliedAt)}` : ''}
                            </p>
                            <p className="whitespace-pre-line">{m.response}</p>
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
      </div>
    </div>
  );
};
