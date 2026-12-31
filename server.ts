import express from 'express';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import {
  getInfraConfigStatus,
  initializePaystackTransaction,
  verifyPaystackTransaction,
  verifyPaystackWebhookSignature,
} from './server/infrastructure';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

// Idempotency guard for verified payment webhook events (bounded in-memory ring set)
const processedWebhookEvents = new Set<string>();
const processedWebhookOrder: string[] = [];
const MAX_WEBHOOK_CACHE = 5000;

function recordWebhookEvent(key: string): boolean {
  if (processedWebhookEvents.has(key)) return false;
  processedWebhookEvents.add(key);
  processedWebhookOrder.push(key);
  if (processedWebhookOrder.length > MAX_WEBHOOK_CACHE) {
    const oldest = processedWebhookOrder.shift();
    if (oldest) processedWebhookEvents.delete(oldest);
  }
  return true;
}

// Paystack HMAC SHA-512 webhook must inspect raw body bytes before express.json()
app.post('/api/webhooks/paystack', express.raw({ type: 'application/json', limit: '1mb' }), (req, res) => {
  const sigHeader = String(req.headers['x-paystack-signature'] || '').trim();
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  if (!rawBody) {
    res.status(400).json({ error: 'Empty webhook body.' });
    return;
  }
  const valid = verifyPaystackWebhookSignature(rawBody, sigHeader);
  if (!valid) {
    res.status(401).json({ error: 'Invalid Paystack webhook signature.' });
    return;
  }
  let payload: {
    event?: string;
    data?: {
      id?: number | string;
      reference?: string;
    };
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    res.status(400).json({ error: 'Malformed JSON payload.' });
    return;
  }

  const eventName = String(payload.event || 'unknown');
  const reference = String(payload.data?.reference || '');
  const dedupeKey = `${eventName}:${reference || payload.data?.id || ''}`;
  const isNew = recordWebhookEvent(dedupeKey);

  res.status(200).json({
    received: true,
    duplicate: !isNew,
    event: eventName,
    reference: reference || null,
  });
});

app.use(express.json({ limit: '5mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'pluracore-business-solutions' });
});

// Live payment, email & optional content helper status (never exposes secrets)
app.get('/api/integrations/status', (_req, res) => {
  res.json(getInfraConfigStatus());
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

interface VerifiedAuth {
  ok: boolean;
  uid?: string;
  email?: string;
  emailVerified?: boolean;
  isManagement: boolean;
}

async function verifyFirebaseToken(authHeader?: string): Promise<VerifiedAuth> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, isManagement: false };
  }
  const idToken = authHeader.slice(7).trim();
  const apiKey = getFirebaseWebApiKey();
  if (!idToken || !apiKey) return { ok: false, isManagement: false };
  try {
    const r = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!r.ok) return { ok: false, isManagement: false };
    const data = (await r.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        providerUserInfo?: Array<{ providerId?: string; email?: string }>;
      }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) return { ok: false, isManagement: false };
    const providerGoogleEmail = user.providerUserInfo?.find(
      (p) => p.providerId === 'google.com' && p.email
    )?.email;
    const rawEmail = (user.email || providerGoogleEmail || '').toLowerCase();
    const verified = Boolean(user.emailVerified || providerGoogleEmail);
    const isManagement = Boolean(verified && AUTHORIZED_MGMT_EMAILS.has(rawEmail));
    return {
      ok: true,
      uid: user.localId,
      email: rawEmail,
      emailVerified: verified,
      isManagement,
    };
  } catch {
    return { ok: false, isManagement: false };
  }
}

async function verifyManagementToken(
  authHeader?: string
): Promise<{ ok: boolean; email?: string; uid?: string }> {
  const auth = await verifyFirebaseToken(authHeader);
  return auth.ok && auth.isManagement ? { ok: true, email: auth.email, uid: auth.uid } : { ok: false };
}

