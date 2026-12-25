import { CartItem } from '../types/pluracore';

export function formatCurrency(amount: number, currency = 'NGN'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'NGN') {
    return `₦${safe.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function buildWhatsAppLink(phone: string, message?: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const text = encodeURIComponent(
    message ||
      'Hello Pluracore Business Solutions. I would like to make an enquiry about your services.'
  );
  return `https://wa.me/${digits}?text=${text}`;
}

export function buildMailtoLink(to: string, subject?: string, body?: string): string {
  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);
  const qs = params.toString().replace(/\+/g, '%20');
  return `mailto:${encodeURIComponent(to)}${qs ? `?${qs}` : ''}`;
}

export function generatePaymentReference(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `PLR-${datePart}-${suffix}`;
}

export function generateCertificateNumber(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  const yr = new Date().getFullYear();
  return `PLR-ACAD-${yr}-${num}`;
}

export function safeExternalUrl(url?: string): string {
  if (!url) return '#';
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return '#';
}

export function cartTotal(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
}

export function generateStudentId(): string {
  const yr = new Date().getFullYear();
  const num = Math.floor(1000 + Math.random() * 9000);
  return `PLR-STU-${yr}-${num}`;
}

export function generateStudentUsername(fullName: string): string {
  const clean = (fullName || 'student')
    .toLowerCase()
    .replace(/[^a-z\s]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join('.');
  const slug = clean || 'student';
  const digits = Math.floor(100 + Math.random() * 900);
  return `plr.${slug}.${digits}`;
}

export function generateTempAccessCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let part = '';
  for (let i = 0; i < 6; i++) {
    part += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PLR-${part}`;
}

export function generateDefaultStudentPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const pick = (pool: string, count: number) => {
    let out = '';
    for (let i = 0; i < count; i++) {
      out += pool[Math.floor(Math.random() * pool.length)];
    }
    return out;
  };
  return `Plr@${pick(upper, 2)}${pick(lower, 2)}${pick(digits, 3)}`;
}

export function gradeFromScore(score?: number): { grade: string; remark: string } {
  const val = Number(score);
  if (!Number.isFinite(val)) return { grade: '—', remark: 'In Progress' };
  if (val >= 85) return { grade: 'A (Distinction)', remark: 'Distinction' };
  if (val >= 75) return { grade: 'B+ (Upper Merit)', remark: 'Merit' };
  if (val >= 70) return { grade: 'B (Merit)', remark: 'Merit' };
  if (val >= 60) return { grade: 'C (Pass)', remark: 'Pass' };
  if (val >= 50) return { grade: 'D (Fair)', remark: 'Marginal Pass' };
  return { grade: 'F (Resubmission)', remark: 'Resubmission Required' };
}

export function generateStaffId(): string {
  const yr = new Date().getFullYear();
  const num = Math.floor(100 + Math.random() * 900);
  return `PLR-STF-${yr}-${num}`;
}

export function makeStaffEmailKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 120);
}

export function makeUsernameKey(username: string): string {
  return username
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
}
