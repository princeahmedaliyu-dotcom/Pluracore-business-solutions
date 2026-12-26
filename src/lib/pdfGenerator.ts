import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import {
  BusinessDoc,
  Certificate,
  CertificateTemplateConfig,
  Course,
  Enrollment,
  Order,
  PaymentAccount,
  ServiceItem,
  SiteSettings,
} from '../types/pluracore';
import { formatCurrency, formatDate, gradeFromScore } from './format';

export type PdfOutputMode = 'download' | 'blob';

export function buildCertificateVerificationUrl(code: string): string {
  const clean = (code || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://pluracore.com';
  return `${origin}/#/academy?verify=${encodeURIComponent(clean)}`;
}

export async function generateQrDataUrl(text: string): Promise<string | null> {
  try {
    return await QRCode.toDataURL(text, {
      width: 256,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#2E1065',
        light: '#FFFFFF',
      },
    });
  } catch {
    return null;
  }
}

export const BOOK_AUTHOR_NAME = 'ALIYU GENTLE AHMED';
export const LEAD_INSTRUCTOR_NAME = 'ALIYU GENTLE AHMED';
export const LEAD_INSTRUCTOR_TITLE = 'Director, Pluracore Digital Academy';
export const SAMPLE_STUDENT_ID = 'PLR-STU-2026-0001';
export const SAMPLE_CERTIFICATE_NUMBER = 'PLR-ACAD-2026-000101';

export function resolveBookAuthor(settings?: SiteSettings, override?: string): string {
  return (override && override.trim()) || (settings?.defaultBookAuthor && settings.defaultBookAuthor.trim()) || BOOK_AUTHOR_NAME;
}

export function resolveLeadInstructor(settings?: SiteSettings, override?: string): string {
  return (override && override.trim()) || (settings?.defaultLeadInstructor && settings.defaultLeadInstructor.trim()) || LEAD_INSTRUCTOR_NAME;
}

export function resolveLeadInstructorTitle(settings?: SiteSettings, override?: string): string {
  return (override && override.trim()) || (settings?.defaultLeadInstructorTitle && settings.defaultLeadInstructorTitle.trim()) || LEAD_INSTRUCTOR_TITLE;
}

export const DEFAULT_CERTIFICATE_TEMPLATE: Required<CertificateTemplateConfig> = {
  academyTitle: 'PLURACORE DIGITAL ACADEMY',
  completionTitle: 'Certificate of Completion',
  completionSubtitle: 'for successfully completing the academic curriculum, practical assignments, and evaluation in',
  participationTitle: 'Certificate of Participation',
  participationSubtitle: 'for active participation and professional engagement in the Pluracore Digital Academy program',
  signatory1Name: 'ALIYU GENTLE AHMED',
  signatory1Title: 'Owner & Founder, Pluracore Business Solutions',
  signatory2Name: 'ALIYU GENTLE AHMED',
  signatory2Title: 'Director, Pluracore Digital Academy',
  sealLabel: 'PLURACORE',
  verificationNote: 'Verify authenticity at Pluracore Business Solutions',
  gradingKeyNote: 'Grading Key:  85–100% A (Distinction)   |   75–84% B+ (Upper Merit)   |   70–74% B (Merit)   |   60–69% C (Pass)   |   50–59% D (Fair)   |   <50% F (Resubmission)',
};

export function buildSampleCertificate(
  certType: 'completion' | 'participation',
  courses: Course[],
  settings?: SiteSettings
): Certificate {
  const sampleCourse = courses[0];
  return {
    id: 'sample-reference-cert',
    certificateNumber: SAMPLE_CERTIFICATE_NUMBER,
    studentId: 'sample-reference-student',
    studentIdCode: SAMPLE_STUDENT_ID,
    studentName: 'Amina Bello',
    courseId: sampleCourse?.id || 'crs-web-design',
    courseTitle: sampleCourse?.title || 'Website Design and Development',
    certificateType: certType,
    duration: sampleCourse?.duration || '10 Weeks',
    grade: certType === 'participation' ? 'Active Participant' : 'Distinction (92%)',
    issuedBy: settings?.certificateTemplate?.signatory2Name || 'Aliyu Gentle Ahmed',
    issuedAt: new Date().toISOString(),
  };
}

export function buildSampleTranscriptEnrollment(
  courses: Course[],
  settings?: SiteSettings
): { enrollment: Enrollment; course: Course | undefined } {
  const sampleCourse = courses[0];
  const moduleScores: Record<string, number> = {};
  (sampleCourse?.modules || []).forEach((m, i) => {
    moduleScores[m.id] = [94, 88, 91, 90, 95, 87, 92, 89, 93, 96][i % 10];
  });
  const now = new Date().toISOString();
  return {
    course: sampleCourse,
    enrollment: {
      id: 'sample-reference-enr',
      studentId: 'sample-reference-student',
      studentIdCode: SAMPLE_STUDENT_ID,
      studentUsername: 'plr.amina.bello.101',
      studentName: 'Amina Bello',
      studentEmail: 'sample.student@pluracore.com',
      courseId: sampleCourse?.id || 'crs-web-design',
      courseTitle: sampleCourse?.title || 'Website Design and Development',
      status: 'approved',
      feeVerified: true,
      learningMode: 'Online Live',
      completedModules: (sampleCourse?.modules || []).map((m) => m.id),
      moduleScores,
      progressPercent: 100,
      examScore: 92,
      instructorFeedback:
        'SAMPLE REFERENCE RECORD — Demonstrates how verified module scores, Student ID, Certificate No., grading scale, and executive signatures appear on an official Pluracore Digital Academy transcript.',
      approvedBy: settings?.certificateTemplate?.signatory1Name || BOOK_AUTHOR_NAME,
      createdAt: now,
      updatedAt: now,
    },
  };
}

function resolveTemplate(settings: SiteSettings): Required<CertificateTemplateConfig> {
  const custom = settings.certificateTemplate || {};
  return {
    academyTitle: custom.academyTitle?.trim() || DEFAULT_CERTIFICATE_TEMPLATE.academyTitle,
    completionTitle: custom.completionTitle?.trim() || DEFAULT_CERTIFICATE_TEMPLATE.completionTitle,
    completionSubtitle: custom.completionSubtitle?.trim() || DEFAULT_CERTIFICATE_TEMPLATE.completionSubtitle,
    participationTitle: custom.participationTitle?.trim() || DEFAULT_CERTIFICATE_TEMPLATE.participationTitle,
    participationSubtitle: custom.participationSubtitle?.trim() || DEFAULT_CERTIFICATE_TEMPLATE.participationSubtitle,
    signatory1Name: custom.signatory1Name?.trim() || DEFAULT_CERTIFICATE_TEMPLATE.signatory1Name,
    signatory1Title: custom.signatory1Title?.trim() || DEFAULT_CERTIFICATE_TEMPLATE.signatory1Title,
    signatory2Name: custom.signatory2Name?.trim() || DEFAULT_CERTIFICATE_TEMPLATE.signatory2Name,
    signatory2Title: custom.signatory2Title?.trim() || DEFAULT_CERTIFICATE_TEMPLATE.signatory2Title,
    sealLabel: custom.sealLabel?.trim() || DEFAULT_CERTIFICATE_TEMPLATE.sealLabel,
    verificationNote: custom.verificationNote?.trim() || DEFAULT_CERTIFICATE_TEMPLATE.verificationNote,
    gradingKeyNote: custom.gradingKeyNote?.trim() || DEFAULT_CERTIFICATE_TEMPLATE.gradingKeyNote,
  };
}

function finalizePdf(doc: jsPDF, filename: string, output: PdfOutputMode = 'download'): Blob | void {
  if (output === 'blob') {
    return doc.output('blob');
  }
  doc.save(filename);
}

const ROYAL: [number, number, number] = [76, 29, 149]; // #4C1D95
const ROYAL_DARK: [number, number, number] = [46, 16, 101]; // #2E1065
const NAVY: [number, number, number] = [15, 23, 42]; // #0F172A
const GOLD: [number, number, number] = [201, 162, 75]; // #C9A24B
const SLATE: [number, number, number] = [39, 39, 42];
const MUTED: [number, number, number] = [100, 100, 110];
const SOFT_BG: [number, number, number] = [245, 243, 255];

async function loadLogoDataUrl(url?: string): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function drawSafeLogo(doc: jsPDF, dataUrl: string | null, x: number, y: number, w: number, h: number) {
  if (!dataUrl) return;
  try {
    const fmt = dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x - 1.5, y - 1.5, w + 3, h + 3, 2, 2, 'F');
    doc.addImage(dataUrl, fmt, x, y, w, h, undefined, 'FAST');
  } catch {
    // Graceful skip if image format fails
  }
}