// Paystack server-side checkout initialization for courses, products & services
app.post('/api/payments/initialize', async (req, res) => {
  const auth = await verifyFirebaseToken(req.headers.authorization);
  if (!auth.ok || !auth.email) {
    res.status(401).json({ error: 'Please sign in before starting online payment.' });
    return;
  }
  const body = req.body as {
    orderId?: string;
    reference?: string;
    amountNgn?: number;
    includeGatewayFee?: boolean;
    itemsSummary?: string;
  };
  const baseAmount = Number(body.amountNgn);
  if (!Number.isFinite(baseAmount) || baseAmount <= 0 || !body.reference?.trim()) {
    res.status(400).json({ error: 'Valid order reference and payable amount are required.' });
    return;
  }
  let gatewayFee = 0;
  if (body.includeGatewayFee) {
    const rawFee = baseAmount * 0.015 + (baseAmount >= 2500 ? 100 : 0);
    gatewayFee = Math.min(2000, Math.round(rawFee));
  }
  const finalAmountNgn = Math.round(baseAmount + gatewayFee);
  const safeRef = body.reference.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64);
  const appOrigin = (process.env.APP_URL || `${req.protocol}://${req.get('host') || 'localhost:3000'}`).replace(/\/+$/, '');
  const callbackUrl = `${appOrigin}/#/customer-portal`;

  const payCfg = getInfraConfigStatus().payment;
  if (!payCfg.configured) {
    res.status(200).json({
      ok: false,
      configured: false,
      missingEnvVars: payCfg.requiredEnv,
      baseAmountNgn: baseAmount,
      gatewayFeeNgn: gatewayFee,
      finalAmountNgn,
      message: payCfg.message,
    });
    return;
  }

  try {
    const init = await initializePaystackTransaction({
      email: auth.email,
      amountMajor: finalAmountNgn,
      currency: 'NGN',
      reference: safeRef,
      callbackUrl,
      metadata: {
        orderId: body.orderId || '',
        userId: auth.uid || '',
        baseAmountNgn: baseAmount,
        gatewayFeeNgn: gatewayFee,
        itemsSummary: String(body.itemsSummary || '').slice(0, 200),
      },
    });
    res.json({
      ok: true,
      configured: true,
      authorizationUrl: init.authorizationUrl,
      accessCode: init.accessCode,
      reference: init.reference,
      mode: init.mode,
      baseAmountNgn: baseAmount,
      gatewayFeeNgn: gatewayFee,
      finalAmountNgn,
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      configured: true,
      error: err instanceof Error ? err.message : 'Unable to initialize online payment.',
    });
  }
});

// Paystack server-side transaction verification
app.post('/api/payments/verify', async (req, res) => {
  const auth = await verifyFirebaseToken(req.headers.authorization);
  if (!auth.ok) {
    res.status(401).json({ error: 'Sign in required to verify payment.' });
    return;
  }
  const body = req.body as {
    reference?: string;
    expectedAmountNgn?: number;
  };
  const reference = String(body.reference || '').trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64);
  if (!reference) {
    res.status(400).json({ error: 'Payment reference is required.' });
    return;
  }

  const payCfg = getInfraConfigStatus().payment;
  if (!payCfg.configured) {
    res.status(200).json({
      ok: false,
      verified: false,
      status: 'not_configured',
      nextOrderStatus: 'awaiting_payment',
      message: payCfg.message,
    });
    return;
  }

  try {
    const tx = await verifyPaystackTransaction(reference);
    if (!tx.verified) {
      res.status(400).json({
        ok: false,
        verified: false,
        status: tx.status,
        reference: tx.reference,
        amountNgn: tx.amountMajor,
        currency: tx.currency,
        nextOrderStatus: 'failed',
        message: tx.gatewayResponse || 'Payment has not been completed yet.',
      });
      return;
    }

    if (typeof body.expectedAmountNgn === 'number' && body.expectedAmountNgn > 0) {
      if (tx.amountMajor + 1 < body.expectedAmountNgn) {
        res.status(400).json({
          ok: false,
          verified: false,
          status: 'amount_mismatch',
          amountNgn: tx.amountMajor,
          currency: tx.currency,
          nextOrderStatus: 'failed',
          message: `Paid amount (${tx.currency} ${tx.amountMajor}) is less than required order amount (${body.expectedAmountNgn}).`,
        });
        return;
      }
    }

    res.json({
      ok: true,
      verified: true,
      status: tx.status,
      reference: tx.reference,
      amountNgn: tx.amountMajor,
      currency: tx.currency,
      channel: tx.channel,
      paidAt: tx.paidAt,
      customerEmail: tx.customerEmail,
      nextOrderStatus: 'payment_confirmed',
      message: `Payment verified (${tx.currency} ${tx.amountMajor.toLocaleString()}) and ready for Management fulfillment.`,
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      verified: false,
      status: 'verification_error',
      nextOrderStatus: 'awaiting_payment',
      message: err instanceof Error ? err.message : 'Unable to verify payment right now.',
    });
  }
});

