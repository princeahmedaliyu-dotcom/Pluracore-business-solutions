import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  ExternalLink,
  Eye,
  FileDown,
  FileSpreadsheet,
  FileText,
  Package,
  Receipt,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Lock,
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db, makeSafeId } from '../../lib/firebase';
import { usePlatform } from '../../context/PlatformContext';
import { formatDate, generateCertificateNumber, safeExternalUrl } from '../../lib/format';
import {
  DEFAULT_CERTIFICATE_TEMPLATE,
  SAMPLE_CERTIFICATE_NUMBER,
  SAMPLE_STUDENT_ID,
  downloadCertificatePdf,
  downloadCourseTextbookPdf,
  downloadDigitalProductPdf,
  downloadInvoicePdf,
  downloadQuotationPdf,
  downloadReceiptPdf,
  downloadServiceDeliveryKitPdf,
  downloadTranscriptPdf,
} from '../../lib/pdfGenerator';
import { SampleCredentialsPanel } from '../../components/SampleCredentialsPanel';
import { Modal } from '../../components/BrandUI';
import {
  BusinessDoc,
  Certificate,
  CertificateTemplateConfig,
  Enrollment,
  MediaAsset,
  Order,
  SiteSettings,
} from '../../types/pluracore';

interface Props {
  orders: Order[];
  enrollments: Enrollment[];
  certificates: Certificate[];
  businessDocs: BusinessDoc[];
  mediaAssets: MediaAsset[];
  onRefresh: () => Promise<void>;
}

type PdfCategory =
  | 'All'
  | 'Course Textbooks'
  | 'Service SOP Kits'
  | 'Digital Products'
  | 'Certificates & Transcripts'
  | 'Invoices & Receipts'
  | 'Business Docs'
  | 'Media PDFs';

interface PdfLibraryEntry {
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<PdfCategory, 'All'>;
  externalUrl?: string;
  badge?: string;
  restricted?: boolean;
  onGenerateBlob?: () => Promise<Blob | void> | Blob | void;
  onDownload?: () => Promise<Blob | void> | Blob | void;
}

const CATEGORIES: PdfCategory[] = [
  'All',
  'Course Textbooks',
  'Service SOP Kits',
  'Digital Products',
  'Certificates & Transcripts',
  'Invoices & Receipts',
  'Business Docs',
  'Media PDFs',
];

