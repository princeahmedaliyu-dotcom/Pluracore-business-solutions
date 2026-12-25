import express from 'express';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '5mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'pluracore-platform' });
});

// Registrar & Email Integration Status (never exposes secret values)
app.get('/api/integrations/status', (_req, res) => {
  const registrarProvider = process.env.REGISTRAR_PROVIDER || '';
  const hasRegistrarKey = Boolean(process.env.REGISTRAR_API_KEY && process.env.REGISTRAR_RESELLER_ID);
  const emailProvider = process.env.EMAIL_PROVIDER || '';
  const hasEmailKey = Boolean(process.env.EMAIL_API_KEY);
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');

  res.json({
    registrar: {
      configured: hasRegistrarKey,
      provider: registrarProvider || 'none',
      testMode: process.env.REGISTRAR_TEST_MODE !== 'false',
      lookupMode: hasRegistrarKey ? 'live_registrar_api' : 'live_dns_rdap',
      requiredEnvVars: ['REGISTRAR_PROVIDER', 'REGISTRAR_RESELLER_ID', 'REGISTRAR_API_KEY', 'REGISTRAR_TEST_MODE'],
    },
    email: {
      configured: hasEmailKey,
      provider: emailProvider || 'none',
      from: process.env.EMAIL_FROM || 'Pluracorebusinesssolutions@gmail.com',
      requiredEnvVars: ['EMAIL_PROVIDER', 'EMAIL_API_KEY', 'EMAIL_FROM'],
    },
    contentGenerator: {
      configured: hasGemini,
    },
  });
});

// Safe domain label validator
function sanitizeDomainLabel(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .replace(/[^a-z0-9.-]/g, '');
}

async function checkDomainViaDnsAndRdap(fqdn: string): Promise<{
  domain: string;
  available: boolean | null;
  status: 'available' | 'registered' | 'unknown';
  method: string;
  details: string;
}> {
  // 1. Check ICANN RDAP first for authoritative status where supported
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const rdapRes = await fetch(`https://rdap.org/domain/${encodeURIComponent(fqdn)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/rdap+json' },
    });
    clearTimeout(timeout);

    if (rdapRes.status === 200) {
      return {
        domain: fqdn,
        available: false,
        status: 'registered',
        method: 'RDAP Registry',
        details: 'Active registration record found in authoritative RDAP directory.',
      };
    }
    if (rdapRes.status === 404) {
      return {
        domain: fqdn,
        available: true,
        status: 'available',
        method: 'RDAP Registry',
        details: 'No active RDAP record returned. Verify final registrar availability at order time.',
      };
    }
  } catch {
    // Fall through to DNS-over-HTTPS
  }

  // 2. Fallback: Genuine Google Public DNS-over-HTTPS check (NS & A records)
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const dnsRes = await fetch(
      `https://dns.google/resolve?name=${encodeURIComponent(fqdn)}&type=NS`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);

    if (dnsRes.ok) {
      const data = (await dnsRes.json()) as { Status?: number; Answer?: unknown[]; Authority?: unknown[] };
      if (data.Status === 3) {
        return {
          domain: fqdn,
          available: true,
          status: 'available',
          method: 'DNS-over-HTTPS (NXDOMAIN)',
          details: 'No DNS delegation exists for this domain. Likely available pending registrar confirmation.',
        };
      }
      if (Array.isArray(data.Answer) && data.Answer.length > 0) {
        return {
          domain: fqdn,
          available: false,
          status: 'registered',
          method: 'DNS-over-HTTPS (Active NS)',
          details: 'Active nameserver delegation detected for this domain.',
        };
      }
    }
  } catch {
    // Unable to verify externally
  }

  return {
    domain: fqdn,
    available: null,
    status: 'unknown',
    method: 'Manual Registrar Check Required',
    details: 'Registry lookup timed out or TLD requires live ResellerClub/OpenSRS credentials.',
  };
}

