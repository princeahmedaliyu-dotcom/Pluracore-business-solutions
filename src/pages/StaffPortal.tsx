import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  ClipboardList,
  Video,
  MessageSquare,
  LogOut,
  FileText,
  Plus,
  Send,
  Megaphone,
  CheckCircle2,
  User,
  GraduationCap,
  Search,
  Eye,
  Award,
  FileSpreadsheet,
  Lock,
  Unlock,
  ShieldCheck,
  ExternalLink,
  Pin,
  Trash2,
  UserPlus,
  XCircle,
  Clock,
  AlertCircle,
  Wrench,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, makeSafeId, handleFirestoreError, OperationType } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import {
  formatDate,
  formatDateTime,
  formatCurrency,
  generateCertificateNumber,
  generateDefaultStudentPassword,
  generateStaffId,
  generateStudentId,
  generateStudentUsername,
  makeStaffEmailKey,
  makeUsernameKey,
  safeExternalUrl,
} from '../lib/format';
import {
  downloadCertificatePdf,
  downloadQuotationPdf,
  downloadTranscriptPdf,
} from '../lib/pdfGenerator';
import { removeCoursePeer, sendStudentApprovalEmail, syncCoursePeer } from '../lib/studentAdmin';
import {
  ApprovalCredentialPayload,
  ApprovalCredentialsModal,
} from '../components/ApprovalCredentialsModal';
import { Modal, formatStatusLabel, statusTextStyle } from '../components/BrandUI';
import { ServiceSoftwareSuite } from '../components/ServiceSoftwareSuite';
import {
  Announcement,
  Assignment,
  AssignmentSubmission,
  BusinessDoc,
  ClassSchedule,
  DirectMessage,
  Enrollment,
  ForumPost,
  StaffDirectoryRecord,
  StaffTask,
  SupportTicket,
  UserProfile,
} from '../types/pluracore';

type Tab = 'tasks' | 'software' | 'students' | 'staff_mgmt' | 'classroom' | 'assignments' | 'tickets' | 'messages' | 'announcements' | 'tools' | 'profile';

