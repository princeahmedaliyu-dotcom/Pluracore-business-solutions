import React, { useEffect, useState } from 'react';
import {
  Globe,
  Plus,
  Trash2,
  Award,
  CheckCircle2,
  XCircle,
  FileDown,
  BookOpen,
  Pencil,
  Sparkles,
  Pin,
  Briefcase,
  Eye,
  KeyRound,
  FileSpreadsheet,
  ShieldCheck,
  Mail,
  Video,
  ExternalLink,
  Search,
  Lock,
  Unlock,
  RefreshCw,
} from 'lucide-react';
import { arrayUnion, collection, deleteDoc, doc, getDocs, limit, query, setDoc, updateDoc } from 'firebase/firestore';
import { db, makeSafeId } from '../../lib/firebase';
import { usePlatform } from '../../context/PlatformContext';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  generateCertificateNumber,
  generateDefaultStudentPassword,
  generateStudentId,
  generateStudentUsername,
  makeUsernameKey,
  safeExternalUrl,
} from '../../lib/format';
import {
  downloadCertificatePdf,
  downloadCourseTextbookPdf,
  downloadDigitalProductPdf,
  downloadServiceDeliveryKitPdf,
  downloadTranscriptPdf,
} from '../../lib/pdfGenerator';
import { DEFAULT_BOOK_AUTHOR, DEFAULT_LEAD_INSTRUCTOR, DEFAULT_LEAD_INSTRUCTOR_TITLE } from '../../data/defaults';
import {
  assignStaffToCourse,
  removeCoursePeer,
  removeStaffFromCourse,
  sendStudentApprovalEmail,
  syncCoursePeer,
} from '../../lib/studentAdmin';
import {
  ApprovalCredentialPayload,
  ApprovalCredentialsModal,
} from '../../components/ApprovalCredentialsModal';
import { Modal, formatStatusLabel, statusTextStyle } from '../../components/BrandUI';
import {
  AssignmentSubmission,
  ClassSchedule,
  Course,
  CourseStaffAssignment,
  DomainExtension,
  DomainRecord,
  Enrollment,
  ForumPost,
  ProductItem,
  ServiceItem,
  UserProfile,
} from '../../types/pluracore';

interface Props {
  users: UserProfile[];
  enrollments: Enrollment[];
  domainRecords: DomainRecord[];
  classSchedules: ClassSchedule[];
  submissions: AssignmentSubmission[];
  forumPosts: ForumPost[];
  onRefresh: () => Promise<void>;
}

const DEFAULT_EXEC_MATERIALS = [
  'Client Intake & Discovery Questionnaire',
  'Pluracore Branded Proposal / Scope Confirmation Sheet',
  'Working Project Folder & Versioned Template Files',
  'Quality Assurance (QA) Pre-Delivery Audit Checklist',
  'Client Handover & Sign-Off Summary Document',
];

const DEFAULT_INTAKE_QUESTIONS = [
  'What is the primary business goal and target audience for this engagement?',
  'Do you have existing brand assets (logo, palette, copy, or reference links)?',
  'What is your target launch or delivery deadline and primary stakeholder contact?',
  'Are there specific compliance, regional, or technical requirements to follow?',
  'What measurable result will confirm successful delivery?',
];

const DEFAULT_QA_CHECKLIST = [
  'Payment verified in Management Portal before kickoff',
  'All deliverables match the agreed service scope',
  'Official Pluracore branding and naming standards applied',
  'Spelling, factual accuracy, links, and file integrity verified',
  'Final archive saved and handover receipt issued to client',
];