export const PdfAndTemplatesTab: React.FC<Props> = ({
  orders,
  enrollments,
  certificates,
  businessDocs,
  mediaAssets,
  onRefresh,
}) => {
  const {
    courses,
    services,
    products,
    paymentAccounts,
    settings,
    profile,
    refreshPublicData,
    logAudit,
    notify,
  } = usePlatform();

  const [sub, setSub] = useState<'library' | 'templates'>('library');
  const [category, setCategory] = useState<PdfCategory>('All');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Inline PDF Preview Modal state
  const [preview, setPreview] = useState<{
    title: string;
    blobUrl?: string;
    externalUrl?: string;
    onDownload?: () => Promise<Blob | void> | Blob | void;
  } | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);

  // Clean up blob URLs whenever preview closes or component unmounts
  const closePreview = () => {
    if (activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
    }
    setPreview(null);
  };

  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
    };
  }, []);

  // Template Studio state
  const [tpl, setTpl] = useState<Required<CertificateTemplateConfig>>({
    ...DEFAULT_CERTIFICATE_TEMPLATE,
    ...(settings.certificateTemplate || {}),
  });
  const [savingTpl, setSavingTpl] = useState(false);

  useEffect(() => {
    setTpl({
      ...DEFAULT_CERTIFICATE_TEMPLATE,
      ...(settings.certificateTemplate || {}),
    });
  }, [settings.certificateTemplate]);

  // Custom / Sample document fields for live preview & ad-hoc issuing
  const [sample, setSample] = useState({
    recipientName: 'Amina Bello',
    studentIdCode: SAMPLE_STUDENT_ID,
    courseTitle: courses[0]?.title || 'Full-Stack Web Engineering & Cloud Delivery',
    duration: courses[0]?.duration || '12 Weeks',
    score: '92',
    grade: 'Distinction',
    issueCertType: 'completion' as 'completion' | 'participation',
  });
  const [issuingCustom, setIssuingCustom] = useState(false);

  // Build effective settings previewing unsaved template edits immediately
  const liveSettings: SiteSettings = useMemo(
    () => ({
      ...settings,
      certificateTemplate: tpl,
    }),
    [settings, tpl]
  );

  // Aggregate EVERY PDF available across the entire website
  const allPdfs = useMemo<PdfLibraryEntry[]>(() => {
    const items: PdfLibraryEntry[] = [];

    // 1. Course Textbooks (50-page generated or custom external PDF URL)
    courses.forEach((c) => {
      items.push({
        id: `course-pdf-${c.id}`,
        title: `${c.title} — Official Textbook`,
        subtitle: `${c.category} · ${c.instructorName} · ${c.customPdfUrl ? 'Custom Linked PDF' : `${c.textbookPages}-page generated PDF`}`,
        category: 'Course Textbooks',
        badge: c.restricted ? 'Restricted' : c.customPdfUrl ? 'External PDF' : `${c.textbookPages} Pages`,
        restricted: Boolean(c.restricted),
        externalUrl: c.customPdfUrl ? safeExternalUrl(c.customPdfUrl) : undefined,
        onGenerateBlob: c.customPdfUrl
          ? undefined
          : () => downloadCourseTextbookPdf(c, liveSettings, 'blob'),
        onDownload: c.customPdfUrl
          ? undefined
          : () => downloadCourseTextbookPdf(c, liveSettings, 'download'),
      });
    });

    // 2. Service SOP & Execution Kits
    services.forEach((s) => {
      items.push({
        id: `service-kit-${s.id}`,
        title: `${s.title} — Execution Kit & SOP`,
        subtitle: `${s.category} · ${s.deliveryTime} · 3-page management kit`,
        category: 'Service SOP Kits',
        badge: 'SOP Kit',
        onGenerateBlob: () => downloadServiceDeliveryKitPdf(s, liveSettings, 'blob'),
        onDownload: () => downloadServiceDeliveryKitPdf(s, liveSettings, 'download'),
      });
    });

    // 3. Digital Products
    products.forEach((p) => {
      items.push({
        id: `product-pdf-${p.id}`,
        title: `${p.title} — Digital Package`,
        subtitle: `${p.category} · ${p.fileLabel}${p.downloadUrl ? ' · Custom URL' : ' · 4-page branded PDF'}`,
        category: 'Digital Products',
        badge: p.downloadUrl ? 'External Link' : 'Branded PDF',
        externalUrl: p.downloadUrl ? safeExternalUrl(p.downloadUrl) : undefined,
        onGenerateBlob: p.downloadUrl
          ? undefined
          : () => downloadDigitalProductPdf(p.title, p.fileLabel, p.category, liveSettings, 'blob'),
        onDownload: p.downloadUrl
          ? undefined
          : () => downloadDigitalProductPdf(p.title, p.fileLabel, p.category, liveSettings, 'download'),
      });
    });

    // 4. Issued Certificates
    certificates.forEach((cert) => {
      const kindLabel = cert.certificateType === 'participation' ? 'Participation' : 'Completion';
      items.push({
        id: `cert-${cert.id}`,
        title: `${cert.studentName} — ${kindLabel} Certificate`,
        subtitle: `${cert.courseTitle} · ${cert.certificateNumber} · ${formatDate(cert.issuedAt)}`,
        category: 'Certificates & Transcripts',
        badge: kindLabel,
        onGenerateBlob: () => downloadCertificatePdf(cert, liveSettings, 'blob'),
        onDownload: () => downloadCertificatePdf(cert, liveSettings, 'download'),
      });
    });

    // 5. Academic Transcripts for approved enrollments
    enrollments
      .filter((e) => e.status === 'approved')
      .forEach((enr) => {
        const course = courses.find((c) => c.id === enr.courseId);
        items.push({
          id: `transcript-${enr.id}`,
          title: `${enr.studentName} — Academic Transcript`,
          subtitle: `${enr.courseTitle} · ID: ${enr.studentIdCode || 'Pending'} · Progress: ${enr.progressPercent}%`,
          category: 'Certificates & Transcripts',
          badge: enr.accessRestricted ? 'Student Restricted' : 'Transcript',
          restricted: Boolean(enr.accessRestricted),
          onGenerateBlob: () => downloadTranscriptPdf(enr, course, liveSettings, enr.certificateId, 'blob'),
          onDownload: () => downloadTranscriptPdf(enr, course, liveSettings, enr.certificateId, 'download'),
        });
      });

    // 6. Order Invoices & Official Payment Receipts
    orders.forEach((ord) => {
      items.push({
        id: `invoice-${ord.id}`,
        title: `Invoice — ${ord.paymentReference}`,
        subtitle: `${ord.customerName} (${ord.customerEmail}) · ${formatDate(ord.createdAt)}`,
        category: 'Invoices & Receipts',
        badge: 'Invoice',
        onGenerateBlob: () => downloadInvoicePdf(ord, liveSettings, paymentAccounts, 'blob'),
        onDownload: () => downloadInvoicePdf(ord, liveSettings, paymentAccounts, 'download'),
      });
      if (['verified', 'in_progress', 'completed'].includes(ord.status)) {
        items.push({
          id: `receipt-${ord.id}`,
          title: `Payment Receipt — ${ord.paymentReference}`,
          subtitle: `${ord.customerName} · Verified ${formatDate(ord.updatedAt || ord.createdAt)}`,
          category: 'Invoices & Receipts',
          badge: 'Verified Receipt',
          onGenerateBlob: () => downloadReceiptPdf(ord, liveSettings, 'blob'),
          onDownload: () => downloadReceiptPdf(ord, liveSettings, 'download'),
        });
      }
    });

    // 7. Business Documents (Quotations, Invoices, Letters, Reports)
    businessDocs.forEach((bdoc) => {
      items.push({
        id: `bdoc-${bdoc.id}`,
        title: `${bdoc.docType.toUpperCase()}: ${bdoc.title}`,
        subtitle: `${bdoc.clientName} · Ref: ${bdoc.reference} · ${formatDate(bdoc.createdAt)}`,
        category: 'Business Docs',
        badge: bdoc.docType,
        onGenerateBlob: () => downloadQuotationPdf(bdoc, liveSettings, 'blob'),
        onDownload: () => downloadQuotationPdf(bdoc, liveSettings, 'download'),
      });
    });

    // 8. Uploaded / Linked PDF Media Assets
    mediaAssets
      .filter((m) => m.type === 'pdf' || /\.pdf(\?|$)/i.test(m.url))
      .forEach((m) => {
        items.push({
          id: `media-${m.id}`,
          title: m.title,
          subtitle: `${m.notes || 'Website Media PDF'} · ${formatDate(m.createdAt)}`,
          category: 'Media PDFs',
          badge: 'Media PDF',
          externalUrl: safeExternalUrl(m.url),
        });
      });

    return items;
  }, [courses, services, products, certificates, enrollments, orders, businessDocs, mediaAssets, paymentAccounts, liveSettings]);

  const filteredPdfs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPdfs.filter((entry) => {
      if (category !== 'All' && entry.category !== category) return false;
      if (!q) return true;
      return `${entry.title} ${entry.subtitle} ${entry.category}`.toLowerCase().includes(q);
    });
  }, [allPdfs, category, search]);

  const openEntryPreview = async (entry: PdfLibraryEntry) => {
    if (entry.externalUrl && !entry.onGenerateBlob) {
      setPreview({
        title: entry.title,
        externalUrl: entry.externalUrl,
      });
      return;
    }
    if (!entry.onGenerateBlob) return;
    setBusyId(`prev-${entry.id}`);
    try {
      const result = await entry.onGenerateBlob();
      if (result instanceof Blob) {
        if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
        const url = URL.createObjectURL(result);
        activeBlobUrlRef.current = url;
        setPreview({
          title: entry.title,
          blobUrl: url,
          onDownload: entry.onDownload,
        });
      }
    } catch {
      notify('Could not render PDF preview for this item.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const triggerDownload = async (entry: PdfLibraryEntry) => {
    if (entry.externalUrl && !entry.onDownload) {
      window.open(entry.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!entry.onDownload) return;
    setBusyId(`dl-${entry.id}`);
    try {
      await entry.onDownload();
      notify(`Downloaded "${entry.title}".`, 'success');
    } catch {
      notify('Could not generate PDF download.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const saveTemplateSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTpl(true);
    try {
      await setDoc(
        doc(db, 'siteSettings', 'main'),
        {
          certificateTemplate: tpl,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      await logAudit('CERT_TEMPLATE_UPDATED', 'siteSettings/main', `Signatory 1: ${tpl.signatory1Name}, Academy: ${tpl.academyTitle}`);
      await refreshPublicData();
      notify('Certificate & transcript template settings saved. All new PDFs will use this branding.', 'success');
    } catch {
      notify('Could not save template settings. Confirm Management sign-in.', 'error');
    } finally {
      setSavingTpl(false);
    }
  };

  const resetTemplateDefaults = () => {
    setTpl({ ...DEFAULT_CERTIFICATE_TEMPLATE });
    notify('Loaded default Pluracore template text. Click Save Template to apply permanently.', 'info');
  };

  const buildSampleCert = (certType: 'completion' | 'participation'): Certificate => ({
    id: 'preview-sample',
    certificateNumber: SAMPLE_CERTIFICATE_NUMBER,
    studentId: 'preview-student',
    studentIdCode: sample.studentIdCode || SAMPLE_STUDENT_ID,
    studentName: sample.recipientName.trim() || 'Sample Student',
    courseId: courses[0]?.id || 'sample-course',
    courseTitle: sample.courseTitle.trim() || 'Professional Business & Digital Mastery',
    certificateType: certType,
    duration: sample.duration.trim() || '8 Weeks',
    grade: certType === 'participation' ? 'Active Participant' : sample.grade || 'Distinction',
    issuedBy: tpl.signatory2Name || profile?.fullName || 'Academic Director',
    issuedAt: new Date().toISOString(),
  });

  const buildSampleEnrollment = (): { enr: Enrollment; course: (typeof courses)[number] | undefined } => {
    const matchedCourse = courses.find((c) => c.title.toLowerCase() === sample.courseTitle.trim().toLowerCase()) || courses[0];
    const numericScore = Math.min(100, Math.max(0, Number(sample.score) || 88));
    const moduleScores: Record<string, number> = {};
    (matchedCourse?.modules || []).forEach((m, idx) => {
      moduleScores[m.id] = Math.min(100, Math.max(60, numericScore - (idx % 3) * 3));
    });
    const now = new Date().toISOString();
    return {
      course: matchedCourse,
      enr: {
        id: 'preview-enr',
        studentId: 'preview-student',
        studentIdCode: sample.studentIdCode || SAMPLE_STUDENT_ID,
        studentUsername: (sample.recipientName || 'student').toLowerCase().replace(/[^a-z0-9]+/g, '.'),
        studentName: sample.recipientName.trim() || 'Sample Student',
        studentEmail: 'student@pluracore.com',
        courseId: matchedCourse?.id || 'sample',
        courseTitle: sample.courseTitle.trim() || matchedCourse?.title || 'Academy Programme',
        status: 'approved',
        feeVerified: true,
        learningMode: 'Online Live',
        completedModules: (matchedCourse?.modules || []).map((m) => m.id),
        moduleScores,
        progressPercent: 100,
        examScore: numericScore,
        approvedBy: tpl.signatory2Name || profile?.fullName || 'Academic Registrar',
        createdAt: now,
        updatedAt: now,
      },
    };
  };

  const previewTemplateDoc = async (kind: 'completion' | 'participation' | 'transcript') => {
    setBusyId(`tpl-prev-${kind}`);
    try {
      let blob: Blob | void;
      let title = '';
      let onDownload: () => Promise<Blob | void> | Blob | void;
      if (kind === 'transcript') {
        const { enr, course } = buildSampleEnrollment();
        blob = await downloadTranscriptPdf(enr, course, liveSettings, SAMPLE_CERTIFICATE_NUMBER, 'blob');
        title = 'Academic Transcript Template Preview';
        onDownload = () => downloadTranscriptPdf(enr, course, liveSettings, SAMPLE_CERTIFICATE_NUMBER, 'download');
      } else {
        const cert = buildSampleCert(kind);
        blob = await downloadCertificatePdf(cert, liveSettings, 'blob');
        title = kind === 'participation' ? 'Participation Certificate Template Preview' : 'Completion Certificate Template Preview';
        onDownload = () => downloadCertificatePdf(cert, liveSettings, 'download');
      }
      if (blob instanceof Blob) {
        if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
        const url = URL.createObjectURL(blob);
        activeBlobUrlRef.current = url;
        setPreview({ title, blobUrl: url, onDownload });
      }
    } catch {
      notify('Could not generate template preview.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const downloadTemplateDoc = async (kind: 'completion' | 'participation' | 'transcript') => {
    setBusyId(`tpl-dl-${kind}`);
    try {
      if (kind === 'transcript') {
        const { enr, course } = buildSampleEnrollment();
        await downloadTranscriptPdf(enr, course, liveSettings, SAMPLE_CERTIFICATE_NUMBER, 'download');
      } else {
        const cert = buildSampleCert(kind);
        await downloadCertificatePdf(cert, liveSettings, 'download');
      }
      notify('Template PDF downloaded.', 'success');
    } finally {
      setBusyId(null);
    }
  };

  const handleIssueCustomCertificate = async () => {
    if (!sample.recipientName.trim() || !sample.courseTitle.trim()) {
      notify('Enter Recipient Name and Programme / Course Title first.', 'error');
      return;
    }
    setIssuingCustom(true);
    try {
      const certId = makeSafeId('cert');
      const certNumber = generateCertificateNumber();
      const cert: Certificate = {
        id: certId,
        certificateNumber: certNumber,
        studentId: 'custom-issued',
        studentIdCode: sample.studentIdCode.trim() || undefined,
        studentName: sample.recipientName.trim(),
        courseId: courses.find((c) => c.title.toLowerCase() === sample.courseTitle.trim().toLowerCase())?.id || 'custom',
        courseTitle: sample.courseTitle.trim(),
        certificateType: sample.issueCertType,
        duration: sample.duration.trim() || undefined,
        grade: sample.issueCertType === 'participation' ? 'Active Participant' : sample.grade || 'Distinction',
        issuedBy: tpl.signatory2Name || profile?.fullName || 'Academic Director',
        issuedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'certificates', certId), cert);
      await downloadCertificatePdf(cert, liveSettings, 'download');
      await logAudit('CUSTOM_CERTIFICATE_ISSUED', certNumber, `${cert.studentName} — ${cert.courseTitle} (${cert.certificateType})`);
      await onRefresh();
      notify(`Custom ${sample.issueCertType} certificate (${certNumber}) saved & downloaded.`, 'success');
    } catch {
      notify('Could not save custom certificate. Confirm Management sign-in.', 'error');
    } finally {
      setIssuingCustom(false);
    }
  };

  const categoryIcon = (cat: Exclude<PdfCategory, 'All'>) => {
    switch (cat) {
      case 'Course Textbooks': return BookOpen;
      case 'Service SOP Kits': return Briefcase;
      case 'Digital Products': return Package;
      case 'Certificates & Transcripts': return Award;
      case 'Invoices & Receipts': return Receipt;
      case 'Business Docs': return FileSpreadsheet;
      case 'Media PDFs': return FileText;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1 p-1 bg-zinc-200/70 rounded-lg">
        <button
          type="button"
          onClick={() => setSub('library')}
          className={`px-4 py-2 text-xs font-semibold rounded-md cursor-pointer inline-flex items-center gap-1.5 ${
            sub === 'library' ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
          }`}
        >
          <FileText className="w-3.5 h-3.5" /> All Website PDFs ({allPdfs.length})
        </button>
        <button
          type="button"
          onClick={() => setSub('templates')}
          className={`px-4 py-2 text-xs font-semibold rounded-md cursor-pointer inline-flex items-center gap-1.5 ${
            sub === 'templates' ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
          }`}
        >
          <Award className="w-3.5 h-3.5" /> Certificate & Transcript Templates
        </button>
      </div>

      {sub === 'library' && (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-900">Complete Website PDF Library</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  View inline or download every PDF across Pluracore — including course textbooks, service SOP execution kits, digital products, issued certificates, transcripts, invoices, receipts, and media documents.
                </p>
              </div>
              <div className="relative w-full sm:w-64 shrink-0">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search PDFs..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => {
                const count = cat === 'All' ? allPdfs.length : allPdfs.filter((p) => p.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer border transition-colors ${
                      category === cat
                        ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            {filteredPdfs.length === 0 ? (
              <p className="p-8 text-center text-sm text-zinc-500">No PDF files match your filter.</p>
            ) : (
              filteredPdfs.map((entry) => {
                const Icon = categoryIcon(entry.category);
                return (
                  <div key={entry.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#F5F3FF] text-[#4C1D95] flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-900 flex flex-wrap items-center gap-2">
                          <span className="truncate">{entry.title}</span>
                          {entry.badge && (
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded inline-flex items-center gap-1 ${
                                entry.restricted
                                  ? 'bg-amber-100 text-amber-900 border border-amber-200'
                                  : 'bg-zinc-100 text-zinc-600'
                              }`}
                            >
                              {entry.restricted && <Lock className="w-2.5 h-2.5" />}
                              {entry.badge}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-zinc-500 truncate mt-0.5">{entry.subtitle}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === `prev-${entry.id}`}
                        onClick={() => openEntryPreview(entry)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95] hover:bg-[#EDE9FE] text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {busyId === `prev-${entry.id}` ? 'Loading...' : 'View'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `dl-${entry.id}`}
                        onClick={() => triggerDownload(entry)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                      >
                        {entry.externalUrl && !entry.onDownload ? (
                          <>
                            <ExternalLink className="w-3.5 h-3.5" /> Open PDF
                          </>
                        ) : (
                          <>
                            <FileDown className="w-3.5 h-3.5" />
                            {busyId === `dl-${entry.id}` ? 'Preparing...' : 'Download'}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {sub === 'templates' && (
        <div className="space-y-6">
          <SampleCredentialsPanel
            courses={courses}
            settings={liveSettings}
            onNotify={notify}
          />

          {/* Quick access cards for all 3 official templates */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-[#DDD6FE] p-5 flex flex-col justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">Template 1 · Landscape A4</p>
                <h3 className="font-display text-base font-bold text-zinc-900 mt-1">{tpl.completionTitle}</h3>
                <p className="text-xs text-zinc-500 mt-1">
                  Royal Purple, Navy & Gold borders, official logo, gold seal, and dual executive signatures.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busyId === 'tpl-prev-completion'}
                  onClick={() => previewTemplateDoc('completion')}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 border border-[#4C1D95] text-[#4C1D95] text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> Preview
                </button>
                <button
                  type="button"
                  disabled={busyId === 'tpl-dl-completion'}
                  onClick={() => downloadTemplateDoc('completion')}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" /> Download
                </button>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#E5C97B] p-5 flex flex-col justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A7422]">Template 2 · Landscape A4</p>
                <h3 className="font-display text-base font-bold text-zinc-900 mt-1">{tpl.participationTitle}</h3>
                <p className="text-xs text-zinc-500 mt-1">
                  Designed for workshops, executive training, bootcamps, and seminar participation awards.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busyId === 'tpl-prev-participation'}
                  onClick={() => previewTemplateDoc('participation')}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 border border-[#C9A24B] text-[#785914] text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> Preview
                </button>
                <button
                  type="button"
                  disabled={busyId === 'tpl-dl-participation'}
                  onClick={() => downloadTemplateDoc('participation')}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 bg-[#C9A24B] text-[#1A0A3B] text-xs font-bold rounded-lg cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" /> Download
                </button>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-zinc-300 p-5 flex flex-col justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-600">Template 3 · Portrait A4</p>
                <h3 className="font-display text-base font-bold text-zinc-900 mt-1">Official Academic Transcript</h3>
                <p className="text-xs text-zinc-500 mt-1">
                  Student record summary, module-by-module score table, overall standing bar, grading key, and signatories.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busyId === 'tpl-prev-transcript'}
                  onClick={() => previewTemplateDoc('transcript')}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 border border-zinc-400 text-zinc-800 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> Preview
                </button>
                <button
                  type="button"
                  disabled={busyId === 'tpl-dl-transcript'}
                  onClick={() => downloadTemplateDoc('transcript')}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 bg-[#0F172A] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" /> Download
                </button>
              </div>
            </div>
          </div>

          {/* Sample & Custom Certificate Generator */}
          <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-zinc-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#C9A24B]" /> Live Preview Data & Custom Certificate Generator
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Adjust these fields to preview templates with any name or programme — or click “Save & Issue Custom Certificate” to store it in your Certificates Archive.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input
                placeholder="Recipient Full Name"
                value={sample.recipientName}
                onChange={(e) => setSample({ ...sample, recipientName: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
              <input
                placeholder="Student / Ref ID"
                value={sample.studentIdCode}
                onChange={(e) => setSample({ ...sample, studentIdCode: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg font-mono"
              />
              <input
                placeholder="Course / Programme Title"
                value={sample.courseTitle}
                onChange={(e) => setSample({ ...sample, courseTitle: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
              <input
                placeholder="Duration (e.g. 8 Weeks)"
                value={sample.duration}
                onChange={(e) => setSample({ ...sample, duration: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
              <select
                value={sample.grade}
                onChange={(e) => setSample({ ...sample, grade: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
              >
                <option value="Distinction">Standing: Distinction</option>
                <option value="Upper Merit">Standing: Upper Merit</option>
                <option value="Merit">Standing: Merit</option>
                <option value="Pass">Standing: Pass</option>
              </select>
              <input
                type="number"
                min={0}
                max={100}
                placeholder="Sample Transcript Score %"
                value={sample.score}
                onChange={(e) => setSample({ ...sample, score: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg font-mono"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <select
                value={sample.issueCertType}
                onChange={(e) => setSample({ ...sample, issueCertType: e.target.value as 'completion' | 'participation' })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
              >
                <option value="completion">Issue as Completion Certificate</option>
                <option value="participation">Issue as Participation Certificate</option>
              </select>
              <button
                type="button"
                disabled={issuingCustom}
                onClick={handleIssueCustomCertificate}
                className="px-4 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Award className="w-3.5 h-3.5" />
                {issuingCustom ? 'Issuing...' : 'Save & Issue Custom Certificate'}
              </button>
            </div>
          </div>

          {/* Persistent Template Customization Form */}
          <form onSubmit={saveTemplateSettings} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-zinc-900">Customize Official Template Wording & Signatories</h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Changes saved here apply automatically to all future certificates and academic transcripts across both Management and Student Portals.
                </p>
              </div>
              <button
                type="button"
                onClick={resetTemplateDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Academy Heading</label>
                <input
                  value={tpl.academyTitle}
                  onChange={(e) => setTpl({ ...tpl, academyTitle: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Gold Seal Text</label>
                <input
                  value={tpl.sealLabel}
                  maxLength={12}
                  onChange={(e) => setTpl({ ...tpl, sealLabel: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Completion Certificate Title</label>
                <input
                  value={tpl.completionTitle}
                  onChange={(e) => setTpl({ ...tpl, completionTitle: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Participation Certificate Title</label>
                <input
                  value={tpl.participationTitle}
                  onChange={(e) => setTpl({ ...tpl, participationTitle: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-zinc-700 mb-1">Completion Citation Line</label>
                <input
                  value={tpl.completionSubtitle}
                  onChange={(e) => setTpl({ ...tpl, completionSubtitle: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-zinc-700 mb-1">Participation Citation Line</label>
                <input
                  value={tpl.participationSubtitle}
                  onChange={(e) => setTpl({ ...tpl, participationSubtitle: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Signatory 1 Name (Left)</label>
                <input
                  value={tpl.signatory1Name}
                  onChange={(e) => setTpl({ ...tpl, signatory1Name: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Signatory 1 Title (Left)</label>
                <input
                  value={tpl.signatory1Title}
                  onChange={(e) => setTpl({ ...tpl, signatory1Title: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Signatory 2 Default Name (Right)</label>
                <input
                  value={tpl.signatory2Name}
                  onChange={(e) => setTpl({ ...tpl, signatory2Name: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Signatory 2 Title (Right)</label>
                <input
                  value={tpl.signatory2Title}
                  onChange={(e) => setTpl({ ...tpl, signatory2Title: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-zinc-700 mb-1">Certificate Verification Footer Note</label>
                <input
                  value={tpl.verificationNote}
                  onChange={(e) => setTpl({ ...tpl, verificationNote: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-zinc-700 mb-1">Transcript Grading Key</label>
                <textarea
                  rows={2}
                  value={tpl.gradingKeyNote}
                  onChange={(e) => setTpl({ ...tpl, gradingKeyNote: e.target.value })}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-zinc-100 flex justify-end">
              <button
                type="submit"
                disabled={savingTpl}
                className="px-5 py-2.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingTpl ? 'Saving Template...' : 'Save Template Settings'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inline PDF Viewer Modal */}
      <Modal
        open={Boolean(preview)}
        onClose={closePreview}
        title={preview?.title || 'PDF Preview'}
        subtitle={preview?.externalUrl ? 'External linked PDF document' : 'Live generated Pluracore PDF preview'}
        maxWidth="max-w-5xl"
      >
        {preview && (
          <div className="space-y-4">
            {preview.blobUrl ? (
              <iframe
                src={preview.blobUrl}
                title={preview.title}
                className="w-full h-[70vh] rounded-lg border border-zinc-200 bg-zinc-100"
              />
            ) : preview.externalUrl ? (
              <div className="p-8 rounded-lg border border-zinc-200 bg-zinc-50 text-center space-y-3">
                <FileText className="w-10 h-10 text-[#4C1D95] mx-auto" />
                <p className="text-sm font-semibold text-zinc-900">External PDF Resource</p>
                <p className="text-xs text-zinc-600 max-w-md mx-auto">
                  This PDF is hosted externally. Some external providers prevent embedded previews; open it directly to view or download.
                </p>
                <a
                  href={preview.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg"
                >
                  Open External PDF <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ) : null}

            <div className="flex justify-end gap-2.5 pt-2 border-t border-zinc-100">
              <button
                type="button"
                onClick={closePreview}
                className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Close
              </button>
              {preview.onDownload && (
                <button
                  type="button"
                  onClick={() => preview.onDownload?.()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <FileDown className="w-4 h-4" /> Download PDF
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