export const StaffPortal: React.FC = () => {
  const {
    profile,
    firebaseUser,
    authReady,
    isStaff,
    isApprovedStaff,
    isManagement,
    courses,
    settings,
    openAuthModal,
    registerWithEmail,
    signInWithGoogle,
    notify,
    logAudit,
    navigate,
    logout,
  } = usePlatform();

  const [tab, setTab] = useState<Tab>('tasks');
  const [gateView, setGateView] = useState<'login' | 'register'>('register');
  const [myStaffApp, setMyStaffApp] = useState<StaffDirectoryRecord | null>(null);
  const [myStaffAppLoaded, setMyStaffAppLoaded] = useState(false);
  const [regBusy, setRegBusy] = useState(false);
  const [regErr, setRegErr] = useState('');
  const [regSubmitted, setRegSubmitted] = useState(false);
  const [staffRegForm, setStaffRegForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    altPhone: '',
    country: 'Nigeria',
    address: '',
    jobTitle: '',
    department: 'Operations',
    role: 'staff' as 'staff' | 'instructor',
    employmentType: 'Full-Time' as StaffDirectoryRecord['employmentType'],
    startDate: new Date().toISOString().slice(0, 10),
    qualification: '',
    responsibilities: '',
    specifications: '',
    bio: '',
    emergencyContactName: '',
    emergencyContactRelationship: '',
    emergencyContactPhone: '',
  });

  const [allStaffProfiles, setAllStaffProfiles] = useState<StaffDirectoryRecord[]>([]);
  const [staffMgmtBusyId, setStaffMgmtBusyId] = useState<string | null>(null);
  const [deleteStaffTarget, setDeleteStaffTarget] = useState<StaffDirectoryRecord | null>(null);
  const [deleteStaffBusy, setDeleteStaffBusy] = useState(false);

  const [tasks, setTasks] = useState<StaffTask[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [usersDir, setUsersDir] = useState<UserProfile[]>([]);
  const [forumPosts, setForumPosts] = useState<ForumPost[]>([]);
  const [staffRecord, setStaffRecord] = useState<StaffDirectoryRecord | null>(null);
  const [classes, setClasses] = useState<ClassSchedule[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [docs, setDocs] = useState<BusinessDoc[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  const [studentSearch, setStudentSearch] = useState('');
  const [enrDrafts, setEnrDrafts] = useState<Record<string, { score: string; feedback: string; feeRef: string }>>({});
  const [inspectEnr, setInspectEnr] = useState<Enrollment | null>(null);
  const [moduleScoreDraft, setModuleScoreDraft] = useState<Record<string, string>>({});
  const [restrictTarget, setRestrictTarget] = useState<{
    enr: Enrollment;
    currentlyRestricted: boolean;
    reason: string;
  } | null>(null);
  const [restrictBusy, setRestrictBusy] = useState(false);

  const [reportDrafts, setReportDrafts] = useState<Record<string, string>>({});
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});
  const [msgReplies, setMsgReplies] = useState<Record<string, string>>({});
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, { score: string; feedback: string }>>({});
  const [approvalCreds, setApprovalCreds] = useState<ApprovalCredentialPayload | null>(null);

  const [newClass, setNewClass] = useState({
    courseId: courses[0]?.id || '',
    title: '',
    platform: 'Google Meet' as ClassSchedule['platform'],
    meetingUrl: settings.defaultGoogleMeetUrl || 'https://meet.google.com/new',
    scheduledAt: '',
    durationMinutes: 60,
  });

  const [newAssignment, setNewAssignment] = useState({
    courseId: courses[0]?.id || '',
    title: '',
    instructions: '',
    dueDate: '',
  });

  const [newAnnouncement, setNewAnnouncement] = useState({
    title: '',
    body: '',
    audience: 'all' as Announcement['audience'],
  });

  const [newDoc, setNewDoc] = useState({
    docType: 'quotation' as BusinessDoc['docType'],
    title: '',
    clientName: '',
    clientEmail: '',
    totalAmount: 100000,
    notes: '',
  });

  const [profileForm, setProfileForm] = useState({
    fullName: '',
    phone: '',
    altPhone: '',
    country: '',
    address: '',
    department: '',
    jobTitle: '',
    qualification: '',
    bio: '',
    responsibilities: '',
    specifications: '',
    emergencyContactName: '',
    emergencyContactRelationship: '',
    emergencyContactPhone: '',
  });

  useEffect(() => {
    if (profile) {
      setProfileForm({
        fullName: staffRecord?.fullName || profile.fullName || '',
        phone: staffRecord?.phone || profile.phone || '',
        altPhone: staffRecord?.altPhone || profile.altPhone || '',
        country: staffRecord?.country || profile.country || 'Nigeria',
        address: staffRecord?.address || profile.address || '',
        department: staffRecord?.department || profile.department || '',
        jobTitle: staffRecord?.jobTitle || profile.jobTitle || '',
        qualification: staffRecord?.qualification || profile.qualification || '',
        bio: staffRecord?.bio || profile.bio || '',
        responsibilities: staffRecord?.responsibilities || profile.responsibilities || '',
        specifications: staffRecord?.specifications || profile.specifications || '',
        emergencyContactName: staffRecord?.emergencyContactName || profile.emergencyContactName || '',
        emergencyContactRelationship: staffRecord?.emergencyContactRelationship || profile.emergencyContactRelationship || '',
        emergencyContactPhone: staffRecord?.emergencyContactPhone || profile.emergencyContactPhone || '',
      });
      setStaffRegForm((prev) => ({
        ...prev,
        fullName: prev.fullName || profile.fullName || '',
        email: profile.email || prev.email,
        phone: prev.phone || profile.phone || '',
        country: prev.country || profile.country || 'Nigeria',
      }));
    }
  }, [profile, staffRecord]);

  const loadData = useCallback(async () => {
    if (!firebaseUser || !isStaff) return;
    try {
      const [taskS, clsS, tktS, docS, msgS, annS, asgS, subS, enrS, usrS, postS] = await Promise.all([
        getDocs(query(collection(db, 'staffTasks'), where('assigneeId', '==', firebaseUser.uid), limit(50))),
        getDocs(query(collection(db, 'classSchedules'), limit(40))),
        getDocs(query(collection(db, 'supportTickets'), limit(40))),
        getDocs(query(collection(db, 'businessDocs'), limit(40))),
        getDocs(query(collection(db, 'messages'), limit(60))),
        getDocs(query(collection(db, 'announcements'), limit(40))),
        getDocs(query(collection(db, 'assignments'), limit(50))),
        getDocs(query(collection(db, 'assignmentSubmissions'), limit(60))),
        getDocs(query(collection(db, 'enrollments'), limit(100))),
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'forumPosts'), limit(60))),
      ]);
      setTasks(taskS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffTask, 'id'>) })));
      setClasses(clsS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassSchedule, 'id'>) })));
      setTickets(
        tktS.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setDocs(docS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessDoc, 'id'>) })));
      setMessages(
        msgS.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DirectMessage, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setAnnouncements(
        annS.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setAssignments(asgS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Assignment, 'id'>) })));
      setSubmissions(
        subS.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentSubmission, 'id'>) }))
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      );
      setEnrollments(
        enrS.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Enrollment, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setUsersDir(usrS.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id })));
      setForumPosts(
        postS.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ForumPost, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );

      if (profile?.email) {
        try {
          const sr = await getDoc(doc(db, 'staffProfiles', makeStaffEmailKey(profile.email)));
          if (sr.exists()) {
            setStaffRecord({ id: sr.id, ...(sr.data() as Omit<StaffDirectoryRecord, 'id'>) });
          }
        } catch {
          // Optional HR record
        }
      }

      if (isManagement) {
        try {
          const staffS = await getDocs(query(collection(db, 'staffProfiles'), limit(100)));
          setAllStaffProfiles(
            staffS.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffDirectoryRecord, 'id'>) }))
              .sort((a, b) => {
                if (a.status === 'pending_approval' && b.status !== 'pending_approval') return -1;
                if (b.status === 'pending_approval' && a.status !== 'pending_approval') return 1;
                return a.fullName.localeCompare(b.fullName);
              })
          );
        } catch {
          // ignore if non-management
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'enrollments', true);
    }
  }, [firebaseUser, isStaff, isManagement, profile?.email]);

  useEffect(() => {
    if (authReady && firebaseUser && isStaff) {
      loadData();
    }
  }, [authReady, firebaseUser, isStaff, loadData]);

  // Check if a signed-in non-staff user already has a pending/rejected staff application
  useEffect(() => {
    if (!authReady || !firebaseUser || isStaff || !firebaseUser.email) {
      setMyStaffAppLoaded(true);
      return;
    }
    let active = true;
    setMyStaffAppLoaded(false);
    getDoc(doc(db, 'staffProfiles', makeStaffEmailKey(firebaseUser.email)))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          setMyStaffApp({ id: snap.id, ...(snap.data() as Omit<StaffDirectoryRecord, 'id'>) });
        } else {
          setMyStaffApp(null);
        }
      })
      .catch(() => {
        if (active) setMyStaffApp(null);
      })
      .finally(() => {
        if (active) setMyStaffAppLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [authReady, firebaseUser, isStaff]);

  const handleStaffSelfRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegErr('');
    const cleanName = staffRegForm.fullName.trim();
    const cleanEmail = (firebaseUser?.email || staffRegForm.email).trim().toLowerCase();
    if (!cleanName || !cleanEmail) {
      setRegErr('Full name and email address are required.');
      return;
    }
    if (!staffRegForm.jobTitle.trim() || !staffRegForm.department.trim()) {
      setRegErr('Please specify your Position / Job Title and Department.');
      return;
    }
    if (!staffRegForm.responsibilities.trim() || !staffRegForm.specifications.trim()) {
      setRegErr('Please describe your Responsibilities and Specifications / Technical Skills.');
      return;
    }
    setRegBusy(true);
    try {
      let uid = firebaseUser?.uid;
      if (!uid) {
        if (!staffRegForm.password || staffRegForm.password.length < 6) {
          setRegErr('Please create an account password (minimum 6 characters) or sign in with Google first.');
          setRegBusy(false);
          return;
        }
        const created = await registerWithEmail({
          fullName: cleanName,
          email: cleanEmail,
          phone: staffRegForm.phone.trim(),
          country: staffRegForm.country.trim() || 'Nigeria',
          password: staffRegForm.password,
          role: 'customer', // Strictly stays customer until Management approves!
        });
        uid = created.uid;
      }

      const staffKey = makeStaffEmailKey(cleanEmail);
      const now = new Date().toISOString();
      const record: StaffDirectoryRecord = {
        id: staffKey,
        staffId: 'PENDING',
        fullName: cleanName.slice(0, 120),
        email: cleanEmail.slice(0, 160),
        role: staffRegForm.role,
        department: staffRegForm.department.trim().slice(0, 100),
        jobTitle: staffRegForm.jobTitle.trim().slice(0, 120),
        phone: staffRegForm.phone.trim().slice(0, 40),
        altPhone: staffRegForm.altPhone.trim().slice(0, 40),
        country: staffRegForm.country.trim().slice(0, 80) || 'Nigeria',
        address: staffRegForm.address.trim().slice(0, 400),
        employmentType: staffRegForm.employmentType,
        startDate: staffRegForm.startDate.trim(),
        qualification: staffRegForm.qualification.trim().slice(0, 200),
        bio: staffRegForm.bio.trim().slice(0, 1000),
        responsibilities: staffRegForm.responsibilities.trim().slice(0, 2000),
        specifications: staffRegForm.specifications.trim().slice(0, 2000),
        emergencyContactName: staffRegForm.emergencyContactName.trim().slice(0, 120),
        emergencyContactRelationship: staffRegForm.emergencyContactRelationship.trim().slice(0, 60),
        emergencyContactPhone: staffRegForm.emergencyContactPhone.trim().slice(0, 40),
        status: 'pending_approval',
        linkedUid: uid,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'staffProfiles', staffKey), record);
      setMyStaffApp(record);
      setRegSubmitted(true);
      notify('Staff registration submitted! Awaiting Management approval.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to submit staff registration.';
      setRegErr(msg.replace(/^Firebase:\s*/i, ''));
    } finally {
      setRegBusy(false);
    }
  };

  if (!authReady) {
    return <div className="p-16 text-center text-sm text-zinc-500">Loading Staff Portal...</div>;
  }

  if (!firebaseUser || !profile || !isStaff) {
    return (
      <div className="bg-[#FAFAFC] min-h-[82vh] py-10 px-4">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] text-[#4C1D95] flex items-center justify-center mx-auto">
              <Briefcase className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900">
              Pluracore Staff Portal &amp; Registration
            </h1>
            <p className="text-sm text-zinc-600 max-w-xl mx-auto">
              Approved staff, instructors, and management sign in below. New team members may submit their complete staff registration for Management approval to unlock their profile and Student Portal access.
            </p>
          </div>

          {firebaseUser && myStaffAppLoaded && myStaffApp && (
            <div className={`bg-white rounded-xl border p-6 space-y-4 ${myStaffApp.status === 'rejected' ? 'border-red-200' : 'border-amber-300'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {myStaffApp.status === 'rejected' ? (
                    <XCircle className="w-5 h-5 text-red-600" />
                  ) : (
                    <Clock className="w-5 h-5 text-amber-700" />
                  )}
                  <h2 className="font-display text-lg font-bold text-zinc-900">
                    {myStaffApp.status === 'rejected'
                      ? 'Staff Application Not Approved'
                      : regSubmitted
                        ? 'Staff Registration Submitted — Pending Approval'
                        : 'Staff Application Pending Management Approval'}
                  </h2>
                </div>
                <span className={`text-xs font-bold uppercase px-2.5 py-1 rounded border ${
                  myStaffApp.status === 'rejected'
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : 'bg-amber-100 text-amber-900 border-amber-300'
                }`}>
                  {formatStatusLabel(myStaffApp.status)}
                </span>
              </div>
              <p className="text-xs text-zinc-600 leading-relaxed">
                {myStaffApp.status === 'rejected'
                  ? 'Please contact Pluracore Management if you have questions about your application.'
                  : 'Once Management approves your registration, your official Staff ID will be assigned and you will automatically gain access to your Staff Portal details and Student Portal management.'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-zinc-50 border border-zinc-200 rounded-lg p-4">
                <p><strong>Full Name:</strong> {myStaffApp.fullName}</p>
                <p><strong>Email:</strong> {myStaffApp.email}</p>
                <p><strong>Position:</strong> {myStaffApp.jobTitle}</p>
                <p><strong>Department:</strong> {myStaffApp.department}</p>
                <p><strong>Role Requested:</strong> {formatStatusLabel(myStaffApp.role)}</p>
                <p><strong>Employment Type:</strong> {myStaffApp.employmentType}</p>
                <p className="sm:col-span-2"><strong>Responsibilities:</strong> {myStaffApp.responsibilities || '—'}</p>
                <p className="sm:col-span-2"><strong>Specifications / Skills:</strong> {myStaffApp.specifications || '—'}</p>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={logout}
                  className="px-4 py-2 border border-zinc-300 text-xs font-semibold rounded-lg text-zinc-700 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}

          {(!firebaseUser || !myStaffApp) && (
            <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
              <div className="grid grid-cols-2 border-b border-zinc-200 bg-zinc-50">
                <button
                  type="button"
                  onClick={() => setGateView('login')}
                  className={`py-3.5 text-sm font-semibold cursor-pointer ${
                    gateView === 'login'
                      ? 'bg-white text-[#4C1D95] border-b-2 border-[#4C1D95]'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Staff Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setGateView('register')}
                  className={`py-3.5 text-sm font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    gateView === 'register'
                      ? 'bg-white text-[#4C1D95] border-b-2 border-[#4C1D95]'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  <UserPlus className="w-4 h-4" /> Register as Staff
                </button>
              </div>

              {gateView === 'login' ? (
                <div className="p-8 text-center space-y-4">
                  <p className="text-sm text-zinc-600 max-w-md mx-auto">
                    Already approved by Pluracore Management? Sign in to access assigned tasks, your full staff details, and Student Portal management.
                  </p>
                  <button
                    onClick={() => openAuthModal('staff', 'login')}
                    className="px-6 py-2.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    Open Staff Sign In
                  </button>
                </div>
              ) : (
                <form onSubmit={handleStaffSelfRegister} className="p-6 sm:p-8 space-y-5 text-xs">
                  {regErr && (
                    <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{regErr}</span>
                    </div>
                  )}

                  {!firebaseUser && (
                    <div className="p-4 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#2E1065]">Create Your Account First</p>
                        <p className="text-zinc-600 mt-0.5">
                          Enter an email and password below, or sign in with Google to pre-fill your name and email.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => signInWithGoogle('customer').catch(() => null)}
                        className="px-4 py-2 bg-white border border-zinc-300 rounded-lg font-semibold text-zinc-900 hover:bg-zinc-50 cursor-pointer shrink-0"
                      >
                        Continue with Google
                      </button>
                    </div>
                  )}

                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-[#2E1065] border-b border-zinc-200 pb-1.5">
                      1. Personal &amp; Login Details
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">Full Name *</label>
                        <input
                          required
                          value={staffRegForm.fullName}
                          onChange={(e) => setStaffRegForm({ ...staffRegForm, fullName: e.target.value })}
                          placeholder="e.g. Chinedu Okafor"
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">Email Address *</label>
                        <input
                          required
                          type="email"
                          disabled={Boolean(firebaseUser?.email)}
                          value={firebaseUser?.email || staffRegForm.email}
                          onChange={(e) => setStaffRegForm({ ...staffRegForm, email: e.target.value })}
                          placeholder="name@example.com"
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg disabled:bg-zinc-100"
                        />
                      </div>
                    </div>
                    {!firebaseUser && (
                      <div className="sm:w-1/2">
                        <label className="block font-semibold text-zinc-700 mb-1">Account Password (min 6 chars) *</label>
                        <input
                          required
                          type="password"
                          minLength={6}
                          value={staffRegForm.password}
                          onChange={(e) => setStaffRegForm({ ...staffRegForm, password: e.target.value })}
                          placeholder="Create a secure password"
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">Phone / WhatsApp *</label>
                        <input
                          required
                          value={staffRegForm.phone}
                          onChange={(e) => setStaffRegForm({ ...staffRegForm, phone: e.target.value })}
                          placeholder="+234 ..."
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">Alternative Phone</label>
                        <input
                          value={staffRegForm.altPhone}
                          onChange={(e) => setStaffRegForm({ ...staffRegForm, altPhone: e.target.value })}
                          placeholder="Optional"
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">Country *</label>
                        <input
                          required
                          value={staffRegForm.country}
                          onChange={(e) => setStaffRegForm({ ...staffRegForm, country: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1">Residential Address *</label>
                      <input
                        required
                        value={staffRegForm.address}
                        onChange={(e) => setStaffRegForm({ ...staffRegForm, address: e.target.value })}
                        placeholder="Street, city, state"
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-[#2E1065] border-b border-zinc-200 pb-1.5">
                      2. Position, Department, Responsibilities &amp; Specifications
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">Position / Job Title *</label>
                        <input
                          required
                          value={staffRegForm.jobTitle}
                          onChange={(e) => setStaffRegForm({ ...staffRegForm, jobTitle: e.target.value })}
                          placeholder="e.g. Academic Officer"
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">Department *</label>
                        <input
                          required
                          value={staffRegForm.department}
                          onChange={(e) => setStaffRegForm({ ...staffRegForm, department: e.target.value })}
                          placeholder="e.g. Academy, Operations"
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">Portal Role Requested *</label>
                        <select
                          value={staffRegForm.role}
                          onChange={(e) => setStaffRegForm({ ...staffRegForm, role: e.target.value as 'staff' | 'instructor' })}
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                        >
                          <option value="staff">Staff Member</option>
                          <option value="instructor">Instructor / Lecturer</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">Employment Type</label>
                        <select
                          value={staffRegForm.employmentType}
                          onChange={(e) => setStaffRegForm({ ...staffRegForm, employmentType: e.target.value as StaffDirectoryRecord['employmentType'] })}
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                        >
                          <option>Full-Time</option>
                          <option>Part-Time</option>
                          <option>Contract</option>
                          <option>Remote</option>
                          <option>Hybrid</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">Start Date</label>
                        <input
                          type="date"
                          value={staffRegForm.startDate}
                          onChange={(e) => setStaffRegForm({ ...staffRegForm, startDate: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-zinc-700 mb-1">Qualification / Certifications *</label>
                        <input
                          required
                          value={staffRegForm.qualification}
                          onChange={(e) => setStaffRegForm({ ...staffRegForm, qualification: e.target.value })}
                          placeholder="e.g. B.Sc Business Admin, PMP"
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1">Responsibilities *</label>
                      <textarea
                        required
                        rows={3}
                        value={staffRegForm.responsibilities}
                        onChange={(e) => setStaffRegForm({ ...staffRegForm, responsibilities: e.target.value })}
                        placeholder="Describe your day-to-day responsibilities, student portal management duties, reporting lines..."
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1">Specifications &amp; Technical Skills *</label>
                      <textarea
                        required
                        rows={3}
                        value={staffRegForm.specifications}
                        onChange={(e) => setStaffRegForm({ ...staffRegForm, specifications: e.target.value })}
                        placeholder="List your specializations, tools, software skills, subjects you can teach or manage..."
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1">Short Professional Bio</label>
                      <textarea
                        rows={2}
                        value={staffRegForm.bio}
                        onChange={(e) => setStaffRegForm({ ...staffRegForm, bio: e.target.value })}
                        placeholder="Brief background summary (optional)"
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="p-4 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2.5">
                    <p className="font-bold text-zinc-900">3. Emergency Contact</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        required
                        placeholder="Full Name *"
                        value={staffRegForm.emergencyContactName}
                        onChange={(e) => setStaffRegForm({ ...staffRegForm, emergencyContactName: e.target.value })}
                        className="px-3 py-2 border border-zinc-300 rounded-lg bg-white text-sm"
                      />
                      <input
                        required
                        placeholder="Relationship *"
                        value={staffRegForm.emergencyContactRelationship}
                        onChange={(e) => setStaffRegForm({ ...staffRegForm, emergencyContactRelationship: e.target.value })}
                        className="px-3 py-2 border border-zinc-300 rounded-lg bg-white text-sm"
                      />
                      <input
                        required
                        placeholder="Phone Number *"
                        value={staffRegForm.emergencyContactPhone}
                        onChange={(e) => setStaffRegForm({ ...staffRegForm, emergencyContactPhone: e.target.value })}
                        className="px-3 py-2 border border-zinc-300 rounded-lg bg-white text-sm"
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-[11px] text-zinc-500">
                      Portal access unlocks automatically once Management reviews and approves your staff registration.
                    </p>
                    <button
                      type="submit"
                      disabled={regBusy}
                      className="px-6 py-2.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-60 shrink-0"
                    >
                      {regBusy ? 'Submitting Registration...' : 'Submit Staff Registration'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  const updateTaskStatus = async (task: StaffTask, status: StaffTask['status']) => {
    await updateDoc(doc(db, 'staffTasks', task.id), {
      status,
      reportText: reportDrafts[task.id] ?? task.reportText ?? '',
      updatedAt: new Date().toISOString(),
    });
    notify(`Task updated to ${formatStatusLabel(status)}.`, 'success');
    loadData();
  };

  const scheduleClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const course = courses.find((c) => c.id === newClass.courseId);
    const id = makeSafeId('cls');
    await setDoc(doc(db, 'classSchedules', id), {
      ...newClass,
      courseTitle: course?.title || 'Academy Course',
      instructorName: profile.fullName,
    });
    setNewClass({ ...newClass, title: '', scheduledAt: '' });
    notify('Live online class scheduled.', 'success');
    loadData();
  };

  const createAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    const course = courses.find((c) => c.id === newAssignment.courseId);
    const id = makeSafeId('asg');
    await setDoc(doc(db, 'assignments', id), {
      courseId: newAssignment.courseId,
      courseTitle: course?.title || 'Academy Course',
      title: newAssignment.title.trim(),
      instructions: newAssignment.instructions.trim(),
      dueDate: newAssignment.dueDate,
      createdBy: firebaseUser.uid,
      createdAt: new Date().toISOString(),
    });
    setNewAssignment({ ...newAssignment, title: '', instructions: '', dueDate: '' });
    notify('Assignment published to students.', 'success');
    loadData();
  };

  // --- Student Affairs Actions (Available to All Registered Staff) ---
  const toggleFeeVerified = async (enr: Enrollment, verified: boolean) => {
    const ref = (enrDrafts[enr.id]?.feeRef ?? enr.feePaymentReference ?? '').trim();
    await updateDoc(doc(db, 'enrollments', enr.id), {
      feeVerified: verified,
      feePaymentReference: ref,
      updatedAt: new Date().toISOString(),
    });
    await logAudit(verified ? 'FEE_VERIFIED' : 'FEE_UNVERIFIED', enr.id, `${enr.studentEmail} (${ref || 'staff'})`);
    notify(
      verified
        ? `Fee marked verified for ${enr.studentName}. Ready to approve.`
        : `Fee verification cleared for ${enr.studentName}.`,
      verified ? 'success' : 'info'
    );
    loadData();
  };

  const decideEnrollment = async (enr: Enrollment, status: 'approved' | 'rejected') => {
    if (status === 'approved' && !enr.feeVerified) {
      notify('Verify the registration fee first before approving.', 'error');
      return;
    }
    const now = new Date().toISOString();
    if (status === 'approved') {
      const studentIdCode = enr.studentIdCode || generateStudentId();
      const studentUsername = enr.studentUsername || generateStudentUsername(enr.studentName);
      const tempAccessCode = enr.tempAccessCode || generateDefaultStudentPassword();
      const approverName = profile?.fullName || 'Pluracore Staff';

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

      // Only promote customer/student user records (staff cannot alter other staff/admin roles)
      const targetUser = usersDir.find((u) => u.uid === enr.studentId);
      const isTargetStaffOrAdmin =
        targetUser && ['super_admin', 'management', 'staff', 'instructor'].includes(targetUser.role);
      if (!isTargetStaffOrAdmin || isManagement) {
        try {
          await setDoc(
            doc(db, 'users', enr.studentId),
            {
              role: isTargetStaffOrAdmin ? targetUser.role : 'student',
              studentId: studentIdCode,
              username: studentUsername,
              studentApproved: true,
              passwordChangeRequired: true,
              onboardingNotice: `Approved for ${enr.courseTitle}. Student ID: ${studentIdCode} | Username: ${studentUsername} | Access Code: ${tempAccessCode}.`,
              updatedAt: now,
            },
            { merge: true }
          );
        } catch {
          // Non-fatal if user doc belongs to staff/admin
        }
      }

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
        body: `Your registration for ${enr.courseTitle} is APPROVED. Student ID: ${studentIdCode} | Username: ${studentUsername} | Default Access Code: ${tempAccessCode}.`,
        type: 'academy',
        read: false,
        createdAt: now,
      });

      await syncCoursePeer({ ...enr, studentIdCode }, 'approved');

      const authToken = isManagement ? await firebaseUser?.getIdToken().catch(() => undefined) : undefined;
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
      notify(emailResult.sent ? `Approved ${enr.studentName} & emailed credentials!` : `Approved ${enr.studentName}! Credentials ready to send.`, 'success');
      loadData();
      return;
    }

    await updateDoc(doc(db, 'enrollments', enr.id), { status: 'rejected', updatedAt: now });
    await removeCoursePeer(enr.courseId, enr.studentId);
    await logAudit('ENROLLMENT_REJECTED', enr.id, `${enr.studentEmail} -> ${enr.courseTitle}`);
    notify('Application marked for follow-up / rejected.', 'info');
    loadData();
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
    notify(`Saved score (${score}%) for ${enr.studentName}.`, 'success');
    loadData();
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
    notify('Module transcript scores saved.', 'success');
    loadData();
  };

  const executeToggleRestriction = async () => {
    if (!restrictTarget) return;
    setRestrictBusy(true);
    const nextRestricted = !restrictTarget.currentlyRestricted;
    const reasonText = nextRestricted ? restrictTarget.reason.trim() : '';
    try {
      await updateDoc(doc(db, 'enrollments', restrictTarget.enr.id), {
        accessRestricted: nextRestricted,
        restrictionReason: reasonText,
        updatedAt: new Date().toISOString(),
      });
      if (restrictTarget.enr.status === 'approved') {
        if (nextRestricted) {
          await removeCoursePeer(restrictTarget.enr.courseId, restrictTarget.enr.studentId);
        } else {
          await syncCoursePeer(restrictTarget.enr, 'approved');
        }
      }
      if (inspectEnr?.id === restrictTarget.enr.id) {
        setInspectEnr({
          ...inspectEnr,
          accessRestricted: nextRestricted,
          restrictionReason: reasonText,
        });
      }
      await logAudit(
        nextRestricted ? 'SUBJECT_ACCESS_RESTRICTED' : 'SUBJECT_ACCESS_RESTORED',
        restrictTarget.enr.id,
        `${restrictTarget.enr.studentName} — ${restrictTarget.enr.courseTitle}`
      );
      setRestrictTarget(null);
      notify(
        nextRestricted ? 'Restricted student access to this subject.' : 'Lifted access restriction.',
        nextRestricted ? 'info' : 'success'
      );
      loadData();
    } catch {
      notify('Could not update subject access restriction.', 'error');
    } finally {
      setRestrictBusy(false);
    }
  };

  const issueCertificate = async (enr: Enrollment, certType: 'completion' | 'participation') => {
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
      issuedBy: profile?.fullName || 'Pluracore Staff',
      issuedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'certificates', certId), cert);
    await updateDoc(doc(db, 'enrollments', enr.id), { certificateId: certId, updatedAt: cert.issuedAt });
    await downloadCertificatePdf(cert, settings);
    await logAudit(`CERTIFICATE_${certType.toUpperCase()}_ISSUED`, certNumber, `${enr.studentName} — ${enr.courseTitle}`);
    notify(`${certType === 'participation' ? 'Participation' : 'Completion'} certificate issued & downloaded!`, 'success');
    loadData();
  };

  const printTranscript = async (enr: Enrollment) => {
    const course = courses.find((c) => c.id === enr.courseId);
    await downloadTranscriptPdf(enr, course, settings, enr.certificateId);
    await updateDoc(doc(db, 'enrollments', enr.id), { transcriptIssuedAt: new Date().toISOString() });
    notify(`Downloaded official transcript for ${enr.studentName}.`, 'success');
  };

  const togglePinForumPost = async (post: ForumPost) => {
    await updateDoc(doc(db, 'forumPosts', post.id), { pinned: !post.pinned });
    loadData();
  };

  const deleteForumPost = async (id: string) => {
    await deleteDoc(doc(db, 'forumPosts', id));
    notify('Forum post deleted.', 'info');
    loadData();
  };

  const gradeSubmission = async (sub: AssignmentSubmission) => {
    const draft = gradeDrafts[sub.id];
    const score = Number(draft?.score ?? sub.score ?? 0);
    if (Number.isNaN(score) || score < 0 || score > 100) {
      notify('Enter a valid score between 0 and 100.', 'error');
      return;
    }
    await updateDoc(doc(db, 'assignmentSubmissions', sub.id), {
      score,
      feedback: (draft?.feedback ?? sub.feedback ?? '').trim(),
      status: 'graded',
      gradedAt: new Date().toISOString(),
    });
    notify(`Graded ${sub.studentName}'s submission (${score}%).`, 'success');
    loadData();
  };

  const replyTicket = async (t: SupportTicket, status: SupportTicket['status']) => {
    const text = (ticketReplies[t.id] ?? t.response ?? '').trim();
    if (!text) {
      notify('Write a reply before saving.', 'error');
      return;
    }
    await updateDoc(doc(db, 'supportTickets', t.id), {
      response: text,
      status,
    });
    notify(`Ticket marked ${formatStatusLabel(status)}.`, 'success');
    loadData();
  };

  const replyMessage = async (original: DirectMessage) => {
    const body = (msgReplies[original.id] || '').trim();
    if (!body) return;
    const id = makeSafeId('msg');
    await setDoc(doc(db, 'messages', id), {
      senderId: firebaseUser.uid,
      senderName: `${profile.fullName} (Staff)`,
      recipientId: original.senderId,
      recipientName: original.senderName,
      participants: Array.from(new Set([firebaseUser.uid, original.senderId, 'management-desk'])),
      subject: original.subject.startsWith('Re:') ? original.subject : `Re: ${original.subject}`,
      body,
      read: false,
      createdAt: new Date().toISOString(),
    });
    await updateDoc(doc(db, 'messages', original.id), { read: true });
    setMsgReplies((prev) => ({ ...prev, [original.id]: '' }));
    notify('Reply sent.', 'success');
    loadData();
  };

  const publishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = makeSafeId('ann');
    await setDoc(doc(db, 'announcements', id), {
      title: newAnnouncement.title.trim(),
      body: newAnnouncement.body.trim(),
      audience: newAnnouncement.audience,
      authorName: profile.fullName,
      createdBy: firebaseUser.uid,
      createdAt: new Date().toISOString(),
    });
    setNewAnnouncement({ title: '', body: '', audience: 'all' });
    notify('Announcement published.', 'success');
    loadData();
  };

  const createBusinessDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = makeSafeId('doc');
    const record: BusinessDoc = {
      id,
      docType: newDoc.docType,
      reference: `PLR-DOC-${Date.now().toString().slice(-6)}`,
      title: newDoc.title.trim(),
      clientName: newDoc.clientName.trim(),
      clientEmail: newDoc.clientEmail.trim(),
      notes: newDoc.notes.trim(),
      totalAmount: Number(newDoc.totalAmount) || 0,
      status: 'issued',
      createdBy: firebaseUser.uid,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'businessDocs', id), record);
    downloadQuotationPdf(record, settings);
    setNewDoc({ ...newDoc, title: '', clientName: '', clientEmail: '', notes: '' });
    notify('Document saved and PDF generated.', 'success');
    loadData();
  };

  // --- Management Staff Approval & Deletion Actions inside Staff Portal ---
  const approveStaffMember = async (rec: StaffDirectoryRecord) => {
    if (!isManagement) return;
    setStaffMgmtBusyId(rec.id);
    const now = new Date().toISOString();
    const assignedStaffId = !rec.staffId || rec.staffId === 'PENDING' ? generateStaffId() : rec.staffId;
    const matchedUser = usersDir.find(
      (u) => u.uid === rec.linkedUid || u.email.trim().toLowerCase() === rec.email.trim().toLowerCase()
    );
    try {
      await updateDoc(doc(db, 'staffProfiles', rec.id), {
        staffId: assignedStaffId,
        status: 'active',
        linkedUid: matchedUser?.uid || rec.linkedUid || '',
        approvedBy: profile?.fullName || 'Management',
        approvedAt: now,
        rejectionReason: '',
        updatedAt: now,
      });
      if (matchedUser && matchedUser.role !== 'super_admin') {
        await updateDoc(doc(db, 'users', matchedUser.uid), {
          role: rec.role === 'instructor' ? 'instructor' : rec.role === 'management' ? 'management' : 'staff',
          staffId: assignedStaffId,
          fullName: rec.fullName,
          phone: rec.phone || '',
          altPhone: rec.altPhone || '',
          country: rec.country || 'Nigeria',
          address: rec.address || '',
          department: rec.department || '',
          jobTitle: rec.jobTitle || '',
          employmentType: rec.employmentType || 'Full-Time',
          startDate: rec.startDate || '',
          qualification: rec.qualification || '',
          bio: rec.bio || '',
          responsibilities: rec.responsibilities || '',
          specifications: rec.specifications || '',
          emergencyContactName: rec.emergencyContactName || '',
          emergencyContactRelationship: rec.emergencyContactRelationship || '',
          emergencyContactPhone: rec.emergencyContactPhone || '',
          staffStatus: 'active',
          suspended: false,
          updatedAt: now,
        });
        await setDoc(doc(db, 'notifications', makeSafeId('ntf')), {
          userId: matchedUser.uid,
          title: `Staff Registration Approved — ID: ${assignedStaffId}`,
          body: `Your staff registration as ${rec.jobTitle || rec.role} (${rec.department || 'Operations'}) has been approved. You now have full access to your Staff Portal details and Student Portal management.`,
          type: 'system',
          read: false,
          createdAt: now,
        });
      }
      await logAudit('STAFF_APPROVED', assignedStaffId, `Approved staff member: ${rec.fullName} (${rec.email})`);
      notify(`Approved ${rec.fullName} (${assignedStaffId}).`, 'success');
      loadData();
    } catch {
      notify('Could not approve staff member.', 'error');
    } finally {
      setStaffMgmtBusyId(null);
    }
  };

  const rejectStaffMember = async (rec: StaffDirectoryRecord) => {
    if (!isManagement) return;
    setStaffMgmtBusyId(rec.id);
    const now = new Date().toISOString();
    const matchedUser = usersDir.find(
      (u) => u.uid === rec.linkedUid || u.email.trim().toLowerCase() === rec.email.trim().toLowerCase()
    );
    try {
      await updateDoc(doc(db, 'staffProfiles', rec.id), { status: 'rejected', updatedAt: now });
      if (matchedUser && matchedUser.role !== 'super_admin') {
        await updateDoc(doc(db, 'users', matchedUser.uid), {
          role: 'customer',
          staffStatus: 'rejected',
          updatedAt: now,
        });
      }
      await logAudit('STAFF_REJECTED', rec.staffId || rec.id, `Rejected staff: ${rec.fullName} (${rec.email})`);
      notify(`Rejected ${rec.fullName}'s staff registration.`, 'info');
      loadData();
    } catch {
      notify('Could not reject staff registration.', 'error');
    } finally {
      setStaffMgmtBusyId(null);
    }
  };

  const executeDeleteStaff = async () => {
    if (!isManagement || !deleteStaffTarget) return;
    setDeleteStaffBusy(true);
    try {
      await deleteDoc(doc(db, 'staffProfiles', deleteStaffTarget.id));
      const matchedUser = usersDir.find(
        (u) =>
          u.uid === deleteStaffTarget.linkedUid ||
          u.email.trim().toLowerCase() === deleteStaffTarget.email.trim().toLowerCase()
      );
      if (matchedUser && matchedUser.role !== 'super_admin') {
        await updateDoc(doc(db, 'users', matchedUser.uid), {
          role: 'customer',
          staffStatus: 'rejected',
          updatedAt: new Date().toISOString(),
        });
      }
      await logAudit('STAFF_DELETED', deleteStaffTarget.staffId, `Deleted staff from Staff Portal: ${deleteStaffTarget.fullName} (${deleteStaffTarget.email})`);
      const nm = deleteStaffTarget.fullName;
      setDeleteStaffTarget(null);
      notify(`Deleted ${nm} and revoked staff portal access.`, 'success');
      loadData();
    } catch {
      notify('Could not delete staff member.', 'error');
    } finally {
      setDeleteStaffBusy(false);
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateDoc(doc(db, 'users', firebaseUser.uid), {
      fullName: profileForm.fullName.trim(),
      phone: profileForm.phone.trim(),
      altPhone: profileForm.altPhone.trim(),
      country: profileForm.country.trim(),
      address: profileForm.address.trim(),
      department: profileForm.department.trim(),
      jobTitle: profileForm.jobTitle.trim(),
      qualification: profileForm.qualification.trim(),
      bio: profileForm.bio.trim(),
      responsibilities: profileForm.responsibilities.trim(),
      specifications: profileForm.specifications.trim(),
      emergencyContactName: profileForm.emergencyContactName.trim(),
      emergencyContactRelationship: profileForm.emergencyContactRelationship.trim(),
      emergencyContactPhone: profileForm.emergencyContactPhone.trim(),
      updatedAt: new Date().toISOString(),
    });
    notify('Staff profile updated.', 'success');
  };

  const pendingApprovalsCount = enrollments.filter((e) => e.status === 'pending_approval').length;
  const pendingStaffCount = allStaffProfiles.filter((s) => s.status === 'pending_approval').length;

  const navItems: Array<{ id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'tasks', label: 'Assigned Tasks', icon: ClipboardList },
    ...(isApprovedStaff
      ? [{ id: 'software' as Tab, label: 'Service Software Suite', icon: Wrench }]
      : []),
    { id: 'students', label: `Students & Affairs${pendingApprovalsCount ? ` (${pendingApprovalsCount})` : ''}`, icon: GraduationCap },
    ...(isManagement
      ? [{ id: 'staff_mgmt' as Tab, label: `Staff Approvals${pendingStaffCount ? ` (${pendingStaffCount})` : ''}`, icon: Briefcase }]
      : []),
    { id: 'classroom', label: 'Online Classroom', icon: Video },
    { id: 'assignments', label: 'Assignments & Grading', icon: CheckCircle2 },
    { id: 'tickets', label: 'Client Enquiries', icon: MessageSquare },
    { id: 'messages', label: 'Messages Inbox', icon: Send },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'tools', label: 'Business Tools', icon: FileText },
    { id: 'profile', label: 'My Profile', icon: User },
  ];

  const filteredEnrollments = enrollments.filter((e) => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return true;
    return `${e.studentName} ${e.studentEmail} ${e.courseTitle} ${e.studentIdCode || ''} ${e.studentUsername || ''}`.toLowerCase().includes(q);
  });

  return (
    <div className="bg-[#FAFAFC] min-h-[82vh] py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-xl border border-zinc-200 p-6 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#4C1D95]">
              Staff Portal · {formatStatusLabel(profile.role)}
              {(staffRecord?.staffId || profile.staffId) ? ` · ${staffRecord?.staffId || profile.staffId}` : ''}
            </p>
            <h1 className="font-display text-2xl font-bold text-zinc-900 mt-0.5">{profile.fullName}</h1>
            <p className="text-xs text-zinc-500">
              {staffRecord?.jobTitle || profile.jobTitle ? `${staffRecord?.jobTitle || profile.jobTitle} · ` : ''}
              {staffRecord?.department || profile.department || 'Operations'} · {profile.email}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => navigate('student-portal')}
              className="px-4 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5" /> Open Student Portal
            </button>
            <button
              onClick={logout}
              className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-zinc-200/70 rounded-lg mb-6">
          {navItems.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  tab === t.id ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {tab === 'tasks' && (
          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            {tasks.length === 0 ? (
              <p className="p-8 text-sm text-zinc-500">No tasks currently assigned to your account.</p>
            ) : (
              tasks.map((task) => (
                <div key={task.id} className="p-6 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-zinc-500">{task.department} · Priority: {task.priority} · Due {formatDate(task.dueDate)}</p>
                      <h3 className="font-display text-base font-bold text-zinc-900">{task.title}</h3>
                    </div>
                    <span className={`text-xs ${statusTextStyle(task.status)}`}>{formatStatusLabel(task.status)}</span>
                  </div>
                  <p className="text-sm text-zinc-600">{task.description}</p>
                  <textarea
                    rows={2}
                    placeholder="Completion report or progress update..."
                    value={reportDrafts[task.id] ?? task.reportText ?? ''}
                    onChange={(e) => setReportDrafts({ ...reportDrafts, [task.id]: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => updateTaskStatus(task, 'in_progress')}
                      className="px-3 py-1.5 text-xs border border-zinc-300 rounded-lg cursor-pointer"
                    >
                      Mark In Progress
                    </button>
                    <button
                      onClick={() => updateTaskStatus(task, 'submitted')}
                      className="px-3 py-1.5 text-xs bg-[#4C1D95] text-white font-semibold rounded-lg cursor-pointer"
                    >
                      Submit Report
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'students' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-zinc-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-900">Student Portal Affairs & Applications ({enrollments.length})</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  All registered staff can review applications, verify fees, approve students, grade exams, manage subject access, issue certificates/transcripts, and moderate the forum.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('student-portal')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#4C1D95] text-[#4C1D95] text-xs font-semibold rounded-lg cursor-pointer shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Preview Student Portal & Library
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by student name, email, Student ID, username, or course..."
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white"
              />
            </div>

            <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
              {filteredEnrollments.length === 0 ? (
                <p className="p-8 text-sm text-zinc-500 text-center">No student records match your search.</p>
              ) : (
                filteredEnrollments.map((enr) => {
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
                            {enr.accessRestricted && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                                <Lock className="w-3 h-3" /> Restricted
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-zinc-900">{enr.studentName} — {enr.courseTitle}</h3>
                          <p className="text-xs text-zinc-500">
                            {enr.studentEmail} · Progress {enr.progressPercent}% · Applied {formatDate(enr.createdAt)}
                          </p>
                          {enr.studentIdCode && (
                            <p className="text-xs font-mono font-semibold text-[#4C1D95]">
                              ID: {enr.studentIdCode} · Username: {enr.studentUsername}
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
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-45"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve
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
                                <FileSpreadsheet className="w-3.5 h-3.5" /> Transcript
                              </button>
                              <button
                                type="button"
                                onClick={() => setRestrictTarget({
                                  enr,
                                  currentlyRestricted: Boolean(enr.accessRestricted),
                                  reason: enr.restrictionReason || '',
                                })}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer border ${
                                  enr.accessRestricted
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-amber-50 text-amber-900 border-amber-300'
                                }`}
                              >
                                {enr.accessRestricted ? <><Unlock className="w-3.5 h-3.5" /> Lift Restriction</> : <><Lock className="w-3.5 h-3.5" /> Restrict</>}
                              </button>
                            </>
                          )}
                        </div>
                      </div>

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
                              enr.feeVerified ? 'bg-emerald-700 text-white' : 'bg-white border border-amber-400 text-amber-900'
                            }`}
                          >
                            {enr.feeVerified ? 'Fee Verified ✓ (Undo)' : 'Verify Fee'}
                          </button>
                        </div>
                      )}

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
                            placeholder="Feedback / transcript remarks..."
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
                })
              )}
            </div>

            <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
              <div className="px-5 py-3.5 border-b border-zinc-200 font-display text-sm font-bold text-zinc-900">
                Student Forum Moderation ({forumPosts.length})
              </div>
              {forumPosts.length === 0 ? (
                <p className="p-6 text-xs text-zinc-500">No forum posts yet.</p>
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

        {tab === 'staff_mgmt' && isManagement && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-zinc-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-900">
                  Staff Approvals &amp; Directory ({allStaffProfiles.length})
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Management can approve pending staff registrations, reject applications, or delete staff members directly from this Staff Portal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('management-portal')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#4C1D95] text-[#4C1D95] text-xs font-semibold rounded-lg cursor-pointer shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Open Full Management Portal
              </button>
            </div>

            {allStaffProfiles.length === 0 ? (
              <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center text-sm text-zinc-500">
                No staff registrations or directory profiles found yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {allStaffProfiles.map((rec) => {
                  const busy = staffMgmtBusyId === rec.id;
                  return (
                    <div
                      key={rec.id}
                      className={`bg-white rounded-xl border p-5 space-y-3 ${
                        rec.status === 'pending_approval' ? 'border-amber-300 ring-1 ring-amber-200' : 'border-zinc-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span className="font-mono text-[11px] font-bold text-[#4C1D95] bg-[#F5F3FF] px-2 py-0.5 rounded">
                              {rec.staffId}
                            </span>
                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                              rec.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : rec.status === 'pending_approval'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-red-50 text-red-700 border-red-200'
                            }`}>
                              {formatStatusLabel(rec.status)}
                            </span>
                            <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-zinc-100 text-zinc-700">
                              {formatStatusLabel(rec.role)}
                            </span>
                          </div>
                          <h3 className="font-display text-base font-bold text-zinc-900 truncate">{rec.fullName}</h3>
                          <p className="text-xs text-zinc-600">
                            {rec.jobTitle || 'Team Member'} · {rec.department || 'Operations'} · {rec.email}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteStaffTarget(rec)}
                          className="p-1.5 border border-red-200 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                          title="Delete staff member"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-xs text-zinc-600 bg-zinc-50 border border-zinc-100 rounded-lg p-3 space-y-1">
                        <p><strong>Phone:</strong> {rec.phone || '—'} · <strong>Type:</strong> {rec.employmentType}</p>
                        <p><strong>Qualification:</strong> {rec.qualification || '—'}</p>
                        {rec.responsibilities && <p><strong>Responsibilities:</strong> {rec.responsibilities}</p>}
                        {rec.specifications && <p><strong>Specifications:</strong> {rec.specifications}</p>}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap gap-2">
                          {rec.status !== 'active' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => approveStaffMember(rec)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> {busy ? 'Approving...' : 'Approve Staff'}
                            </button>
                          )}
                          {rec.status === 'pending_approval' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => rejectStaffMember(rec)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 border border-red-200 bg-red-50 text-red-700 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteStaffTarget(rec)}
                          className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                        >
                          Delete Staff
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'classroom' && (
          <div className="space-y-6">
            {isStaff && (
              <form onSubmit={scheduleClass} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
                <h2 className="font-display text-base font-bold text-zinc-900 flex items-center justify-between flex-wrap gap-2">
                  <span className="inline-flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#4C1D95]" /> Schedule Live Class (Google Meet Ready)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href="https://meet.google.com/new"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg"
                    >
                      Launch New Google Meet
                    </a>
                    {settings.defaultGoogleMeetUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setNewClass((prev) => ({
                            ...prev,
                            platform: 'Google Meet',
                            meetingUrl: settings.defaultGoogleMeetUrl || '',
                          }))
                        }
                        className="px-3 py-1.5 border border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95] text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Use Saved Meet Link
                      </button>
                    )}
                  </div>
                </h2>
                <p className="text-xs text-zinc-500">
                  Tip: Click <strong>Launch New Google Meet</strong> to instantly create a room, copy its link, paste it below, and publish to students.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <select
                    value={newClass.courseId}
                    onChange={(e) => setNewClass({ ...newClass, courseId: e.target.value })}
                    className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                  >
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                  <input
                    required
                    placeholder="Lesson title"
                    value={newClass.title}
                    onChange={(e) => setNewClass({ ...newClass, title: e.target.value })}
                    className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                  <select
                    value={newClass.platform}
                    onChange={(e) => setNewClass({ ...newClass, platform: e.target.value as ClassSchedule['platform'] })}
                    className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                  >
                    <option>Google Meet</option>
                    <option>Jitsi Meet</option>
                    <option>Zoom</option>
                  </select>
                  <input
                    required
                    type="datetime-local"
                    value={newClass.scheduledAt}
                    onChange={(e) => setNewClass({ ...newClass, scheduledAt: e.target.value })}
                    className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                  <input
                    required
                    placeholder="https://meet.google.com/xxx-xxxx-xxx"
                    value={newClass.meetingUrl}
                    onChange={(e) => setNewClass({ ...newClass, meetingUrl: e.target.value })}
                    className="sm:col-span-2 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
                <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                  Publish Class Schedule
                </button>
              </form>
            )}
            <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
              {classes.length === 0 ? (
                <p className="p-6 text-sm text-zinc-500">No classes scheduled yet.</p>
              ) : (
                classes.map((c) => (
                  <div key={c.id} className="p-5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#4C1D95]">{c.courseTitle} · {c.platform}</p>
                      <p className="text-sm font-bold text-zinc-900">{c.title}</p>
                      <p className="text-xs text-zinc-500">{formatDateTime(c.scheduledAt)} · {c.instructorName}</p>
                    </div>
                    <a
                      href={safeExternalUrl(c.meetingUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
                        c.platform === 'Google Meet'
                          ? 'bg-[#15803D] text-white hover:bg-[#166534]'
                          : 'border border-[#DDD6FE] text-[#4C1D95]'
                      }`}
                    >
                      {c.platform === 'Google Meet' ? 'Join Google Meet' : 'Open Link'}
                    </a>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'assignments' && (
          <div className="space-y-6">
            <form onSubmit={createAssignment} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-zinc-900">Publish New Assignment</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={newAssignment.courseId}
                  onChange={(e) => setNewAssignment({ ...newAssignment, courseId: e.target.value })}
                  className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                >
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
                <input
                  required
                  placeholder="Assignment title"
                  value={newAssignment.title}
                  onChange={(e) => setNewAssignment({ ...newAssignment, title: e.target.value })}
                  className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                />
                <input
                  required
                  type="date"
                  value={newAssignment.dueDate}
                  onChange={(e) => setNewAssignment({ ...newAssignment, dueDate: e.target.value })}
                  className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <textarea
                required
                rows={2}
                placeholder="Instructions and expected deliverable..."
                value={newAssignment.instructions}
                onChange={(e) => setNewAssignment({ ...newAssignment, instructions: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
              <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                Publish Assignment
              </button>
            </form>

            <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
              <div className="px-6 py-4 border-b border-zinc-200">
                <h3 className="font-display text-base font-bold text-zinc-900">Active Assignments ({assignments.length})</h3>
              </div>
              {assignments.length === 0 ? (
                <p className="p-6 text-sm text-zinc-500">No assignments created yet.</p>
              ) : (
                assignments.map((a) => (
                  <div key={a.id} className="p-5">
                    <p className="text-xs text-[#4C1D95]">{a.courseTitle} · Due {formatDate(a.dueDate)}</p>
                    <p className="text-sm font-bold text-zinc-900">{a.title}</p>
                    <p className="text-xs text-zinc-600 mt-1">{a.instructions}</p>
                  </div>
                ))
              )}
            </div>

            <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
              <div className="px-6 py-4 border-b border-zinc-200">
                <h3 className="font-display text-base font-bold text-zinc-900">Student Submissions ({submissions.length})</h3>
              </div>
              {submissions.length === 0 ? (
                <p className="p-6 text-sm text-zinc-500">No student submissions awaiting grading.</p>
              ) : (
                submissions.map((sub) => {
                  const draft = gradeDrafts[sub.id] || {
                    score: sub.score !== undefined ? String(sub.score) : '',
                    feedback: sub.feedback || '',
                  };
                  return (
                    <div key={sub.id} className="p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs text-[#4C1D95] font-medium">{sub.assignmentTitle}</p>
                          <p className="text-sm font-bold text-zinc-900">{sub.studentName} ({sub.studentEmail})</p>
                        </div>
                        <span className={`text-xs font-semibold ${sub.status === 'graded' ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {sub.status === 'graded' ? `Graded: ${sub.score}%` : 'Awaiting Grade'}
                        </span>
                      </div>
                      <p className="text-sm text-zinc-700 bg-zinc-50 p-3 rounded-lg">{sub.submissionText}</p>
                      {sub.attachmentUrl && (
                        <a
                          href={safeExternalUrl(sub.attachmentUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#4C1D95] underline inline-block"
                        >
                          View Attachment Link
                        </a>
                      )}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="Score (0–100)"
                          value={draft.score}
                          onChange={(e) => setGradeDrafts((prev) => ({ ...prev, [sub.id]: { ...draft, score: e.target.value } }))}
                          className="w-32 px-3 py-1.5 text-xs border border-zinc-300 rounded-lg font-mono"
                        />
                        <input
                          type="text"
                          placeholder="Instructor feedback..."
                          value={draft.feedback}
                          onChange={(e) => setGradeDrafts((prev) => ({ ...prev, [sub.id]: { ...draft, feedback: e.target.value } }))}
                          className="flex-1 px-3 py-1.5 text-xs border border-zinc-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => gradeSubmission(sub)}
                          className="px-4 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Save Grade
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === 'tickets' && (
          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            {tickets.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No client enquiries pending.</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="p-5 space-y-3">
                  <div className="flex justify-between gap-2">
                    <h3 className="text-sm font-bold text-zinc-900">{t.subject}</h3>
                    <span className={`text-xs ${statusTextStyle(t.status)}`}>{formatStatusLabel(t.status)}</span>
                  </div>
                  <p className="text-xs text-zinc-500">{t.name} ({t.email}) · {t.category} · {formatDate(t.createdAt)}</p>
                  <p className="text-sm text-zinc-700">{t.message}</p>
                  <textarea
                    rows={2}
                    placeholder="Write official staff reply..."
                    value={ticketReplies[t.id] ?? t.response ?? ''}
                    onChange={(e) => setTicketReplies({ ...ticketReplies, [t.id]: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => replyTicket(t, 'in_review')}
                      className="px-3 py-1.5 text-xs border border-zinc-300 rounded-lg cursor-pointer"
                    >
                      Save Draft & Mark In Review
                    </button>
                    <button
                      type="button"
                      onClick={() => replyTicket(t, 'resolved')}
                      className="px-3.5 py-1.5 text-xs bg-[#4C1D95] text-white font-semibold rounded-lg cursor-pointer"
                    >
                      Reply & Resolve
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'messages' && (
          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            <div className="px-6 py-4 border-b border-zinc-200">
              <h2 className="font-display text-base font-bold text-zinc-900">Student & Desk Messages</h2>
            </div>
            {messages.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No messages in the desk inbox.</p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="p-5 space-y-2.5">
                  <p className="text-xs text-zinc-500">
                    From <strong>{m.senderName}</strong> to {m.recipientName} · {formatDateTime(m.createdAt)}
                  </p>
                  <h3 className="text-sm font-bold text-zinc-900">{m.subject}</h3>
                  <p className="text-sm text-zinc-700 whitespace-pre-line">{m.body}</p>
                  {m.senderId !== firebaseUser.uid && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Write a reply..."
                        value={msgReplies[m.id] || ''}
                        onChange={(e) => setMsgReplies((prev) => ({ ...prev, [m.id]: e.target.value }))}
                        className="flex-1 px-3 py-1.5 text-xs border border-zinc-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => replyMessage(m)}
                        className="px-3.5 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Reply
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'announcements' && (
          <div className="space-y-6">
            <form onSubmit={publishAnnouncement} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-zinc-900">Post Announcement</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  placeholder="Announcement headline"
                  value={newAnnouncement.title}
                  onChange={(e) => setNewAnnouncement({ ...newAnnouncement, title: e.target.value })}
                  className="sm:col-span-2 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                />
                <select
                  value={newAnnouncement.audience}
                  onChange={(e) => setNewAnnouncement({ ...newAnnouncement, audience: e.target.value as Announcement['audience'] })}
                  className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                >
                  <option value="all">Everyone</option>
                  <option value="students">Students Only</option>
                  <option value="customers">Customers Only</option>
                  <option value="staff">Staff Only</option>
                </select>
              </div>
              <textarea
                required
                rows={3}
                placeholder="Write announcement details..."
                value={newAnnouncement.body}
                onChange={(e) => setNewAnnouncement({ ...newAnnouncement, body: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
              <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                Publish Announcement
              </button>
            </form>

            <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
              {announcements.length === 0 ? (
                <p className="p-6 text-sm text-zinc-500">No announcements published yet.</p>
              ) : (
                announcements.map((a) => (
                  <div key={a.id} className="p-5">
                    <p className="text-xs text-[#4C1D95] font-medium capitalize">
                      Audience: {a.audience} · {a.authorName} · {formatDate(a.createdAt)}
                    </p>
                    <h3 className="font-display text-base font-bold text-zinc-900 mt-0.5">{a.title}</h3>
                    <p className="text-sm text-zinc-700 mt-1 whitespace-pre-line">{a.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'software' && (
          <ServiceSoftwareSuite tickets={tickets} onRefreshTickets={loadData} />
        )}

        {tab === 'tools' && (
          <div className="space-y-6">
            <form onSubmit={createBusinessDoc} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-zinc-900">Generate Branded Business Document PDF</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <select
                  value={newDoc.docType}
                  onChange={(e) => setNewDoc({ ...newDoc, docType: e.target.value as BusinessDoc['docType'] })}
                  className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                >
                  <option value="quotation">Quotation</option>
                  <option value="invoice">Invoice</option>
                  <option value="letter">Business Correspondence</option>
                  <option value="report">Delivery Report</option>
                </select>
                <input required placeholder="Document Title" value={newDoc.title} onChange={(e) => setNewDoc({ ...newDoc, title: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                <input required placeholder="Client Name" value={newDoc.clientName} onChange={(e) => setNewDoc({ ...newDoc, clientName: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                <input placeholder="Client Email" value={newDoc.clientEmail} onChange={(e) => setNewDoc({ ...newDoc, clientEmail: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                <input type="number" placeholder="Total Amount" value={newDoc.totalAmount} onChange={(e) => setNewDoc({ ...newDoc, totalAmount: Number(e.target.value) })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
              </div>
              <textarea rows={3} placeholder="Details, scope, or correspondence body..." value={newDoc.notes} onChange={(e) => setNewDoc({ ...newDoc, notes: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                Save & Download PDF
              </button>
            </form>

            <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
              {docs.map((d) => (
                <div key={d.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-zinc-500 capitalize">{d.docType} · {d.reference}</p>
                    <p className="text-sm font-semibold text-zinc-900">{d.title} — {d.clientName}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold tabular-nums">{formatCurrency(d.totalAmount)}</span>
                    <button onClick={() => downloadQuotationPdf(d, settings)} className="text-xs font-semibold text-[#4C1D95] cursor-pointer">
                      PDF
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'profile' && (
          <div className="space-y-6 max-w-3xl">
            <div className="bg-white rounded-xl border border-[#DDD6FE] p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-zinc-500 block">Staff ID</span>
                <span className="font-mono font-bold text-[#4C1D95]">{staffRecord?.staffId || profile.staffId || 'Pending Assignment'}</span>
              </div>
              <div>
                <span className="text-zinc-500 block">Role</span>
                <span className="font-bold text-zinc-900">{formatStatusLabel(staffRecord?.role || profile.role)}</span>
              </div>
              <div>
                <span className="text-zinc-500 block">Employment Type</span>
                <span className="font-semibold text-zinc-900">{staffRecord?.employmentType || profile.employmentType || '—'}</span>
              </div>
              <div>
                <span className="text-zinc-500 block">Start Date / Status</span>
                <span className="font-semibold text-emerald-700">
                  {staffRecord?.startDate ? formatDate(staffRecord.startDate) : profile.startDate ? formatDate(profile.startDate) : '—'} · {formatStatusLabel(staffRecord?.status || profile.staffStatus || 'active')}
                </span>
              </div>
            </div>

            <form onSubmit={saveProfile} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4 text-xs">
              <h2 className="font-display text-lg font-bold text-zinc-900">Full Staff Profile Details</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">Full Name</label>
                  <input required value={profileForm.fullName} onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">Email Address (Read-only)</label>
                  <input readOnly value={profile.email} className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg bg-zinc-50 text-zinc-600" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">Phone Number</label>
                  <input value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">Alternative Phone</label>
                  <input value={profileForm.altPhone} onChange={(e) => setProfileForm({ ...profileForm, altPhone: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">Country</label>
                  <input value={profileForm.country} onChange={(e) => setProfileForm({ ...profileForm, country: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-zinc-700 mb-1">Residential Address</label>
                <input value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">Department</label>
                  <input value={profileForm.department} onChange={(e) => setProfileForm({ ...profileForm, department: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">Job Title</label>
                  <input value={profileForm.jobTitle} onChange={(e) => setProfileForm({ ...profileForm, jobTitle: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-zinc-700 mb-1">Qualification / Certifications</label>
                <input value={profileForm.qualification} onChange={(e) => setProfileForm({ ...profileForm, qualification: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-zinc-700 mb-1">Key Responsibilities</label>
                <textarea rows={3} value={profileForm.responsibilities} onChange={(e) => setProfileForm({ ...profileForm, responsibilities: e.target.value })} placeholder="Core duties & Student Portal responsibilities..." className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-zinc-700 mb-1">Specifications &amp; Technical Skills</label>
                <textarea rows={3} value={profileForm.specifications} onChange={(e) => setProfileForm({ ...profileForm, specifications: e.target.value })} placeholder="Specializations, tools, and certifications..." className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-zinc-700 mb-1">Professional Bio</label>
                <textarea rows={2} value={profileForm.bio} onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              </div>
              <div className="p-3.5 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2.5">
                <p className="font-bold text-zinc-900">Emergency Contact</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input placeholder="Name" value={profileForm.emergencyContactName} onChange={(e) => setProfileForm({ ...profileForm, emergencyContactName: e.target.value })} className="px-3 py-2 border border-zinc-300 rounded-lg bg-white" />
                  <input placeholder="Relationship" value={profileForm.emergencyContactRelationship} onChange={(e) => setProfileForm({ ...profileForm, emergencyContactRelationship: e.target.value })} className="px-3 py-2 border border-zinc-300 rounded-lg bg-white" />
                  <input placeholder="Phone" value={profileForm.emergencyContactPhone} onChange={(e) => setProfileForm({ ...profileForm, emergencyContactPhone: e.target.value })} className="px-3 py-2 border border-zinc-300 rounded-lg bg-white" />
                </div>
              </div>
              <button type="submit" className="px-5 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer">
                Save Profile
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Staff Applicant Dossier & Module Scores Modal */}
      <Modal
        open={Boolean(inspectEnr)}
        onClose={() => setInspectEnr(null)}
        title={`Student Dossier — ${inspectEnr?.studentName || ''}`}
        subtitle={inspectEnr ? `${inspectEnr.courseTitle} · ${inspectEnr.studentEmail}` : ''}
        maxWidth="max-w-3xl"
      >
        {inspectEnr && (() => {
          const course = courses.find((c) => c.id === inspectEnr.courseId);
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F5F3FF] border border-[#DDD6FE] rounded-lg p-4">
                <div><span className="text-zinc-500 block">Student ID</span><span className="font-mono font-bold text-[#4C1D95]">{inspectEnr.studentIdCode || 'Pending'}</span></div>
                <div><span className="text-zinc-500 block">Username</span><span className="font-mono font-bold text-zinc-900">{inspectEnr.studentUsername || 'Pending'}</span></div>
                <div><span className="text-zinc-500 block">Fee</span><span className="font-bold text-emerald-700">{inspectEnr.feeVerified ? 'Verified' : 'Unverified'}</span></div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 border border-zinc-200 rounded-lg p-4">
                  <p className="font-bold text-zinc-900">Personal Info</p>
                  <p><strong>Phone:</strong> {inspectEnr.phone || '—'}</p>
                  <p><strong>Address:</strong> {inspectEnr.address || '—'}</p>
                  <p><strong>Nationality:</strong> {inspectEnr.nationality || '—'}</p>
                  <p><strong>Learning Mode:</strong> {inspectEnr.learningMode || 'Online Live'}</p>
                </div>
                <div className="space-y-1.5 border border-zinc-200 rounded-lg p-4">
                  <p className="font-bold text-zinc-900">Next of Kin & ID</p>
                  <p><strong>Next of Kin:</strong> {inspectEnr.nextOfKinName || '—'} ({inspectEnr.nextOfKinRelationship || '—'})</p>
                  <p><strong>NoK Phone:</strong> {inspectEnr.nextOfKinPhone || '—'}</p>
                  <p><strong>ID:</strong> {inspectEnr.idType || 'Not Provided'} {inspectEnr.idNumber ? `(${inspectEnr.idNumber})` : ''}</p>
                </div>
              </div>
              {course && (
                <div className="border border-zinc-200 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-zinc-900">Per-Module Transcript Scores</p>
                    <button type="button" onClick={() => saveModuleScores(inspectEnr)} className="px-3 py-1 bg-[#4C1D95] text-white font-semibold rounded cursor-pointer">
                      Save Scores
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
                          value={moduleScoreDraft[m.id] ?? ''}
                          onChange={(e) => setModuleScoreDraft((prev) => ({ ...prev, [m.id]: e.target.value }))}
                          className="w-16 px-2 py-1 border border-zinc-300 rounded bg-white font-mono text-right"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      {/* Restrict / Lift Restriction Modal for Staff */}
      <Modal
        open={Boolean(restrictTarget)}
        onClose={() => !restrictBusy && setRestrictTarget(null)}
        title={restrictTarget?.currentlyRestricted ? 'Lift Subject Restriction' : 'Restrict Student Subject Access'}
        maxWidth="max-w-md"
      >
        {restrictTarget && (
          <div className="space-y-4 text-sm">
            {!restrictTarget.currentlyRestricted ? (
              <textarea
                rows={3}
                value={restrictTarget.reason}
                onChange={(e) => setRestrictTarget({ ...restrictTarget, reason: e.target.value })}
                placeholder="Reason shown to student (optional)"
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
            ) : (
              <p className="text-xs text-zinc-700">
                Restore access to <strong>{restrictTarget.enr.courseTitle}</strong> for <strong>{restrictTarget.enr.studentName}</strong>?
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRestrictTarget(null)} className="px-4 py-2 border border-zinc-300 text-xs font-semibold rounded-lg cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={restrictBusy}
                onClick={executeToggleRestriction}
                className={`px-4 py-2 text-white text-xs font-semibold rounded-lg cursor-pointer ${restrictTarget.currentlyRestricted ? 'bg-emerald-700' : 'bg-amber-600'}`}
              >
                {restrictBusy ? 'Saving...' : restrictTarget.currentlyRestricted ? 'Lift Restriction' : 'Restrict Access'}
              </button>
            </div>
          </div>
        )}
      </Modal>
      {/* Delete Staff Confirmation Modal (Management inside Staff Portal) */}
      <Modal
        open={Boolean(deleteStaffTarget)}
        onClose={() => !deleteStaffBusy && setDeleteStaffTarget(null)}
        title="Delete Staff Member?"
        subtitle="Removes this staff profile and revokes their portal access."
        maxWidth="max-w-md"
      >
        {deleteStaffTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-zinc-700 leading-relaxed">
              Delete <strong>{deleteStaffTarget.fullName}</strong> ({deleteStaffTarget.staffId} · {deleteStaffTarget.email})? Their linked account (if not a Super Admin) will be reset to customer access.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleteStaffBusy}
                onClick={() => setDeleteStaffTarget(null)}
                className="px-4 py-2 border border-zinc-300 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteStaffBusy}
                onClick={executeDeleteStaff}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
              >
                {deleteStaffBusy ? 'Deleting...' : 'Delete Staff Member'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ApprovalCredentialsModal data={approvalCreds} onClose={() => setApprovalCreds(null)} />
    </div>
  );
};
