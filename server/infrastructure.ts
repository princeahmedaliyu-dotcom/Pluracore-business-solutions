import crypto from 'crypto';

export type InfraMode = 'live' | 'sandbox' | 'unconfigured';

export interface InfraModuleStatus {
  mode: InfraMode;
  provider: string;
  configured: boolean;
  message: string;
  requiredEnv: string[];
}

export interface InfraConfigStatus {
  payment: InfraModuleStatus;
  email: InfraModuleStatus;
  contentGenerator: InfraModuleStatus;
}

export function getInfraConfigStatus(): InfraConfigStatus {
  const paystackSecret = (process.env.PAYSTACK_SECRET_KEY || process.env.PAYMENT_SECRET_KEY || '').trim();
  const paystackMode = paystackSecret.startsWith('sk_live_')
    ? 'live'
    : paystackSecret.startsWith('sk_test_')
    ? 'sandbox'
    : 'unconfigured';

  const resendKey = (process.env.RESEND_API_KEY || process.env.EMAIL_API_KEY || '').trim();
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const emailConfigured = Boolean(resendKey || smtpHost);

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

  return {
    payment: {
      mode: paystackMode,
      provider: paystackSecret ? 'Paystack' : 'Manual Bank Transfer',
      configured: Boolean(paystackSecret),
      message:
        paystackMode === 'live'
          ? 'Paystack live checkout and webhook verification are active.'
          : paystackMode === 'sandbox'
          ? 'Paystack test mode is active for verification.'
          : 'Direct bank transfer verification is active. Add PAYSTACK_SECRET_KEY to enable automated online card/transfer checkout.',
      requiredEnv: ['PAYSTACK_SECRET_KEY', 'APP_URL'],
    },
    email: {
      mode: emailConfigured ? 'live' : 'unconfigured',
      provider: resendKey ? 'Resend' : smtpHost ? 'SMTP' : 'Not configured',
      configured: emailConfigured,
      message: emailConfigured
        ? `Transactional email delivery is configured via ${resendKey ? 'Resend' : 'SMTP'}.`
        : 'Add EMAIL_API_KEY (Resend) and EMAIL_FROM to send automated enquiry and receipt emails from the server.',
      requiredEnv: ['EMAIL_API_KEY', 'EMAIL_FROM'],
    },
    contentGenerator: {
      mode: geminiKey ? 'live' : 'unconfigured',
      provider: geminiKey ? 'Google Gemini API' : 'Not configured',
      configured: Boolean(geminiKey),
      message: geminiKey
        ? 'Course outline drafting helper is active.'
        : 'Add GEMINI_API_KEY to enable optional course outline drafting inside Management Portal.',
      requiredEnv: ['GEMINI_API_KEY'],
    },
  };
}

export interface PaystackInitParams {
  email: string;
  amountMajor: number;
  currency: 'NGN' | 'USD' | string;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}

export interface PaystackInitResult {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
  mode: InfraMode;
}

export async function initializePaystackTransaction(
  params: PaystackInitParams
): Promise<PaystackInitResult> {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY || process.env.PAYMENT_SECRET_KEY || '').trim();
  if (!secretKey) {
    throw new Error('Online payment gateway is not configured. Add PAYSTACK_SECRET_KEY on the server or use Bank Transfer.');
  }

  const mode: InfraMode = secretKey.startsWith('sk_live_') ? 'live' : 'sandbox';
  const amountMinor = Math.round(Number(params.amountMajor) * 100);
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
    throw new Error('Invalid payment amount.');
  }

  const response = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: params.email,
      amount: amountMinor,
      currency: params.currency || 'NGN',
      reference: params.reference,
      callback_url: params.callbackUrl,
      metadata: params.metadata || {},
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.status || !payload?.data?.authorization_url) {
    throw new Error(payload?.message || `Paystack initialization failed (HTTP ${response.status}).`);
  }

  return {
    authorizationUrl: String(payload.data.authorization_url),
    accessCode: String(payload.data.access_code || ''),
    reference: String(payload.data.reference || params.reference),
    mode,
  };
}

export interface PaystackVerifyResult {
  verified: boolean;
  status: string;
  reference: string;
  amountMajor: number;
  currency: string;
  channel: string;
  paidAt: string | null;
  customerEmail: string;
  gatewayResponse: string;
  raw: Record<string, unknown>;
}

export async function verifyPaystackTransaction(reference: string): Promise<PaystackVerifyResult> {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY || process.env.PAYMENT_SECRET_KEY || '').trim();
  if (!secretKey) {
    throw new Error('Online payment gateway is not configured. Add PAYSTACK_SECRET_KEY on the server.');
  }

  const cleanRef = String(reference || '').trim();
  if (!cleanRef) {
    throw new Error('Missing payment reference.');
  }

  const response = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(cleanRef)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
    }
  );

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.status || !payload?.data) {
    throw new Error(payload?.message || `Paystack verification failed (HTTP ${response.status}).`);
  }

  const data = payload.data;
  const status = String(data.status || '').toLowerCase();

  return {
    verified: status === 'success',
    status,
    reference: String(data.reference || cleanRef),
    amountMajor: Number(data.amount || 0) / 100,
    currency: String(data.currency || 'NGN').toUpperCase(),
    channel: String(data.channel || 'unknown'),
    paidAt: data.paid_at ? String(data.paid_at) : null,
    customerEmail: String(data.customer?.email || ''),
    gatewayResponse: String(data.gateway_response || ''),
    raw: data,
  };
}

export function verifyPaystackWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY || process.env.PAYMENT_SECRET_KEY || '').trim();
  if (!secretKey || !signatureHeader) return false;
  const expected = crypto.createHmac('sha512', secretKey).update(rawBody).digest('hex');
  try {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHeader.trim(), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
