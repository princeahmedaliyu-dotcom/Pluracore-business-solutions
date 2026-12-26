import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Search, Award, CheckCircle2, Clock, GraduationCap, ShieldCheck, QrCode, XCircle } from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { Modal } from '../components/BrandUI';
import { StudentRegistrationModal } from '../components/StudentRegistrationModal';
import { SampleCredentialsPanel } from '../components/SampleCredentialsPanel';
import { DEFAULT_BOOK_AUTHOR } from '../data/defaults';
import { formatCurrency, formatDate } from '../lib/format';
import { Certificate, Course } from '../types/pluracore';

export type AcademyTab = 'courses' | 'samples';

interface AcademyPageProps {
  initialTab?: AcademyTab;
}

export const AcademyPage: React.FC<AcademyPageProps> = ({ initialTab = 'courses' }) => {
  const { courses, settings, addToCart, openAuthModal, profile, notify, navigate, isStaff, isManagement } = usePlatform();
  const [activeTab, setActiveTab] = useState<AcademyTab>(initialTab);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [certInput, setCertInput] = useState('');
  const [certResult, setCertResult] = useState<Certificate | null | 'not_found'>(null);
  const [verifyingCert, setVerifyingCert] = useState(false);
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [regCourseId, setRegCourseId] = useState<string | undefined>(undefined);
  const verifyCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const categories = ['All', ...Array.from(new Set(courses.map((c) => c.category)))];

  const filtered = courses.filter((c) => {
    if (!c.published) return false;
    if (category !== 'All' && c.category !== category) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.title.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleEnroll = (course: Course) => {
    addToCart({
      id: `course-${course.id}`,
      kind: 'course',
      title: course.title,
      subtitle: `${course.duration} · ${course.textbookPages}-page textbook`,
      price: course.fee,
      currency: course.currency,
      meta: { courseId: course.id },
    });
  };

  const verifyCertificateByCode = useCallback(
    async (rawCode: string, scrollIntoView = false) => {
      const clean = rawCode.trim().replace(/[^a-zA-Z0-9_-]/g, '');
      if (!clean) return;
      setCertInput(clean);
      setActiveTab('courses');
      setVerifyingCert(true);
      setCertResult(null);
      if (scrollIntoView) {
        window.setTimeout(() => {
          verifyCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 120);
      }
      try {
        const snap = await getDoc(doc(db, 'certificates', clean));
        if (snap.exists()) {
          setCertResult({ id: snap.id, ...(snap.data() as Omit<Certificate, 'id'>) });
          return;
        }
        // Fallback lookup by certificateNumber for signed-in staff/management verifying legacy records
        if (isStaff || isManagement) {
          const qSnap = await getDocs(
            query(collection(db, 'certificates'), where('certificateNumber', '==', clean), limit(1))
          );
          if (!qSnap.empty) {
            const d = qSnap.docs[0];
            setCertResult({ id: d.id, ...(d.data() as Omit<Certificate, 'id'>) });
            return;
          }
        }
        setCertResult('not_found');
      } catch {
        setCertResult('not_found');
      } finally {
        setVerifyingCert(false);
      }
    },
    [isStaff, isManagement]
  );

  // Auto-authenticate when a QR code / barcode URL (#/academy?verify=...) is scanned or opened
  useEffect(() => {
    const checkVerifyParam = () => {
      const hash = window.location.hash || '';
      const qIdx = hash.indexOf('?');
      if (qIdx === -1) return;
      const params = new URLSearchParams(hash.slice(qIdx + 1));
      const code = params.get('verify');
      if (code) {
        void verifyCertificateByCode(code, true);
      }
    };
    checkVerifyParam();
    window.addEventListener('hashchange', checkVerifyParam);
    return () => window.removeEventListener('hashchange', checkVerifyParam);
  }, [verifyCertificateByCode]);

  const verifyCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyCertificateByCode(certInput, false);
  };

  const switchTab = (tab: AcademyTab) => {
    setActiveTab(tab);
  };

  return (
    <div className="bg-[#FAFAFC] min-h-[80vh]">
      {/* Unified Academy Header */}
      <section className="bg-[#2E1065] text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold tracking-wide text-[#E5C97B] mb-2">
              Pluracore Digital Academy · Admissions &amp; Courses Portal · Directed by {DEFAULT_BOOK_AUTHOR}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
              Career-ready digital education backed by 50-page textbooks.
            </h1>
            <p className="text-sm sm:text-base text-zinc-200 mt-3 leading-relaxed">
              Register with your email and password to create your Academy account immediately. Once Management approves your application, your generated Student ID, username, and default password are emailed to you to log into the separate <strong>Approved Student Portal</strong>.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              onClick={() => {
                setRegCourseId(undefined);
                setRegModalOpen(true);
              }}
              className="px-5 py-2.5 bg-[#C9A24B] hover:bg-[#B8923E] text-[#1A0A3B] font-bold text-sm rounded-lg cursor-pointer inline-flex items-center gap-2"
            >
              <GraduationCap className="w-4 h-4" />
              Register (Email &amp; Password)
            </button>
            <button
              onClick={() => (profile ? navigate('student-portal') : openAuthModal('student'))}
              className="px-5 py-2.5 bg-white text-[#2E1065] font-semibold text-sm rounded-lg cursor-pointer inline-flex items-center gap-2"
            >
              {profile ? 'Open Approved Student Portal →' : 'Approved Student Sign In'}
            </button>
          </div>
        </div>
      </section>

      {/* Unified Academy Portal Tab Bar */}
      <div className="bg-white border-b border-zinc-200 sticky top-16 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {([
            { id: 'courses', label: 'Courses & Admissions', icon: BookOpen },
            { id: 'samples', label: 'Sample Credentials', icon: Award },
          ] as Array<{ id: AcademyTab; label: string; icon: React.ComponentType<{ className?: string }> }>).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-3.5 text-sm font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'border-[#4C1D95] text-[#4C1D95] font-semibold'
                    : 'border-transparent text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => navigate('student-portal')}
            className="ml-auto inline-flex items-center gap-2 px-4 py-2 my-1.5 text-xs font-semibold rounded-lg bg-[#4C1D95] hover:bg-[#3B0764] text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <GraduationCap className="w-3.5 h-3.5" />
            Approved Student Portal &rarr;
          </button>
        </div>
      </div>

      {activeTab === 'samples' && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <SampleCredentialsPanel
            courses={courses}
            settings={settings}
            onNotify={notify}
            title="Official Sample Certificate & Transcript Reference"
          />
        </div>
      )}

      {activeTab === 'courses' && (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-200/70 rounded-lg">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  category === cat
                    ? 'bg-white text-[#4C1D95] shadow-sm font-semibold'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 20 academy courses..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-zinc-300 rounded-lg text-sm"
            />
          </div>
        </div>

        {/* Courses Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-14">
          {filtered.map((crs, idx) => (
            <div
              key={crs.id}
              className="bg-white rounded-xl border border-zinc-200 p-6 flex flex-col justify-between hover:border-[#4C1D95]/50 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-zinc-500 mb-3">
                  <span>{String(idx + 1).padStart(2, '0')}. {crs.category}</span>
                  <span>{crs.level}</span>
                </div>
                <h2 className="font-display text-lg font-bold text-zinc-900">{crs.title}</h2>
                <p className="text-sm text-zinc-600 mt-2 leading-relaxed">{crs.summary}</p>
                <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-zinc-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {crs.duration}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5" /> {crs.textbookPages}-page textbook
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mt-2">
                  Book Author: <span className="text-[#4C1D95] font-semibold">{crs.bookAuthor || DEFAULT_BOOK_AUTHOR}</span>
                </p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Instructor: <span className="text-zinc-800 font-medium">{crs.instructorName}</span>
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-zinc-100 flex items-center justify-between gap-3">
                <span className="font-mono text-base font-bold text-zinc-900 tabular-nums">
                  {formatCurrency(crs.fee, crs.currency)}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedCourse(crs)}
                    className="px-3 py-1.5 border border-zinc-300 text-zinc-700 hover:bg-zinc-50 text-xs font-medium rounded-lg cursor-pointer"
                  >
                    Syllabus
                  </button>
                  <button
                    onClick={() => handleEnroll(crs)}
                    className="px-3.5 py-1.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Apply Now
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Certificate & Transcript Barcode Authentication Registry */}
        <div ref={verifyCardRef} className="bg-white rounded-xl border border-[#DDD6FE] p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-xl">
              <div className="flex items-center gap-2 text-[#4C1D95] font-semibold text-xs mb-2">
                <QrCode className="w-4 h-4" />
                Academic Management Barcode Authentication Registry
              </div>
              <h2 className="font-display text-xl font-bold text-zinc-900">
                Authenticate a Certificate or Transcript
              </h2>
              <p className="text-sm text-zinc-600 mt-1">
                Scan the QR barcode printed on any Pluracore certificate or academic transcript — or enter its authentication code below to confirm official issuance.
              </p>
            </div>
            <form onSubmit={verifyCertificate} className="flex gap-2 w-full lg:w-auto">
              <input
                type="text"
                value={certInput}
                onChange={(e) => setCertInput(e.target.value)}
                placeholder="e.g. PLR-ACAD-2026-123456"
                className="flex-1 lg:w-72 px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg font-mono"
              />
              <button
                type="submit"
                disabled={verifyingCert}
                className="px-5 py-2.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-60"
              >
                {verifyingCert ? 'Checking...' : 'Authenticate'}
              </button>
            </form>
          </div>
          {certResult === 'not_found' && (
            <div className="mt-5 p-4 rounded-lg bg-red-50 border border-red-200 flex items-start gap-3">
              <XCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div className="text-sm text-red-900">
                <p className="font-bold">Unverified Credential</p>
                <p className="mt-0.5">
                  No issued certificate or transcript record matched <span className="font-mono font-semibold">{certInput}</span>. Confirm the code matches the printed document or contact Pluracore Academic Management.
                </p>
              </div>
            </div>
          )}
          {certResult && certResult !== 'not_found' && (
            <div className="mt-5 p-5 rounded-xl bg-emerald-50 border border-emerald-300 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      Authentic · Verified by Academic Management
                    </p>
                    <p className="font-display text-lg font-bold text-emerald-950">
                      {certResult.certificateType === 'participation'
                        ? 'Certificate of Participation'
                        : 'Certificate of Completion'}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-bold px-3 py-1 rounded-md bg-white border border-emerald-300 text-emerald-900">
                  {certResult.certificateNumber}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm text-emerald-950 bg-white/80 rounded-lg p-4 border border-emerald-200">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Recipient</p>
                  <p className="font-bold">{certResult.studentName}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Programme / Course</p>
                  <p className="font-bold">{certResult.courseTitle}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Standing / Grade</p>
                  <p className="font-semibold">{certResult.grade}</p>
                </div>
                {certResult.studentIdCode && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Student ID</p>
                    <p className="font-mono font-semibold">{certResult.studentIdCode}</p>
                  </div>
                )}
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Date Issued</p>
                  <p className="font-semibold">{formatDate(certResult.issuedAt)}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Issued By</p>
                  <p className="font-semibold">{certResult.issuedBy || DEFAULT_BOOK_AUTHOR}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-10">
          <SampleCredentialsPanel
            courses={courses}
            settings={settings}
            onNotify={notify}
            title="Preview Sample Certificate & Transcript Designs"
          />
        </div>
      </div>
      )}

      {/* Syllabus Preview Modal */}
      <Modal
        open={Boolean(selectedCourse)}
        onClose={() => setSelectedCourse(null)}
        title={selectedCourse?.title || ''}
        subtitle={
          selectedCourse
            ? `${selectedCourse.category} · ${selectedCourse.duration} · ${selectedCourse.textbookPages}-page PDF textbook`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {selectedCourse && (
          <div className="space-y-5">
            <p className="text-sm text-zinc-700 leading-relaxed">{selectedCourse.summary}</p>
            <div>
              <h3 className="font-display text-sm font-bold text-zinc-900 mb-2">Learning Objectives</h3>
              <ul className="space-y-1.5">
                {selectedCourse.objectives.map((obj, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-zinc-600">
                    <CheckCircle2 className="w-4 h-4 text-[#4C1D95] shrink-0 mt-0.5" />
                    <span>{obj}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-zinc-900 mb-2">
                10-Chapter Textbook Curriculum
              </h3>
              <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-lg">
                {selectedCourse.modules.map((m, i) => (
                  <div key={m.id} className="px-4 py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">
                        Chapter {i + 1}: {m.title}
                      </p>
                      <p className="text-xs text-zinc-500">{m.summary}</p>
                    </div>
                    <span className="text-xs text-zinc-400 tabular-nums shrink-0">
                      {m.durationMinutes} min
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-[#F5F3FF] text-xs text-zinc-700">
              Full {selectedCourse.textbookPages}-page downloadable PDF textbook and live classroom sessions unlock inside the Student Portal once your enrollment is approved by Management.
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-zinc-200">
              <span className="font-mono text-xl font-bold text-zinc-900 tabular-nums">
                {formatCurrency(selectedCourse.fee, selectedCourse.currency)}
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    setRegCourseId(selectedCourse.id);
                    setSelectedCourse(null);
                    setRegModalOpen(true);
                  }}
                  className="px-4 py-2.5 border border-[#4C1D95] text-[#4C1D95] hover:bg-[#F5F3FF] text-sm font-semibold rounded-lg cursor-pointer"
                >
                  Full Registration Form
                </button>
                <button
                  onClick={() => {
                    handleEnroll(selectedCourse);
                    setSelectedCourse(null);
                  }}
                  className="px-5 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  Add Fee to Cart
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <StudentRegistrationModal
        open={regModalOpen}
        onClose={() => setRegModalOpen(false)}
        defaultCourseId={regCourseId}
      />
    </div>
  );
};