function drawPageChrome(doc: jsPDF, title: string, settings: SiteSettings, pageNum: number, totalPages?: number) {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  // Header strip
  doc.setFillColor(...ROYAL);
  doc.rect(0, 0, w, 10, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 10, w, 1.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...ROYAL);
  doc.text(settings.companyName.toUpperCase(), 16, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(title, w - 16, 19, { align: 'right' });

  doc.setDrawColor(225, 222, 236);
  doc.setLineWidth(0.3);
  doc.line(16, 22, w - 16, 22);

  // Footer
  doc.line(16, h - 16, w - 16, h - 16);
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text(`${settings.tagline}  |  ${settings.officialEmail}  |  ${settings.whatsappNumber}`, 16, h - 10);
  const pgLabel = totalPages ? `Page ${pageNum} of ${totalPages}` : `Page ${pageNum}`;
  doc.text(pgLabel, w - 16, h - 10, { align: 'right' });
}

export function downloadInvoicePdf(order: Order, settings: SiteSettings, accounts: PaymentAccount[], output: PdfOutputMode = 'download'): Blob | void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(...ROYAL);
  doc.rect(0, 0, w, 34, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 34, w, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(settings.companyName, 16, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(settings.tagline, 16, 23);
  doc.text(`${settings.officialEmail}  ·  ${settings.whatsappNumber}`, 16, 29);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('INVOICE', w - 16, 18, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Ref: ${order.paymentReference}`, w - 16, 25, { align: 'right' });
  doc.text(`Date: ${formatDate(order.createdAt)}`, w - 16, 30, { align: 'right' });

  doc.setTextColor(...SLATE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Billed To:', 16, 48);
  doc.setFont('helvetica', 'normal');
  doc.text(order.customerName, 16, 54);
  doc.text(order.customerEmail, 16, 59);

  doc.setFont('helvetica', 'bold');
  doc.text('Payment Status:', w - 16, 48, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...ROYAL);
  doc.text(order.status.replace(/_/g, ' ').toUpperCase(), w - 16, 54, { align: 'right' });

  autoTable(doc, {
    startY: 68,
    head: [['Item Description', 'Type', 'Amount']],
    body: order.items.map((item) => [
      `${item.title}${item.subtitle ? `\n${item.subtitle}` : ''}`,
      item.kind.toUpperCase(),
      formatCurrency(item.price, order.currency),
    ]),
    foot: [['Total Payable', '', formatCurrency(order.totalAmount, order.currency)]],
    theme: 'striped',
    headStyles: { fillColor: ROYAL, textColor: 255, fontSize: 9.5 },
    footStyles: { fillColor: SOFT_BG, textColor: ROYAL_DARK, fontStyle: 'bold', fontSize: 10 },
    styles: { fontSize: 9, cellPadding: 4 },
    columnStyles: { 2: { halign: 'right' } },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 120) + 12;

  doc.setFillColor(...SOFT_BG);
  doc.roundedRect(16, finalY, w - 32, 48, 2, 2, 'F');
  doc.setTextColor(...ROYAL_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Official Bank Transfer Destinations (Account Holder: AHMED ALIYU GENTLE)', 22, finalY + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...SLATE);
  accounts.filter((a) => a.active).slice(0, 3).forEach((acc, idx) => {
    const y = finalY + 18 + idx * 9;
    doc.text(`${idx + 1}. ${acc.bankName}  —  Account Number: ${acc.accountNumber}  —  ${acc.accountName}`, 22, y);
  });

  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(
    `Include Payment Reference ${order.paymentReference} in your transfer narration and upload your receipt inside the Customer Portal for verification.`,
    22,
    finalY + 44
  );

  return finalizePdf(doc, `Pluracore-Invoice-${order.paymentReference}.pdf`, output);
}

export function downloadReceiptPdf(order: Order, settings: SiteSettings, output: PdfOutputMode = 'download'): Blob | void {
  if (!['verified', 'in_progress', 'completed'].includes(order.status)) {
    throw new Error('Official receipts can only be issued after payment verification.');
  }
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(...ROYAL_DARK);
  doc.rect(0, 0, w, 38, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 38, w, 2.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.text('OFFICIAL PAYMENT RECEIPT', 16, 17);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(settings.companyName, 16, 25);
  doc.setFontSize(8.5);
  doc.text(`${settings.officialEmail}  ·  ${settings.whatsappNumber}`, 16, 31);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('VERIFIED & PAID', w - 16, 20, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Reference: ${order.paymentReference}`, w - 16, 27, { align: 'right' });
  doc.text(`Tx Ref: ${order.transactionRef || 'Verified Manual Transfer'}`, w - 16, 32, { align: 'right' });

  doc.setTextColor(...SLATE);
  doc.setFontSize(10);
  doc.text(`Received From: ${order.customerName} (${order.customerEmail})`, 16, 54);
  doc.text(`Payment Bank: ${order.selectedBankName || 'Official Account'} — ${order.selectedAccountNumber || ''}`, 16, 61);
  doc.text(`Verified Date: ${formatDate(order.updatedAt || order.createdAt)}`, 16, 68);

  autoTable(doc, {
    startY: 78,
    head: [['Description', 'Category', 'Amount Paid']],
    body: order.items.map((item) => [
      `${item.title}${item.subtitle ? ` (${item.subtitle})` : ''}`,
      item.kind.toUpperCase(),
      formatCurrency(item.price, order.currency),
    ]),
    foot: [['Total Verified Amount', '', formatCurrency(order.totalAmount, order.currency)]],
    theme: 'grid',
    headStyles: { fillColor: ROYAL, textColor: 255 },
    footStyles: { fillColor: SOFT_BG, textColor: ROYAL_DARK, fontStyle: 'bold' },
    columnStyles: { 2: { halign: 'right' } },
  });

  const fy = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 140) + 18;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text('This receipt confirms that Pluracore Business Solutions has verified funds received in its official account.', 16, fy);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...ROYAL_DARK);
  doc.text('Authorized Verification — Pluracore Finance Office', 16, fy + 16);

  return finalizePdf(doc, `Pluracore-Receipt-${order.paymentReference}.pdf`, output);
}

export function downloadQuotationPdf(bdoc: BusinessDoc, settings: SiteSettings, output: PdfOutputMode = 'download'): Blob | void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  drawPageChrome(doc, `${bdoc.docType.toUpperCase()} — ${bdoc.reference}`, settings, 1, 1);

  doc.setTextColor(...ROYAL_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(bdoc.docType.toUpperCase(), 16, 40);
  doc.setFontSize(12);
  doc.setTextColor(...SLATE);
  doc.text(bdoc.title, 16, 49);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...MUTED);
  doc.text(`Prepared for: ${bdoc.clientName} (${bdoc.clientEmail || 'Client'})`, 16, 58);
  doc.text(`Reference: ${bdoc.reference}  ·  Date: ${formatDate(bdoc.createdAt)}`, 16, 64);

  if (bdoc.lineItems && bdoc.lineItems.length > 0) {
    autoTable(doc, {
      startY: 74,
      head: [['Description', 'Qty', 'Unit Price', 'Line Total']],
      body: bdoc.lineItems.map((li) => [
        li.description,
        String(li.qty),
        formatCurrency(li.unitPrice),
        formatCurrency(li.qty * li.unitPrice),
      ]),
      foot: [['Total', '', '', formatCurrency(bdoc.totalAmount)]],
      headStyles: { fillColor: ROYAL, textColor: 255 },
      footStyles: { fillColor: SOFT_BG, textColor: ROYAL_DARK, fontStyle: 'bold' },
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
    });
  }

  const startNotes = bdoc.lineItems && bdoc.lineItems.length > 0
    ? ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 120) + 14
    : 76;

  doc.setTextColor(...SLATE);
  doc.setFontSize(10);
  const split = doc.splitTextToSize(bdoc.notes || '', w - 32);
  doc.text(split, 16, startNotes);

  return finalizePdf(doc, `Pluracore-${bdoc.docType}-${bdoc.reference}.pdf`, output);
}