// Contact / Direct Email / WhatsApp Widget route
app.post('/api/contact/route', async (req, res) => {
  const { name, email, phone, subject, message, category, channel } = req.body as Record<
    string,
    string | undefined
  >;
  const safeChannel =
    channel === 'whatsapp_widget' || channel === 'direct_email' ? channel : 'contact_form';
  const hasEmail = Boolean(email?.trim() && email.includes('@'));
  const hasPhone = Boolean(phone?.trim() && phone.trim().length >= 7);

  if (!name?.trim() || !subject?.trim() || !message?.trim()) {
    res.status(400).json({ error: 'Name, subject, and message are required.' });
    return;
  }
  if (!hasEmail && !(safeChannel === 'whatsapp_widget' && hasPhone)) {
    res.status(400).json({
      error: 'Please provide a valid email address (or phone number for WhatsApp messages).',
    });
    return;
  }

  const emailApiKey = (process.env.RESEND_API_KEY || process.env.EMAIL_API_KEY || '').trim();
  const recipient = (process.env.EMAIL_TO || 'Pluracorebusinesssolutions@gmail.com').trim();
  const fromAddr = (process.env.EMAIL_FROM || 'Pluracore Business Solutions <onboarding@resend.dev>').trim();
  const channelLabel =
    safeChannel === 'whatsapp_widget'
      ? 'WhatsApp Desk'
      : safeChannel === 'direct_email'
      ? 'Direct Email'
      : category || 'Enquiry';

  let dispatchedViaEmail = false;
  if (emailApiKey) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${emailApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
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
      ? `Your message has been logged in Pluracore's internal WhatsApp Desk queue. You can also tap "Open in WhatsApp" to send it directly.`
      : `Your enquiry has been logged in Pluracore's Desk for ${recipient}. You can also click "Open in Email App" to send directly from your mail client.`,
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

  const emailApiKey = (process.env.RESEND_API_KEY || process.env.EMAIL_API_KEY || '').trim();
  const officialSender = (process.env.EMAIL_REPLY_TO || 'Pluracorebusinesssolutions@gmail.com').trim();
  const fromAddr = (process.env.EMAIL_FROM || 'Pluracore Business Solutions <onboarding@resend.dev>').trim();

  if (!emailApiKey) {
    res.json({
      ok: false,
      configured: false,
      message:
        'Automated email dispatch is not configured yet (set EMAIL_API_KEY / RESEND_API_KEY). Use "Open in Email App" to send directly from your email client.',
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
        from: fromAddr,
        to: [to.trim()],
        reply_to: replyTo?.trim() || officialSender,
        subject: subject.trim(),
        text: body.trim(),
      }),
    });
    if (!r.ok) {
      const errText = await r.text();
      res.status(502).json({
        ok: false,
        configured: true,
        error: errText || 'Email provider rejected the request.',
      });
      return;
    }
    res.json({
      ok: true,
      configured: true,
      message: `Email dispatched to ${to.trim()} with reply-to ${replyTo?.trim() || officialSender}.`,
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      configured: true,
      error: err instanceof Error ? err.message : 'Email dispatch failed.',
    });
  }
});

// Optional server-side course outline helper using Gemini API when configured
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
      contents: `Write a structured 10-chapter syllabus (chapter title + 3 concise bullet points + 1 practical assignment per chapter) for a professional training manual titled "${courseTitle}" in the category "${category || 'Digital Skills'}", authored by Mr. Aliyu Gentle Ahmed and his team of Professionals at Pluracore Business Solutions. Return plain JSON array of objects: [{"title":"","topics":["","",""],"assignment":""}]`,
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
