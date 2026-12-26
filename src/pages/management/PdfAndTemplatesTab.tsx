import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  Check,
  Copy,
  ExternalLink,
  Eye,
  FileDown,
  FileSpreadsheet,
  FileText,
  Package,
  QrCode,
  Receipt,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Lock,
  Trash2,
  Upload,
} from 'lucide-react';
import { deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import { db, makeSafeId } from '../../lib/firebase';
import { usePlatform } from '../../context/PlatformContext';
import { formatDate, generateCertificateNumber, generateStudentId, gradeFromScore, safeExternalUrl } from '../../lib/format';
import {
  DEFAULT_CERTIFICATE_TEMPLATE,
  SAMPLE_CERTIFICATE_NUMBER,
  SAMPLE_STUDENT_ID,
  BOOK_AUTHOR_NAME,
  LEAD_INSTRUCTOR_NAME,
  LEAD_INSTRUCTOR_TITLE,
  buildCertificateVerificationUrl,
  downloadCertificatePdf,
  downloadCourseTextbookPdf,
  downloadDigitalProductPdf,
  downloadInvoicePdf,
  downloadQuotationPdf,
  downloadReceiptPdf,
  downloadServiceDeliveryKitPdf,
  downloadTranscriptPdf,
  generateQrDataUrl,
  resolveBookAuthor,
  resolveLeadInstructor,
  resolveLeadInstructorTitle,
} from '../../lib/pdfGenerator';
import { SampleCredentialsPanel } from '../../components/SampleCredentialsPanel';
import { Modal } from '../../components/BrandUI';
import { PdfCanvasViewer } from '../../components/PdfCanvasViewer';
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
  initialSub?: 'library' | 'templates';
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
  dataUrl?: string;
  badge?: string;
  restricted?: boolean;
  onGenerateBlob?: () => Promise<Blob | void> | Blob | void;
  onDownload?: () => Promise<Blob | void> | Blob | void;
  onDelete?: () => Promise<void>;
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
  initialSub = 'library',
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

  const [sub, setSub] = useState<'library' | 'templates'>(initialSub);
  const [category, setCategory] = useState<PdfCategory>('All');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploadingLib, setUploadingLib] = useState(false);
  const [libFileTitle, setLibFileTitle] = useState('');
  const [libFileUrl, setLibFileUrl] = useState('');
  const [libFileType, setLibFileType] = useState<'pdf' | 'image' | 'banner' | 'video'>('pdf');

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  // Inline PDF Preview Modal state
  const [preview, setPreview] = useState<{
    title: string;
    blobUrl?: string;
    blob?: Blob;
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

  // Global Editable PDF Author & Lead Instructor state
  const [pdfCredits, setPdfCredits] = useState({
    defaultBookAuthor: settings.defaultBookAuthor || BOOK_AUTHOR_NAME,
    defaultLeadInstructor: settings.defaultLeadInstructor || LEAD_INSTRUCTOR_NAME,
    defaultLeadInstructorTitle: settings.defaultLeadInstructorTitle || LEAD_INSTRUCTOR_TITLE,
  });
  const [savingCredits, setSavingCredits] = useState(false);
  const [applyingAllCourses, setApplyingAllCourses] = useState(false);

  useEffect(() => {
    setPdfCredits({
      defaultBookAuthor: settings.defaultBookAuthor || BOOK_AUTHOR_NAME,
      defaultLeadInstructor: settings.defaultLeadInstructor || LEAD_INSTRUCTOR_NAME,
      defaultLeadInstructorTitle: settings.defaultLeadInstructorTitle || LEAD_INSTRUCTOR_TITLE,
    });
  }, [settings.defaultBookAuthor, settings.defaultLeadInstructor, settings.defaultLeadInstructorTitle]);

  // On-Demand Generator state (existing student enrollment OR custom recipient)
  const [genSource, setGenSource] = useState<'student' | 'custom'>('custom');
  const [selectedEnrId, setSelectedEnrId] = useState<string>('');
  const [saveToRegistry, setSaveToRegistry] = useState(true);
  const [lastIssued, setLastIssued] = useState<{
    kindLabel: string;
    recipientName: string;
    authCode: string;
    verifyUrl: string;
    qrDataUrl: string | null;
    saved: boolean;
  } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Custom / Sample document fields for live preview & on-demand issuing
  const [sample, setSample] = useState({
    recipientName: 'Amina Bello',
    studentIdCode: SAMPLE_STUDENT_ID,
    courseTitle: courses[0]?.title || 'Full-Stack Web Engineering & Cloud Delivery',
    duration: courses[0]?.duration || '12 Weeks',
    score: '92',
    grade: 'Distinction',
    remarks: '',
    issueCertType: 'completion' as 'completion' | 'participation',
  });
  const [issuingCustom, setIssuingCustom] = useState(false);

  const selectedEnrollment = useMemo(
    () => enrollments.find((e) => e.id === selectedEnrId) || null,
    [enrollments, selectedEnrId]
  );

  const handleSelectEnrollment = (enrId: string) => {
    setSelectedEnrId(enrId);
    const enr = enrollments.find((e) => e.id === enrId);
    if (!enr) return;
    const matchedCourse = courses.find((c) => c.id === enr.courseId);
    const numericScore = typeof enr.examScore === 'number' ? enr.examScore : 85;
    setSample((prev) => ({
      ...prev,
      recipientName: enr.studentName,
      studentIdCode: enr.studentIdCode || generateStudentId(),
      courseTitle: enr.courseTitle || matchedCourse?.title || prev.courseTitle,
      duration: matchedCourse?.duration || prev.duration,
      score: String(numericScore),
      grade:
        numericScore >= 85
          ? 'Distinction'
          : numericScore >= 75
            ? 'Upper Merit'
            : numericScore >= 70
              ? 'Merit'
              : 'Pass',
      remarks: enr.instructorFeedback || '',
    }));
  };

  // Build effective settings previewing unsaved template & author/instructor edits immediately
  const liveSettings: SiteSettings = useMemo(
    () => ({
      ...settings,
      defaultBookAuthor: pdfCredits.defaultBookAuthor.trim() || BOOK_AUTHOR_NAME,
      defaultLeadInstructor: pdfCredits.defaultLeadInstructor.trim() || LEAD_INSTRUCTOR_NAME,
      defaultLeadInstructorTitle: pdfCredits.defaultLeadInstructorTitle.trim() || LEAD_INSTRUCTOR_TITLE,
      certificateTemplate: tpl,
    }),
    [settings, tpl, pdfCredits]
  );

  // Aggregate EVERY PDF available across the entire website
  const allPdfs = useMemo<PdfLibraryEntry[]>(() => {
    const items: PdfLibraryEntry[] = [];

    // 1. Course Textbooks (50-page generated or custom external PDF URL)
    courses.forEach((c) => {
      items.push({
        id: `course-pdf-${c.id}`,
        title: `${c.title} — Official Textbook`,
        subtitle: `${c.category} · Author: ${resolveBookAuthor(liveSettings, c.bookAuthor)} · Instructor: ${resolveLeadInstructor(liveSettings, c.instructorName)} · ${c.customPdfUrl ? 'Custom Linked PDF' : `${c.textbookPages}-page generated PDF`}`,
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
        onDelete: async () => {
          await deleteDoc(doc(db, 'certificates', cert.id));
          await logAudit('CERTIFICATE_DELETED', cert.certificateNumber, `Deleted certificate for ${cert.studentName}`);
          await onRefresh();
          notify(`Deleted certificate ${cert.certificateNumber}.`, 'info');
        },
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
        onDelete: async () => {
          await deleteDoc(doc(db, 'businessDocs', bdoc.id));
          await logAudit('BUSINESS_DOC_DELETED', bdoc.reference, `Deleted ${bdoc.docType}: ${bdoc.title}`);
          await onRefresh();
          notify(`Deleted "${bdoc.title}".`, 'info');
        },
      });
    });

    // 8. ALL Uploaded / Linked Media & Library Files
    mediaAssets.forEach((m) => {
      const isDataUrl = m.url.startsWith('data:');
      items.push({
        id: `media-${m.id}`,
        title: m.title,
        subtitle: `${m.type.toUpperCase()} · ${m.notes || 'Website Library File'} · ${formatDate(m.createdAt)}`,
        category: 'Media PDFs',
        badge: isDataUrl ? `Uploaded ${m.type.toUpperCase()}` : m.type.toUpperCase(),
        dataUrl: isDataUrl ? m.url : undefined,
        externalUrl: isDataUrl ? undefined : safeExternalUrl(m.url),
        onDownload: isDataUrl
          ? () => {
              const a = document.createElement('a');
              a.href = m.url;
              a.download = m.title.replace(/[^a-zA-Z0-9_-]+/g, '-');
              a.click();
            }
          : undefined,
        onDelete: async () => {
          await deleteDoc(doc(db, 'mediaAssets', m.id));
          await logAudit('MEDIA_FILE_DELETED', m.id, `Deleted library file: ${m.title}`);
          await onRefresh();
          notify(`Deleted "${m.title}" from library.`, 'info');
        },
      });
    });

    return items;
  }, [courses, services, products, certificates, enrollments, orders, businessDocs, mediaAssets, paymentAccounts, liveSettings, logAudit, onRefresh, notify]);

  const handleLibraryFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 750 * 1024) {
      notify('Direct upload supports files up to 750 KB. For larger PDFs/videos, paste an external HTTPS URL.', 'error');
      e.target.value = '';
      return;
    }
    setUploadingLib(true);
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      const inferred: 'pdf' | 'image' | 'video' = file.type.includes('pdf')
        ? 'pdf'
        : file.type.includes('video')
          ? 'video'
          : 'image';
      setLibFileTitle((prev) => prev.trim() || file.name.replace(/\.[^.]+$/, ''));
      setLibFileType(inferred);
      setLibFileUrl(url);
      setUploadingLib(false);
      notify(`Loaded "${file.name}". Click Upload to Library to save.`, 'info');
    };
    reader.onerror = () => {
      setUploadingLib(false);
      notify('Could not read file.', 'error');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveLibraryUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!libFileTitle.trim() || !libFileUrl.trim()) {
      notify('Choose a file or paste an HTTPS URL and enter a title.', 'error');
      return;
    }
    try {
      const id = makeSafeId('med');
      await setDoc(doc(db, 'mediaAssets', id), {
        title: libFileTitle.trim(),
        type: libFileType,
        url: libFileUrl.trim(),
        notes: libFileUrl.startsWith('data:') ? 'Direct upload via Library' : 'External link via Library',
        createdAt: new Date().toISOString(),
      });
      await logAudit('LIBRARY_FILE_UPLOADED', id, `Uploaded: ${libFileTitle.trim()}`);
      setLibFileTitle('');
      setLibFileUrl('');
      await onRefresh();
      notify('File added to the Website Library.', 'success');
    } catch {
      notify('Could not save file to library. Confirm Super Admin sign-in.', 'error');
    }
  };

  const filteredPdfs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPdfs.filter((entry) => {
      if (category !== 'All' && entry.category !== category) return false;
      if (!q) return true;
      return `${entry.title} ${entry.subtitle} ${entry.category}`.toLowerCase().includes(q);
    });
  }, [allPdfs, category, search]);

  const openEntryPreview = async (entry: PdfLibraryEntry) => {
    if (entry.dataUrl) {
      setPreview({
        title: entry.title,
        blobUrl: entry.dataUrl,
        onDownload: entry.onDownload,
      });
      return;
    }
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
          blob: result,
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

  const savePdfCreditsSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const author = pdfCredits.defaultBookAuthor.trim() || BOOK_AUTHOR_NAME;
    const instructor = pdfCredits.defaultLeadInstructor.trim() || LEAD_INSTRUCTOR_NAME;
    const instructorTitle = pdfCredits.defaultLeadInstructorTitle.trim() || LEAD_INSTRUCTOR_TITLE;
    setSavingCredits(true);
    try {
      await setDoc(
        doc(db, 'siteSettings', 'main'),
        {
          defaultBookAuthor: author,
          defaultLeadInstructor: instructor,
          defaultLeadInstructorTitle: instructorTitle,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      await logAudit('PDF_CREDITS_UPDATED', 'siteSettings/main', `Author: ${author}, Lead Instructor: ${instructor} (${instructorTitle})`);
      await refreshPublicData();
      notify('Default PDF Author & Lead Instructor saved for all PDF materials.', 'success');
    } catch {
      notify('Could not save default PDF credits. Confirm Management sign-in.', 'error');
    } finally {
      setSavingCredits(false);
    }
  };

  const applyCreditsToAllCourses = async () => {
    const author = pdfCredits.defaultBookAuthor.trim() || BOOK_AUTHOR_NAME;
    const instructor = pdfCredits.defaultLeadInstructor.trim() || LEAD_INSTRUCTOR_NAME;
    const instructorTitle = pdfCredits.defaultLeadInstructorTitle.trim() || LEAD_INSTRUCTOR_TITLE;
    setApplyingAllCourses(true);
    try {
      await Promise.all(
        courses.map((c) =>
          setDoc(
            doc(db, 'courses', c.id),
            {
              ...c,
              bookAuthor: author,
              instructorName: instructor,
              instructorTitle,
            },
            { merge: true }
          )
        )
      );
      await setDoc(
        doc(db, 'siteSettings', 'main'),
        {
          defaultBookAuthor: author,
          defaultLeadInstructor: instructor,
          defaultLeadInstructorTitle: instructorTitle,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      await logAudit('PDF_CREDITS_APPLIED_ALL_COURSES', 'courses/*', `Updated ${courses.length} courses → Author: ${author}, Lead Instructor: ${instructor}`);
      await refreshPublicData();
      await onRefresh();
      notify(`Updated Author & Lead Instructor across all ${courses.length} course textbooks.`, 'success');
    } catch {
      notify('Could not update all courses. Confirm Super Admin sign-in.', 'error');
    } finally {
      setApplyingAllCourses(false);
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
    issuedBy: tpl.signatory2Name || profile?.fullName || 'Aliyu Gentle Ahmed',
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
        setPreview({ title, blobUrl: url, blob, onDownload });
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

  const handleGenerateOnDemand = async (kind: 'completion' | 'participation' | 'transcript') => {
    const activeEnr = genSource === 'student' ? selectedEnrollment : null;
    const recipientName = (activeEnr ? sample.recipientName || activeEnr.studentName : sample.recipientName).trim();
    const courseTitle = (activeEnr ? sample.courseTitle || activeEnr.courseTitle : sample.courseTitle).trim();
    if (!recipientName || !courseTitle) {
      notify(
        genSource === 'student'
          ? 'Select a student enrollment first (or switch to Custom Recipient Details).'
          : 'Enter Recipient Name and Programme / Course Title first.',
        'error'
      );
      return;
    }

    setIssuingCustom(true);
    setBusyId(`ondemand-${kind}`);
    try {
      const matchedCourse =
        (activeEnr && courses.find((c) => c.id === activeEnr.courseId)) ||
        courses.find((c) => c.title.toLowerCase() === courseTitle.toLowerCase()) ||
        courses[0];
      const certNumber = generateCertificateNumber();
      const authCode = saveToRegistry
        ? certNumber
        : activeEnr?.certificateId || sample.studentIdCode.trim() || certNumber;
      const numericScore = Math.min(100, Math.max(0, Number(sample.score) || 85));
      const now = new Date().toISOString();
      const studentIdCode = (sample.studentIdCode.trim() || activeEnr?.studentIdCode || generateStudentId());

      if (kind === 'transcript') {
        const baseEnr = activeEnr
          ? {
              ...activeEnr,
              studentName: recipientName,
              studentIdCode,
              courseTitle,
              examScore: numericScore,
              instructorFeedback: sample.remarks.trim() || activeEnr.instructorFeedback,
            }
          : buildSampleEnrollment().enr;

        const transcriptEnr: Enrollment = activeEnr
          ? baseEnr
          : {
              ...baseEnr,
              id: certNumber,
              studentName: recipientName,
              studentIdCode,
              courseTitle,
              examScore: numericScore,
              instructorFeedback: sample.remarks.trim() || undefined,
              approvedBy: tpl.signatory2Name || profile?.fullName || 'Academic Registrar',
            };

        if (saveToRegistry) {
          const transcriptCert: Certificate = {
            id: certNumber,
            certificateNumber: certNumber,
            studentId: activeEnr?.studentId || 'custom-issued',
            studentIdCode,
            studentName: recipientName,
            courseId: activeEnr?.courseId || matchedCourse?.id || 'custom',
            courseTitle,
            certificateType: 'completion',
            duration: sample.duration.trim() || matchedCourse?.duration || undefined,
            grade: `Transcript · ${gradeFromScore(numericScore).grade}`,
            issuedBy: tpl.signatory2Name || profile?.fullName || 'Academic Registrar',
            issuedAt: now,
          };
          await setDoc(doc(db, 'certificates', certNumber), transcriptCert);
          if (activeEnr) {
            await updateDoc(doc(db, 'enrollments', activeEnr.id), {
              certificateId: certNumber,
              transcriptIssuedAt: now,
              updatedAt: now,
            });
          }
          await onRefresh();
        }

        await downloadTranscriptPdf(transcriptEnr, matchedCourse, liveSettings, authCode, 'download');
        await logAudit('TRANSCRIPT_GENERATED', authCode, `${recipientName} — ${courseTitle} (Registered: ${saveToRegistry ? 'Yes' : 'No'})`);
        const verifyUrl = buildCertificateVerificationUrl(authCode);
        const qrDataUrl = await generateQrDataUrl(verifyUrl);
        setLastIssued({
          kindLabel: 'Official Academic Transcript',
          recipientName,
          authCode,
          verifyUrl,
          qrDataUrl,
          saved: saveToRegistry,
        });
        notify(`Academic transcript (${authCode}) generated & downloaded with QR authentication barcode.`, 'success');
      } else {
        const cert: Certificate = {
          id: authCode,
          certificateNumber: authCode,
          studentId: activeEnr?.studentId || 'custom-issued',
          studentIdCode,
          studentName: recipientName,
          courseId: activeEnr?.courseId || matchedCourse?.id || 'custom',
          courseTitle,
          certificateType: kind,
          duration: sample.duration.trim() || matchedCourse?.duration || undefined,
          grade: kind === 'participation' ? 'Active Participant' : sample.grade || 'Distinction',
          issuedBy: tpl.signatory2Name || profile?.fullName || 'Aliyu Gentle Ahmed',
          issuedAt: now,
        };
        if (saveToRegistry) {
          await setDoc(doc(db, 'certificates', authCode), cert);
          if (activeEnr) {
            await updateDoc(doc(db, 'enrollments', activeEnr.id), {
              certificateId: authCode,
              updatedAt: now,
            });
          }
          await onRefresh();
        }
        await downloadCertificatePdf(cert, liveSettings, 'download');
        await logAudit(
          `CERTIFICATE_${kind.toUpperCase()}_GENERATED`,
          authCode,
          `${recipientName} — ${courseTitle} (Registered: ${saveToRegistry ? 'Yes' : 'No'})`
        );
        const verifyUrl = buildCertificateVerificationUrl(authCode);
        const qrDataUrl = await generateQrDataUrl(verifyUrl);
        setLastIssued({
          kindLabel: kind === 'participation' ? 'Certificate of Participation' : 'Certificate of Completion',
          recipientName,
          authCode,
          verifyUrl,
          qrDataUrl,
          saved: saveToRegistry,
        });
        notify(
          `${kind === 'participation' ? 'Participation' : 'Completion'} certificate (${authCode}) generated & downloaded with QR authentication barcode.`,
          'success'
        );
      }
    } catch {
      notify('Could not generate or save credential. Confirm Management sign-in and try again.', 'error');
    } finally {
      setIssuingCustom(false);
      setBusyId(null);
    }
  };

  const copyVerifyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      notify('Barcode verification link copied.', 'success');
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      notify('Could not copy link automatically.', 'error');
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
          <QrCode className="w-3.5 h-3.5" /> Generate Certs, Transcripts &amp; Templates
        </button>
      </div>

      {sub === 'library' && (
        <div className="space-y-5">
          {/* Global Editable PDF Author & Lead Instructor Card */}
          <form onSubmit={savePdfCreditsSettings} className="bg-white rounded-xl border-2 border-[#4C1D95]/25 p-5 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#2E1065]">
                  Global PDF Author &amp; Lead Instructor (Editable)
                </h3>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Default across all Course Textbooks, Service SOP Kits, and Digital Product PDFs. Edit anytime and click Save Defaults or Apply to All Courses.
                </p>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-[#F5F3FF] text-[#4C1D95] border border-[#DDD6FE]">
                Live on PDF Exports
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Default Book / PDF Author</label>
                <input
                  value={pdfCredits.defaultBookAuthor}
                  onChange={(e) => setPdfCredits({ ...pdfCredits, defaultBookAuthor: e.target.value })}
                  placeholder={BOOK_AUTHOR_NAME}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg font-medium"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Default Lead Instructor</label>
                <input
                  value={pdfCredits.defaultLeadInstructor}
                  onChange={(e) => setPdfCredits({ ...pdfCredits, defaultLeadInstructor: e.target.value })}
                  placeholder={LEAD_INSTRUCTOR_NAME}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg font-medium"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">Lead Instructor Title</label>
                <input
                  value={pdfCredits.defaultLeadInstructorTitle}
                  onChange={(e) => setPdfCredits({ ...pdfCredits, defaultLeadInstructorTitle: e.target.value })}
                  placeholder={LEAD_INSTRUCTOR_TITLE}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  setPdfCredits({
                    defaultBookAuthor: BOOK_AUTHOR_NAME,
                    defaultLeadInstructor: LEAD_INSTRUCTOR_NAME,
                    defaultLeadInstructorTitle: LEAD_INSTRUCTOR_TITLE,
                  })
                }
                className="px-3 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset to ALIYU GENTLE AHMED
              </button>
              <button
                type="button"
                disabled={applyingAllCourses}
                onClick={applyCreditsToAllCourses}
                className="px-4 py-2 bg-[#C9A24B] hover:bg-[#B48D38] text-[#1A0A3B] text-xs font-bold rounded-lg cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {applyingAllCourses ? 'Applying...' : `Apply to All ${courses.length} Courses`}
              </button>
              <button
                type="submit"
                disabled={savingCredits}
                className="px-4 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                {savingCredits ? 'Saving...' : 'Save Defaults'}
              </button>
            </div>
          </form>

          {/* Upload / Add Any File to Website Library */}
          <form onSubmit={handleSaveLibraryUpload} className="bg-white rounded-xl border border-[#DDD6FE] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#2E1065] inline-flex items-center gap-1.5">
                  <Upload className="w-4 h-4 text-[#4C1D95]" /> Upload File to Website Library
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Upload PDFs, images, banners, or documents directly (≤ 750 KB) or paste an HTTPS URL for larger files.
                </p>
              </div>
              <label className="px-3.5 py-2 bg-[#F5F3FF] border border-[#DDD6FE] text-[#4C1D95] text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                {uploadingLib ? 'Reading...' : 'Choose File'}
                <input
                  type="file"
                  accept="application/pdf,image/*,video/mp4,.doc,.docx,.txt"
                  onChange={handleLibraryFilePicked}
                  className="sr-only"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                required
                placeholder="File Title"
                value={libFileTitle}
                onChange={(e) => setLibFileTitle(e.target.value)}
                className="sm:col-span-4 px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
              <select
                value={libFileType}
                onChange={(e) => setLibFileType(e.target.value as 'pdf' | 'image' | 'banner' | 'video')}
                className="sm:col-span-2 px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
              >
                <option value="pdf">PDF</option>
                <option value="image">Image</option>
                <option value="banner">Banner</option>
                <option value="video">Video</option>
              </select>
              <input
                required
                placeholder="https://... (auto-filled when uploading)"
                value={libFileUrl.startsWith('data:') ? `[Uploaded File — ${Math.round(libFileUrl.length / 1024)} KB]` : libFileUrl}
                onChange={(e) => setLibFileUrl(e.target.value)}
                readOnly={libFileUrl.startsWith('data:')}
                className="sm:col-span-4 px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg bg-zinc-50"
              />
              <button
                type="submit"
                className="sm:col-span-2 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Save to Library
              </button>
            </div>
          </form>

          <div className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-900">Complete Website PDF &amp; File Library</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  View, download, upload, or delete files across Pluracore — including course textbooks, service SOP execution kits, digital products, issued certificates, transcripts, invoices, receipts, and media documents.
                </p>
              </div>
              <div className="relative w-full sm:w-64 shrink-0">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search library files..."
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
                            <ExternalLink className="w-3.5 h-3.5" /> Open
                          </>
                        ) : (
                          <>
                            <FileDown className="w-3.5 h-3.5" />
                            {busyId === `dl-${entry.id}` ? 'Preparing...' : 'Download'}
                          </>
                        )}
                      </button>
                      {entry.onDelete && (
                        <button
                          type="button"
                          onClick={() => entry.onDelete?.()}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold rounded-lg cursor-pointer"
                          title="Delete file"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      )}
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

          {/* On-Demand Certificate & Transcript Generator (Anytime, QR Barcode Authenticated) */}
          <div className="bg-white rounded-xl border-2 border-[#4C1D95]/30 p-6 space-y-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95] inline-flex items-center gap-1.5">
                  <QrCode className="w-3.5 h-3.5" /> Instant Academic Management Studio
                </p>
                <h3 className="font-display text-lg font-bold text-zinc-900 mt-1 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#C9A24B]" /> Generate Transcript, Participation &amp; Completion Certificate Anytime
                </h3>
                <p className="text-xs text-zinc-600 mt-0.5">
                  Every document generated here embeds a scannable <strong>QR Authentication Barcode</strong> linking directly back to the Pluracore Academic Management verification registry.
                </p>
              </div>
              <div className="flex gap-1 p-1 bg-zinc-100 rounded-lg shrink-0">
                <button
                  type="button"
                  onClick={() => setGenSource('student')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    genSource === 'student' ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
                  }`}
                >
                  Existing Student
                </button>
                <button
                  type="button"
                  onClick={() => setGenSource('custom')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    genSource === 'custom' ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
                  }`}
                >
                  Custom Recipient
                </button>
              </div>
            </div>

            {genSource === 'student' && (
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Select Student Enrollment ({enrollments.length} records)
                </label>
                <select
                  value={selectedEnrId}
                  onChange={(e) => handleSelectEnrollment(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs border border-zinc-300 rounded-lg bg-white"
                >
                  <option value="">-- Choose any registered / approved student --</option>
                  {enrollments.map((enr) => (
                    <option key={enr.id} value={enr.id}>
                      {enr.studentName} ({enr.studentIdCode || 'ID Pending'}) — {enr.courseTitle} [{enr.status}]
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">Recipient Full Name</label>
                <input
                  placeholder="Recipient Full Name"
                  value={sample.recipientName}
                  onChange={(e) => setSample({ ...sample, recipientName: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">Student / Ref ID</label>
                <input
                  placeholder="Student / Ref ID"
                  value={sample.studentIdCode}
                  onChange={(e) => setSample({ ...sample, studentIdCode: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">Programme / Course Title</label>
                <input
                  placeholder="Course / Programme Title"
                  value={sample.courseTitle}
                  onChange={(e) => setSample({ ...sample, courseTitle: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">Duration</label>
                <input
                  placeholder="Duration (e.g. 8 Weeks)"
                  value={sample.duration}
                  onChange={(e) => setSample({ ...sample, duration: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">Certificate Standing</label>
                <select
                  value={sample.grade}
                  onChange={(e) => setSample({ ...sample, grade: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                >
                  <option value="Distinction">Standing: Distinction</option>
                  <option value="Upper Merit">Standing: Upper Merit</option>
                  <option value="Merit">Standing: Merit</option>
                  <option value="Pass">Standing: Pass</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">Transcript Overall Score %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="Score %"
                  value={sample.score}
                  onChange={(e) => setSample({ ...sample, score: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg font-mono"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">Optional Transcript / Faculty Remarks</label>
                <input
                  placeholder="Optional remark printed on the Academic Transcript..."
                  value={sample.remarks}
                  onChange={(e) => setSample({ ...sample, remarks: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={saveToRegistry}
                onChange={(e) => setSaveToRegistry(e.target.checked)}
                className="rounded border-zinc-300 text-[#4C1D95]"
              />
              <span>
                <strong>Register in live QR authentication database</strong> (recommended so anyone scanning the barcode confirms it as authentic)
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                disabled={issuingCustom}
                onClick={() => handleGenerateOnDemand('completion')}
                className="px-4 py-2.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Award className="w-4 h-4" />
                {busyId === 'ondemand-completion' ? 'Generating...' : 'Completion Certificate'}
              </button>
              <button
                type="button"
                disabled={issuingCustom}
                onClick={() => handleGenerateOnDemand('participation')}
                className="px-4 py-2.5 bg-[#C9A24B] hover:bg-[#B8923E] text-[#1A0A3B] text-xs font-bold rounded-lg cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Award className="w-4 h-4" />
                {busyId === 'ondemand-participation' ? 'Generating...' : 'Participation Certificate'}
              </button>
              <button
                type="button"
                disabled={issuingCustom}
                onClick={() => handleGenerateOnDemand('transcript')}
                className="px-4 py-2.5 bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <FileSpreadsheet className="w-4 h-4" />
                {busyId === 'ondemand-transcript' ? 'Generating...' : 'Academic Transcript'}
              </button>
            </div>

            {lastIssued && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                {lastIssued.qrDataUrl && (
                  <img
                    src={lastIssued.qrDataUrl}
                    alt={`QR authentication code for ${lastIssued.authCode}`}
                    className="w-20 h-20 rounded-lg border border-emerald-300 bg-white p-1 shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                    {lastIssued.saved ? 'Registered & Live for Barcode Authentication' : 'Downloaded (Draft — Not Saved to Registry)'}
                  </p>
                  <p className="text-sm font-bold text-emerald-950">
                    {lastIssued.kindLabel} — {lastIssued.recipientName}
                  </p>
                  <p className="font-mono text-xs text-emerald-900 break-all">
                    Auth Code: <strong>{lastIssued.authCode}</strong>
                  </p>
                  <p className="text-[11px] text-emerald-800 break-all">{lastIssued.verifyUrl}</p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyVerifyUrl(lastIssued.verifyUrl)}
                    className="px-3 py-1.5 bg-white border border-emerald-300 text-emerald-900 text-xs font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedUrl ? 'Copied' : 'Copy Link'}
                  </button>
                  <a
                    href={lastIssued.verifyUrl}
                    className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Test Auth Page
                  </a>
                </div>
              </div>
            )}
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
              <PdfCanvasViewer
                src={preview.blobUrl}
                blob={preview.blob}
                title={preview.title}
                onDownload={preview.onDownload}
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