export const CatalogAndAcademyTab: React.FC<Props> = ({
  users,
  enrollments,
  domainRecords,
  classSchedules,
  submissions,
  forumPosts,
  onRefresh,
}) => {
  const { extensions, services, products, courses, settings, refreshPublicData, logAudit, notify, profile, firebaseUser, sendPasswordReset } = usePlatform();
  const [sub, setSub] = useState<'domains' | 'services' | 'products' | 'academy' | 'approvals' | 'classroom'>('domains');
  const [registrarInfo, setRegistrarInfo] = useState<{
    configured: boolean;
    provider: string;
    lookupMode: string;
    requiredEnvVars: string[];
  } | null>(null);

  const [newExt, setNewExt] = useState({ extension: '.xyz', category: 'Global' as DomainExtension['category'], registrationPrice: 12000, renewalPrice: 18000, transferPrice: 16000, profitMargin: 20 });
  const [editExt, setEditExt] = useState<DomainExtension | null>(null);

  // Domain Access Grant state
  const [grantDomain, setGrantDomain] = useState({
    userId: '',
    ownerEmail: '',
    domainName: '',
    extension: '.com',
    status: 'active' as DomainRecord['status'],
    expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    nameservers: 'ns1.pluracore.com, ns2.pluracore.com',
    cpanelUrl: '',
    accessNotes: '',
  });
  const [editDomainAccess, setEditDomainAccess] = useState<DomainRecord | null>(null);

  const [newSrv, setNewSrv] = useState({ title: '', category: 'Business Services' as ServiceItem['category'], price: 50000, deliveryTime: '5 business days', shortDescription: '' });
  const [editSrv, setEditSrv] = useState<ServiceItem | null>(null);
  const [kitSrv, setKitSrv] = useState<ServiceItem | null>(null);

  const [newProd, setNewProd] = useState({ title: '', category: 'Business Templates', price: 15000, fileLabel: 'PDF Guide', description: '', downloadUrl: '' });
  const [editProd, setEditProd] = useState<ProductItem | null>(null);
  const [kitProd, setKitProd] = useState<ProductItem | null>(null);

  const [newCourse, setNewCourse] = useState({ title: '', category: 'Software & Engineering', duration: '8 Weeks', fee: 65000, instructorName: DEFAULT_LEAD_INSTRUCTOR, bookAuthor: DEFAULT_BOOK_AUTHOR, summary: '' });
  const [editCourse, setEditCourse] = useState<Course | null>(null);
  const [generatingOutline, setGeneratingOutline] = useState(false);
  const [syncingPeers, setSyncingPeers] = useState(false);

  // Permanent delete, search & bulk delete state
  const [courseSearch, setCourseSearch] = useState('');
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'course' | 'service' | 'product'; id: string; title: string } | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Google Meet classroom configuration & scheduler
  const [defaultMeetUrl, setDefaultMeetUrl] = useState(settings.defaultGoogleMeetUrl || '');
  const [savingMeetUrl, setSavingMeetUrl] = useState(false);
  const [mgmtClass, setMgmtClass] = useState({
    courseId: courses[0]?.id || '',
    title: '',
    platform: 'Google Meet' as ClassSchedule['platform'],
    meetingUrl: settings.defaultGoogleMeetUrl || '',
    scheduledAt: '',
    durationMinutes: 60,
  });

  useEffect(() => {
    setDefaultMeetUrl(settings.defaultGoogleMeetUrl || '');
  }, [settings.defaultGoogleMeetUrl]);

  const [enrDrafts, setEnrDrafts] = useState<Record<string, { score: string; feedback: string; feeRef: string }>>({});
  const [inspectEnr, setInspectEnr] = useState<Enrollment | null>(null);
  const [moduleScoreDraft, setModuleScoreDraft] = useState<Record<string, string>>({});
  const [subGradeDrafts, setSubGradeDrafts] = useState<Record<string, { score: string; feedback: string }>>({});

  // Subject restriction / lift restriction modal state
  const [restrictTarget, setRestrictTarget] = useState<{
    kind: 'course' | 'enrollment';
    id: string;
    title: string;
    currentlyRestricted: boolean;
    reason: string;
  } | null>(null);
  const [restrictBusy, setRestrictBusy] = useState(false);

  // Delete student application modal state (Management only)
  const [deleteEnrTarget, setDeleteEnrTarget] = useState<Enrollment | null>(null);
  const [deletingEnrBusy, setDeletingEnrBusy] = useState(false);

  // Course-Staff assignment & approval email modal state
  const [staffAssignments, setStaffAssignments] = useState<CourseStaffAssignment[]>([]);
  const [assignPickByCourse, setAssignPickByCourse] = useState<Record<string, string>>({});
  const [assignBusyKey, setAssignBusyKey] = useState<string | null>(null);
  const [approvalCreds, setApprovalCreds] = useState<ApprovalCredentialPayload | null>(null);

  const staffCandidates = users.filter((u) =>
    ['staff', 'instructor', 'management', 'super_admin'].includes(u.role)
  );

  const loadStaffAssignments = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'courseStaffAssignments'), limit(300)));
      setStaffAssignments(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CourseStaffAssignment, 'id'>) }))
          .filter((a) => a.active)
      );
    } catch {
      // ignore if empty or restricted
    }
  };

  useEffect(() => {
    fetch('/api/integrations/status')
      .then((r) => r.json())
      .then((d) => setRegistrarInfo(d.registrar))
      .catch(() => null);
    loadStaffAssignments();
  }, []);

  const handleAssignStaff = async (course: Course, staffUid: string) => {
    const staffUser = staffCandidates.find((u) => u.uid === staffUid);
    if (!staffUser) return;
    setAssignBusyKey(`${course.id}__${staffUid}`);
    try {
      await assignStaffToCourse(course, staffUser, profile?.fullName || 'Management');
      await logAudit('COURSE_STAFF_ASSIGNED', course.id, `${staffUser.fullName} assigned to ${course.title}`);
      await loadStaffAssignments();
      setAssignPickByCourse((prev) => ({ ...prev, [course.id]: '' }));
      notify(`Assigned ${staffUser.fullName} to teach "${course.title}".`, 'success');
    } catch {
      notify('Could not assign staff member to course.', 'error');
    } finally {
      setAssignBusyKey(null);
    }
  };

  const handleUnassignStaff = async (assign: CourseStaffAssignment) => {
    setAssignBusyKey(assign.id);
    try {
      await removeStaffFromCourse(assign.courseId, assign.staffUid);
      await logAudit('COURSE_STAFF_REMOVED', assign.courseId, `${assign.staffName} removed from ${assign.courseTitle}`);
      await loadStaffAssignments();
      notify(`Removed ${assign.staffName} from "${assign.courseTitle}".`, 'info');
    } catch {
      notify('Could not remove staff assignment.', 'error');
    } finally {
      setAssignBusyKey(null);
    }
  };

  const addExtension = async (e: React.FormEvent) => {
    e.preventDefault();
    const extClean = newExt.extension.startsWith('.') ? newExt.extension.toLowerCase() : `.${newExt.extension.toLowerCase()}`;
    const id = `ext-${extClean.replace(/[^a-z0-9]+/g, '-')}`;
    await setDoc(doc(db, 'domainExtensions', id), {
      id,
      ...newExt,
      extension: extClean,
      currency: 'NGN',
      active: true,
      featured: false,
    });
    await refreshPublicData();
    await logAudit('EXTENSION_ADDED', extClean, `Price: ${newExt.registrationPrice}`);
    notify(`Added ${extClean} to domain marketplace.`, 'success');
  };

  const saveEditExtension = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editExt) return;
    await setDoc(doc(db, 'domainExtensions', editExt.id), editExt);
    await refreshPublicData();
    await logAudit('EXTENSION_UPDATED', editExt.extension, `Register: ${editExt.registrationPrice}, Renew: ${editExt.renewalPrice}`);
    setEditExt(null);
    notify('Domain extension updated.', 'success');
  };

  const deleteExtension = async (ext: DomainExtension) => {
    await deleteDoc(doc(db, 'domainExtensions', ext.id));
    await refreshPublicData();
    notify(`Removed ${ext.extension}.`, 'info');
  };

  const updateDomainRecordStatus = async (rec: DomainRecord, status: DomainRecord['status']) => {
    await updateDoc(doc(db, 'domainRecords', rec.id), { status });
    if (status === 'active' && rec.userId && rec.userId !== 'pending-email-claim') {
      await setDoc(doc(db, 'notifications', makeSafeId('ntf')), {
        userId: rec.userId,
        title: `Custom Domain Active: ${rec.domainName}`,
        body: `Your purchased domain ${rec.domainName} is now active and ready. Open Customer Portal → My Domains to view nameservers and DNS/control panel details.`,
        type: 'domain',
        read: false,
        createdAt: new Date().toISOString(),
      });
    }
    await logAudit('DOMAIN_RECORD_UPDATED', rec.domainName, `Status -> ${status}`);
    await onRefresh();
    notify(`${rec.domainName} marked ${formatStatusLabel(status)}.`, 'success');
  };

  const deleteDomainRecord = async (rec: DomainRecord) => {
    await deleteDoc(doc(db, 'domainRecords', rec.id));
    await logAudit('DOMAIN_RECORD_DELETED', rec.domainName, rec.ownerEmail || rec.userId);
    await onRefresh();
    notify(`Removed domain record ${rec.domainName}.`, 'info');
  };

  const handleGrantDomainAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetUser = users.find((u) => u.uid === grantDomain.userId);
    const email = (grantDomain.ownerEmail || targetUser?.email || '').trim().toLowerCase();
    const cleanDomain = grantDomain.domainName.trim().toLowerCase();
    if (!cleanDomain || (!targetUser && !email)) {
      notify('Enter a domain name and select a user or provide an email address.', 'error');
      return;
    }
    const id = makeSafeId('dom');
    const now = new Date().toISOString();
    const ext = grantDomain.extension.startsWith('.')
      ? grantDomain.extension.toLowerCase()
      : `.${grantDomain.extension.toLowerCase()}`;
    const fullDomain = cleanDomain.includes('.') ? cleanDomain : `${cleanDomain}${ext}`;
    await setDoc(doc(db, 'domainRecords', id), {
      userId: targetUser?.uid || 'pending-email-claim',
      ownerEmail: email,
      domainName: fullDomain,
      extension: ext,
      action: 'register',
      price: 0,
      status: grantDomain.status,
      nameservers: grantDomain.nameservers.trim(),
      cpanelUrl: grantDomain.cpanelUrl.trim(),
      accessNotes: grantDomain.accessNotes.trim(),
      grantedBy: profile?.fullName || 'Management',
      grantedAt: now,
      revoked: false,
      registeredAt: now,
      expiresAt: new Date(grantDomain.expiresAt || Date.now() + 365 * 86400000).toISOString(),
    });
    if (targetUser) {
      await setDoc(doc(db, 'notifications', makeSafeId('ntf')), {
        userId: targetUser.uid,
        title: `Domain Access Granted: ${fullDomain}`,
        body: `Management has granted you access to manage ${fullDomain}. Open Customer Portal → My Domains to view access details.`,
        type: 'domain',
        read: false,
        createdAt: now,
      });
    }
    await logAudit('DOMAIN_ACCESS_GRANTED', fullDomain, `Assigned to ${email || targetUser?.uid}`);
    setGrantDomain({
      userId: '',
      ownerEmail: '',
      domainName: '',
      extension: '.com',
      status: 'active',
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      nameservers: 'ns1.pluracore.com, ns2.pluracore.com',
      cpanelUrl: '',
      accessNotes: '',
    });
    await onRefresh();
    notify(`Domain access granted for ${fullDomain}.`, 'success');
  };

  const toggleDomainRevoked = async (rec: DomainRecord) => {
    const next = !rec.revoked;
    await updateDoc(doc(db, 'domainRecords', rec.id), { revoked: next });
    await logAudit(next ? 'DOMAIN_ACCESS_REVOKED' : 'DOMAIN_ACCESS_RESTORED', rec.domainName, rec.ownerEmail || rec.userId);
    await onRefresh();
    notify(next ? `Access revoked for ${rec.domainName}.` : `Access restored for ${rec.domainName}.`, 'info');
  };

  const saveEditDomainAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDomainAccess) return;
    await updateDoc(doc(db, 'domainRecords', editDomainAccess.id), {
      ownerEmail: (editDomainAccess.ownerEmail || '').trim().toLowerCase(),
      nameservers: (editDomainAccess.nameservers || '').trim(),
      cpanelUrl: (editDomainAccess.cpanelUrl || '').trim(),
      accessNotes: (editDomainAccess.accessNotes || '').trim(),
      status: editDomainAccess.status,
    });
    if (editDomainAccess.userId && editDomainAccess.userId !== 'pending-email-claim') {
      await setDoc(doc(db, 'notifications', makeSafeId('ntf')), {
        userId: editDomainAccess.userId,
        title: `Domain Delivery Updated: ${editDomainAccess.domainName}`,
        body: `Your custom domain ${editDomainAccess.domainName} (${formatStatusLabel(editDomainAccess.status)}) configuration has been updated. Open Customer Portal → My Domains to view DNS/nameservers and access notes.`,
        type: 'domain',
        read: false,
        createdAt: new Date().toISOString(),
      });
    }
    await onRefresh();
    setEditDomainAccess(null);
    notify('Custom domain delivered & saved. Customer has been notified.', 'success');
  };

  const saveServiceToolkit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kitSrv) return;
    await setDoc(doc(db, 'services', kitSrv.id), { ...kitSrv, updatedAt: new Date().toISOString() });
    await refreshPublicData();
    await logAudit('SERVICE_KIT_UPDATED', kitSrv.title, 'Updated execution materials & SOP notes');
    notify(`Saved delivery materials & SOP for "${kitSrv.title}".`, 'success');
  };

  const saveProductToolkit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kitProd) return;
    await setDoc(doc(db, 'products', kitProd.id), kitProd);
    await refreshPublicData();
    await logAudit('PRODUCT_KIT_UPDATED', kitProd.title, 'Updated execution materials & SOP notes');
    notify(`Saved delivery materials & SOP for "${kitProd.title}".`, 'success');
  };

  const addService = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = makeSafeId('srv');
    const item: ServiceItem = {
      id,
      title: newSrv.title.trim(),
      category: newSrv.category,
      shortDescription: newSrv.shortDescription.trim(),
      fullDescription: newSrv.shortDescription.trim(),
      deliverables: ['Professional scope execution', 'Quality verification review', 'Final client handover'],
      price: Number(newSrv.price) || 0,
      currency: 'NGN',
      deliveryTime: newSrv.deliveryTime.trim(),
      imageUrl: settings.heroImageUrl,
      published: true,
      featured: false,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'services', id), item);
    await refreshPublicData();
    setNewSrv({ title: '', category: 'Business Services', price: 50000, deliveryTime: '5 business days', shortDescription: '' });
    notify(`Service "${item.title}" published.`, 'success');
  };

  const saveEditService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editSrv) return;
    await setDoc(doc(db, 'services', editSrv.id), { ...editSrv, updatedAt: new Date().toISOString() });
    await refreshPublicData();
    setEditSrv(null);
    notify(`Service "${editSrv.title}" updated.`, 'success');
  };

  const removeService = async (srv: ServiceItem) => {
    setDeleteTarget({ kind: 'service', id: srv.id, title: srv.title });
  };

  const addProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = makeSafeId('prod');
    const item: ProductItem = {
      id,
      title: newProd.title.trim(),
      category: newProd.category.trim(),
      description: newProd.description.trim(),
      price: Number(newProd.price) || 0,
      currency: 'NGN',
      fileLabel: newProd.fileLabel.trim(),
      downloadUrl: newProd.downloadUrl.trim(),
      imageUrl: settings.heroImageUrl,
      published: true,
    };
    await setDoc(doc(db, 'products', id), item);
    await refreshPublicData();
    setNewProd({ title: '', category: 'Business Templates', price: 15000, fileLabel: 'PDF Guide', description: '', downloadUrl: '' });
    notify(`Product "${item.title}" published.`, 'success');
  };

  const saveEditProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProd) return;
    await setDoc(doc(db, 'products', editProd.id), editProd);
    await refreshPublicData();
    setEditProd(null);
    notify(`Product "${editProd.title}" updated.`, 'success');
  };

  const removeProduct = async (p: ProductItem) => {
    setDeleteTarget({ kind: 'product', id: p.id, title: p.title });
  };

  const addCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = makeSafeId('crs');
    const crs: Course = {
      id,
      title: newCourse.title.trim(),
      category: newCourse.category.trim(),
      level: 'All Levels',
      duration: newCourse.duration.trim(),
      fee: Number(newCourse.fee) || 0,
      currency: 'NGN',
      summary: newCourse.summary.trim(),
      objectives: [
        `Build practical competence in ${newCourse.title.trim()}.`,
        'Apply structured frameworks to real client scenarios.',
        'Complete graded exercises and a final capstone project.',
      ],
      modules: Array.from({ length: 10 }, (_, i) => ({
        id: `m${i + 1}`,
        title: `Module ${i + 1}: Core Practice ${i + 1}`,
        summary: `Applied topics, tutorial steps, and exercises for ${newCourse.title.trim()}.`,
        durationMinutes: 60,
      })),
      instructorName: newCourse.instructorName.trim() || DEFAULT_LEAD_INSTRUCTOR,
      instructorTitle: DEFAULT_LEAD_INSTRUCTOR_TITLE,
      bookAuthor: newCourse.bookAuthor.trim() || DEFAULT_BOOK_AUTHOR,
      textbookPages: 50,
      published: true,
    };
    await setDoc(doc(db, 'courses', id), crs);
    await refreshPublicData();
    setNewCourse({ title: '', category: 'Software & Engineering', duration: '8 Weeks', fee: 65000, instructorName: DEFAULT_LEAD_INSTRUCTOR, bookAuthor: DEFAULT_BOOK_AUTHOR, summary: '' });
    notify(`Course "${crs.title}" added to academy.`, 'success');
  };

  const saveEditCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCourse) return;
    await setDoc(doc(db, 'courses', editCourse.id), editCourse);
    await refreshPublicData();
    setEditCourse(null);
    notify(`Course "${editCourse.title}" updated.`, 'success');
  };

  const deleteCourse = async (c: Course) => {
    setDeleteTarget({ kind: 'course', id: c.id, title: c.title });
  };

  const executePermanentDelete = async () => {
    if (!deleteTarget) return;
    setDeletingBusy(true);
    try {
      const col =
        deleteTarget.kind === 'course'
          ? 'courses'
          : deleteTarget.kind === 'service'
          ? 'services'
          : 'products';
      const field =
        deleteTarget.kind === 'course'
          ? 'removedCourseIds'
          : deleteTarget.kind === 'service'
          ? 'removedServiceIds'
          : 'removedProductIds';

      await deleteDoc(doc(db, col, deleteTarget.id)).catch(() => null);
      await setDoc(
        doc(db, 'siteSettings', 'main'),
        { [field]: arrayUnion(deleteTarget.id), updatedAt: new Date().toISOString() },
        { merge: true }
      );
      await logAudit(
        `${deleteTarget.kind.toUpperCase()}_DELETED`,
        deleteTarget.id,
        `Permanently deleted ${deleteTarget.kind}: ${deleteTarget.title}`
      );
      setSelectedCourseIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
      await refreshPublicData();
      notify(`Permanently deleted "${deleteTarget.title}".`, 'success');
    } catch {
      notify('Could not delete item. Confirm Management sign-in.', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  const executeBulkDeleteCourses = async () => {
    if (selectedCourseIds.length === 0) return;
    setDeletingBusy(true);
    try {
      await Promise.all(
        selectedCourseIds.map((id) => deleteDoc(doc(db, 'courses', id)).catch(() => null))
      );
      await setDoc(
        doc(db, 'siteSettings', 'main'),
        { removedCourseIds: arrayUnion(...selectedCourseIds), updatedAt: new Date().toISOString() },
        { merge: true }
      );
      await logAudit(
        'COURSES_BULK_DELETED',
        `${selectedCourseIds.length} courses`,
        `Removed IDs: ${selectedCourseIds.join(', ')}`
      );
      const count = selectedCourseIds.length;
      setSelectedCourseIds([]);
      setBulkDeleteOpen(false);
      await refreshPublicData();
      notify(`Permanently deleted ${count} selected course(s).`, 'success');
    } catch {
      notify('Bulk delete failed. Confirm Management sign-in.', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  const saveDefaultGoogleMeet = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = defaultMeetUrl.trim();
    if (cleaned && !/^https:\/\/meet\.google\.com\//i.test(cleaned)) {
      notify('Enter a valid Google Meet link starting with https://meet.google.com/', 'error');
      return;
    }
    setSavingMeetUrl(true);
    try {
      await setDoc(
        doc(db, 'siteSettings', 'main'),
        { defaultGoogleMeetUrl: cleaned, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      await refreshPublicData();
      setMgmtClass((prev) => ({ ...prev, meetingUrl: cleaned || prev.meetingUrl }));
      notify(cleaned ? 'Saved official Google Meet classroom link.' : 'Cleared permanent Google Meet link.', 'success');
    } catch {
      notify('Failed to save Google Meet link.', 'error');
    } finally {
      setSavingMeetUrl(false);
    }
  };

  const scheduleMgmtLiveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const course = courses.find((c) => c.id === mgmtClass.courseId) || courses[0];
    if (!course) {
      notify('Create or select a course first.', 'error');
      return;
    }
    const meetingUrl = mgmtClass.meetingUrl.trim() || defaultMeetUrl.trim();
    if (!meetingUrl) {
      notify('Paste a Google Meet (or meeting) link first.', 'error');
      return;
    }
    const id = makeSafeId('cls');
    await setDoc(doc(db, 'classSchedules', id), {
      courseId: course.id,
      courseTitle: course.title,
      title: mgmtClass.title.trim(),
      instructorName: profile?.fullName || course.instructorName || DEFAULT_LEAD_INSTRUCTOR,
      platform: mgmtClass.platform,
      meetingUrl,
      scheduledAt: mgmtClass.scheduledAt,
      durationMinutes: Number(mgmtClass.durationMinutes) || 60,
    });
    await logAudit('CLASS_SCHEDULED', id, `${mgmtClass.platform}: ${mgmtClass.title} (${course.title})`);
    setMgmtClass((prev) => ({ ...prev, title: '', scheduledAt: '' }));
    await onRefresh();
    notify(`Scheduled ${mgmtClass.platform} live class for ${course.title}.`, 'success');
  };

  const generateAiOutline = async (course: Course) => {
    setGeneratingOutline(true);
    try {
      const resp = await fetch('/api/academy/generate-outline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: course.title, category: course.category }),
      });
      const data = await resp.json();
      if (!resp.ok || !Array.isArray(data.modules)) {
        notify(data.error || 'Gemini outline generation requires GEMINI_API_KEY configured on the server.', 'info');
        return;
      }
      const nextModules = data.modules.slice(0, 10).map((m: { title: string; summary: string }, i: number) => ({
        id: `m${i + 1}`,
        title: m.title || `Module ${i + 1}`,
        summary: m.summary || '',
        durationMinutes: 60,
      }));
      setEditCourse({ ...course, modules: nextModules });
      notify('Generated 10-chapter AI outline. Review and click Save Course.', 'success');
    } catch {
      notify('Outline helper is unavailable until GEMINI_API_KEY is configured.', 'info');
    } finally {
      setGeneratingOutline(false);
    }
  };

  const toggleFeeVerified = async (enr: Enrollment, verified: boolean) => {
    const ref = (enrDrafts[enr.id]?.feeRef ?? enr.feePaymentReference ?? '').trim();
    await updateDoc(doc(db, 'enrollments', enr.id), {
      feeVerified: verified,
      feePaymentReference: ref,
      updatedAt: new Date().toISOString(),
    });
    await logAudit(verified ? 'FEE_VERIFIED' : 'FEE_UNVERIFIED', enr.id, `${enr.studentEmail} (${ref || 'manual'})`);
    await onRefresh();
    notify(
      verified
        ? `Registration fee marked VERIFIED for ${enr.studentName}. You may now approve.`
        : `Fee verification cleared for ${enr.studentName}.`,
      verified ? 'success' : 'info'
    );
  };

  const updateIdVerificationStatus = async (enr: Enrollment, idStatus: Enrollment['idVerificationStatus']) => {
    await updateDoc(doc(db, 'enrollments', enr.id), {
      idVerificationStatus: idStatus,
      updatedAt: new Date().toISOString(),
    });
    if (inspectEnr && inspectEnr.id === enr.id) {
      setInspectEnr({ ...inspectEnr, idVerificationStatus: idStatus });
    }
    await onRefresh();
    notify(`ID verification status updated to ${formatStatusLabel(idStatus || 'pending_manual')}.`, 'info');
  };

  const decideEnrollment = async (enr: Enrollment, status: 'approved' | 'rejected') => {
    if (status === 'approved' && !enr.feeVerified) {
      notify('Please verify the student registration fee first before approving.', 'error');
      return;
    }
    const now = new Date().toISOString();

    if (status === 'approved') {
      const studentIdCode = enr.studentIdCode || generateStudentId();
      const studentUsername = enr.studentUsername || generateStudentUsername(enr.studentName);
      const tempAccessCode = enr.tempAccessCode || generateDefaultStudentPassword();
      const approverName = profile?.fullName || 'Pluracore Management';

      await updateDoc(doc(db, 'enrollments', enr.id), {
        status: 'approved',
        feeVerified: true,
        studentIdCode,
        studentUsername,
        tempAccessCode,
        approvedBy: approverName,
        approvedAt: now,
        updatedAt: now,
      });

      // Promote user strictly upon Management approval AFTER fee verification
      const targetUser = users.find((u) => u.uid === enr.studentId);
      const preserveStaffRole = targetUser && ['super_admin', 'management', 'staff', 'instructor'].includes(targetUser.role);
      await setDoc(
        doc(db, 'users', enr.studentId),
        {
          role: preserveStaffRole ? targetUser.role : 'student',
          studentId: studentIdCode,
          username: studentUsername,
          studentApproved: true,
          passwordChangeRequired: true,
          onboardingNotice: `Approved for ${enr.courseTitle}. Student ID: ${studentIdCode} | Username: ${studentUsername} | Access Code: ${tempAccessCode}.`,
          updatedAt: now,
        },
        { merge: true }
      );

      // Write exact-match lookup indexes for BOTH Username and Student ID
      const indexPayload = {
        email: enr.studentEmail.trim().toLowerCase(),
        studentIdCode,
        userId: enr.studentId,
        role: 'student',
        updatedAt: now,
      };
      const uKey = makeUsernameKey(studentUsername);
      if (uKey) {
        await setDoc(doc(db, 'usernameIndex', uKey), indexPayload);
      }
      const idKey = makeUsernameKey(studentIdCode);
      if (idKey) {
        await setDoc(doc(db, 'usernameIndex', idKey), indexPayload);
      }

      await setDoc(doc(db, 'notifications', makeSafeId('ntf')), {
        userId: enr.studentId,
        title: `Welcome to Pluracore Academy — Student ID: ${studentIdCode}`,
        body: `Your registration for ${enr.courseTitle} is APPROVED. Student ID: ${studentIdCode} | Username: ${studentUsername} | Default Access Code: ${tempAccessCode}. Access your Student Portal inside the Academy Portal.`,
        type: 'academy',
        read: false,
        createdAt: now,
      });

      await syncCoursePeer({ ...enr, studentIdCode }, 'approved');

      const authToken = await firebaseUser?.getIdToken().catch(() => undefined);
      const emailResult = await sendStudentApprovalEmail({
        studentName: enr.studentName,
        studentEmail: enr.studentEmail,
        courseTitle: enr.courseTitle,
        studentIdCode,
        studentUsername,
        defaultPassword: tempAccessCode,
        authToken,
        officialEmail: settings.officialEmail,
      });

      setApprovalCreds({
        studentName: enr.studentName,
        studentEmail: enr.studentEmail,
        courseTitle: enr.courseTitle,
        studentIdCode,
        studentUsername,
        defaultPassword: tempAccessCode,
        emailResult,
      });

      await logAudit('STUDENT_APPROVED', studentIdCode, `${enr.studentEmail} (${studentUsername}) -> ${enr.courseTitle}`);
      await onRefresh();
      notify(emailResult.sent ? `Approved ${enr.studentName} & emailed credentials!` : `Approved ${enr.studentName}! Credentials ready to send.`, 'success');
      return;
    }

    await updateDoc(doc(db, 'enrollments', enr.id), { status: 'rejected', updatedAt: now });
    await removeCoursePeer(enr.courseId, enr.studentId);
    await setDoc(doc(db, 'notifications', makeSafeId('ntf')), {
      userId: enr.studentId,
      title: 'Course Application Update',
      body: `Your application for ${enr.courseTitle} requires follow-up with Admissions before approval.`,
      type: 'academy',
      read: false,
      createdAt: now,
    });
    await logAudit('ENROLLMENT_REJECTED', enr.id, `${enr.studentEmail} -> ${enr.courseTitle}`);
    await onRefresh();
    notify('Application marked for follow-up / rejected.', 'info');
  };

  const saveEnrollmentScore = async (enr: Enrollment) => {
    const draft = enrDrafts[enr.id];
    const score = Number(draft?.score ?? enr.examScore ?? 0);
    if (Number.isNaN(score) || score < 0 || score > 100) {
      notify('Exam score must be between 0 and 100.', 'error');
      return;
    }
    await updateDoc(doc(db, 'enrollments', enr.id), {
      examScore: score,
      instructorFeedback: (draft?.feedback ?? enr.instructorFeedback ?? '').trim(),
      updatedAt: new Date().toISOString(),
    });
    await onRefresh();
    notify(`Saved score (${score}%) for ${enr.studentName}.`, 'success');
  };

  const saveModuleScores = async (enr: Enrollment) => {
    const nextScores: Record<string, number> = { ...(enr.moduleScores || {}) };
    Object.entries(moduleScoreDraft).forEach(([modId, raw]) => {
      if (raw.trim() !== '') {
        const val = Number(raw);
        if (Number.isFinite(val) && val >= 0 && val <= 100) {
          nextScores[modId] = val;
        }
      }
    });
    await updateDoc(doc(db, 'enrollments', enr.id), {
      moduleScores: nextScores,
      updatedAt: new Date().toISOString(),
    });
    if (inspectEnr && inspectEnr.id === enr.id) {
      setInspectEnr({ ...inspectEnr, moduleScores: nextScores });
    }
    await onRefresh();
    notify('Module transcript scores saved.', 'success');
  };

  const issueCertificate = async (enr: Enrollment, certType: 'completion' | 'participation' = 'completion') => {
    const certNumber = generateCertificateNumber();
    const certId = certNumber;
    const score = Number(enrDrafts[enr.id]?.score ?? enr.examScore ?? 0);
    const course = courses.find((c) => c.id === enr.courseId);
    const cert = {
      id: certId,
      certificateNumber: certNumber,
      studentId: enr.studentId,
      studentIdCode: enr.studentIdCode || undefined,
      studentName: enr.studentName,
      courseId: enr.courseId,
      courseTitle: enr.courseTitle,
      certificateType: certType,
      duration: course?.duration || undefined,
      grade:
        certType === 'participation'
          ? 'Active Participant'
          : score >= 85
            ? 'Distinction'
            : score >= 70
              ? 'Merit'
              : 'Pass',
      issuedBy: profile?.fullName || 'Aliyu Gentle Ahmed',
      issuedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'certificates', certId), cert);
    await updateDoc(doc(db, 'enrollments', enr.id), { certificateId: certId, updatedAt: cert.issuedAt });
    await downloadCertificatePdf(cert, settings);
    await logAudit(`CERTIFICATE_${certType.toUpperCase()}_ISSUED`, certNumber, `${enr.studentName} — ${enr.courseTitle}`);
    await onRefresh();
    notify(`${certType === 'participation' ? 'Participation' : 'Completion'} certificate ${certNumber} issued & downloaded!`, 'success');
  };

  const printTranscript = async (enr: Enrollment) => {
    const course = courses.find((c) => c.id === enr.courseId);
    await downloadTranscriptPdf(enr, course, settings, enr.certificateId);
    await updateDoc(doc(db, 'enrollments', enr.id), {
      transcriptIssuedAt: new Date().toISOString(),
    });
    await logAudit('TRANSCRIPT_PRINTED', enr.studentIdCode || enr.id, `${enr.studentName} — ${enr.courseTitle}`);
    notify(`Official transcript downloaded for ${enr.studentName}.`, 'success');
  };

  const sendStudentResetEmail = async (email: string) => {
    try {
      await sendPasswordReset(email);
    } catch {
      notify('Could not trigger email reset. Confirm Email/Password auth is enabled in Firebase Console.', 'error');
    }
  };

  const openRestrictCourseModal = (course: Course) => {
    setRestrictTarget({
      kind: 'course',
      id: course.id,
      title: course.title,
      currentlyRestricted: Boolean(course.restricted),
      reason: course.restrictionReason || '',
    });
  };

  const openRestrictEnrollmentModal = (enr: Enrollment) => {
    setRestrictTarget({
      kind: 'enrollment',
      id: enr.id,
      title: `${enr.studentName} — ${enr.courseTitle}`,
      currentlyRestricted: Boolean(enr.accessRestricted),
      reason: enr.restrictionReason || '',
    });
  };

  const executeToggleRestriction = async () => {
    if (!restrictTarget) return;
    setRestrictBusy(true);
    const nextRestricted = !restrictTarget.currentlyRestricted;
    const reasonText = nextRestricted ? restrictTarget.reason.trim() : '';
    const now = new Date().toISOString();
    try {
      if (restrictTarget.kind === 'course') {
        await updateDoc(doc(db, 'courses', restrictTarget.id), {
          restricted: nextRestricted,
          restrictionReason: reasonText,
        });
        await logAudit(
          nextRestricted ? 'COURSE_RESTRICTED' : 'COURSE_RESTRICTION_LIFTED',
          restrictTarget.id,
          `${restrictTarget.title}${reasonText ? ` — ${reasonText}` : ''}`
        );
        await refreshPublicData();
        notify(
          nextRestricted
            ? `Restricted student access to "${restrictTarget.title}".`
            : `Lifted restriction on "${restrictTarget.title}". Students can now access it.`,
          nextRestricted ? 'info' : 'success'
        );
      } else {
        await updateDoc(doc(db, 'enrollments', restrictTarget.id), {
          accessRestricted: nextRestricted,
          restrictionReason: reasonText,
          updatedAt: now,
        });
        const matchedEnr = enrollments.find((e) => e.id === restrictTarget.id);
        if (matchedEnr && matchedEnr.status === 'approved') {
          if (nextRestricted) {
            await removeCoursePeer(matchedEnr.courseId, matchedEnr.studentId);
          } else {
            await syncCoursePeer(matchedEnr, 'approved');
          }
        }
        if (inspectEnr && inspectEnr.id === restrictTarget.id) {
          setInspectEnr({
            ...inspectEnr,
            accessRestricted: nextRestricted,
            restrictionReason: reasonText,
          });
        }
        await logAudit(
          nextRestricted ? 'SUBJECT_ACCESS_RESTRICTED' : 'SUBJECT_ACCESS_RESTORED',
          restrictTarget.id,
          `${restrictTarget.title}${reasonText ? ` — ${reasonText}` : ''}`
        );
        await onRefresh();
        notify(
          nextRestricted
            ? `Restricted access for ${restrictTarget.title}.`
            : `Lifted access restriction for ${restrictTarget.title}.`,
          nextRestricted ? 'info' : 'success'
        );
      }
      setRestrictTarget(null);
    } catch {
      notify('Could not update access restriction. Confirm Management sign-in.', 'error');
    } finally {
      setRestrictBusy(false);
    }
  };

  const executeDeleteEnrollment = async () => {
    if (!deleteEnrTarget) return;
    setDeletingEnrBusy(true);
    try {
      await deleteDoc(doc(db, 'enrollments', deleteEnrTarget.id));
      await removeCoursePeer(deleteEnrTarget.courseId, deleteEnrTarget.studentId);
      await logAudit(
        'APPLICATION_DELETED',
        deleteEnrTarget.studentIdCode || deleteEnrTarget.id,
        `Deleted student application: ${deleteEnrTarget.studentName} (${deleteEnrTarget.studentEmail}) — ${deleteEnrTarget.courseTitle}`
      );
      if (inspectEnr?.id === deleteEnrTarget.id) {
        setInspectEnr(null);
      }
      const deletedName = deleteEnrTarget.studentName;
      setDeleteEnrTarget(null);
      await onRefresh();
      notify(`Deleted student application for ${deletedName}.`, 'success');
    } catch {
      notify('Could not delete application. Confirm Management sign-in.', 'error');
    } finally {
      setDeletingEnrBusy(false);
    }
  };

  const syncAllApprovedPeers = async () => {
    setSyncingPeers(true);
    try {
      const eligible = enrollments.filter((e) => e.status === 'approved' && !e.accessRestricted);
      for (const enr of eligible) {
        await syncCoursePeer(enr, 'approved');
      }
      notify(`Synced ${eligible.length} approved student classmate record(s).`, 'success');
    } catch {
      notify('Could not sync classmate records.', 'error');
    } finally {
      setSyncingPeers(false);
    }
  };

  const gradeSubmission = async (subItem: AssignmentSubmission) => {
    const draft = subGradeDrafts[subItem.id];
    const score = Number(draft?.score ?? subItem.score ?? 0);
    if (Number.isNaN(score) || score < 0 || score > 100) {
      notify('Enter a valid score between 0 and 100.', 'error');
      return;
    }
    await updateDoc(doc(db, 'assignmentSubmissions', subItem.id), {
      score,
      feedback: (draft?.feedback ?? subItem.feedback ?? '').trim(),
      status: 'graded',
      gradedAt: new Date().toISOString(),
    });
    await onRefresh();
    notify(`Graded ${subItem.studentName}'s assignment (${score}%).`, 'success');
  };

  const deleteClassSchedule = async (id: string) => {
    await deleteDoc(doc(db, 'classSchedules', id));
    await onRefresh();
    notify('Class schedule removed.', 'info');
  };

  const togglePinForumPost = async (post: ForumPost) => {
    await updateDoc(doc(db, 'forumPosts', post.id), { pinned: !post.pinned });
    await onRefresh();
  };

  const deleteForumPost = async (id: string) => {
    await deleteDoc(doc(db, 'forumPosts', id));
    await onRefresh();
    notify('Forum post deleted.', 'info');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1 p-1 bg-zinc-200/70 rounded-lg">
        {[
          { id: 'domains' as const, label: `Domains (${extensions.length})` },
          { id: 'services' as const, label: `Services (${services.length})` },
          { id: 'products' as const, label: `Products (${products.length})` },
          { id: 'academy' as const, label: `Courses (${courses.length})` },
          { id: 'approvals' as const, label: `Approvals & Certs (${enrollments.length})` },
          { id: 'classroom' as const, label: `Classroom & Forum (${submissions.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSub(t.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
              sub === t.id ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {sub === 'domains' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-zinc-200 p-5 flex items-start gap-3">
            <Globe className="w-5 h-5 text-[#4C1D95] shrink-0 mt-0.5" />
            <div className="text-xs text-zinc-700 leading-relaxed">
              <p className="font-bold text-zinc-900">
                Registrar Connection Status: {registrarInfo?.configured ? `Connected (${registrarInfo.provider})` : 'Live DNS/RDAP Lookup Active — Reseller API Credentials Needed for Automated Registration'}
              </p>
              <p className="mt-1">
                Required server environment variables to activate live ResellerClub / OpenSRS automated registration:{' '}
                <code className="font-mono bg-zinc-100 px-1.5 py-0.5 rounded">
                  REGISTRAR_PROVIDER, REGISTRAR_RESELLER_ID, REGISTRAR_API_KEY, REGISTRAR_TEST_MODE
                </code>
              </p>
            </div>
          </div>

          <form onSubmit={addExtension} className="bg-white rounded-xl border border-zinc-200 p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Extension</label>
              <input required value={newExt.extension} onChange={(e) => setNewExt({ ...newExt, extension: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Category</label>
              <select value={newExt.category} onChange={(e) => setNewExt({ ...newExt, category: e.target.value as DomainExtension['category'] })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
                <option>Global</option><option>Technology</option><option>Nigerian</option><option>Business</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Register (₦)</label>
              <input type="number" value={newExt.registrationPrice} onChange={(e) => setNewExt({ ...newExt, registrationPrice: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Renewal (₦)</label>
              <input type="number" value={newExt.renewalPrice} onChange={(e) => setNewExt({ ...newExt, renewalPrice: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Margin %</label>
              <input type="number" value={newExt.profitMargin} onChange={(e) => setNewExt({ ...newExt, profitMargin: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
            </div>
            <button type="submit" className="py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center justify-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Save TLD
            </button>
          </form>

          <div className="bg-white rounded-xl border border-zinc-200 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 border-b border-zinc-200 text-xs text-zinc-600">
                <tr>
                  <th className="text-left px-5 py-3">TLD</th>
                  <th className="text-left px-5 py-3">Category</th>
                  <th className="text-right px-5 py-3">Register</th>
                  <th className="text-right px-5 py-3">Renewal</th>
                  <th className="text-right px-5 py-3">Margin</th>
                  <th className="text-left px-5 py-3">Status</th>
                  <th className="text-right px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {extensions.map((ext) => (
                  <tr key={ext.id}>
                    <td className="px-5 py-2.5 font-bold text-[#4C1D95]">{ext.extension}</td>
                    <td className="px-5 py-2.5 text-zinc-600 text-xs">{ext.category}</td>
                    <td className="px-5 py-2.5 text-right font-mono tabular-nums">{formatCurrency(ext.registrationPrice)}</td>
                    <td className="px-5 py-2.5 text-right font-mono tabular-nums">{formatCurrency(ext.renewalPrice)}</td>
                    <td className="px-5 py-2.5 text-right font-mono tabular-nums text-zinc-600">{ext.profitMargin}%</td>
                    <td className="px-5 py-2.5 text-xs text-zinc-600">{ext.active ? 'Active' : 'Hidden'}{ext.featured ? ' · Featured' : ''}</td>
                    <td className="px-5 py-2.5 text-right space-x-2">
                      <button onClick={() => setEditExt(ext)} className="text-[#4C1D95] cursor-pointer"><Pencil className="w-4 h-4 inline" /></button>
                      <button onClick={() => deleteExtension(ext)} className="text-red-600 cursor-pointer"><Trash2 className="w-4 h-4 inline" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Grant / Assign Domain Access to Chosen Person */}
          <form onSubmit={handleGrantDomainAccess} className="bg-white rounded-xl border border-[#DDD6FE] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <KeyRound className="w-5 h-5 text-[#4C1D95] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-base font-bold text-zinc-900">Grant Domain Access to Any Person</h3>
                <p className="text-xs text-zinc-500">
                  Assign a domain directly to a registered account or verified email address. Only that owner and Management can view these access notes.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <select
                value={grantDomain.userId}
                onChange={(e) => {
                  const picked = users.find((u) => u.uid === e.target.value);
                  setGrantDomain({
                    ...grantDomain,
                    userId: e.target.value,
                    ownerEmail: picked?.email || grantDomain.ownerEmail,
                  });
                }}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
              >
                <option value="">Select Registered User (optional)</option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>{u.fullName} ({u.email})</option>
                ))}
              </select>
              <input
                required={!grantDomain.userId}
                type="email"
                placeholder="Recipient Email *"
                value={grantDomain.ownerEmail}
                onChange={(e) => setGrantDomain({ ...grantDomain, ownerEmail: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
              <input
                required
                placeholder="Domain (e.g. mybrand.com)"
                value={grantDomain.domainName}
                onChange={(e) => setGrantDomain({ ...grantDomain, domainName: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg font-mono"
              />
              <input
                type="date"
                value={grantDomain.expiresAt}
                onChange={(e) => setGrantDomain({ ...grantDomain, expiresAt: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                placeholder="Nameservers (comma separated)"
                value={grantDomain.nameservers}
                onChange={(e) => setGrantDomain({ ...grantDomain, nameservers: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg font-mono"
              />
              <input
                placeholder="Control Panel / DNS URL (optional)"
                value={grantDomain.cpanelUrl}
                onChange={(e) => setGrantDomain({ ...grantDomain, cpanelUrl: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg font-mono"
              />
              <input
                placeholder="Access notes (avoid plaintext passwords)"
                value={grantDomain.accessNotes}
                onChange={(e) => setGrantDomain({ ...grantDomain, accessNotes: e.target.value })}
                className="px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            <button type="submit" className="px-4 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Grant Domain Access
            </button>
          </form>

          <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 font-display text-base font-bold text-zinc-900">
              Customer & Assigned Domain Records ({domainRecords.length})
            </div>
            {domainRecords.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No domain records yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-zinc-50 border-b border-zinc-200 text-xs text-zinc-600">
                    <tr>
                      <th className="text-left px-5 py-3">Domain</th>
                      <th className="text-left px-5 py-3">Assigned Owner</th>
                      <th className="text-left px-5 py-3">Expires</th>
                      <th className="text-left px-5 py-3">Status</th>
                      <th className="text-right px-5 py-3">Access Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {domainRecords.map((rec) => (
                      <tr key={rec.id} className={rec.revoked ? 'bg-red-50/40' : ''}>
                        <td className="px-5 py-3">
                          <p className="font-semibold text-zinc-900">{rec.domainName}</p>
                          {rec.nameservers && <p className="text-[11px] font-mono text-zinc-400">{rec.nameservers}</p>}
                        </td>
                        <td className="px-5 py-3 text-xs text-zinc-600">
                          {rec.ownerEmail || users.find((u) => u.uid === rec.userId)?.email || rec.userId}
                        </td>
                        <td className="px-5 py-3 text-xs text-zinc-500 tabular-nums">{formatDate(rec.expiresAt)}</td>
                        <td className="px-5 py-3">
                          <select
                            value={rec.status}
                            onChange={(e) => updateDomainRecordStatus(rec, e.target.value as DomainRecord['status'])}
                            className="px-2.5 py-1 text-xs border border-zinc-300 rounded-md bg-white"
                          >
                            <option value="pending_payment">Pending Payment</option>
                            <option value="pending_registrar">Pending Registrar</option>
                            <option value="active">Active</option>
                            <option value="transfer_pending">Transfer Pending</option>
                            <option value="renewal_due">Renewal Due</option>
                          </select>
                        </td>
                        <td className="px-5 py-3 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setEditDomainAccess({
                                ...rec,
                                status: rec.status === 'pending_registrar' || rec.status === 'pending_payment' ? 'active' : rec.status,
                                nameservers: rec.nameservers || 'ns1.pluracore.com, ns2.pluracore.com',
                              })
                            }
                            className="px-2.5 py-1 text-xs font-semibold text-[#4C1D95] border border-[#DDD6FE] rounded-md cursor-pointer"
                          >
                            {rec.status === 'pending_registrar' || rec.status === 'pending_payment' ? 'Deliver' : 'Manage'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleDomainRevoked(rec)}
                            className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                              rec.revoked
                                ? 'bg-emerald-700 text-white'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {rec.revoked ? 'Restore' : 'Revoke'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteDomainRecord(rec)}
                            className="px-2 py-1 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-md cursor-pointer"
                            title="Delete domain record"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {sub === 'services' && (
        <div className="space-y-6">
          <form onSubmit={addService} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-zinc-900">Add New Service</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input required placeholder="Service title" value={newSrv.title} onChange={(e) => setNewSrv({ ...newSrv, title: e.target.value })} className="sm:col-span-2 px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              <select value={newSrv.category} onChange={(e) => setNewSrv({ ...newSrv, category: e.target.value as ServiceItem['category'] })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
                <option>Business Services</option><option>Digital Services</option><option>Educational Services</option>
              </select>
              <input type="number" placeholder="Price (NGN)" value={newSrv.price} onChange={(e) => setNewSrv({ ...newSrv, price: Number(e.target.value) })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
            </div>
            <input required placeholder="Short description" value={newSrv.shortDescription} onChange={(e) => setNewSrv({ ...newSrv, shortDescription: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
              Publish Service
            </button>
          </form>

          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            {services.map((srv) => (
              <div key={srv.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-zinc-900">{srv.title}</p>
                  <p className="text-xs text-zinc-500">
                    {srv.category} · {srv.deliveryTime} · {srv.published ? 'Published' : 'Hidden'}{srv.featured ? ' · Featured' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-mono text-xs font-bold tabular-nums">{formatCurrency(srv.price)}</span>
                  <button
                    type="button"
                    onClick={() => setKitSrv(srv)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95] rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <Briefcase className="w-3 h-3" /> Materials & SOP
                  </button>
                  <button onClick={() => setEditSrv(srv)} className="text-[#4C1D95] cursor-pointer" title="Edit service"><Pencil className="w-4 h-4" /></button>
                  <button
                    type="button"
                    onClick={() => removeService(srv)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 rounded-md cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'products' && (
        <div className="space-y-6">
          <form onSubmit={addProduct} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-zinc-900">Add Digital Product</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input required placeholder="Product title" value={newProd.title} onChange={(e) => setNewProd({ ...newProd, title: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              <input placeholder="Category" value={newProd.category} onChange={(e) => setNewProd({ ...newProd, category: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              <input type="number" placeholder="Price" value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: Number(e.target.value) })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
            </div>
            <input required placeholder="Description" value={newProd.description} onChange={(e) => setNewProd({ ...newProd, description: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <input placeholder="Optional external download URL (leave blank to auto-generate Pluracore PDF workbook)" value={newProd.downloadUrl} onChange={(e) => setNewProd({ ...newProd, downloadUrl: e.target.value })} className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg" />
            <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
              Publish Product
            </button>
          </form>
          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            {products.map((p) => (
              <div key={p.id} className="px-5 py-3 flex justify-between items-center gap-3">
                <div>
                  <p className="text-sm font-semibold text-zinc-900">{p.title}</p>
                  <p className="text-xs text-zinc-500">{p.category} · {p.fileLabel} · {p.published ? 'Published' : 'Hidden'}</p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-mono text-xs font-bold tabular-nums">{formatCurrency(p.price)}</span>
                  <button
                    type="button"
                    onClick={() => setKitProd(p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95] rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <Briefcase className="w-3 h-3" /> Materials & SOP
                  </button>
                  <button onClick={() => setEditProd(p)} className="text-[#4C1D95] cursor-pointer" title="Edit product"><Pencil className="w-4 h-4" /></button>
                  <button
                    type="button"
                    onClick={() => removeProduct(p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 rounded-md cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'academy' && (() => {
        const filteredCourses = courses.filter((c) => {
          const q = courseSearch.trim().toLowerCase();
          if (!q) return true;
          return `${c.title} ${c.category} ${c.instructorName}`.toLowerCase().includes(q);
        });
        const allFilteredSelected =
          filteredCourses.length > 0 &&
          filteredCourses.every((c) => selectedCourseIds.includes(c.id));

        return (
          <div className="space-y-6">
            <form onSubmit={addCourse} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-zinc-900">Create Academy Course / Programme</h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input required placeholder="Course / programme title" value={newCourse.title} onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })} className="sm:col-span-2 px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                <input placeholder="Duration (e.g. 8 Weeks)" value={newCourse.duration} onChange={(e) => setNewCourse({ ...newCourse, duration: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                <input type="number" placeholder="Fee (NGN)" value={newCourse.fee} onChange={(e) => setNewCourse({ ...newCourse, fee: Number(e.target.value) })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input placeholder="Book Author" value={newCourse.bookAuthor} onChange={(e) => setNewCourse({ ...newCourse, bookAuthor: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                <input placeholder="Instructor Name" value={newCourse.instructorName} onChange={(e) => setNewCourse({ ...newCourse, instructorName: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              </div>
              <input required placeholder="Course summary" value={newCourse.summary} onChange={(e) => setNewCourse({ ...newCourse, summary: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                Publish Course
              </button>
            </form>

            <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-50">
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedCourseIds(Array.from(new Set([...selectedCourseIds, ...filteredCourses.map((c) => c.id)])));
                        } else {
                          const removeSet = new Set(filteredCourses.map((c) => c.id));
                          setSelectedCourseIds(selectedCourseIds.filter((id) => !removeSet.has(id)));
                        }
                      }}
                    />
                    Select All ({filteredCourses.length})
                  </label>
                  {selectedCourseIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBulkDeleteOpen(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Selected ({selectedCourseIds.length})
                    </button>
                  )}
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search courses & programmes..."
                    value={courseSearch}
                    onChange={(e) => setCourseSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="divide-y divide-zinc-100">
                {filteredCourses.length === 0 ? (
                  <p className="p-6 text-sm text-zinc-500">No courses or programmes found.</p>
                ) : (
                  filteredCourses.map((c) => {
                    const checked = selectedCourseIds.includes(c.id);
                    const assignedList = staffAssignments.filter((a) => a.courseId === c.id);
                    const availableStaff = staffCandidates.filter(
                      (u) => !assignedList.some((a) => a.staffUid === u.uid)
                    );
                    return (
                      <div key={c.id} className={`px-5 py-3.5 space-y-2.5 ${checked ? 'bg-red-50/40' : ''}`}>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) setSelectedCourseIds((prev) => [...prev, c.id]);
                                else setSelectedCourseIds((prev) => prev.filter((id) => id !== c.id));
                              }}
                              className="mt-1"
                            />
                            <div>
                              <p className="text-sm font-semibold text-zinc-900 flex flex-wrap items-center gap-2">
                                <BookOpen className="w-4 h-4 text-[#4C1D95] shrink-0" /> {c.title}
                                {c.restricted && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded bg-amber-100 text-amber-900 border border-amber-200">
                                    <Lock className="w-3 h-3" /> Restricted
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-zinc-500">
                                {c.category} · Book Author: {c.bookAuthor || DEFAULT_BOOK_AUTHOR} · {c.instructorName} · {c.textbookPages} pages · {c.published ? 'Published' : 'Hidden'}
                                {c.restricted && c.restrictionReason ? ` · Note: ${c.restrictionReason}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="font-mono text-xs font-bold tabular-nums">{formatCurrency(c.fee)}</span>
                            <button
                              type="button"
                              onClick={() => openRestrictCourseModal(c)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer border ${
                                c.restricted
                                  ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                                  : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                              }`}
                            >
                              {c.restricted ? <><Unlock className="w-3 h-3" /> Lift Restriction</> : <><Lock className="w-3 h-3" /> Restrict</>}
                            </button>
                            <button onClick={() => downloadCourseTextbookPdf(c, settings)} className="inline-flex items-center gap-1 text-xs font-semibold text-[#4C1D95] cursor-pointer">
                              <FileDown className="w-3.5 h-3.5" /> 50-pg PDF
                            </button>
                            <button onClick={() => setEditCourse(c)} className="text-[#4C1D95] cursor-pointer" title="Edit course"><Pencil className="w-4 h-4" /></button>
                            <button
                              type="button"
                              onClick={() => deleteCourse(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          </div>
                        </div>

                        {/* Assign Teaching Staff to Course */}
                        <div className="pl-7 flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold text-zinc-600">Assigned Staff:</span>
                          {assignedList.length === 0 ? (
                            <span className="text-[11px] text-zinc-400">None assigned yet</span>
                          ) : (
                            assignedList.map((a) => (
                              <span
                                key={a.id}
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#F5F3FF] border border-[#DDD6FE] text-[11px] font-medium text-[#2E1065]"
                              >
                                {a.staffName}
                                <button
                                  type="button"
                                  disabled={assignBusyKey === a.id}
                                  onClick={() => handleUnassignStaff(a)}
                                  title="Unassign staff member"
                                  className="text-zinc-400 hover:text-red-600 cursor-pointer"
                                >
                                  <XCircle className="w-3 h-3" />
                                </button>
                              </span>
                            ))
                          )}
                          {availableStaff.length > 0 && (
                            <div className="inline-flex items-center gap-1.5">
                              <select
                                value={assignPickByCourse[c.id] || ''}
                                onChange={(e) => setAssignPickByCourse((prev) => ({ ...prev, [c.id]: e.target.value }))}
                                className="px-2 py-1 text-[11px] border border-zinc-300 rounded-md bg-white"
                              >
                                <option value="">+ Assign staff...</option>
                                {availableStaff.map((u) => (
                                  <option key={u.uid} value={u.uid}>
                                    {u.fullName} ({u.role})
                                  </option>
                                ))}
                              </select>
                              {assignPickByCourse[c.id] && (
                                <button
                                  type="button"
                                  disabled={assignBusyKey === `${c.id}__${assignPickByCourse[c.id]}`}
                                  onClick={() => handleAssignStaff(c, assignPickByCourse[c.id])}
                                  className="px-2.5 py-1 bg-[#4C1D95] text-white text-[11px] font-semibold rounded-md cursor-pointer"
                                >
                                  Assign
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {sub === 'approvals' && (
        <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-zinc-900">
                Student Registrations, Fee Verification, Credentials, Certificates & Transcripts
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Applicants only become official Students after Management verifies the registration fee and approves the registration. Approved students automatically receive a Student ID & username.
              </p>
            </div>
            <button
              type="button"
              disabled={syncingPeers}
              onClick={syncAllApprovedPeers}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95] text-xs font-semibold rounded-lg cursor-pointer shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingPeers ? 'animate-spin' : ''}`} />
              {syncingPeers ? 'Syncing...' : 'Sync Same-Course Peers'}
            </button>
          </div>
          {enrollments.length === 0 ? (
            <p className="p-8 text-sm text-zinc-500">No student applications submitted yet.</p>
          ) : (
            <div className="divide-y divide-zinc-100">
              {enrollments.map((enr) => {
                const draft = enrDrafts[enr.id] || {
                  score: enr.examScore !== undefined ? String(enr.examScore) : '',
                  feedback: enr.instructorFeedback || '',
                  feeRef: enr.feePaymentReference || '',
                };
                return (
                  <div key={enr.id} className="p-5 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-xs ${statusTextStyle(enr.status)}`}>{formatStatusLabel(enr.status)}</span>
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${enr.feeVerified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                            {enr.feeVerified ? 'Fee Verified' : 'Fee Unverified'}
                          </span>
                          {enr.idNumber && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-zinc-100 text-zinc-700">
                              ID: {enr.idType} ({enr.idVerificationStatus || 'pending'})
                            </span>
                          )}
                          {(enr.accessRestricted || courses.find((c) => c.id === enr.courseId)?.restricted) && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                              <Lock className="w-3 h-3" />
                              {enr.accessRestricted ? 'Student Restricted' : 'Course Restricted'}
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-zinc-900">{enr.studentName} — {enr.courseTitle}</h4>
                        <p className="text-xs text-zinc-500">
                          {enr.studentEmail} · Progress {enr.progressPercent}% · Applied {formatDate(enr.createdAt)}
                        </p>
                        {enr.studentIdCode && (
                          <p className="text-xs font-mono font-semibold text-[#4C1D95] mt-1">
                            Student ID: {enr.studentIdCode} · Username: {enr.studentUsername}
                            {enr.tempAccessCode ? ` · Onboarding Ref: ${enr.tempAccessCode}` : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectEnr(enr);
                            const init: Record<string, string> = {};
                            Object.entries(enr.moduleScores || {}).forEach(([k, v]) => {
                              init[k] = String(v);
                            });
                            setModuleScoreDraft(init);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> View Details
                        </button>

                        {enr.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={!enr.feeVerified}
                            onClick={() => decideEnrollment(enr, 'approved')}
                            title={!enr.feeVerified ? 'Verify registration fee first' : 'Approve & issue Student ID'}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve Student
                          </button>
                        )}
                        {enr.status === 'pending_approval' && (
                          <button
                            type="button"
                            onClick={() => decideEnrollment(enr, 'rejected')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        )}
                        {enr.status === 'approved' && (
                          <>
                            <button
                              type="button"
                              onClick={() => issueCertificate(enr, 'completion')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              <Award className="w-3.5 h-3.5" /> Completion Cert
                            </button>
                            <button
                              type="button"
                              onClick={() => issueCertificate(enr, 'participation')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#C9A24B] text-[#1A0A3B] text-xs font-bold rounded-lg cursor-pointer"
                            >
                              <Award className="w-3.5 h-3.5" /> Participation Cert
                            </button>
                            <button
                              type="button"
                              onClick={() => printTranscript(enr)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#4C1D95] text-[#4C1D95] bg-white text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" /> Transcript PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => openRestrictEnrollmentModal(enr)}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer border ${
                                enr.accessRestricted
                                  ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                                  : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                              }`}
                            >
                              {enr.accessRestricted ? <><Unlock className="w-3.5 h-3.5" /> Lift Restriction</> : <><Lock className="w-3.5 h-3.5" /> Restrict Access</>}
                            </button>
                            <button
                              type="button"
                              onClick={() => sendStudentResetEmail(enr.studentEmail)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 border border-zinc-300 text-zinc-700 text-xs font-medium rounded-lg cursor-pointer"
                            >
                              <Mail className="w-3.5 h-3.5" /> Password Reset
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteEnrTarget(enr)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 border border-red-200 text-red-600 hover:bg-red-50 bg-white text-xs font-semibold rounded-lg cursor-pointer"
                          title="Delete student application"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Application
                        </button>
                      </div>
                    </div>

                    {/* Fee Verification Row (for pending applicants) */}
                    {enr.status !== 'approved' && (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-amber-50/60 p-3 rounded-lg border border-amber-200">
                        <ShieldCheck className="w-4 h-4 text-amber-800 shrink-0" />
                        <input
                          placeholder="Verified bank ref / receipt note"
                          value={draft.feeRef}
                          onChange={(e) => setEnrDrafts((prev) => ({ ...prev, [enr.id]: { ...draft, feeRef: e.target.value } }))}
                          className="flex-1 px-2.5 py-1.5 text-xs border border-amber-300 rounded-md bg-white font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => toggleFeeVerified(enr, !enr.feeVerified)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                            enr.feeVerified
                              ? 'bg-emerald-700 text-white'
                              : 'bg-white border border-amber-400 text-amber-900'
                          }`}
                        >
                          {enr.feeVerified ? 'Fee Verified ✓ (Undo)' : 'Verify Registration Fee'}
                        </button>
                      </div>
                    )}

                    {/* Exam Score & Feedback Row */}
                    {enr.status === 'approved' && (
                      <div className="flex flex-col sm:flex-row gap-2 bg-zinc-50 p-3 rounded-lg border border-zinc-200">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="Exam %"
                          value={draft.score}
                          onChange={(e) => setEnrDrafts((prev) => ({ ...prev, [enr.id]: { ...draft, score: e.target.value } }))}
                          className="w-24 px-2.5 py-1.5 text-xs border border-zinc-300 rounded-md bg-white font-mono"
                        />
                        <input
                          placeholder="Instructor feedback / transcript remarks..."
                          value={draft.feedback}
                          onChange={(e) => setEnrDrafts((prev) => ({ ...prev, [enr.id]: { ...draft, feedback: e.target.value } }))}
                          className="flex-1 px-2.5 py-1.5 text-xs border border-zinc-300 rounded-md bg-white"
                        />
                        <button type="button" onClick={() => saveEnrollmentScore(enr)} className="px-3 py-1.5 text-xs font-semibold border border-[#DDD6FE] text-[#4C1D95] bg-white rounded-md cursor-pointer whitespace-nowrap">
                          Save Grade
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {sub === 'classroom' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            <div className="px-6 py-4 border-b border-zinc-200 font-display text-base font-bold text-zinc-900">
              Assignment Submissions Grading ({submissions.length})
            </div>
            {submissions.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No student assignment submissions yet.</p>
            ) : (
              submissions.map((s) => {
                const draft = subGradeDrafts[s.id] || {
                  score: s.score !== undefined ? String(s.score) : '',
                  feedback: s.feedback || '',
                };
                return (
                  <div key={s.id} className="p-5 space-y-2.5">
                    <div className="flex justify-between gap-2">
                      <div>
                        <p className="text-xs text-[#4C1D95] font-medium">{s.assignmentTitle}</p>
                        <p className="text-sm font-bold text-zinc-900">{s.studentName} ({s.studentEmail})</p>
                      </div>
                      <span className={`text-xs font-semibold ${s.status === 'graded' ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {s.status === 'graded' ? `Graded: ${s.score}%` : 'Submitted'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-700 bg-zinc-50 p-3 rounded-lg">{s.submissionText}</p>
                    {s.attachmentUrl && (
                      <a href={safeExternalUrl(s.attachmentUrl)} target="_blank" rel="noopener noreferrer" className="text-xs text-[#4C1D95] underline inline-block">
                        Open Attachment
                      </a>
                    )}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input type="number" min={0} max={100} placeholder="Score %" value={draft.score} onChange={(e) => setSubGradeDrafts((prev) => ({ ...prev, [s.id]: { ...draft, score: e.target.value } }))} className="w-24 px-2.5 py-1.5 text-xs border border-zinc-300 rounded-md font-mono" />
                      <input placeholder="Feedback..." value={draft.feedback} onChange={(e) => setSubGradeDrafts((prev) => ({ ...prev, [s.id]: { ...draft, feedback: e.target.value } }))} className="flex-1 px-2.5 py-1.5 text-xs border border-zinc-300 rounded-md" />
                      <button type="button" onClick={() => gradeSubmission(s)} className="px-3.5 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-md cursor-pointer">
                        Save Grade
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="bg-white rounded-xl border border-emerald-200 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#15803D] text-white flex items-center justify-center shrink-0">
                  <Video className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-zinc-900">Google Meet Online Classroom Setup</h3>
                  <p className="text-xs text-zinc-600 mt-0.5">
                    Save one permanent Pluracore Google Meet classroom URL (available to approved students & instructors), or launch a fresh Meet room in one click.
                  </p>
                </div>
              </div>
              <a
                href="https://meet.google.com/new"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Launch New Google Meet
              </a>
            </div>

            <form onSubmit={saveDefaultGoogleMeet} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                placeholder="https://meet.google.com/xxx-xxxx-xxx"
                value={defaultMeetUrl}
                onChange={(e) => setDefaultMeetUrl(e.target.value)}
                className="flex-1 px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={savingMeetUrl}
                className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {savingMeetUrl ? 'Saving...' : 'Save Classroom Meet Link'}
              </button>
            </form>
          </div>

          <form onSubmit={scheduleMgmtLiveClass} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-zinc-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#4C1D95]" /> Schedule Live Video Class
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <select
                value={mgmtClass.courseId || courses[0]?.id || ''}
                onChange={(e) => setMgmtClass({ ...mgmtClass, courseId: e.target.value })}
                className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
              >
                {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
              <input
                required
                placeholder="Class / lesson title"
                value={mgmtClass.title}
                onChange={(e) => setMgmtClass({ ...mgmtClass, title: e.target.value })}
                className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
              <select
                value={mgmtClass.platform}
                onChange={(e) => setMgmtClass({ ...mgmtClass, platform: e.target.value as ClassSchedule['platform'] })}
                className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
              >
                <option>Google Meet</option>
                <option>Jitsi Meet</option>
                <option>Zoom</option>
              </select>
              <input
                required
                type="datetime-local"
                value={mgmtClass.scheduledAt}
                onChange={(e) => setMgmtClass({ ...mgmtClass, scheduledAt: e.target.value })}
                className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
              <input
                required
                placeholder="https://meet.google.com/xxx-xxxx-xxx"
                value={mgmtClass.meetingUrl}
                onChange={(e) => setMgmtClass({ ...mgmtClass, meetingUrl: e.target.value })}
                className="sm:col-span-2 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                Publish Live Class
              </button>
              {defaultMeetUrl && (
                <button
                  type="button"
                  onClick={() => setMgmtClass((prev) => ({ ...prev, platform: 'Google Meet', meetingUrl: defaultMeetUrl }))}
                  className="px-3.5 py-2 border border-emerald-300 bg-emerald-50 text-[#15803D] text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Fill Saved Google Meet Link
                </button>
              )}
            </div>
          </form>

          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            <div className="px-6 py-4 border-b border-zinc-200 font-display text-base font-bold text-zinc-900">
              Scheduled Live Classes ({classSchedules.length})
            </div>
            {classSchedules.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No live classes scheduled yet.</p>
            ) : (
              classSchedules.map((cls) => (
                <div key={cls.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-zinc-900">{cls.title}</p>
                    <p className="text-xs text-zinc-500">
                      <span className={cls.platform === 'Google Meet' ? 'text-[#15803D] font-semibold' : 'text-[#4C1D95] font-semibold'}>
                        {cls.platform}
                      </span>{' '}
                      · {cls.courseTitle} · {formatDateTime(cls.scheduledAt)} · {cls.instructorName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={safeExternalUrl(cls.meetingUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg text-white ${
                        cls.platform === 'Google Meet' ? 'bg-[#15803D] hover:bg-[#166534]' : 'bg-[#4C1D95] hover:bg-[#3B0764]'
                      }`}
                    >
                      {cls.platform === 'Google Meet' ? 'Join Meet' : 'Open'} <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(cls.meetingUrl);
                        notify('Meeting link copied.', 'success');
                      }}
                      className="px-2.5 py-1.5 border border-zinc-300 text-xs font-medium rounded-lg cursor-pointer"
                    >
                      Copy
                    </button>
                    <button type="button" onClick={() => deleteClassSchedule(cls.id)} className="text-red-600 cursor-pointer p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            <div className="px-6 py-4 border-b border-zinc-200 font-display text-base font-bold text-zinc-900">
              Student Forum Moderation ({forumPosts.length})
            </div>
            {forumPosts.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No forum posts yet.</p>
            ) : (
              forumPosts.map((post) => (
                <div key={post.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-900 truncate">{post.pinned ? '[Pinned] ' : ''}{post.title}</p>
                    <p className="text-xs text-zinc-500">{post.authorName} · {post.category} · {post.replyCount} replies</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button type="button" onClick={() => togglePinForumPost(post)} className="p-1.5 text-zinc-500 hover:text-[#4C1D95] cursor-pointer"><Pin className="w-4 h-4" /></button>
                    <button type="button" onClick={() => deleteForumPost(post.id)} className="p-1.5 text-red-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Edit Extension Modal */}
      <Modal open={Boolean(editExt)} onClose={() => setEditExt(null)} title={`Edit ${editExt?.extension || ''}`}>
        {editExt && (
          <form onSubmit={saveEditExtension} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Register (₦)</label>
                <input type="number" value={editExt.registrationPrice} onChange={(e) => setEditExt({ ...editExt, registrationPrice: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Renewal (₦)</label>
                <input type="number" value={editExt.renewalPrice} onChange={(e) => setEditExt({ ...editExt, renewalPrice: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Transfer (₦)</label>
                <input type="number" value={editExt.transferPrice} onChange={(e) => setEditExt({ ...editExt, transferPrice: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 mb-1">Profit Margin %</label>
                <input type="number" value={editExt.profitMargin} onChange={(e) => setEditExt({ ...editExt, profitMargin: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
              </div>
            </div>
            <div className="flex items-center gap-5 text-xs">
              <label className="flex items-center gap-2"><input type="checkbox" checked={editExt.active} onChange={(e) => setEditExt({ ...editExt, active: e.target.checked })} /> Active</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={editExt.featured} onChange={(e) => setEditExt({ ...editExt, featured: e.target.checked })} /> Featured on Home</label>
            </div>
            <button type="submit" className="w-full py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">Save Changes</button>
          </form>
        )}
      </Modal>

      {/* Edit Service Modal */}
      <Modal open={Boolean(editSrv)} onClose={() => setEditSrv(null)} title="Edit Service" maxWidth="max-w-xl">
        {editSrv && (
          <form onSubmit={saveEditService} className="space-y-3">
            <input required value={editSrv.title} onChange={(e) => setEditSrv({ ...editSrv, title: e.target.value })} placeholder="Title" className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <div className="grid grid-cols-3 gap-3">
              <select value={editSrv.category} onChange={(e) => setEditSrv({ ...editSrv, category: e.target.value as ServiceItem['category'] })} className="px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white">
                <option>Business Services</option><option>Digital Services</option><option>Educational Services</option>
              </select>
              <input type="number" value={editSrv.price} onChange={(e) => setEditSrv({ ...editSrv, price: Number(e.target.value) })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
              <input value={editSrv.deliveryTime} onChange={(e) => setEditSrv({ ...editSrv, deliveryTime: e.target.value })} placeholder="Delivery Time" className="px-3 py-2 text-xs border border-zinc-300 rounded-lg" />
            </div>
            <textarea rows={2} value={editSrv.shortDescription} onChange={(e) => setEditSrv({ ...editSrv, shortDescription: e.target.value })} placeholder="Short description" className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <textarea rows={3} value={editSrv.deliverables.join('\n')} onChange={(e) => setEditSrv({ ...editSrv, deliverables: e.target.value.split('\n').filter(Boolean) })} placeholder="Deliverables (one per line)" className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg" />
            <input value={editSrv.imageUrl} onChange={(e) => setEditSrv({ ...editSrv, imageUrl: e.target.value })} placeholder="Image URL" className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg" />
            <div className="flex items-center gap-5 text-xs">
              <label className="flex items-center gap-2"><input type="checkbox" checked={editSrv.published} onChange={(e) => setEditSrv({ ...editSrv, published: e.target.checked })} /> Published</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(editSrv.featured)} onChange={(e) => setEditSrv({ ...editSrv, featured: e.target.checked })} /> Featured</label>
            </div>
            <button type="submit" className="w-full py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">Save Service</button>
          </form>
        )}
      </Modal>

      {/* Edit Product Modal */}
      <Modal open={Boolean(editProd)} onClose={() => setEditProd(null)} title="Edit Digital Product" maxWidth="max-w-xl">
        {editProd && (
          <form onSubmit={saveEditProduct} className="space-y-3">
            <input required value={editProd.title} onChange={(e) => setEditProd({ ...editProd, title: e.target.value })} placeholder="Title" className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <div className="grid grid-cols-3 gap-3">
              <input value={editProd.category} onChange={(e) => setEditProd({ ...editProd, category: e.target.value })} placeholder="Category" className="px-3 py-2 text-xs border border-zinc-300 rounded-lg" />
              <input type="number" value={editProd.price} onChange={(e) => setEditProd({ ...editProd, price: Number(e.target.value) })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
              <input value={editProd.fileLabel} onChange={(e) => setEditProd({ ...editProd, fileLabel: e.target.value })} placeholder="File label" className="px-3 py-2 text-xs border border-zinc-300 rounded-lg" />
            </div>
            <textarea rows={2} value={editProd.description} onChange={(e) => setEditProd({ ...editProd, description: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <input value={editProd.downloadUrl} onChange={(e) => setEditProd({ ...editProd, downloadUrl: e.target.value })} placeholder="External download URL (optional)" className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg" />
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={editProd.published} onChange={(e) => setEditProd({ ...editProd, published: e.target.checked })} /> Published</label>
            <button type="submit" className="w-full py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">Save Product</button>
          </form>
        )}
      </Modal>

      {/* Edit Course Modal */}
      <Modal open={Boolean(editCourse)} onClose={() => setEditCourse(null)} title="Edit Academy Course" maxWidth="max-w-xl">
        {editCourse && (
          <form onSubmit={saveEditCourse} className="space-y-3">
            <input required value={editCourse.title} onChange={(e) => setEditCourse({ ...editCourse, title: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <div className="grid grid-cols-3 gap-3">
              <input value={editCourse.category} onChange={(e) => setEditCourse({ ...editCourse, category: e.target.value })} className="px-3 py-2 text-xs border border-zinc-300 rounded-lg" />
              <input value={editCourse.duration} onChange={(e) => setEditCourse({ ...editCourse, duration: e.target.value })} className="px-3 py-2 text-xs border border-zinc-300 rounded-lg" />
              <input type="number" value={editCourse.fee} onChange={(e) => setEditCourse({ ...editCourse, fee: Number(e.target.value) })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input value={editCourse.instructorName} onChange={(e) => setEditCourse({ ...editCourse, instructorName: e.target.value })} placeholder="Instructor Name" className="px-3 py-2 text-xs border border-zinc-300 rounded-lg" />
              <input value={editCourse.instructorTitle} onChange={(e) => setEditCourse({ ...editCourse, instructorTitle: e.target.value })} placeholder="Instructor Title" className="px-3 py-2 text-xs border border-zinc-300 rounded-lg" />
            </div>
            <input value={editCourse.bookAuthor || DEFAULT_BOOK_AUTHOR} onChange={(e) => setEditCourse({ ...editCourse, bookAuthor: e.target.value })} placeholder="Book Author" className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg" />
            <input value={editCourse.customPdfUrl || ''} onChange={(e) => setEditCourse({ ...editCourse, customPdfUrl: e.target.value })} placeholder="Custom PDF URL (leave blank to auto-generate 50-page PDF)" className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg" />
            <textarea rows={2} value={editCourse.summary} onChange={(e) => setEditCourse({ ...editCourse, summary: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={editCourse.published} onChange={(e) => setEditCourse({ ...editCourse, published: e.target.checked })} /> Published</label>
              <button
                type="button"
                disabled={generatingOutline}
                onClick={() => generateAiOutline(editCourse)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#DDD6FE] text-[#4C1D95] text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {generatingOutline ? 'Generating...' : 'Generate 10-Chapter Outline (AI)'}
              </button>
            </div>
            <button type="submit" className="w-full py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">Save Course</button>
          </form>
        )}
      </Modal>

      {/* Edit Domain Access Modal */}
      <Modal open={Boolean(editDomainAccess)} onClose={() => setEditDomainAccess(null)} title={`Manage Domain Access — ${editDomainAccess?.domainName || ''}`}>
        {editDomainAccess && (
          <form onSubmit={saveEditDomainAccess} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Owner Email</label>
              <input value={editDomainAccess.ownerEmail || ''} onChange={(e) => setEditDomainAccess({ ...editDomainAccess, ownerEmail: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Nameservers</label>
              <input value={editDomainAccess.nameservers || ''} onChange={(e) => setEditDomainAccess({ ...editDomainAccess, nameservers: e.target.value })} className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Control Panel / DNS URL</label>
              <input value={editDomainAccess.cpanelUrl || ''} onChange={(e) => setEditDomainAccess({ ...editDomainAccess, cpanelUrl: e.target.value })} className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Private Access Notes (do not store plaintext passwords)</label>
              <textarea rows={3} value={editDomainAccess.accessNotes || ''} onChange={(e) => setEditDomainAccess({ ...editDomainAccess, accessNotes: e.target.value })} className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg" />
            </div>
            <button type="submit" className="w-full py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
              Save Access Details
            </button>
          </form>
        )}
      </Modal>

      {/* Service Delivery Materials & SOP Toolkit Modal */}
      <Modal
        open={Boolean(kitSrv)}
        onClose={() => setKitSrv(null)}
        title={`Delivery Materials & SOP — ${kitSrv?.title || ''}`}
        subtitle="Complete execution materials for Management & Staff to carry out this service professionally."
        maxWidth="max-w-2xl"
      >
        {kitSrv && (
          <form onSubmit={saveServiceToolkit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Execution Materials & Working Assets (one per line)</label>
              <textarea
                rows={4}
                value={(kitSrv.executionMaterials?.length ? kitSrv.executionMaterials : DEFAULT_EXEC_MATERIALS).join('\n')}
                onChange={(e) => setKitSrv({ ...kitSrv, executionMaterials: e.target.value.split('\n').filter(Boolean) })}
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Client Intake Discovery Questions (one per line)</label>
              <textarea
                rows={4}
                value={(kitSrv.intakeQuestions?.length ? kitSrv.intakeQuestions : DEFAULT_INTAKE_QUESTIONS).join('\n')}
                onChange={(e) => setKitSrv({ ...kitSrv, intakeQuestions: e.target.value.split('\n').filter(Boolean) })}
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Quality Assurance (QA) Delivery Checklist (one per line)</label>
              <textarea
                rows={4}
                value={(kitSrv.deliveryChecklist?.length ? kitSrv.deliveryChecklist : DEFAULT_QA_CHECKLIST).join('\n')}
                onChange={(e) => setKitSrv({ ...kitSrv, deliveryChecklist: e.target.value.split('\n').filter(Boolean) })}
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Custom SOP Notes / Execution Instructions</label>
              <textarea
                rows={3}
                value={kitSrv.sopNotes || ''}
                onChange={(e) => setKitSrv({ ...kitSrv, sopNotes: e.target.value })}
                placeholder="Add internal guidelines, vendor links, turnaround milestones (do not paste private API keys or passwords)..."
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Reference Folder / Template URL (optional)</label>
              <input
                value={kitSrv.resourceUrl || ''}
                onChange={(e) => setKitSrv({ ...kitSrv, resourceUrl: e.target.value })}
                placeholder="https://drive.google.com/..."
                className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-zinc-200">
              <button
                type="button"
                onClick={() => downloadServiceDeliveryKitPdf(kitSrv, settings)}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#4C1D95] text-[#4C1D95] text-xs font-semibold rounded-lg cursor-pointer"
              >
                <FileDown className="w-4 h-4" /> Download Execution Kit PDF
              </button>
              <button type="submit" className="px-5 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                Save Materials & SOP
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Product Delivery Materials & SOP Toolkit Modal */}
      <Modal
        open={Boolean(kitProd)}
        onClose={() => setKitProd(null)}
        title={`Product Materials & SOP — ${kitProd?.title || ''}`}
        subtitle="Manage execution assets, QA checklist, and downloadable fulfillment files for this digital product."
        maxWidth="max-w-2xl"
      >
        {kitProd && (
          <form onSubmit={saveProductToolkit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Production / Delivery Materials (one per line)</label>
              <textarea
                rows={4}
                value={(kitProd.executionMaterials?.length ? kitProd.executionMaterials : DEFAULT_EXEC_MATERIALS).join('\n')}
                onChange={(e) => setKitProd({ ...kitProd, executionMaterials: e.target.value.split('\n').filter(Boolean) })}
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Fulfillment QA Checklist (one per line)</label>
              <textarea
                rows={4}
                value={(kitProd.deliveryChecklist?.length ? kitProd.deliveryChecklist : DEFAULT_QA_CHECKLIST).join('\n')}
                onChange={(e) => setKitProd({ ...kitProd, deliveryChecklist: e.target.value.split('\n').filter(Boolean) })}
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">SOP Notes</label>
              <textarea
                rows={3}
                value={kitProd.sopNotes || ''}
                onChange={(e) => setKitProd({ ...kitProd, sopNotes: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">Reference / Source Asset URL</label>
              <input
                value={kitProd.resourceUrl || ''}
                onChange={(e) => setKitProd({ ...kitProd, resourceUrl: e.target.value })}
                placeholder="https://drive.google.com/..."
                className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-zinc-200">
              <button
                type="button"
                onClick={() => downloadDigitalProductPdf(kitProd.title, kitProd.fileLabel, kitProd.category, settings)}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#4C1D95] text-[#4C1D95] text-xs font-semibold rounded-lg cursor-pointer"
              >
                <FileDown className="w-4 h-4" /> Download Branded PDF Kit
              </button>
              <button type="submit" className="px-5 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                Save Materials & SOP
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Full Student Registration Details & Transcript Module Scores Modal */}
      <Modal
        open={Boolean(inspectEnr)}
        onClose={() => setInspectEnr(null)}
        title={`Applicant Dossier — ${inspectEnr?.studentName || ''}`}
        subtitle={inspectEnr ? `${inspectEnr.courseTitle} · ${inspectEnr.studentEmail}` : ''}
        maxWidth="max-w-3xl"
      >
        {inspectEnr && (() => {
          const course = courses.find((c) => c.id === inspectEnr.courseId);
          return (
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-[#F5F3FF] border border-[#DDD6FE] rounded-lg p-4">
                <div><span className="text-zinc-500 block">Student ID (Identity)</span><span className="font-mono font-bold text-[#4C1D95]">{inspectEnr.studentIdCode || 'Pending Approval'}</span></div>
                <div><span className="text-zinc-500 block">Login Username</span><span className="font-mono font-bold text-zinc-900">{inspectEnr.studentUsername || 'Pending Approval'}</span></div>
                <div><span className="text-zinc-500 block">Default Access Code</span><span className="font-mono font-bold text-zinc-900">{inspectEnr.tempAccessCode || 'Generated on Approval'}</span></div>
                <div><span className="text-zinc-500 block">Registration Fee</span><span className="font-bold text-emerald-700">{inspectEnr.feeVerified ? `Verified (${inspectEnr.feePaymentReference || 'Manual'})` : 'Unverified'}</span></div>
              </div>
              <p className="text-[11px] text-zinc-500 -mt-2">
                Note: The Student ID above is distinct from the Certificate Number (<span className="font-mono">PLR-ACAD-YYYY-NNNNNN</span>) generated separately upon certificate issuance. Both appear separately on certificates and transcripts.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 border border-zinc-200 rounded-lg p-4">
                  <p className="font-bold text-zinc-900 mb-2">Personal Information</p>
                  <p><strong>Full Name:</strong> {inspectEnr.firstName || ''} {inspectEnr.middleName || ''} {inspectEnr.surname || inspectEnr.studentName}</p>
                  <p><strong>Phone / WhatsApp:</strong> {inspectEnr.phone || '—'} {inspectEnr.altPhone ? ` / ${inspectEnr.altPhone}` : ''}</p>
                  <p><strong>DOB / Gender:</strong> {inspectEnr.dateOfBirth || '—'} · {inspectEnr.gender || '—'}</p>
                  <p><strong>Nationality / State:</strong> {inspectEnr.nationality || '—'} · {inspectEnr.stateOfOrigin || '—'}</p>
                  <p><strong>Address:</strong> {inspectEnr.address || '—'}</p>
                  <p><strong>Occupation / Education:</strong> {inspectEnr.occupation || '—'} · {inspectEnr.educationLevel || '—'}</p>
                  <p><strong>Learning Mode:</strong> {inspectEnr.learningMode || 'Online Live'}</p>
                </div>

                <div className="space-y-1.5 border border-zinc-200 rounded-lg p-4">
                  <p className="font-bold text-zinc-900 mb-2">Next of Kin & Identity Verification</p>
                  <p><strong>Next of Kin:</strong> {inspectEnr.nextOfKinName || '—'} ({inspectEnr.nextOfKinRelationship || '—'})</p>
                  <p><strong>NoK Phone:</strong> {inspectEnr.nextOfKinPhone || '—'}</p>
                  <p><strong>NoK Address:</strong> {inspectEnr.nextOfKinAddress || '—'}</p>
                  <hr className="my-2 border-zinc-100" />
                  <p><strong>ID Type:</strong> {inspectEnr.idType || 'Not Provided'}</p>
                  <p><strong>ID Number:</strong> <span className="font-mono">{inspectEnr.idNumber || 'Skipped / Pending Manual Review'}</span></p>
                  <p><strong>Issuing Country:</strong> {inspectEnr.idIssuingCountry || '—'}</p>
                  <div className="pt-1 flex items-center gap-2">
                    <span className="font-semibold">Verification Status:</span>
                    <select
                      value={inspectEnr.idVerificationStatus || 'not_provided'}
                      onChange={(e) => updateIdVerificationStatus(inspectEnr, e.target.value as Enrollment['idVerificationStatus'])}
                      className="px-2 py-1 border border-zinc-300 rounded bg-white"
                    >
                      <option value="not_provided">Not Provided</option>
                      <option value="pending_manual">Pending Manual Review</option>
                      <option value="verified">Verified</option>
                    </select>
                  </div>
                </div>
              </div>

              {inspectEnr.reasonToJoin && (
                <div className="border border-zinc-200 rounded-lg p-4">
                  <p className="font-bold text-zinc-900 mb-1">Reason to Join & Career Goals</p>
                  <p className="text-zinc-700 leading-relaxed whitespace-pre-line">{inspectEnr.reasonToJoin}</p>
                </div>
              )}

              {course && (
                <div className="border border-zinc-200 rounded-lg p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-zinc-900">Per-Module Transcript Scores (0–100%)</p>
                    <button
                      type="button"
                      onClick={() => saveModuleScores(inspectEnr)}
                      className="px-3 py-1 bg-[#4C1D95] text-white font-semibold rounded cursor-pointer"
                    >
                      Save Module Scores
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {course.modules.map((m, i) => (
                      <div key={m.id} className="flex items-center justify-between gap-2 bg-zinc-50 px-3 py-1.5 rounded">
                        <span className="truncate">Ch. {i + 1}: {m.title}</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="%"
                          value={moduleScoreDraft[m.id] ?? ''}
                          onChange={(e) => setModuleScoreDraft((prev) => ({ ...prev, [m.id]: e.target.value }))}
                          className="w-16 px-2 py-1 border border-zinc-300 rounded bg-white font-mono text-right"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2 justify-between items-center pt-3 border-t border-zinc-200">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDeleteEnrTarget(inspectEnr)}
                    className="px-3.5 py-2 border border-red-200 text-red-600 hover:bg-red-50 bg-white font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Application
                  </button>
                  {inspectEnr.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => openRestrictEnrollmentModal(inspectEnr)}
                      className={`px-3.5 py-2 font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1.5 border ${
                        inspectEnr.accessRestricted
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-amber-50 text-amber-900 border-amber-300'
                      }`}
                    >
                      {inspectEnr.accessRestricted ? <><Unlock className="w-3.5 h-3.5" /> Lift Subject Restriction</> : <><Lock className="w-3.5 h-3.5" /> Restrict Subject Access</>}
                    </button>
                  )}
                </div>
                {inspectEnr.status === 'approved' && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => issueCertificate(inspectEnr, 'completion')} className="px-3.5 py-2 bg-[#4C1D95] text-white font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5" /> Completion Cert PDF
                    </button>
                    <button type="button" onClick={() => issueCertificate(inspectEnr, 'participation')} className="px-3.5 py-2 bg-[#C9A24B] text-[#1A0A3B] font-bold rounded-lg cursor-pointer inline-flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5" /> Participation Cert PDF
                    </button>
                    <button type="button" onClick={() => printTranscript(inspectEnr)} className="px-3.5 py-2 border border-[#4C1D95] text-[#4C1D95] font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1.5">
                      <FileSpreadsheet className="w-3.5 h-3.5" /> Official Transcript PDF
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Single Item Permanent Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deletingBusy && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.kind === 'course' ? 'Course / Programme' : deleteTarget?.kind === 'service' ? 'Service / Programme' : 'Product'}?`}
        subtitle="This permanently removes it from the public website and Management catalog."
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-zinc-700 leading-relaxed">
              Are you sure you want to permanently delete <strong>“{deleteTarget.title}”</strong>? It will no longer appear to visitors or new applicants.
            </p>
            <div className="flex justify-end gap-2.5 pt-2 border-t border-zinc-100">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={executePermanentDelete}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
              >
                {deletingBusy ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Bulk Delete Courses Confirmation Modal */}
      <Modal
        open={bulkDeleteOpen}
        onClose={() => !deletingBusy && setBulkDeleteOpen(false)}
        title={`Delete ${selectedCourseIds.length} Selected Course(s)?`}
        subtitle="This action permanently removes all selected courses and programmes."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-sm">
          <p className="text-zinc-700 leading-relaxed">
            You are about to permanently delete <strong>{selectedCourseIds.length}</strong> selected course(s)/programme(s) from Pluracore Digital Academy.
          </p>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-zinc-100">
            <button
              type="button"
              disabled={deletingBusy}
              onClick={() => setBulkDeleteOpen(false)}
              className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deletingBusy}
              onClick={executeBulkDeleteCourses}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {deletingBusy ? 'Deleting...' : `Delete ${selectedCourseIds.length} Course(s)`}
            </button>
          </div>
        </div>
      </Modal>

      {/* Restrict / Lift Restriction Modal */}
      <Modal
        open={Boolean(restrictTarget)}
        onClose={() => !restrictBusy && setRestrictTarget(null)}
        title={
          restrictTarget?.currentlyRestricted
            ? `Lift Access Restriction — ${restrictTarget.title}`
            : `Restrict Subject Access — ${restrictTarget?.title || ''}`
        }
        subtitle={
          restrictTarget?.currentlyRestricted
            ? 'Restore full student access to textbooks, classroom links, assignments, and quizzes.'
            : 'Temporarily lock this subject so affected students cannot open materials until lifted.'
        }
        maxWidth="max-w-md"
      >
        {restrictTarget && (
          <div className="space-y-4 text-sm">
            {!restrictTarget.currentlyRestricted ? (
              <div className="space-y-2">
                <p className="text-xs text-zinc-600 leading-relaxed">
                  {restrictTarget.kind === 'course'
                    ? 'This restricts the subject for ALL enrolled students until you lift the restriction. Management retains full PDF access.'
                    : 'This restricts access to this subject for this student only until you lift the restriction.'}
                </p>
                <label className="block text-xs font-semibold text-zinc-700">
                  Reason shown to student (optional)
                </label>
                <textarea
                  rows={3}
                  value={restrictTarget.reason}
                  onChange={(e) => setRestrictTarget({ ...restrictTarget, reason: e.target.value })}
                  placeholder="e.g. Tuition balance pending, scheduled syllabus update, or administrative review."
                  className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                />
              </div>
            ) : (
              <p className="text-xs text-zinc-700 leading-relaxed">
                Lifting this restriction will immediately restore student access to <strong>{restrictTarget.title}</strong>.
              </p>
            )}
            <div className="flex justify-end gap-2.5 pt-2 border-t border-zinc-100">
              <button
                type="button"
                disabled={restrictBusy}
                onClick={() => setRestrictTarget(null)}
                className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restrictBusy}
                onClick={executeToggleRestriction}
                className={`px-4 py-2 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5 ${
                  restrictTarget.currentlyRestricted
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {restrictBusy
                  ? 'Saving...'
                  : restrictTarget.currentlyRestricted
                  ? <><Unlock className="w-3.5 h-3.5" /> Lift Restriction</>
                  : <><Lock className="w-3.5 h-3.5" /> Restrict Access</>}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Student Application Confirmation Modal */}
      <Modal
        open={Boolean(deleteEnrTarget)}
        onClose={() => !deletingEnrBusy && setDeleteEnrTarget(null)}
        title="Delete Student Application?"
        subtitle="This permanently removes the application record from Pluracore Digital Academy."
        maxWidth="max-w-md"
      >
        {deleteEnrTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-zinc-700 leading-relaxed">
              Are you sure you want to permanently delete the application for{' '}
              <strong>{deleteEnrTarget.studentName}</strong> ({deleteEnrTarget.studentEmail}) for{' '}
              <strong>{deleteEnrTarget.courseTitle}</strong>?
            </p>
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
              This action cannot be undone. Existing user accounts remain intact, but this enrollment application and its progress record will be removed.
            </p>
            <div className="flex justify-end gap-2.5 pt-2 border-t border-zinc-100">
              <button
                type="button"
                disabled={deletingEnrBusy}
                onClick={() => setDeleteEnrTarget(null)}
                className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingEnrBusy}
                onClick={executeDeleteEnrollment}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingEnrBusy ? 'Deleting...' : 'Delete Application'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ApprovalCredentialsModal data={approvalCreds} onClose={() => setApprovalCreds(null)} />
    </div>
  );
};
