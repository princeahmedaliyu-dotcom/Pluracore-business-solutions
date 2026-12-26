import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  ExternalLink,
  Eye,
  FileDown,
  FileSpreadsheet,
  FileText,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { arrayUnion, deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import { db, makeSafeId } from '../lib/firebase';
import { DEFAULT_BOOK_AUTHOR, DEFAULT_LEAD_INSTRUCTOR } from '../data/defaults';
import {
  downloadCertificatePdf,
  downloadCourseTextbookPdf,
  downloadTranscriptPdf,
} from '../lib/pdfGenerator';
import { formatDate, safeExternalUrl } from '../lib/format';
import { Modal } from './BrandUI';
import { PdfCanvasViewer } from './PdfCanvasViewer';
import {
  Certificate,
  Course,
  Enrollment,
  LibraryResource,
  SiteSettings,
} from '../types/pluracore';

interface Props {
  enrollments: Enrollment[];
  courses: Course[];
  certificates: Certificate[];
  libraryResources: LibraryResource[];
  settings: SiteSettings;
  isStaffView?: boolean;
  isAdmin?: boolean;
  isApprovedStudent?: boolean;
  userEmail?: string;
  onRefreshCatalog?: () => Promise<void>;
  onRefreshLibrary?: () => Promise<void>;
  onBrowseAcademy: () => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

type LibraryCategory =
  | 'All'
  | 'Course Textbooks'
  | 'Uploaded Materials'
  | 'Academic Transcripts'
  | 'Issued Certificates'
  | 'Video Lessons';

interface LibraryItem {
  id: string;
  courseId: string;
  courseTitle: string;
  title: string;
  author: string;
  subtitle: string;
  category: Exclude<LibraryCategory, 'All'>;
  badge: string;
  locked: boolean;
  lockLabel?: string;
  lockReason?: string;
  externalUrl?: string;
  sourceCourse?: Course;
  sourceResource?: LibraryResource;
  onPreviewBlob?: () => Promise<Blob | void> | Blob | void;
  onDownload?: () => Promise<Blob | void> | Blob | void;
}

const LIBRARY_CATEGORIES: LibraryCategory[] = [
  'All',
  'Course Textbooks',
  'Uploaded Materials',
  'Academic Transcripts',
  'Issued Certificates',
  'Video Lessons',
];

const emptyResForm = {
  id: '',
  title: '',
  category: 'Reference Books' as LibraryResource['category'],
  author: DEFAULT_BOOK_AUTHOR,
  courseId: '',
  description: '',
  resourceUrl: '',
  fileType: 'PDF' as NonNullable<LibraryResource['fileType']>,
  pages: '20',
  published: true,
  restricted: false,
};

export const StudentLibrary: React.FC<Props> = ({
  enrollments,
  courses,
  certificates,
  libraryResources,
  settings,
  isStaffView = false,
  isAdmin = false,
  isApprovedStudent = false,
  userEmail = 'management',
  onRefreshCatalog,
  onRefreshLibrary,
  onBrowseAcademy,
  onNotify,
}) => {
  const [category, setCategory] = useState<LibraryCategory>('All');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [preview, setPreview] = useState<{
    title: string;
    blobUrl?: string;
    blob?: Blob;
    externalUrl?: string;
    onDownload?: () => Promise<Blob | void> | Blob | void;
  } | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);

  // Admin add/edit uploaded material state
  const [resModalOpen, setResModalOpen] = useState(false);
  const [resForm, setResForm] = useState(emptyResForm);
  const [savingRes, setSavingRes] = useState(false);

  // Admin edit course textbook metadata state
  const [editCourseTarget, setEditCourseTarget] = useState<Course | null>(null);
  const [courseForm, setCourseForm] = useState({
    title: '',
    category: '',
    bookAuthor: DEFAULT_BOOK_AUTHOR,
    instructorName: DEFAULT_LEAD_INSTRUCTOR,
    duration: '',
    textbookPages: '52',
    customPdfUrl: '',
    restricted: false,
    restrictionReason: '',
  });
  const [savingCourse, setSavingCourse] = useState(false);

  // Admin delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'resource'; item: LibraryResource }
    | { kind: 'course'; item: Course }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const closePreview = () => {
    if (activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
    }
    setPreview(null);
  };

  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
    };
  }, []);

  const isEnrRestricted = (enr: Enrollment | undefined, course?: Course) =>
    Boolean(enr?.accessRestricted || course?.restricted);

  const getLockReason = (enr: Enrollment | undefined, course?: Course) =>
    enr?.restrictionReason?.trim() ||
    course?.restrictionReason?.trim() ||
    'Access to this subject is temporarily restricted by Management. Contact Pluracore Admissions or Support for details.';

  const libraryItems = useMemo<LibraryItem[]>(() => {
    const items: LibraryItem[] = [];
    const enrolledByCourseId = new Map(enrollments.map((e) => [e.courseId, e]));
    const canUnlockAllCatalog = isApprovedStudent || isStaffView || isAdmin;

    // 1. ALL website courses available inside the Approved Student Portal Library
    courses.forEach((course) => {
      const enr = enrolledByCourseId.get(course.id);
      const restricted = isEnrRestricted(enr, course);
      const unlockedByAdmin = isAdmin || isStaffView;
      const locked = unlockedByAdmin ? false : !canUnlockAllCatalog || restricted;
      const author = course.bookAuthor || DEFAULT_BOOK_AUTHOR;

      let badge = enr?.status === 'approved' ? 'Enrolled · Approved' : 'Full Library Access';
      if (restricted && unlockedByAdmin) badge = 'Restricted (Admin View)';
      else if (restricted) badge = 'Restricted by Management';
      else if (!canUnlockAllCatalog) badge = 'Approval Required';
      else if (course.customPdfUrl) badge = `${badge} · PDF`;

      items.push({
        id: `lib-course-${course.id}`,
        courseId: course.id,
        courseTitle: course.title,
        title: `${course.title} — Course Textbook`,
        author,
        subtitle: `Author: ${author} · ${course.category} · ${course.duration} · ${course.textbookPages} pages`,
        category: 'Course Textbooks',
        badge,
        locked,
        lockLabel: locked ? (restricted ? 'Restricted' : 'Locked') : undefined,
        lockReason: locked
          ? restricted
            ? getLockReason(enr, course)
            : 'Library unlocks once your student application is approved by Management.'
          : undefined,
        externalUrl: !locked && course.customPdfUrl ? safeExternalUrl(course.customPdfUrl) : undefined,
        sourceCourse: course,
        onPreviewBlob:
          !locked && !course.customPdfUrl
            ? () => downloadCourseTextbookPdf(course, settings, 'blob')
            : undefined,
        onDownload:
          !locked && !course.customPdfUrl
            ? () => downloadCourseTextbookPdf(course, settings, 'download')
            : undefined,
      });

      // Module Video Lessons for unlocked courses
      if (!locked) {
        course.modules.forEach((mod, idx) => {
          if (mod.videoUrl && mod.videoUrl.trim()) {
            items.push({
              id: `lib-video-${course.id}-${mod.id}`,
              courseId: course.id,
              courseTitle: course.title,
              title: `Ch. ${idx + 1}: ${mod.title} (Video Lesson)`,
              author,
              subtitle: `Author: ${author} · ${mod.durationMinutes} min · ${mod.summary}`,
              category: 'Video Lessons',
              badge: 'Video',
              locked: false,
              externalUrl: safeExternalUrl(mod.videoUrl),
            });
          }
        });
      }
    });

    // 2. Uploaded / Custom Library Resources managed by Admin
    libraryResources.forEach((res) => {
      if (!isAdmin && !isStaffView && !res.published) return;
      const locked = isAdmin || isStaffView ? false : !canUnlockAllCatalog || Boolean(res.restricted);
      const author = res.author || DEFAULT_BOOK_AUTHOR;
      items.push({
        id: `lib-res-${res.id}`,
        courseId: res.courseId || 'general',
        courseTitle: res.courseTitle || res.category,
        title: res.title,
        author,
        subtitle: `Author: ${author} · ${res.category}${res.pages ? ` · ${res.pages} pages` : ''}${res.description ? ` · ${res.description}` : ''}`,
        category: 'Uploaded Materials',
        badge: res.restricted ? 'Restricted' : !res.published ? 'Draft (Admin)' : res.fileType || 'Resource',
        locked,
        lockLabel: locked ? (res.restricted ? 'Restricted' : 'Locked') : undefined,
        lockReason: locked ? 'This library resource is currently restricted or requires approved student access.' : undefined,
        externalUrl: !locked && res.resourceUrl ? safeExternalUrl(res.resourceUrl) : undefined,
        sourceResource: res,
      });
    });

    // 3. Enrolled students' official transcripts
    enrollments.forEach((enr) => {
      const course = courses.find((c) => c.id === enr.courseId);
      const approved = enr.status === 'approved';
      const restricted = isEnrRestricted(enr, course);
      const locked = isAdmin || isStaffView ? false : !approved || restricted;
      const matchedCert = certificates.find((c) => c.id === enr.certificateId || c.courseId === enr.courseId);
      items.push({
        id: `lib-transcript-${enr.id}`,
        courseId: enr.courseId,
        courseTitle: enr.courseTitle,
        title: `${enr.courseTitle} — Official Academic Transcript`,
        author: DEFAULT_BOOK_AUTHOR,
        subtitle: `Student ID: ${enr.studentIdCode || 'Pending'} · Progress: ${enr.progressPercent}%${
          typeof enr.examScore === 'number' ? ` · Exam Score: ${enr.examScore}%` : ''
        }`,
        category: 'Academic Transcripts',
        badge: locked ? (restricted ? 'Restricted' : 'Pending Approval') : 'Official Transcript',
        locked,
        lockReason: locked
          ? restricted
            ? getLockReason(enr, course)
            : 'Unlocks after Management verifies your fee and approves enrollment.'
          : undefined,
        onPreviewBlob: !locked
          ? () => downloadTranscriptPdf(enr, course, settings, matchedCert?.certificateNumber, 'blob')
          : undefined,
        onDownload: !locked
          ? () => downloadTranscriptPdf(enr, course, settings, matchedCert?.certificateNumber, 'download')
          : undefined,
      });
    });

    // 4. Issued certificates belonging to the student
    certificates.forEach((cert) => {
      const matchedEnr = enrollments.find((e) => e.courseId === cert.courseId);
      const matchedCourse = courses.find((c) => c.id === cert.courseId);
      const restricted = isAdmin || isStaffView ? false : isEnrRestricted(matchedEnr, matchedCourse);
      const kindLabel = cert.certificateType === 'participation' ? 'Participation' : 'Completion';
      items.push({
        id: `lib-cert-${cert.id}`,
        courseId: cert.courseId,
        courseTitle: cert.courseTitle,
        title: `${cert.courseTitle} — ${kindLabel} Certificate`,
        author: DEFAULT_BOOK_AUTHOR,
        subtitle: `Cert. No: ${cert.certificateNumber} · Student ID: ${cert.studentIdCode || 'N/A'} · ${cert.grade} · ${formatDate(cert.issuedAt)}`,
        category: 'Issued Certificates',
        badge: restricted ? 'Restricted' : `${kindLabel} Cert`,
        locked: restricted,
        lockReason: restricted ? getLockReason(matchedEnr, matchedCourse) : undefined,
        onPreviewBlob: !restricted ? () => downloadCertificatePdf(cert, settings, 'blob') : undefined,
        onDownload: !restricted ? () => downloadCertificatePdf(cert, settings, 'download') : undefined,
      });
    });

    return items;
  }, [courses, enrollments, certificates, libraryResources, settings, isAdmin, isStaffView, isApprovedStudent]);

  const uniqueCourseOptions = useMemo(() => {
    const map = new Map<string, string>();
    courses.forEach((c) => map.set(c.id, c.title));
    return Array.from(map.entries());
  }, [courses]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return libraryItems.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (courseFilter !== 'all' && item.courseId !== courseFilter) return false;
      if (!q) return true;
      return `${item.title} ${item.author} ${item.subtitle} ${item.courseTitle} ${item.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [libraryItems, category, courseFilter, search]);

  const openPreview = async (item: LibraryItem) => {
    if (item.locked) {
      onNotify(item.lockReason || 'This resource is currently locked.', 'error');
      return;
    }
    if (item.externalUrl && !item.onPreviewBlob) {
      setPreview({ title: item.title, externalUrl: item.externalUrl });
      return;
    }
    if (!item.onPreviewBlob) {
      onNotify('Resource link is not configured yet.', 'info');
      return;
    }
    setBusyId(`prev-${item.id}`);
    try {
      const res = await item.onPreviewBlob();
      if (res instanceof Blob) {
        if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
        const url = URL.createObjectURL(res);
        activeBlobUrlRef.current = url;
        setPreview({ title: item.title, blobUrl: url, blob: res, onDownload: item.onDownload });
      }
    } catch {
      onNotify('Could not open PDF reader preview.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (item: LibraryItem) => {
    if (item.locked) {
      onNotify(item.lockReason || 'This resource is currently locked.', 'error');
      return;
    }
    if (item.externalUrl && !item.onDownload) {
      window.open(item.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!item.onDownload) return;
    setBusyId(`dl-${item.id}`);
    try {
      await item.onDownload();
      onNotify(`Downloaded "${item.title}".`, 'success');
    } catch {
      onNotify('Could not generate PDF download.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openAddResource = () => {
    setResForm({ ...emptyResForm, author: DEFAULT_BOOK_AUTHOR });
    setResModalOpen(true);
  };

  const openEditResource = (res: LibraryResource) => {
    setResForm({
      id: res.id,
      title: res.title,
      category: res.category,
      author: res.author || DEFAULT_BOOK_AUTHOR,
      courseId: res.courseId || '',
      description: res.description || '',
      resourceUrl: res.resourceUrl || '',
      fileType: res.fileType || 'PDF',
      pages: res.pages ? String(res.pages) : '',
      published: res.published,
      restricted: Boolean(res.restricted),
    });
    setResModalOpen(true);
  };

  const saveResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resForm.title.trim() || !resForm.resourceUrl.trim()) {
      onNotify('Please provide both a title and a PDF / resource URL.', 'error');
      return;
    }
    setSavingRes(true);
    try {
      const id = resForm.id || makeSafeId('lib');
      const course = courses.find((c) => c.id === resForm.courseId);
      const now = new Date().toISOString();
      const payload: LibraryResource = {
        id,
        title: resForm.title.trim(),
        category: resForm.category,
        author: resForm.author.trim() || DEFAULT_BOOK_AUTHOR,
        courseId: resForm.courseId || '',
        courseTitle: course?.title || '',
        description: resForm.description.trim(),
        resourceUrl: resForm.resourceUrl.trim(),
        fileType: resForm.fileType,
        pages: Number(resForm.pages) > 0 ? Number(resForm.pages) : undefined,
        published: resForm.published,
        restricted: resForm.restricted,
        uploadedBy: userEmail,
        createdAt: resForm.id
          ? libraryResources.find((r) => r.id === resForm.id)?.createdAt || now
          : now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'libraryResources', id), payload, { merge: true });
      setResModalOpen(false);
      await onRefreshLibrary?.();
      onNotify(resForm.id ? 'Library book updated.' : 'Library material uploaded & published.', 'success');
    } catch {
      onNotify('Could not save library item. Confirm Super Admin / Management sign-in.', 'error');
    } finally {
      setSavingRes(false);
    }
  };

  const openEditCourse = (c: Course) => {
    setEditCourseTarget(c);
    setCourseForm({
      title: c.title,
      category: c.category,
      bookAuthor: c.bookAuthor || DEFAULT_BOOK_AUTHOR,
      instructorName: c.instructorName || DEFAULT_LEAD_INSTRUCTOR,
      duration: c.duration,
      textbookPages: String(c.textbookPages || 52),
      customPdfUrl: c.customPdfUrl || '',
      restricted: Boolean(c.restricted),
      restrictionReason: c.restrictionReason || '',
    });
  };

  const saveCourseEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCourseTarget) return;
    setSavingCourse(true);
    try {
      await setDoc(
        doc(db, 'courses', editCourseTarget.id),
        {
          ...editCourseTarget,
          title: courseForm.title.trim(),
          category: courseForm.category.trim(),
          bookAuthor: courseForm.bookAuthor.trim() || DEFAULT_BOOK_AUTHOR,
          instructorName: courseForm.instructorName.trim() || DEFAULT_LEAD_INSTRUCTOR,
          duration: courseForm.duration.trim(),
          textbookPages: Math.max(1, Number(courseForm.textbookPages) || 52),
          customPdfUrl: courseForm.customPdfUrl.trim(),
          restricted: courseForm.restricted,
          restrictionReason: courseForm.restrictionReason.trim(),
        },
        { merge: true }
      );
      setEditCourseTarget(null);
      await onRefreshCatalog?.();
      onNotify(`Updated "${courseForm.title.trim()}" in the library.`, 'success');
    } catch {
      onNotify('Could not update course book.', 'error');
    } finally {
      setSavingCourse(false);
    }
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'resource') {
        await deleteDoc(doc(db, 'libraryResources', deleteTarget.item.id));
        await onRefreshLibrary?.();
        onNotify(`Deleted "${deleteTarget.item.title}" from the library.`, 'info');
      } else {
        await deleteDoc(doc(db, 'courses', deleteTarget.item.id)).catch(() => null);
        await updateDoc(doc(db, 'siteSettings', 'main'), {
          catalogManaged: true,
          removedCourseIds: arrayUnion(deleteTarget.item.id),
          updatedAt: new Date().toISOString(),
        }).catch(() => null);
        await onRefreshCatalog?.();
        onNotify(`Deleted course "${deleteTarget.item.title}" from the website & library.`, 'info');
      }
      setDeleteTarget(null);
    } catch {
      onNotify('Could not delete item. Confirm Management sign-in.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const itemIcon = (cat: Exclude<LibraryCategory, 'All'>) => {
    switch (cat) {
      case 'Course Textbooks': return BookOpen;
      case 'Uploaded Materials': return Upload;
      case 'Academic Transcripts': return FileSpreadsheet;
      case 'Issued Certificates': return Award;
      case 'Video Lessons': return Video;
    }
  };

  if (!isApprovedStudent && !isStaffView && !isAdmin) {
    return (
      <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center space-y-3">
        <Lock className="w-10 h-10 text-amber-600 mx-auto" />
        <h2 className="font-display text-lg font-bold text-zinc-900">Approved Student Library</h2>
        <p className="text-xs text-zinc-500 max-w-md mx-auto leading-relaxed">
          All {courses.length} official course textbooks authored by <strong>{DEFAULT_BOOK_AUTHOR}</strong>, reference materials, video lessons, transcripts, and certificates unlock inside this library once your Academy registration is approved by Management.
        </p>
        <button
          type="button"
          onClick={onBrowseAcademy}
          className="px-5 py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
        >
          Go to Academy Portal
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-zinc-900">
              Complete Digital Academy Library
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              All {courses.length} course textbooks authored by <strong className="text-[#4C1D95]">{DEFAULT_BOOK_AUTHOR}</strong>, plus uploaded books, reference guides, transcripts, and certificates.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={openAddResource}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Upload / Add Book
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search books, courses, author, transcripts, or certificates..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
            />
          </div>
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
          >
            <option value="all">All Library Courses ({uniqueCourseOptions.length})</option>
            {uniqueCourseOptions.map(([id, title]) => (
              <option key={id} value={id}>{title}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {LIBRARY_CATEGORIES.map((cat) => {
            const count = cat === 'All' ? libraryItems.length : libraryItems.filter((i) => i.category === cat).length;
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
        {filteredItems.length === 0 ? (
          <p className="p-8 text-center text-sm text-zinc-500">
            No library items match your current filter.
          </p>
        ) : (
          filteredItems.map((item) => {
            const Icon = itemIcon(item.category);
            return (
              <div key={item.id} className={`px-5 py-4 space-y-2 ${item.locked ? 'bg-zinc-50/70' : ''}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        item.locked ? 'bg-amber-100 text-amber-800' : 'bg-[#F5F3FF] text-[#4C1D95]'
                      }`}
                    >
                      {item.locked ? <Lock className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-900 flex flex-wrap items-center gap-2">
                        <span className="truncate">{item.title}</span>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded ${
                            item.locked
                              ? 'bg-amber-100 text-amber-900 border border-amber-200'
                              : item.badge.includes('Enrolled')
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-zinc-100 text-zinc-600'
                          }`}
                        >
                          {item.badge}
                        </span>
                      </p>
                      <p className="text-xs text-zinc-500 truncate mt-0.5">{item.subtitle}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!item.locked && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === `prev-${item.id}`}
                          onClick={() => openPreview(item)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95] hover:bg-[#EDE9FE] text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {busyId === `prev-${item.id}` ? 'Opening...' : 'Read'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `dl-${item.id}`}
                          onClick={() => handleDownload(item)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                        >
                          {item.externalUrl && !item.onDownload ? (
                            <>
                              <ExternalLink className="w-3.5 h-3.5" /> Open
                            </>
                          ) : (
                            <>
                              <FileDown className="w-3.5 h-3.5" /> Download
                            </>
                          )}
                        </button>
                      </>
                    )}
                    {isAdmin && item.sourceCourse && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditCourse(item.sourceCourse!)}
                          title="Edit course textbook"
                          className="p-1.5 border border-zinc-300 text-zinc-700 hover:bg-zinc-100 rounded-lg cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ kind: 'course', item: item.sourceCourse! })}
                          title="Delete course book"
                          className="p-1.5 border border-red-200 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    {isAdmin && item.sourceResource && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditResource(item.sourceResource!)}
                          title="Edit uploaded resource"
                          className="p-1.5 border border-zinc-300 text-zinc-700 hover:bg-zinc-100 rounded-lg cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ kind: 'resource', item: item.sourceResource! })}
                          title="Delete uploaded resource"
                          className="p-1.5 border border-red-200 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {item.locked && item.lockReason && (
                  <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 ml-12">
                    {item.lockReason}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Inline Reader Modal */}
      <Modal
        open={Boolean(preview)}
        onClose={closePreview}
        title={preview?.title || 'Library Reader'}
        subtitle={`Pluracore Digital Academy Library · Author: ${DEFAULT_BOOK_AUTHOR}`}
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
                <p className="text-sm font-semibold text-zinc-900">External Learning Resource</p>
                <a
                  href={preview.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg"
                >
                  Open Resource <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ) : null}
            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <FileDown className="w-4 h-4" /> Download PDF
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Admin Add / Edit Library Material Modal */}
      <Modal
        open={resModalOpen}
        onClose={() => setResModalOpen(false)}
        title={resForm.id ? 'Edit Library Book / Material' : 'Upload / Add Book to Student Library'}
        subtitle="Add PDF links, Drive files, slides, or reference books directly inside the Approved Student Portal."
        maxWidth="max-w-lg"
      >
        <form onSubmit={saveResource} className="space-y-3 text-xs">
          <input
            required
            placeholder="Book / Resource Title"
            value={resForm.title}
            onChange={(e) => setResForm({ ...resForm, title: e.target.value })}
            className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              placeholder="Book Author"
              value={resForm.author}
              onChange={(e) => setResForm({ ...resForm, author: e.target.value })}
              className="px-3 py-2 border border-zinc-300 rounded-lg"
            />
            <select
              value={resForm.category}
              onChange={(e) => setResForm({ ...resForm, category: e.target.value as LibraryResource['category'] })}
              className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
            >
              <option>Reference Books</option>
              <option>Course Textbooks</option>
              <option>Study Guides</option>
              <option>Lecture Notes</option>
              <option>Video Lessons</option>
              <option>Templates & Worksheets</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={resForm.courseId}
              onChange={(e) => setResForm({ ...resForm, courseId: e.target.value })}
              className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
            >
              <option value="">General Library (All Approved Students)</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
            <select
              value={resForm.fileType}
              onChange={(e) => setResForm({ ...resForm, fileType: e.target.value as NonNullable<LibraryResource['fileType']> })}
              className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
            >
              <option value="PDF">PDF</option>
              <option value="Document">Document</option>
              <option value="Slides">Slides</option>
              <option value="Video">Video</option>
              <option value="Link">Link</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold text-zinc-700">
              Paste File / PDF / Video URL or Upload Directly (≤ 700 KB)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                required
                type="text"
                placeholder="https://... (PDF, Drive, YouTube, image) or upload file"
                value={resForm.resourceUrl}
                onChange={(e) => setResForm({ ...resForm, resourceUrl: e.target.value })}
                className="flex-1 px-3 py-2 border border-zinc-300 rounded-lg"
              />
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#4C1D95] text-[#4C1D95] bg-[#F5F3FF] hover:bg-[#EDE9FE] rounded-lg font-semibold cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                Upload File
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,image/*,video/*"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 700 * 1024) {
                      onNotify('Files uploaded directly must be 700 KB or smaller. For large PDFs/videos, paste a cloud link.', 'error');
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') {
                        setResForm((prev) => ({
                          ...prev,
                          resourceUrl: reader.result as string,
                          title: prev.title || file.name.replace(/\.[^.]+$/, ''),
                          fileType: file.type.includes('pdf')
                            ? 'PDF'
                            : file.type.startsWith('video/')
                            ? 'Video'
                            : file.type.startsWith('image/')
                            ? 'Document'
                            : 'Document',
                        }));
                        onNotify(`Attached "${file.name}". Click Upload to Library to save.`, 'success');
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
            </div>
          </div>
          <textarea
            rows={2}
            placeholder="Short description or reading instructions..."
            value={resForm.description}
            onChange={(e) => setResForm({ ...resForm, description: e.target.value })}
            className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
          />
          <div className="flex flex-wrap items-center gap-4">
            <input
              type="number"
              min={1}
              placeholder="Pages"
              value={resForm.pages}
              onChange={(e) => setResForm({ ...resForm, pages: e.target.value })}
              className="w-24 px-3 py-1.5 border border-zinc-300 rounded-lg"
            />
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={resForm.published}
                onChange={(e) => setResForm({ ...resForm, published: e.target.checked })}
              />
              Published
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={resForm.restricted}
                onChange={(e) => setResForm({ ...resForm, restricted: e.target.checked })}
              />
              Restrict Access
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
            <button
              type="button"
              onClick={() => setResModalOpen(false)}
              className="px-4 py-2 border border-zinc-300 text-zinc-700 font-semibold rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingRes}
              className="px-4 py-2 bg-[#4C1D95] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {savingRes ? 'Saving...' : resForm.id ? 'Save Changes' : 'Upload to Library'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Admin Edit Course Book Modal */}
      <Modal
        open={Boolean(editCourseTarget)}
        onClose={() => setEditCourseTarget(null)}
        title="Edit Course Textbook"
        subtitle={editCourseTarget?.title || ''}
        maxWidth="max-w-lg"
      >
        <form onSubmit={saveCourseEdit} className="space-y-3 text-xs">
          <input
            required
            placeholder="Course Title"
            value={courseForm.title}
            onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
            className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              placeholder="Book Author"
              value={courseForm.bookAuthor}
              onChange={(e) => setCourseForm({ ...courseForm, bookAuthor: e.target.value })}
              className="px-3 py-2 border border-zinc-300 rounded-lg"
            />
            <input
              placeholder="Category"
              value={courseForm.category}
              onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
              className="px-3 py-2 border border-zinc-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <input
              placeholder="Instructor"
              value={courseForm.instructorName}
              onChange={(e) => setCourseForm({ ...courseForm, instructorName: e.target.value })}
              className="px-3 py-2 border border-zinc-300 rounded-lg"
            />
            <input
              placeholder="Duration"
              value={courseForm.duration}
              onChange={(e) => setCourseForm({ ...courseForm, duration: e.target.value })}
              className="px-3 py-2 border border-zinc-300 rounded-lg"
            />
            <input
              type="number"
              placeholder="Pages"
              value={courseForm.textbookPages}
              onChange={(e) => setCourseForm({ ...courseForm, textbookPages: e.target.value })}
              className="px-3 py-2 border border-zinc-300 rounded-lg"
            />
          </div>
          <input
            type="url"
            placeholder="Optional custom PDF URL (leave blank to use built-in 50-page generator)"
            value={courseForm.customPdfUrl}
            onChange={(e) => setCourseForm({ ...courseForm, customPdfUrl: e.target.value })}
            className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
          />
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={courseForm.restricted}
              onChange={(e) => setCourseForm({ ...courseForm, restricted: e.target.checked })}
            />
            Restrict student access to this book
          </label>
          {courseForm.restricted && (
            <input
              placeholder="Reason for restriction (shown to students)"
              value={courseForm.restrictionReason}
              onChange={(e) => setCourseForm({ ...courseForm, restrictionReason: e.target.value })}
              className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
            />
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
            <button
              type="button"
              onClick={() => setEditCourseTarget(null)}
              className="px-4 py-2 border border-zinc-300 text-zinc-700 font-semibold rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCourse}
              className="px-4 py-2 bg-[#4C1D95] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {savingCourse ? 'Saving...' : 'Save Textbook'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Library Item?"
        subtitle={deleteTarget?.item.title || ''}
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs text-zinc-700">
          <p>
            This permanently removes <strong>{deleteTarget?.item.title}</strong> from the library
            {deleteTarget?.kind === 'course' ? ' and hides it from the Academy catalog.' : '.'}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 border border-zinc-300 text-zinc-700 font-semibold rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={executeDelete}
              className="px-4 py-2 bg-red-600 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {deleting ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
