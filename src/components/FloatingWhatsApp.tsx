import React, { useEffect, useState } from 'react';
import {
  MessageCircle,
  X,
  Send,
  ExternalLink,
  Mail,
  CheckCircle2,
  Copy,
  Check,
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db, makeSafeId } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { buildWhatsAppLink } from '../lib/format';

const QUICK_TEMPLATES: Array<{ label: string; category: string; text: string }> = [
  {
    label: 'General Enquiry',
    category: 'General Enquiry',
    text: 'Hello Pluracore Business Solutions, I would like to make an enquiry about your services.',
  },
  {
    label: 'Websites & Software',
    category: 'Website & Software Development',
    text: 'Hello Pluracore, I would like to discuss a website design, redesign, or custom software project.',
  },
  {
    label: 'Digital Academy',
    category: 'Pluracore Digital Academy',
    text: 'Hello Pluracore Academy, I would like details on enrolling in a course and payment verification.',
  },
  {
    label: 'Order / Payment Support',
    category: 'Billing & Payment Support',
    text: 'Hello Pluracore Support, I need assistance verifying a payment reference for my order.',
  },
];

export const FloatingWhatsApp: React.FC = () => {
  const { settings, profile, navigate, notify } = usePlatform();
  const [open, setOpen] = useState(false);
  const [senderName, setSenderName] = useState(profile?.fullName || '');
  const [senderPhone, setSenderPhone] = useState(profile?.phone || '');
  const [senderEmail, setSenderEmail] = useState(profile?.email || '');
  const [category, setCategory] = useState('General Enquiry');
  const [message, setMessage] = useState(QUICK_TEMPLATES[0].text);
  const [submitting, setSubmitting] = useState(false);
  const [sentNotice, setSentNotice] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (profile) {
      setSenderName((v) => v || profile.fullName || '');
      setSenderPhone((v) => v || profile.phone || '');
      setSenderEmail((v) => v || profile.email || '');
    }
  }, [profile]);

  const composedForWhatsApp = [
    message.trim(),
    senderName.trim() ? `\n— ${senderName.trim()}` : '',
    senderPhone.trim() ? ` (${senderPhone.trim()})` : '',
  ].join('');

  const waHref = buildWhatsAppLink(settings.whatsappNumber, composedForWhatsApp);

  const handleSendInApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = senderName.trim() || 'Website Visitor';
    const cleanPhone = senderPhone.trim();
    const cleanEmail = senderEmail.trim();
    const cleanMessage = message.trim();

    if (!cleanMessage) {
      notify('Please write your message first.', 'error');
      return;
    }
    if (!cleanEmail && cleanPhone.length < 7) {
      notify('Please include your WhatsApp phone number or email so Pluracore can reply.', 'error');
      return;
    }

    setSubmitting(true);
    setSentNotice('');
    try {
      const id = makeSafeId('wa');
      await setDoc(doc(db, 'supportTickets', id), {
        userId: profile?.uid || '',
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        category,
        subject: `WhatsApp Direct: ${category}`,
        message: cleanMessage,
        channel: 'whatsapp_widget',
        recipientEmail: settings.officialEmail,
        status: 'open',
        createdAt: new Date().toISOString(),
      });

      const res = await fetch('/api/contact/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          category,
          subject: `WhatsApp Direct: ${category}`,
          message: cleanMessage,
          channel: 'whatsapp_widget',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      setSentNotice(
        data.message ||
          `Message delivered directly to Pluracore's desk (${settings.whatsappNumber}) without opening WhatsApp.`
      );
      notify('Direct message sent to Pluracore WhatsApp Desk.', 'success');
    } catch {
      notify('Could not send directly. You can open WhatsApp below to message instantly.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(composedForWhatsApp);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      notify('Copy not supported in this browser.', 'info');
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 no-print flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-label="Direct WhatsApp Message Desk"
          className="w-[calc(100vw-2.5rem)] sm:w-[380px] max-h-[82vh] bg-white rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden flex flex-col"
        >
          {/* Branded Header */}
          <div className="bg-[#0F172A] text-white px-4 py-3.5 flex items-center justify-between gap-3 border-b border-[#C9A24B]/40">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#15803D] flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold leading-tight truncate">
                  Pluracore WhatsApp Desk
                </p>
                <p className="text-[11px] text-emerald-300 tabular-nums truncate">
                  Linked: {settings.whatsappNumber}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close WhatsApp composer"
              className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 overflow-y-auto space-y-3">
            <p className="text-xs text-zinc-600 leading-relaxed">
              Compose a customized message below. Send it <strong>right here</strong> without opening WhatsApp, or switch to WhatsApp whenever you prefer.
            </p>

            {/* Quick presets */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    setCategory(tpl.category);
                    setMessage(tpl.text);
                    setSentNotice('');
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                    category === tpl.category
                      ? 'bg-emerald-50 border-[#15803D] text-[#166534]'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:border-zinc-300'
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            {sentNotice && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#15803D]" />
                <span>{sentNotice}</span>
              </div>
            )}

            <form onSubmit={handleSendInApp} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Your name"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/30"
                />
                <input
                  type="tel"
                  placeholder="Your WhatsApp phone *"
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/30"
                />
              </div>
              <input
                type="email"
                placeholder="Email address (optional for reply)"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/30"
              />
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-zinc-700">
                    Customized Message
                  </label>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-[#4C1D95] cursor-pointer"
                  >
                    {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Type your message to Pluracore..."
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-2 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submitting ? 'Sending to Desk...' : 'Send Message Directly (Stay on Site)'}
                </button>

                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Move to WhatsApp With This Message
                </a>
              </div>
            </form>

            <div className="pt-2 border-t border-zinc-100 flex items-center justify-between text-[11px] text-zinc-500">
              <span>Prefer email?</span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate('contact');
                }}
                className="inline-flex items-center gap-1 font-semibold text-[#4C1D95] hover:underline cursor-pointer"
              >
                <Mail className="w-3 h-3" />
                Open Direct Email Desk
              </button>
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close WhatsApp Message Desk' : 'Open WhatsApp Message Desk'}
        aria-expanded={open}
        className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold shadow-lg transition-transform hover:-translate-y-0.5 cursor-pointer"
      >
        {open ? <X className="w-5 h-5" /> : <MessageCircle className="w-5 h-5" />}
        <span className="hidden sm:inline whitespace-nowrap">
          {open ? 'Close Desk' : 'WhatsApp Support'}
        </span>
      </button>
    </div>
  );
};