export async function downloadCertificatePdf(cert: Certificate, settings: SiteSettings, output: PdfOutputMode = 'download'): Promise<Blob | void> {
  const logoData = await loadLogoDataUrl(settings.logoUrl);
  const verifyCode =
    cert.id && !cert.id.startsWith('sample-') && cert.id !== 'preview-sample'
      ? cert.id
      : cert.certificateNumber;
  const verifyUrl = buildCertificateVerificationUrl(verifyCode);
  const qrDataUrl = await generateQrDataUrl(verifyUrl);
  const tpl = resolveTemplate(settings);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const isParticipation = cert.certificateType === 'participation';

  // Background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, w, h, 'F');

  // Subtle decorative side bands
  doc.setFillColor(250, 249, 255);
  doc.rect(14, 14, w - 28, h - 28, 'F');

  // Royal Purple, Navy & Gold layered borders
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(4.5);
  doc.rect(7.5, 7.5, w - 15, h - 15);
  doc.setDrawColor(...ROYAL);
  doc.setLineWidth(2);
  doc.rect(12, 12, w - 24, h - 24);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.9);
  doc.rect(15.5, 15.5, w - 31, h - 31);

  // Corner ribbons
  doc.setFillColor(...ROYAL);
  doc.triangle(7.5, 7.5, 48, 7.5, 7.5, 48, 'F');
  doc.triangle(w - 7.5, h - 7.5, w - 48, h - 7.5, w - 7.5, h - 48, 'F');
  doc.setFillColor(...NAVY);
  doc.triangle(w - 7.5, 7.5, w - 34, 7.5, w - 7.5, 34, 'F');
  doc.triangle(7.5, h - 7.5, 34, h - 7.5, 7.5, h - 34, 'F');
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(1.1);
  doc.line(7.5, 48, 48, 7.5);
  doc.line(w - 48, h - 7.5, w - 7.5, h - 48);

  // Official Logo top center
  if (logoData) {
    drawSafeLogo(doc, logoData, w / 2 - 12, 20, 24, 24);
  }

  doc.setTextColor(...ROYAL);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(tpl.academyTitle.toUpperCase(), w / 2, logoData ? 51 : 34, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(`${settings.companyName.toUpperCase()}  ·  ${settings.tagline}`, w / 2, logoData ? 57 : 40, { align: 'center' });

  doc.setTextColor(...NAVY);
  doc.setFont('times', 'bold');
  doc.setFontSize(34);
  doc.text(
    isParticipation ? tpl.participationTitle : tpl.completionTitle,
    w / 2,
    logoData ? 75 : 64,
    { align: 'center' }
  );

  // Gold ornament bar
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(1);
  doc.line(w / 2 - 36, logoData ? 79 : 68, w / 2 + 36, logoData ? 79 : 68);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...MUTED);
  doc.text('This is proudly awarded to', w / 2, logoData ? 90 : 81, { align: 'center' });

  doc.setFont('times', 'bold');
  doc.setFontSize(31);
  doc.setTextColor(...ROYAL_DARK);
  doc.text(cert.studentName, w / 2, logoData ? 105 : 98, { align: 'center' });

  // Always display distinct Student ID and Certificate No. clearly
  const idParts = [
    `Student ID: ${cert.studentIdCode || 'PLR-STU-VERIFIED'}`,
    `Certificate No.: ${cert.certificateNumber}`,
  ];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text(idParts.join('     |     '), w / 2, logoData ? 112 : 105, { align: 'center' });

  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.7);
  doc.line(w / 2 - 78, logoData ? 116 : 109, w / 2 + 78, logoData ? 116 : 109);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(...MUTED);
  doc.text(
    isParticipation ? tpl.participationSubtitle : tpl.completionSubtitle,
    w / 2,
    logoData ? 126 : 120,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19.5);
  doc.setTextColor(...ROYAL);
  doc.text(cert.courseTitle, w / 2, logoData ? 138 : 133, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE);
  const metaParts = [
    `Standing: ${cert.grade}`,
    cert.duration ? `Duration: ${cert.duration}` : null,
    `Issued: ${formatDate(cert.issuedAt)}`,
    `Cert. Ref: ${cert.certificateNumber}`,
  ].filter(Boolean);
  doc.text(metaParts.join('    ·    '), w / 2, logoData ? 148 : 145, { align: 'center' });

  // Center official gold-purple seal
  const sealX = w / 2;
  const sealY = 171;
  doc.setFillColor(...GOLD);
  doc.circle(sealX, sealY, 12.5, 'F');
  doc.setFillColor(...ROYAL);
  doc.circle(sealX, sealY, 10.2, 'F');
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.4);
  doc.circle(sealX, sealY, 8.6, 'S');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.5);
  doc.text('OFFICIAL', sealX, sealY - 1.5, { align: 'center' });
  doc.text('VERIFIED', sealX, sealY + 1.5, { align: 'center' });
  doc.text(tpl.sealLabel.toUpperCase().slice(0, 12), sealX, sealY + 4.2, { align: 'center' });

  // Scannable QR Authentication Barcode Card (links back to Academic Management Registry)
  const qrBoxX = 21;
  const qrBoxY = 150;
  const qrBoxW = 29;
  const qrBoxH = 36;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.5);
  doc.roundedRect(qrBoxX, qrBoxY, qrBoxW, qrBoxH, 1.5, 1.5, 'FD');
  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', qrBoxX + 3.5, qrBoxY + 2.2, 22, 22);
      doc.link(qrBoxX, qrBoxY, qrBoxW, qrBoxH, { url: verifyUrl });
    } catch {
      // Ignore image render error cleanly
    }
  }
  doc.setTextColor(...ROYAL_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.9);
  doc.text('SCAN TO AUTHENTICATE', qrBoxX + qrBoxW / 2, qrBoxY + 27, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4.3);
  doc.setTextColor(...MUTED);
  doc.text('Academic Mgmt Verification', qrBoxX + qrBoxW / 2, qrBoxY + 30.2, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.5);
  doc.setTextColor(...NAVY);
  doc.text(cert.certificateNumber.slice(0, 22), qrBoxX + qrBoxW / 2, qrBoxY + 33.4, { align: 'center' });

  // Signatures (balanced symmetrically around the center gold seal)
  doc.setDrawColor(160, 160, 180);
  doc.setLineWidth(0.4);
  doc.line(58, 173, 120, 173);
  doc.line(w - 114, 173, w - 52, 173);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text(tpl.signatory1Name, 89, 179, { align: 'center' });
  doc.text(cert.issuedBy || tpl.signatory2Name, w - 83, 179, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(tpl.signatory1Title, 89, 184, { align: 'center' });
  doc.text(tpl.signatory2Title, w - 83, 184, { align: 'center' });

  doc.setFontSize(7.2);
  doc.text(
    `Auth Ref: ${verifyCode}  ·  ${tpl.verificationNote}  ·  ${settings.officialEmail}  ·  ${settings.whatsappNumber}`,
    w / 2,
    191,
    { align: 'center' }
  );

  if (cert.id.startsWith('sample-') || cert.id === 'preview-sample') {
    doc.setFillColor(201, 162, 75);
    doc.roundedRect(w - 64, 18, 44, 8, 1.5, 1.5, 'F');
    doc.setTextColor(26, 10, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text('SAMPLE REFERENCE', w - 42, 23.2, { align: 'center' });
  }

  return finalizePdf(doc, `Pluracore-${isParticipation ? 'Participation' : 'Certificate'}-${cert.certificateNumber}.pdf`, output);
}

export async function downloadTranscriptPdf(
  enrollment: Enrollment,
  course: Course | undefined,
  settings: SiteSettings,
  certNumber?: string,
  output: PdfOutputMode = 'download'
): Promise<Blob | void> {
  const logoData = await loadLogoDataUrl(settings.logoUrl);
  const transcriptVerifyCode = certNumber || enrollment.certificateId || enrollment.studentIdCode || enrollment.id;
  const transcriptVerifyUrl = buildCertificateVerificationUrl(transcriptVerifyCode);
  const qrDataUrl = await generateQrDataUrl(transcriptVerifyUrl);
  const tpl = resolveTemplate(settings);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();

  // Header band
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, w, 34, 'F');
  doc.setFillColor(...ROYAL);
  doc.rect(0, 0, w * 0.48, 34, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 34, w, 2, 'F');

  if (logoData) {
    drawSafeLogo(doc, logoData, 16, 7, 20, 20);
  }

  const textStartX = logoData ? 41 : 16;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(tpl.academyTitle.toUpperCase(), textStartX, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(232, 224, 255);
  doc.text(`${settings.companyName}  ·  Official Academic Transcript`, textStartX, 22);
  doc.text(`${settings.officialEmail}  ·  ${settings.whatsappNumber}`, textStartX, 27.5);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('ACADEMIC TRANSCRIPT', w - 16, 17, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(`Issued: ${formatDate(new Date().toISOString())}`, w - 16, 23, { align: 'right' });
  if (certNumber) {
    doc.text(`Certificate No.: ${certNumber}`, w - 16, 28, { align: 'right' });
  }

  // Student Information Box
  doc.setFillColor(...SOFT_BG);
  doc.setDrawColor(218, 212, 238);
  doc.roundedRect(16, 42, w - 32, 34, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...ROYAL_DARK);
  doc.text('STUDENT RECORD SUMMARY', 21, 49);

  doc.setFontSize(8.8);
  doc.setTextColor(...SLATE);
  doc.setFont('helvetica', 'bold');
  doc.text('Full Name:', 21, 56);
  doc.text('Student ID:', 21, 62);
  doc.text('Username:', 21, 68);
  doc.text('Email:', 110, 56);
  doc.text('Program:', 110, 62);
  doc.text('Study Mode:', 110, 68);

  doc.setFont('helvetica', 'normal');
  doc.text(enrollment.studentName || '—', 44, 56);
  doc.text(enrollment.studentIdCode || 'Pending Assignment', 44, 62);
  doc.text(enrollment.studentUsername || '—', 44, 68);
  doc.text(enrollment.studentEmail || '—', 132, 56);
  const progLabel = doc.splitTextToSize(enrollment.courseTitle || course?.title || '—', 58)[0];
  doc.text(progLabel, 132, 62);
  doc.text(enrollment.learningMode || 'Online / Hybrid', 132, 68);

  // Module Breakdown Table
  const modules = course?.modules || [];
  const moduleScores = enrollment.moduleScores || {};
  const completedSet = new Set(enrollment.completedModules || []);
  let scoredSum = 0;
  let scoredCount = 0;

  const bodyRows = modules.map((m, idx) => {
    const rawScore = moduleScores[m.id];
    const hasScore = typeof rawScore === 'number' && Number.isFinite(rawScore);
    const derivedScore = hasScore ? rawScore : completedSet.has(m.id) ? (enrollment.examScore ?? 75) : undefined;
    if (typeof derivedScore === 'number' && Number.isFinite(derivedScore)) {
      scoredSum += derivedScore;
      scoredCount++;
    }
    const { grade, remark } = gradeFromScore(derivedScore);
    return [
      `M${String(idx + 1).padStart(2, '0')}`,
      m.title,
      `${m.durationMinutes || 60} min`,
      completedSet.has(m.id) ? 'Completed' : 'In Progress',
      typeof derivedScore === 'number' ? `${derivedScore}%` : '—',
      grade === '—' ? remark : grade,
    ];
  });

  // Add Capstone / Final Exam row
  const examScore = typeof enrollment.examScore === 'number' ? enrollment.examScore : undefined;
  const finalAvg = typeof examScore === 'number'
    ? examScore
    : scoredCount > 0
      ? Math.round(scoredSum / scoredCount)
      : undefined;
  const finalStanding = gradeFromScore(finalAvg);

  bodyRows.push([
    'EXM',
    'Final Practical Examination & Capstone Evaluation',
    course?.duration || 'Final',
    typeof examScore === 'number' ? 'Evaluated' : 'Pending',
    typeof examScore === 'number' ? `${examScore}%` : '—',
    typeof examScore === 'number' ? gradeFromScore(examScore).grade : 'Pending',
  ]);

  autoTable(doc, {
    startY: 83,
    head: [['Code', 'Module / Assessment Title', 'Unit', 'Status', 'Score', 'Grade / Remark']],
    body: bodyRows,
    theme: 'striped',
    headStyles: { fillColor: ROYAL, textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8.2, cellPadding: 2.8, textColor: SLATE },
    columnStyles: {
      0: { cellWidth: 14, fontStyle: 'bold' },
      2: { cellWidth: 18, halign: 'center' },
      3: { cellWidth: 22, halign: 'center' },
      4: { cellWidth: 16, halign: 'right', fontStyle: 'bold' },
      5: { cellWidth: 34 },
    },
  });

  const fy = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 180) + 10;

  // Overall GPA / Standing Bar
  doc.setFillColor(...NAVY);
  doc.roundedRect(16, fy, w - 32, 24, 2, 2, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(16, fy, 4, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('OVERALL ACADEMIC STANDING', 25, fy + 8);
  doc.setFontSize(12);
  doc.setTextColor(255, 234, 173);
  doc.text(
    typeof finalAvg === 'number' ? `${finalAvg}%  —  ${finalStanding.grade}` : 'Evaluation In Progress',
    25,
    fy + 17
  );

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Course Progress: ${enrollment.progressPercent}%`, w - 22, fy + 9, { align: 'right' });
  doc.text(
    `Fee Verification: ${enrollment.feeVerified ? 'VERIFIED' : 'PENDING'}`,
    w - 22,
    fy + 17,
    { align: 'right' }
  );

  // Remarks
  const ry = fy + 32;
  doc.setTextColor(...ROYAL_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Faculty & Management Remarks', 16, ry);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...SLATE);
  const remarkText = enrollment.instructorFeedback ||
    `This official transcript reflects verified academic records maintained by Pluracore Digital Academy for ${enrollment.studentName}.`;
  doc.text(doc.splitTextToSize(remarkText, w - 32), 16, ry + 6);

  // Grading key (wrapped to stay clear of the QR authentication box)
  doc.setFontSize(7.3);
  doc.setTextColor(...MUTED);
  const keyLines = doc.splitTextToSize(tpl.gradingKeyNote, w - 68);
  doc.text(keyLines, 16, h - 49);
  doc.setFontSize(7);
  doc.setTextColor(...ROYAL_DARK);
  doc.setFont('helvetica', 'bold');
  doc.text(`Authentication Code: ${transcriptVerifyCode}`, 16, h - 39);

  // Scannable QR Authentication Barcode Card (links back to Academic Management Registry)
  const tQrW = 29;
  const tQrH = 33;
  const tQrX = w - 16 - tQrW;
  const tQrY = h - 67;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.5);
  doc.roundedRect(tQrX, tQrY, tQrW, tQrH, 1.5, 1.5, 'FD');
  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', tQrX + 4, tQrY + 2, 21, 21);
      doc.link(tQrX, tQrY, tQrW, tQrH, { url: transcriptVerifyUrl });
    } catch {
      // Ignore image render error cleanly
    }
  }
  doc.setTextColor(...ROYAL_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.8);
  doc.text('SCAN TO AUTHENTICATE', tQrX + tQrW / 2, tQrY + 25.8, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4.2);
  doc.setTextColor(...MUTED);
  doc.text('Academic Mgmt Registry', tQrX + tQrW / 2, tQrY + 28.8, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.3);
  doc.setTextColor(...NAVY);
  doc.text(String(transcriptVerifyCode).slice(0, 22), tQrX + tQrW / 2, tQrY + 31.6, { align: 'center' });

  // Signatures
  doc.setDrawColor(175, 175, 190);
  doc.line(18, h - 29, 86, h - 29);
  doc.line(w - 86, h - 29, w - 18, h - 29);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);
  doc.text(tpl.signatory1Name, 52, h - 24, { align: 'center' });
  doc.text(enrollment.approvedBy || tpl.signatory2Name, w - 52, h - 24, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...MUTED);
  doc.text(tpl.signatory1Title, 52, h - 19.5, { align: 'center' });
  doc.text(tpl.signatory2Title, w - 52, h - 19.5, { align: 'center' });

  doc.setDrawColor(225, 222, 236);
  doc.line(16, h - 14, w - 16, h - 14);
  doc.setFontSize(7.2);
  doc.text(
    `${settings.companyName}  ·  Official Record  ·  ${settings.officialEmail}  ·  ${settings.whatsappNumber}`,
    w / 2,
    h - 9,
    { align: 'center' }
  );

  if (enrollment.id.startsWith('sample-') || enrollment.id === 'preview-enr') {
    doc.setFillColor(201, 162, 75);
    doc.roundedRect(w - 58, 36.8, 42, 4.5, 1, 1, 'F');
    doc.setTextColor(26, 10, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.text('SAMPLE REFERENCE', w - 37, 40, { align: 'center' });
  }

  const fileTag = enrollment.studentIdCode || enrollment.studentName.replace(/[^a-zA-Z0-9]+/g, '-');
  return finalizePdf(doc, `Pluracore-Transcript-${fileTag}.pdf`, output);
}

export async function downloadServiceDeliveryKitPdf(service: ServiceItem, settings: SiteSettings, output: PdfOutputMode = 'download'): Promise<Blob | void> {
  const logoData = await loadLogoDataUrl(settings.logoUrl);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const totalPages = 3;

  // Page 1: Internal Execution Kit Cover & SOP Brief
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, w, 46, 'F');
  doc.setFillColor(...ROYAL);
  doc.rect(0, 0, w * 0.55, 46, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 46, w, 2.2, 'F');

  if (logoData) drawSafeLogo(doc, logoData, 16, 11, 24, 24);
  const tx = logoData ? 46 : 16;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('INTERNAL MANAGEMENT EXECUTION KIT  ·  STANDARD OPERATING PROCEDURE', tx, 18);
  doc.setFontSize(18);
  const titleLines = doc.splitTextToSize(service.title, w - tx - 16);
  doc.text(titleLines, tx, 27);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(232, 224, 255);
  doc.text(`${service.category}  ·  Est. Delivery: ${service.deliveryTime}  ·  Standard Fee: ${formatCurrency(service.price, service.currency)}`, tx, 38);
  doc.setFontSize(7.5);
  doc.text(`Author: ${resolveBookAuthor(settings)}  ·  Lead Instructor: ${resolveLeadInstructor(settings)}`, tx, 43);

  doc.setTextColor(...ROYAL_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('1. Service Scope & Core Deliverables', 16, 62);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE);
  const descLines = doc.splitTextToSize(service.fullDescription || service.shortDescription, w - 32);
  doc.text(descLines, 16, 70);

  let y = 70 + descLines.length * 5.2 + 6;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...ROYAL);
  doc.text('Agreed Client Deliverables:', 16, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE);
  (service.deliverables || []).forEach((d) => {
    doc.text(`•  ${d}`, 20, y);
    y += 5.5;
  });

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...ROYAL_DARK);
  doc.setFontSize(12);
  doc.text('2. Required Execution Materials & Assets', 16, y);
  y += 6;
  const materials = service.executionMaterials?.length
    ? service.executionMaterials
    : [
        'Client Intake & Discovery Questionnaire',
        'Pluracore Branded Proposal / Scope Confirmation Sheet',
        'Working Project Folder & Versioned Template Files',
        'Quality Assurance (QA) Pre-Delivery Audit Checklist',
        'Client Handover & Sign-Off Summary Document',
      ];
  autoTable(doc, {
    startY: y,
    head: [['#', 'Required Material / Working Asset', 'Ready']],
    body: materials.map((m, i) => [String(i + 1), m, '[   ]']),
    headStyles: { fillColor: ROYAL, textColor: 255, fontSize: 8.8 },
    styles: { fontSize: 8.8, cellPadding: 3 },
    columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 2: { cellWidth: 18, halign: 'center' } },
  });

  // Page 2: 5-Phase Execution Workflow & Intake Questions
  doc.addPage();
  drawPageChrome(doc, `${service.title} — Execution SOP`, settings, 2, totalPages);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...ROYAL_DARK);
  doc.text('3. Client Discovery / Intake Questions', 16, 36);
  const questions = service.intakeQuestions?.length
    ? service.intakeQuestions
    : [
        'What is the primary business goal and target audience for this project?',
        'Do you have existing branding assets (logo, color palette, copy, or reference sites)?',
        'What is your target launch or delivery deadline and key stakeholder contact?',
        'Are there specific compliance, language, regional, or technical constraints?',
        'What measurable outcome will define a successful handover for your team?',
      ];
  autoTable(doc, {
    startY: 42,
    head: [['#', 'Discovery Question', 'Client Response Notes']],
    body: questions.map((q, i) => [String(i + 1), q, '']),
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8.8 },
    styles: { fontSize: 8.5, cellPadding: 4, minCellHeight: 14 },
    columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 2: { cellWidth: 68 } },
  });

  const wfY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 120) + 12;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...ROYAL_DARK);
  doc.text('4. Five-Phase Professional Delivery Workflow', 16, wfY);
  autoTable(doc, {
    startY: wfY + 6,
    head: [['Phase', 'Owner', 'Core Activities', 'Exit Gate']],
    body: [
      ['1. Kickoff & Intake', 'Account Lead', 'Verify payment, confirm scope brief, gather client assets', 'Signed scope note'],
      ['2. Architecture & Draft', 'Specialist', 'Structure deliverable skeleton using Pluracore templates', 'Internal lead check'],
      ['3. Core Production', 'Delivery Team', 'Execute full deliverables to corporate standard', 'Complete v1 build'],
      ['4. QA & Verification', 'QA Reviewer', 'Audit accuracy, branding, security, links & mobile/print view', 'All checklist items pass'],
      ['5. Handover & Support', 'Management', 'Deliver files, run walkthrough, archive backup & issue receipt', 'Client sign-off logged'],
    ],
    headStyles: { fillColor: ROYAL, textColor: 255, fontSize: 8.6 },
    styles: { fontSize: 8.4, cellPadding: 3.4 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 32 }, 1: { cellWidth: 26 } },
  });

  // Page 3: QA Checklist, SOP Notes & Sign-Off
  doc.addPage();
  drawPageChrome(doc, `${service.title} — QA & Handover`, settings, 3, totalPages);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...ROYAL_DARK);
  doc.text('5. Quality Assurance (QA) Acceptance Checklist', 16, 36);
  const qaItems = service.deliveryChecklist?.length
    ? service.deliveryChecklist
    : [
        'Payment verified inside Management Portal before work started',
        'All client deliverables match the official service description',
        'Official Pluracore branding, formatting, and naming standards applied',
        'Spell-check, accuracy check, and link/file integrity tests passed',
        'Sensitive credentials transmitted securely (never stored in public sheets)',
        'Final version archived in internal project folder',
        'Client walkthrough completed and handover receipt issued',
      ];
  autoTable(doc, {
    startY: 42,
    head: [['Check', 'Quality Gate Item', 'Reviewer Initials']],
    body: qaItems.map((item) => ['[   ]', item, '']),
    headStyles: { fillColor: ROYAL, textColor: 255, fontSize: 8.8 },
    styles: { fontSize: 8.8, cellPadding: 3.5 },
    columnStyles: { 0: { cellWidth: 16, halign: 'center' }, 2: { cellWidth: 30 } },
  });

  let sy = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 130) + 12;
  if (service.sopNotes || service.resourceUrl) {
    doc.setFillColor(...SOFT_BG);
    doc.roundedRect(16, sy, w - 32, 34, 2, 2, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...ROYAL_DARK);
    doc.text('Management SOP Notes & Reference Link', 22, sy + 8);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.8); doc.setTextColor(...SLATE);
    if (service.sopNotes) {
      doc.text(doc.splitTextToSize(service.sopNotes, w - 44), 22, sy + 15);
    }
    if (service.resourceUrl) {
      doc.setTextColor(...ROYAL);
      doc.text(`Reference Material: ${service.resourceUrl}`, 22, sy + 28);
    }
    sy += 42;
  }

  doc.setDrawColor(190, 185, 210);
  doc.roundedRect(16, Math.min(sy, h - 66), w - 32, 38, 2, 2, 'S');
  const boxY = Math.min(sy, h - 66);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...NAVY);
  doc.text('Project Delivery Sign-Off', 22, boxY + 9);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.8); doc.setTextColor(...MUTED);
  doc.text('Assigned Staff / Lead: ________________________    Date: ____________', 22, boxY + 20);
  doc.text('Management Approval:   ________________________    Date: ____________', 22, boxY + 30);

  return finalizePdf(doc, `Pluracore-Execution-Kit-${service.title.replace(/[^a-zA-Z0-9]+/g, '-')}.pdf`, output);
}

// Substantive 52-page structured course textbook generator (distinct curriculum, tutorials, labs, assessments)
export function downloadCourseTextbookPdf(course: Course, settings: SiteSettings, output: PdfOutputMode = 'download'): Blob | void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const chapters = course.modules.slice(0, 10);
  const totalPages = 4 + chapters.length * 4 + 4 + 1; // Cover + Copyright + TOC + Intro + (10*4=40) + Capstone/Assessments/Glossary/Refs + Closing = 53? Let's compute exact total!
  const exactTotal = 4 + chapters.length * 4 + 6; // = 50 pages minimum (with 10 modules => 50 pages!)

  const writeWrapped = (text: string, x: number, y: number, maxW: number, lineH = 5.6) => {
    const lines = doc.splitTextToSize(text, maxW);
    doc.text(lines, x, y);
    return y + lines.length * lineH;
  };

  // Page 1: Official Cover
  doc.setFillColor(...ROYAL_DARK);
  doc.rect(0, 0, w, h, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 0, 10, h, 'F');
  doc.setFillColor(...ROYAL);
  doc.rect(10, 40, w - 10, 118, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('PLURACORE DIGITAL ACADEMY  ·  OFFICIAL COURSE TEXTBOOK', 24, 58);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  const titleLines = doc.splitTextToSize(course.title, w - 48);
  doc.text(titleLines, 24, 82);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(232, 224, 255);
  writeWrapped(course.summary, 24, 118, w - 50, 6.2);

  doc.setDrawColor(...GOLD);
  doc.setLineWidth(1);
  doc.line(24, 178, w - 24, 178);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  const effectiveAuthor = resolveBookAuthor(settings, course.bookAuthor);
  const effectiveInstructor = resolveLeadInstructor(settings, course.instructorName);
  const effectiveInstructorTitle = resolveLeadInstructorTitle(settings, course.instructorTitle);

  doc.text(`Track: ${course.category}`, 24, 192);
  doc.text(`Level: ${course.level}  ·  Duration: ${course.duration}  ·  ${exactTotal} Pages`, 24, 200);
  doc.text(`Book Author: ${effectiveAuthor}`, 24, 208);
  doc.text(`Lead Instructor: ${effectiveInstructor} (${effectiveInstructorTitle})`, 24, 216);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(220, 212, 245);
  doc.text(`${settings.companyName}`, 24, 260);
  doc.text(`${settings.tagline}`, 24, 266);
  doc.text(`${settings.officialEmail}  ·  ${settings.whatsappNumber}`, 24, 272);

  let p = 1;

  // Page 2: Publication & Academic Guide
  doc.addPage(); p++;
  drawPageChrome(doc, `${course.title} — Publication Info`, settings, p, exactTotal);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(...ROYAL_DARK);
  doc.text('Publication Information & Academic Notice', 16, 38);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(...SLATE);
  let y = 52;
  y = writeWrapped(`This comprehensive ${exactTotal}-page study manual is published by ${settings.companyName} for registered students of Pluracore Digital Academy enrolled in ${course.title}.`, 16, y, w - 32);
  y += 6;
  y = writeWrapped(`Edition: 2026 Academic Release  ·  Category: ${course.category}  ·  Level: ${course.level}\nAuthor: ${effectiveAuthor}\nLead Instructor: ${effectiveInstructor}, ${effectiveInstructorTitle}\nOfficial Enquiries: ${settings.officialEmail}\nStudent Support (WhatsApp): ${settings.whatsappNumber}`, 16, y, w - 32, 6.2);
  y += 10;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...ROYAL);
  doc.text('How to Use This Manual', 16, y); y += 8;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...SLATE);
  const tips = [
    '1. Read each chapter’s conceptual overview before opening your tools or lab environment.',
    '2. Follow every step-by-step tutorial actively—replicate worked examples rather than skimming.',
    '3. Record answers to the chapter revision questions and submit practical assignments via your Student Portal.',
    '4. Use the Student Forum to compare implementation approaches with peers and instructors.',
    '5. Complete the final Capstone Project and assessment rubric to qualify for your verified certificate.',
  ];
  tips.forEach((t) => { y = writeWrapped(t, 16, y, w - 32, 5.8) + 3; });

  // Page 3: Table of Contents
  doc.addPage(); p++;
  drawPageChrome(doc, 'Table of Contents', settings, p, exactTotal);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(...ROYAL_DARK);
  doc.text('Table of Contents', 16, 38);
  const tocRows = [
    ['Preface, Objectives & Readiness', '4'],
    ...chapters.map((m, i) => [`Chapter ${i + 1}: ${m.title}`, String(5 + i * 4)]),
    ['Capstone Project Specification', String(5 + chapters.length * 4)],
    ['Capstone Deliverables & Rubric', String(6 + chapters.length * 4)],
    ['Final Assessment & Examination Prep', String(7 + chapters.length * 4)],
    ['Practical Case Review & Answer Guide', String(8 + chapters.length * 4)],
    ['Glossary of Essential Terms', String(9 + chapters.length * 4)],
    ['References & Continued Learning', String(10 + chapters.length * 4)],
  ];
  autoTable(doc, {
    startY: 48,
    head: [['Section / Chapter', 'Page']],
    body: tocRows,
    headStyles: { fillColor: ROYAL, textColor: 255 },
    columnStyles: { 1: { halign: 'right', cellWidth: 24 } },
    styles: { fontSize: 9.5, cellPadding: 3.5 },
  });

  // Page 4: Course Introduction & Objectives
  doc.addPage(); p++;
  drawPageChrome(doc, 'Course Introduction & Objectives', settings, p, exactTotal);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(...ROYAL_DARK);
  doc.text('Course Introduction & Learning Objectives', 16, 38);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(...SLATE);
  y = 50;
  y = writeWrapped(`Welcome to ${course.title}. Modern employers, SMEs, and global clients expect practitioners who combine reliable conceptual judgment with disciplined hands-on execution. Over ${course.duration}, this structured textbook takes you from core foundations through production workflows, client delivery standards, and a graded capstone project.`, 16, y, w - 32);
  y += 10;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...ROYAL);
  doc.text('Measurable Learning Objectives', 16, y); y += 8;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...SLATE);
  course.objectives.forEach((obj, i) => {
    y = writeWrapped(`•  LO-${i + 1}: ${obj}`, 18, y, w - 34, 5.8) + 3;
  });
  y += 8;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...ROYAL);
  doc.text('Required Study Schedule', 16, y); y += 8;
  autoTable(doc, {
    startY: y,
    head: [['Activity', 'Recommended Weekly Time', 'Outcome']],
    body: [
      ['Textbook reading & notes', '3 hours', 'Conceptual mastery & glossary fluency'],
      ['Guided lab tutorial', '4 hours', 'Working practice artifact'],
      ['Live classroom / forum Q&A', '1.5 hours', 'Instructor feedback & peer review'],
      ['Revision & assignment', '2.5 hours', 'Portfolio-ready graded submission'],
    ],
    headStyles: { fillColor: ROYAL, textColor: 255 },
    styles: { fontSize: 9.5 },
  });

  // 10 Substantive Chapters × 4 Distinct Pages each = 40 Pages
  const pageThemes = [
    'Principles, Architecture & Practical Framing',
    'Step-by-Step Implementation Tutorial',
    'Worked Corporate Case Study & Diagnostics',
    'Hands-On Exercise, Assignment & Revision Questions',
  ];

  chapters.forEach((mod, idx) => {
    const chNum = idx + 1;
    // Subpage A: Concept & Architecture
    doc.addPage(); p++;
    drawPageChrome(doc, `Chapter ${chNum}: ${mod.title}`, settings, p, exactTotal);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...GOLD);
    doc.text(`CHAPTER ${chNum}  ·  SECTION ${chNum}.1`, 16, 34);
    doc.setFontSize(19); doc.setTextColor(...ROYAL_DARK);
    doc.text(`${mod.title}`, 16, 43);
    doc.setFont('helvetica', 'italic'); doc.setFontSize(10.5); doc.setTextColor(...MUTED);
    doc.text(pageThemes[0], 16, 50);

    doc.setFont('helvetica', 'normal'); doc.setFontSize(10.2); doc.setTextColor(...SLATE);
    let cy = 62;
    cy = writeWrapped(
      `Summary: ${mod.summary} In professional ${course.title} practice, mastering ${mod.title.toLowerCase()} prevents costly rework, elevates stakeholder trust, and anchors every downstream deliverable.`,
      16, cy, w - 32, 5.9
    ) + 7;

    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...ROYAL);
    doc.text(`${chNum}.1.1 Core Conceptual Pillars`, 16, cy); cy += 7;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...SLATE);
    cy = writeWrapped(`• Context & Purpose: Define the exact business or learner problem addressed by ${mod.title.toLowerCase()} before choosing methods or tooling.`, 18, cy, w - 34) + 3;
    cy = writeWrapped(`• Structured Inputs & Outputs: Document required source data, dependencies, and measurable acceptance criteria for completion.`, 18, cy, w - 34) + 3;
    cy = writeWrapped(`• Standards & Governance: Apply repeatable naming conventions, accessibility guidelines, and verification checkpoints.`, 18, cy, w - 34) + 3;
    cy = writeWrapped(`• Continuous Feedback Loop: Capture metrics, peer critiques, and client sign-off notes to iterate methodically.`, 18, cy, w - 34) + 8;

    autoTable(doc, {
      startY: cy,
      head: [['Dimension', 'Weak Execution Pattern', 'Professional Pluracore Standard']],
      body: [
        ['Planning', 'Jumping directly into output without brief', 'Written scope, objectives, and success metric'],
        ['Execution', 'Ad-hoc one-off steps without documentation', 'Repeatable SOP aligned to industry conventions'],
        ['Quality', 'Unreviewed draft sent to stakeholder', 'Structured checklist audit prior to delivery'],
        ['Handover', 'No ownership guide or backup copy', 'Versioned archive with clear client summary'],
      ],
      headStyles: { fillColor: ROYAL, textColor: 255 },
      styles: { fontSize: 9, cellPadding: 3.5 },
    });

    // Subpage B: Step-by-Step Tutorial
    doc.addPage(); p++;
    drawPageChrome(doc, `Chapter ${chNum}: Guided Tutorial`, settings, p, exactTotal);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...GOLD);
    doc.text(`CHAPTER ${chNum}  ·  SECTION ${chNum}.2`, 16, 34);
    doc.setFontSize(16); doc.setTextColor(...ROYAL_DARK);
    doc.text(`Step-by-Step Tutorial: ${mod.title}`, 16, 43);

    cy = 55;
    const steps = [
      { n: 'Step 1 — Prepare Workspace', d: `Gather all prerequisites for ${mod.title.toLowerCase()}, confirm folder naming conventions, and create a timestamped working copy.` },
      { n: 'Step 2 — Define Requirements', d: `Write a crisp 4-line deliverable brief identifying target audience, key objective, constraints, and primary quality indicator.` },
      { n: 'Step 3 — Build Initial Structure', d: `Draft the foundational outline, schema, or layout skeleton before polishing styling, formulas, or advanced details.` },
      { n: 'Step 4 — Populate Core Content', d: `Execute the primary technical or analytical work specific to ${course.title}, validating each component as you add it.` },
      { n: 'Step 5 — Run Quality Verification', d: `Stress-test against edge cases, inspect mobile/print formatting, check factual accuracy, and log any open defects.` },
      { n: 'Step 6 — Finalize & Archive', d: `Export clean delivery formats, record a change summary, and prepare a concise executive note explaining results.` },
    ];
    steps.forEach((st) => {
      doc.setFillColor(...SOFT_BG);
      doc.roundedRect(16, cy - 4, w - 32, 22, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...ROYAL_DARK);
      doc.text(st.n, 20, cy + 2);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...SLATE);
      writeWrapped(st.d, 20, cy + 8, w - 40, 5);
      cy += 27;
    });

    // Subpage C: Corporate Case Study & Troubleshooting
    doc.addPage(); p++;
    drawPageChrome(doc, `Chapter ${chNum}: Case Study & Diagnostics`, settings, p, exactTotal);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...GOLD);
    doc.text(`CHAPTER ${chNum}  ·  SECTION ${chNum}.3`, 16, 34);
    doc.setFontSize(16); doc.setTextColor(...ROYAL_DARK);
    doc.text(`Applied Case Study: Module ${chNum}`, 16, 43);

    cy = 56;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10.2); doc.setTextColor(...SLATE);
    cy = writeWrapped(`Scenario: A growing West African service business engaged a ${course.title} practitioner to modernize its workflow around ${mod.title.toLowerCase()}. Prior to the engagement, processes were fragmented, timelines slipped, and management lacked clear visibility into quality metrics.`, 16, cy, w - 32, 5.9) + 6;
    cy = writeWrapped(`Intervention: Over ${mod.durationMinutes} minutes of structured scoping followed by disciplined execution, the team standardized documentation, established a single source of truth, and instituted a two-stage verification gate before client release.`, 16, cy, w - 32, 5.9) + 6;
    cy = writeWrapped(`Measured Result: Turnaround time improved noticeably, revision cycles declined, and leadership gained repeatable procedures that new staff could adopt quickly.`, 16, cy, w - 32, 5.9) + 10;

    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...ROYAL);
    doc.text('Common Pitfalls & Remediation Matrix', 16, cy); cy += 6;
    autoTable(doc, {
      startY: cy,
      head: [['Pitfall', 'Root Cause', 'Recommended Fix']],
      body: [
        ['Scope drift mid-task', 'Missing initial written brief', 'Lock 3 measurable acceptance points upfront'],
        ['Inconsistent formatting', 'No shared style or template sheet', 'Adopt standard headers, units, and naming'],
        ['Missed deadline', 'Underestimating QA & review time', 'Reserve final 20% of schedule for testing'],
        ['Stakeholder confusion', 'Technical jargon without summary', 'Pair technical artifact with 5-line plain brief'],
      ],
      headStyles: { fillColor: ROYAL, textColor: 255 },
      styles: { fontSize: 9, cellPadding: 3.5 },
    });

    // Subpage D: Exercise, Assignment & Revision Questions
    doc.addPage(); p++;
    drawPageChrome(doc, `Chapter ${chNum}: Exercise & Revision`, settings, p, exactTotal);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...GOLD);
    doc.text(`CHAPTER ${chNum}  ·  SECTION ${chNum}.4`, 16, 34);
    doc.setFontSize(16); doc.setTextColor(...ROYAL_DARK);
    doc.text(`Chapter ${chNum} Lab Exercise & Revision`, 16, 43);

    cy = 56;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(...ROYAL);
    doc.text(`Practical Assignment ${chNum}`, 16, cy); cy += 7;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...SLATE);
    cy = writeWrapped(`Deliver a complete, documented mini-project demonstrating ${mod.title}. Include: (a) a one-paragraph objective statement, (b) your primary working artifact, (c) a self-audit checklist noting at least three quality checks performed, and (d) a brief reflection on one obstacle solved.`, 16, cy, w - 32, 5.8) + 9;

    doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(...ROYAL);
    doc.text('Revision Question Bank', 16, cy); cy += 7;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...SLATE);
    const qs = [
      `1. In your own words, define the strategic role of ${mod.title.toLowerCase()} inside ${course.title}.`,
      `2. Contrast ad-hoc execution with a documented, repeatable standard operating procedure.`,
      `3. Identify two dependencies you must validate before initiating the main build in Step 3.`,
      `4. Explain how peer review or checklist QA changes client confidence at final handover.`,
      `5. Outline how you would adapt this chapter’s case study to a small startup with limited resources.`,
    ];
    qs.forEach((q) => { cy = writeWrapped(q, 16, cy, w - 32, 5.8) + 4; });

    cy += 8;
    doc.setDrawColor(215, 210, 232);
    doc.roundedRect(16, cy, w - 32, 54, 2, 2, 'S');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...ROYAL_DARK);
    doc.text('Student Notes & Self-Assessment Checklist', 22, cy + 8);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTED);
    doc.text('[  ] Completed chapter reading   [  ] Replicated tutorial steps   [  ] Submitted lab artifact   [  ] Answered Q1–Q5', 22, cy + 16);
    for (let ln = 0; ln < 4; ln++) {
      doc.line(22, cy + 26 + ln * 8, w - 22, cy + 26 + ln * 8);
    }
  });

  // 6 Closing Substantive Pages (Pages 45–50)
  // Page 45: Capstone Project Specification
  doc.addPage(); p++;
  drawPageChrome(doc, 'Capstone Project Specification', settings, p, exactTotal);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(19); doc.setTextColor(...ROYAL_DARK);
  doc.text('Capstone Project Specification', 16, 38);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10.3); doc.setTextColor(...SLATE);
  y = 52;
  y = writeWrapped(`To earn your verified Pluracore Digital Academy certificate in ${course.title}, you must plan, execute, document, and submit a realistic end-to-end Capstone Project demonstrating mastery across Chapters 1 through 10.`, 16, y, w - 32, 6) + 8;
  y = writeWrapped(`Project Mandate: Select either a live business scenario from your own organization or the Pluracore Reference Client Brief posted inside the Student Portal. Produce a complete solution ready for executive evaluation.`, 16, y, w - 32, 6) + 10;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...ROYAL);
  doc.text('Mandatory Submission Components', 16, y); y += 8;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...SLATE);
  [
    '• Executive Summary (1–2 pages): Problem context, proposed solution, and target outcome.',
    '• Technical / Practical Deliverable: Complete live link, file package, or design system.',
    '• Documentation & SOP: Step-by-step handover instructions enabling team continuity.',
    '• Quality Verification Log: Test notes, proof of accuracy, and client readiness checklist.',
    '• Reflection & Next Steps: Lessons learned and 90-day improvement roadmap.',
  ].forEach((line) => { y = writeWrapped(line, 18, y, w - 34, 6) + 3; });

  // Page 46: Grading Rubric
  doc.addPage(); p++;
  drawPageChrome(doc, 'Grading Rubric & Standards', settings, p, exactTotal);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(19); doc.setTextColor(...ROYAL_DARK);
  doc.text('Capstone Grading Rubric & Certificate Criteria', 16, 38);
  autoTable(doc, {
    startY: 50,
    head: [['Criterion', 'Weight', 'Distinction Benchmark']],
    body: [
      ['Conceptual Accuracy & Scope', '20%', 'Clear business brief directly grounded in course frameworks'],
      ['Technical / Practical Execution', '35%', 'Complete, functional, polished deliverable with zero critical errors'],
      ['Documentation & Clarity', '20%', 'Clean structure, plain-language executive summary, reproducible SOP'],
      ['Quality Assurance & Rigor', '15%', 'Thorough edge-case verification and honest risk notes'],
      ['Professional Presentation', '10%', 'On-time submission formatted to Pluracore corporate standards'],
    ],
    headStyles: { fillColor: ROYAL, textColor: 255 },
    styles: { fontSize: 9.5, cellPadding: 4 },
  });
  const ry = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 130) + 14;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...ROYAL_DARK);
  doc.text('Standing Classifications', 16, ry);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...SLATE);
  doc.text('• 85% – 100%: Distinction    ·    70% – 84%: Merit    ·    60% – 69%: Pass    ·    Below 60%: Resubmission Guided', 16, ry + 8);

  // Page 47: Final Examination Preparation
  doc.addPage(); p++;
  drawPageChrome(doc, 'Examination Preparation', settings, p, exactTotal);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(19); doc.setTextColor(...ROYAL_DARK);
  doc.text('Comprehensive Examination Preparation', 16, 38);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...SLATE);
  y = 50;
  chapters.forEach((m, i) => {
    y = writeWrapped(`${i + 1}. Key Readiness Check — ${m.title}: ${m.summary}`, 16, y, w - 32, 5.4) + 3.5;
  });

  // Page 48: Answer & Self-Check Framework
  doc.addPage(); p++;
  drawPageChrome(doc, 'Self-Check Evaluation Guide', settings, p, exactTotal);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(19); doc.setTextColor(...ROYAL_DARK);
  doc.text('Practical Self-Check & Answer Evaluation Guide', 16, 38);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10.2); doc.setTextColor(...SLATE);
  y = 52;
  y = writeWrapped('When reviewing your answers to the 50 revision questions across Chapters 1–10, grade each response against three standards:', 16, y, w - 32, 6) + 8;
  autoTable(doc, {
    startY: y,
    head: [['Review Pillar', 'Question to Ask Yourself', 'Target Evidence']],
    body: [
      ['Precision', 'Did I answer concisely without vague buzzwords?', 'Concrete terms, metrics, or process steps'],
      ['Application', 'Did I connect theory to a realistic business task?', 'Specific scenario, role, and expected output'],
      ['Verification', 'Did I note how quality or accuracy is checked?', 'Named checklist, test, or review stakeholder'],
    ],
    headStyles: { fillColor: ROYAL, textColor: 255 },
    styles: { fontSize: 9.5, cellPadding: 4 },
  });

  // Page 49: Glossary
  doc.addPage(); p++;
  drawPageChrome(doc, 'Glossary of Essential Terms', settings, p, exactTotal);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(19); doc.setTextColor(...ROYAL_DARK);
  doc.text('Glossary of Essential Terms', 16, 38);
  autoTable(doc, {
    startY: 48,
    head: [['Term', 'Definition']],
    body: [
      ['Acceptance Criteria', 'Measurable conditions a deliverable must satisfy before approval.'],
      ['Capstone Project', 'Final integrative project proving mastery of all course modules.'],
      ['Deliverable', 'Tangible output, file, website, report, or service handed to a client.'],
      ['Documentation', 'Structured written guide enabling long-term continuity and audits.'],
      ['KPI', 'Key Performance Indicator tracking progress against a target goal.'],
      ['Milestone', 'Scheduled checkpoint marking completion of a distinct phase.'],
      ['Quality Assurance', 'Systematic checks verifying accuracy, usability, and compliance.'],
      ['Scope', 'Agreed boundaries of what is included and excluded in a project.'],
      ['SLA', 'Service Level Agreement defining response and delivery timelines.'],
      ['SOP', 'Standard Operating Procedure documenting repeatable task execution.'],
      ['Stakeholder', 'Any individual, client, or team affected by project outcomes.'],
      ['Version Control', 'Ordered tracking of revisions enabling safe rollback and review.'],
    ],
    headStyles: { fillColor: ROYAL, textColor: 255 },
    styles: { fontSize: 9.2, cellPadding: 3.4 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 46 } },
  });

  // Page 50: References & Closing
  doc.addPage(); p++;
  drawPageChrome(doc, 'References & Continued Learning', settings, p, exactTotal);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(19); doc.setTextColor(...ROYAL_DARK);
  doc.text('References & Continued Learning', 16, 38);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10.2); doc.setTextColor(...SLATE);
  y = 52;
  [
    `• Pluracore Digital Academy Curriculum Archive (2026 Edition) — ${course.category}`,
    `• Official Documentation & Standards Guides applicable to ${course.title}`,
    '• World Wide Web Consortium (W3C) Accessibility & Usability Standards',
    '• Project Management Institute (PMI) Foundations of Scope & Quality Delivery',
    '• ISO 9001 Quality Management Principles for Service Organizations',
    '• General Data Protection Regulation (GDPR) Core Privacy & Security Practices',
  ].forEach((ref) => { y = writeWrapped(ref, 16, y, w - 32, 6) + 3.5; });

  y += 14;
  doc.setFillColor(...SOFT_BG);
  doc.roundedRect(16, y, w - 32, 42, 2, 2, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(...ROYAL_DARK);
  doc.text('Continue Growing With Pluracore Business Solutions', 22, y + 12);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...SLATE);
  doc.text(`Student Portal, Forums & Certificates: Available inside your registered Pluracore account.`, 22, y + 21);
  doc.text(`Official Support: ${settings.officialEmail}  ·  WhatsApp: ${settings.whatsappNumber}`, 22, y + 29);
  doc.text(`${settings.tagline}`, 22, y + 36);

  return finalizePdf(doc, `Pluracore-Textbook-${course.title.replace(/[^a-zA-Z0-9]+/g, '-')}-${exactTotal}pg.pdf`, output);
}

export function downloadDigitalProductPdf(title: string, subtitle: string, category: string, settings: SiteSettings, output: PdfOutputMode = 'download'): Blob | void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const totalPages = 4;

  // Cover page
  doc.setFillColor(...ROYAL_DARK);
  doc.rect(0, 0, w, h, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 0, 10, h, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('PLURACORE BUSINESS SOLUTIONS  ·  DIGITAL PRODUCT', 24, 58);
  doc.setFontSize(26);
  doc.text(doc.splitTextToSize(title, w - 48), 24, 86);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(225, 220, 245);
  doc.text(`${category}  ·  ${subtitle}`, 24, 134);
  doc.text(`Author: ${resolveBookAuthor(settings)}`, 24, 144);
  doc.text(`Lead Instructor: ${resolveLeadInstructor(settings)} (${resolveLeadInstructorTitle(settings)})`, 24, 152);
  doc.text(`${settings.officialEmail}  ·  ${settings.whatsappNumber}`, 24, 266);

  // Page 2: Execution Framework
  doc.addPage();
  drawPageChrome(doc, title, settings, 2, totalPages);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(...ROYAL_DARK);
  doc.text('1. Executive Implementation Guide', 16, 38);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(...SLATE);
  const intro = doc.splitTextToSize(
    `Thank you for purchasing ${title} from ${settings.companyName}. This practical business kit provides structured templates, decision checklists, and operational standards ready for immediate deployment across your team.`,
    w - 32
  );
  doc.text(intro, 16, 52);

  autoTable(doc, {
    startY: 74,
    head: [['Phase', 'Primary Action', 'Owner', 'Target Outcome']],
    body: [
      ['Phase 1: Audit', 'Inventory current assets, documents, and gaps', 'Operations Lead', 'Clear baseline checklist'],
      ['Phase 2: Standardize', 'Apply Pluracore templates and naming conventions', 'Team Manager', 'Unified corporate documents'],
      ['Phase 3: Deploy', 'Publish customer-facing materials and workflows', 'Department Head', 'Consistent client experience'],
      ['Phase 4: Review', 'Measure monthly turnaround, sales, and feedback', 'Executive Sponsor', 'Repeatable operational growth'],
    ],
    headStyles: { fillColor: ROYAL, textColor: 255 },
    styles: { fontSize: 9.5, cellPadding: 4 },
  });

  // Page 3: Reusable Template Sheet
  doc.addPage();
  drawPageChrome(doc, title, settings, 3, totalPages);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(...ROYAL_DARK);
  doc.text('2. Operational Checklist & KPI Sheet', 16, 38);
  autoTable(doc, {
    startY: 50,
    head: [['Checklist Item', 'Status', 'Notes / Reference Link']],
    body: [
      ['Brand name, official email & phone verified across headers', '[   ] Done', ''],
      ['Customer onboarding & enquiry workflow documented', '[   ] Done', ''],
      ['Official payment accounts & verification steps confirmed', '[   ] Done', ''],
      ['Service/product pricing sheet reviewed and published', '[   ] Done', ''],
      ['Monthly calendar & stakeholder reporting cadence active', '[   ] Done', ''],
      ['Backup archive created in secure cloud workspace', '[   ] Done', ''],
    ],
    headStyles: { fillColor: ROYAL, textColor: 255 },
    styles: { fontSize: 9.5, cellPadding: 4.5 },
  });

  // Page 4: Action Plan & Support
  doc.addPage();
  drawPageChrome(doc, title, settings, 4, totalPages);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(...ROYAL_DARK);
  doc.text('3. 90-Day Action Plan & Support Desk', 16, 38);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(...SLATE);
  doc.text('Days 1–30: Standardize core templates, contact points, and billing workflow.', 16, 54);
  doc.text('Days 31–60: Launch consistent weekly client communication and tracking.', 16, 64);
  doc.text('Days 61–90: Audit results, refine bottlenecks, and scale winning channels.', 16, 74);

  doc.setFillColor(...SOFT_BG);
  doc.roundedRect(16, 94, w - 32, 36, 2, 2, 'F');
  doc.setFont('helvetica', 'bold'); doc.setTextColor(...ROYAL_DARK); doc.setFontSize(11);
  doc.text('Need customization or hands-on implementation?', 22, 106);
  doc.setFont('helvetica', 'normal'); doc.setTextColor(...SLATE); doc.setFontSize(9.5);
  doc.text(`Contact Pluracore Business Solutions: ${settings.officialEmail}  ·  WhatsApp: ${settings.whatsappNumber}`, 22, 116);
  doc.text(settings.tagline, 22, 123);

  return finalizePdf(doc, `Pluracore-${title.replace(/[^a-zA-Z0-9]+/g, '-')}.pdf`, output);
}