// Genuine real-time domain availability check endpoint
app.post('/api/domains/check', async (req, res) => {
  try {
    const { query, extensions } = req.body as { query?: string; extensions?: string[] };
    if (!query || typeof query !== 'string') {
      res.status(400).json({ error: 'Please provide a valid domain name to search.' });
      return;
    }

    const cleaned = sanitizeDomainLabel(query);
    if (!cleaned || cleaned.length < 2) {
      res.status(400).json({ error: 'Domain label must be at least 2 characters.' });
      return;
    }

    // Separate base label from optional typed extension
    const defaultExts = ['.com', '.com.ng', '.ng', '.net', '.org', '.io', '.co', '.ai', '.app', '.dev', '.online', '.store'];
    const extList: string[] = Array.isArray(extensions) && extensions.length > 0
      ? extensions.slice(0, 24).filter((e): e is string => typeof e === 'string' && /^\.[a-z.]{2,15}$/.test(e))
      : defaultExts;

    let baseLabel = cleaned;
    const matchedExt = extList.find((ext) => cleaned.endsWith(ext));
    if (matchedExt) {
      baseLabel = cleaned.slice(0, -matchedExt.length);
    } else if (cleaned.includes('.')) {
      baseLabel = cleaned.split('.')[0];
    }
    baseLabel = baseLabel.replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '');

    if (!baseLabel || baseLabel.length < 2) {
      res.status(400).json({ error: 'Domain name contains invalid characters.' });
      return;
    }

    const hasRegistrarKey = Boolean(process.env.REGISTRAR_API_KEY && process.env.REGISTRAR_RESELLER_ID);
    const provider = process.env.REGISTRAR_PROVIDER || '';

    // Check up to 12 extensions concurrently for fast live lookup
    const targetExts = matchedExt
      ? [matchedExt, ...extList.filter((e) => e !== matchedExt)].slice(0, 12)
      : extList.slice(0, 12);

    const results = await Promise.all(
      targetExts.map(async (ext) => {
        const fqdn = `${baseLabel}${ext}`;

        // Live ResellerClub integration when configured
        if (hasRegistrarKey && provider.toLowerCase() === 'resellerclub') {
          try {
            const host = process.env.REGISTRAR_TEST_MODE !== 'false'
              ? 'https://test.httpapi.com'
              : 'https://httpapi.com';
            const tldNoDot = ext.replace(/^\./, '');
            const rcUrl = `${host}/api/domains/available.json?auth-userid=${encodeURIComponent(process.env.REGISTRAR_RESELLER_ID || '')}&api-key=${encodeURIComponent(process.env.REGISTRAR_API_KEY || '')}&domain-name=${encodeURIComponent(baseLabel)}&tlds=${encodeURIComponent(tldNoDot)}`;
            const rcRes = await fetch(rcUrl);
            if (rcRes.ok) {
              const rcData = (await rcRes.json()) as Record<string, { status?: string }>;
              const st = rcData[fqdn]?.status;
              if (st === 'available') {
                return { domain: fqdn, baseLabel, extension: ext, available: true, status: 'available' as const, method: 'ResellerClub Live API', details: 'Confirmed available for live registration.' };
              }
              if (st && st.includes('reg')) {
                return { domain: fqdn, baseLabel, extension: ext, available: false, status: 'registered' as const, method: 'ResellerClub Live API', details: 'Already registered with a domain registrar.' };
              }
            }
          } catch {
            // Fall through to RDAP/DNS
          }
        }

        const check = await checkDomainViaDnsAndRdap(fqdn);
        return {
          ...check,
          baseLabel,
          extension: ext,
        };
      })
    );

    res.json({
      query: baseLabel,
      liveRegistrarActive: hasRegistrarKey,
      provider: hasRegistrarKey ? provider : 'DNS/RDAP Public Registry',
      results,
      notice: hasRegistrarKey
        ? 'Connected to live registrar API.'
        : 'Real-time availability checked via live ICANN RDAP and DNS registries. Live automated registration requires ResellerClub or OpenSRS API credentials in server environment variables; orders are queued for manual registrar fulfillment after payment verification.',
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Domain lookup failed.' });
  }
});

const AUTHORIZED_MGMT_EMAILS = new Set([
  'aliyugentleahmed@gmail.com',
  'pluracorebusinesssolutions@gmail.com',
]);

function getFirebaseWebApiKey(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { apiKey?: string };
      return cfg.apiKey || '';
    }
  } catch {
    // ignore read failure
  }
  return process.env.FIREBASE_WEB_API_KEY || '';
}

async function verifyManagementToken(authHeader?: string): Promise<{ ok: boolean; email?: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return { ok: false };
  const idToken = authHeader.slice(7).trim();
  const apiKey = getFirebaseWebApiKey();
  if (!idToken || !apiKey) return { ok: false };
  try {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!r.ok) return { ok: false };
    const data = (await r.json()) as { users?: Array<{ email?: string; emailVerified?: boolean }> };
    const user = data.users?.[0];
    if (!user?.email || !user.emailVerified) return { ok: false };
    const lower = user.email.toLowerCase();
    return AUTHORIZED_MGMT_EMAILS.has(lower) ? { ok: true, email: lower } : { ok: false };
  } catch {
    return { ok: false };
  }
}

// Contact / Direct Email / WhatsApp Widget route
app.post('/api/contact/route', async (req, res) => {
  const { name, email, phone, subject, message, category, channel } = req.body as Record<string, string | undefined>;
  const safeChannel = channel === 'whatsapp_widget' || channel === 'direct_email' ? channel : 'contact_form';
  const hasEmail = Boolean(email?.trim() && email.includes('@'));
  const hasPhone = Boolean(phone?.trim() && phone.trim().length >= 7);

  if (!name?.trim() || !subject?.trim() || !message?.trim()) {
    res.status(400).json({ error: 'Name, subject, and message are required.' });
    return;
  }
  if (!hasEmail && !(safeChannel === 'whatsapp_widget' && hasPhone)) {
    res.status(400).json({ error: 'Please provide a valid email address (or phone number for WhatsApp messages).' });
    return;
  }

  const emailProvider = process.env.EMAIL_PROVIDER || '';
  const emailApiKey = process.env.EMAIL_API_KEY || '';
  const recipient = process.env.EMAIL_FROM || 'Pluracorebusinesssolutions@gmail.com';
  const channelLabel =
    safeChannel === 'whatsapp_widget'
      ? 'WhatsApp Desk'
      : safeChannel === 'direct_email'
      ? 'Direct Email'
      : category || 'Enquiry';

  let dispatchedViaEmail = false;
  if (emailProvider.toLowerCase() === 'resend' && emailApiKey) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${emailApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Pluracore Platform <onboarding@resend.dev>',
          to: [recipient],
          ...(hasEmail ? { reply_to: email!.trim() } : {}),
          subject: `[Pluracore ${channelLabel}] ${subject.trim()}`,
          text: `Channel: ${channelLabel}\nName: ${name.trim()}\nEmail: ${email?.trim() || 'Not provided'}\nPhone / WhatsApp: ${phone?.trim() || 'Not provided'}\nCategory: ${category || 'General Enquiry'}\n\n${message.trim()}`,
        }),
      });
      dispatchedViaEmail = r.ok;
    } catch {
      dispatchedViaEmail = false;
    }
  }

  res.json({
    ok: true,
    channel: safeChannel,
    routedTo: recipient,
    dispatchedViaEmail,
    message: dispatchedViaEmail
      ? `Your message has been delivered to ${recipient} and logged in the Pluracore Desk.`
      : safeChannel === 'whatsapp_widget'
      ? `Your message has been delivered to Pluracore's internal WhatsApp Desk queue (no WhatsApp app needed). You can also tap "Open in WhatsApp" to send it directly in WhatsApp.`
      : `Your direct email has been logged in Pluracore's Direct Email Desk for ${recipient}. You can also click "Open in Email App" to send straight from your mail client. (Add EMAIL_PROVIDER & EMAIL_API_KEY to activate automatic Resend SMTP delivery.)`,
  });
});

// Management-authenticated outbound email dispatch route
app.post('/api/email/send', async (req, res) => {
  const authCheck = await verifyManagementToken(req.headers.authorization);
  if (!authCheck.ok) {
    res.status(403).json({ error: 'Authorized Management sign-in is required to dispatch emails.' });
    return;
  }

  const { to, subject, body, replyTo } = req.body as Record<string, string | undefined>;
  if (!to?.trim() || !to.includes('@') || !subject?.trim() || !body?.trim()) {
    res.status(400).json({ error: 'Valid recipient email, subject, and message body are required.' });
    return;
  }

  const emailProvider = process.env.EMAIL_PROVIDER || '';
  const emailApiKey = process.env.EMAIL_API_KEY || '';
  const officialSender = process.env.EMAIL_FROM || 'Pluracorebusinesssolutions@gmail.com';

  if (emailProvider.toLowerCase() !== 'resend' || !emailApiKey) {
    res.json({
      ok: false,
      configured: false,
      message: 'Automated email dispatch is not configured yet (set EMAIL_PROVIDER=resend and EMAIL_API_KEY). Use "Open in Email App" to send directly from your email client.',
    });
    return;
  }

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${emailApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Pluracore Business Solutions <onboarding@resend.dev>',
        to: [to.trim()],
        reply_to: replyTo?.trim() || officialSender,
        subject: subject.trim(),
        text: body.trim(),
      }),
    });
    if (!r.ok) {
      const errText = await r.text();
      res.status(502).json({ ok: false, configured: true, error: errText || 'Email provider rejected the request.' });
      return;
    }
    res.json({
      ok: true,
      configured: true,
      message: `Email dispatched to ${to.trim()} with reply-to ${replyTo?.trim() || officialSender}.`,
    });
  } catch (err) {
    res.status(500).json({ ok: false, configured: true, error: err instanceof Error ? err.message : 'Email dispatch failed.' });
  }
});

// Optional server-side course outline author helper using Gemini API when configured
app.post('/api/academy/generate-outline', async (req, res) => {
  const { courseTitle, category } = req.body as { courseTitle?: string; category?: string };
  if (!courseTitle || typeof courseTitle !== 'string') {
    res.status(400).json({ error: 'Course title is required.' });
    return;
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
    return;
  }
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Write a structured 10-chapter textbook syllabus (chapter title + 3 concise bullet points + 1 practical assignment per chapter) for a professional 50-page digital academy textbook titled "${courseTitle}" in the category "${category || 'Digital Skills'}", published by Pluracore Business Solutions. Return plain JSON array of objects: [{"title":"","topics":["","",""],"assignment":""}]`,
      config: { responseMimeType: 'application/json' },
    });
    const text = response.text || '[]';
    res.json({ chapters: JSON.parse(text) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to generate outline.' });
  }
});

// Mount Vite in development or serve static build in production
async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pluracore Business Solutions server running on http://localhost:${PORT}`);
  });
}

start();
