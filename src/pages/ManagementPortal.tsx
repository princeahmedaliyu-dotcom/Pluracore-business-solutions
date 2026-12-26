import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Paintbrush,
  CreditCard,
  Layers,
  Users,
  Database,
  LogOut,
  ShieldCheck,
  RefreshCw,
  Mail,
  FileText,
  ExternalLink,
  FolderOpen,
  Wrench,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { SUPER_ADMIN_EMAILS } from '../data/defaults';
import { formatCurrency } from '../lib/format';
import {
  Announcement,
  AssignmentSubmission,
  AuditLog,
  BusinessDoc,
  Certificate,
  ClassSchedule,
  DirectMessage,
  DomainRecord,
  Enrollment,
  ForumPost,
  LibraryResource,
  MediaAsset,
  Order,
  StaffDirectoryRecord,
  StaffTask,
  SupportTicket,
  UserProfile,
} from '../types/pluracore';
import { VisualEditorTab } from './management/VisualEditorTab';
import { PaymentsAndOrdersTab } from './management/PaymentsAndOrdersTab';
import { CatalogAndAcademyTab } from './management/CatalogAndAcademyTab';
import { PeopleAndToolsTab } from './management/PeopleAndToolsTab';
import { CommunicationsTab } from './management/CommunicationsTab';
import { PdfAndTemplatesTab } from './management/PdfAndTemplatesTab';
import { MediaContentHubTab } from './management/MediaContentHubTab';
import { ServiceSoftwareSuite } from '../components/ServiceSoftwareSuite';

type MgmtTab = 'overview' | 'service_software' | 'comms' | 'editor' | 'media_hub' | 'payments' | 'catalog' | 'pdf_templates' | 'people';

export const ManagementPortal: React.FC = () => {
  const {
    profile,
    firebaseUser,
    authReady,
    isSuperAdmin,
    isSuperAdminEmail,
    openAuthModal,
    logout,
    signInWithGoogle,
    resendVerificationEmail,
    refreshAuthVerification,
    seedInitialCatalog,
    services,
    courses,
    extensions,
    paymentAccounts,
    navigate,
    notify,
  } = usePlatform();

  const [tab, setTab] = useState<MgmtTab>('overview');
  const [pdfSub, setPdfSub] = useState<'library' | 'templates'>('library');
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [domainRecords, setDomainRecords] = useState<DomainRecord[]>([]);
  const [classSchedules, setClassSchedules] = useState<ClassSchedule[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [forumPosts, setForumPosts] = useState<ForumPost[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [tasks, setTasks] = useState<StaffTask[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [businessDocs, setBusinessDocs] = useState<BusinessDoc[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [libraryResources, setLibraryResources] = useState<LibraryResource[]>([]);
  const [staffProfiles, setStaffProfiles] = useState<StaffDirectoryRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const loadAll = useCallback(async () => {
    if (!firebaseUser || !isSuperAdmin) return;
    setLoading(true);
    try {
      const [ordS, usrS, enrS, tskS, tktS, docS, audS, domS, clsS, subS, postS, msgS, annS, certS, mediaS, libS, staffS] = await Promise.all([
        getDocs(query(collection(db, 'orders'), limit(100))),
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'enrollments'), limit(100))),
        getDocs(query(collection(db, 'staffTasks'), limit(100))),
        getDocs(query(collection(db, 'supportTickets'), limit(100))),
        getDocs(query(collection(db, 'businessDocs'), limit(60))),
        getDocs(query(collection(db, 'auditLogs'), limit(60))),
        getDocs(query(collection(db, 'domainRecords'), limit(100))),
        getDocs(query(collection(db, 'classSchedules'), limit(60))),
        getDocs(query(collection(db, 'assignmentSubmissions'), limit(100))),
        getDocs(query(collection(db, 'forumPosts'), limit(60))),
        getDocs(query(collection(db, 'messages'), limit(80))),
        getDocs(query(collection(db, 'announcements'), limit(40))),
        getDocs(query(collection(db, 'certificates'), limit(100))),
        getDocs(query(collection(db, 'mediaAssets'), limit(100))),
        getDocs(query(collection(db, 'libraryResources'), limit(100))),
        getDocs(query(collection(db, 'staffProfiles'), limit(100))),
      ]);
      setOrders(ordS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setUsers(usrS.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id })));
      setEnrollments(enrS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Enrollment, 'id'>) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setTasks(tskS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffTask, 'id'>) })));
      setTickets(tktS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setBusinessDocs(docS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessDoc, 'id'>) })));
      setAuditLogs(audS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setDomainRecords(domS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DomainRecord, 'id'>) })));
      setClassSchedules(clsS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassSchedule, 'id'>) })));
      setSubmissions(subS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentSubmission, 'id'>) })).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));
      setForumPosts(postS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ForumPost, 'id'>) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setMessages(msgS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DirectMessage, 'id'>) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setAnnouncements(annS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setCertificates(certS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Certificate, 'id'>) })).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)));
      setMediaAssets(mediaS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaAsset, 'id'>) })));
      setLibraryResources(
        libS.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<LibraryResource, 'id'>) }))
          .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))
      );
      setStaffProfiles(
        staffS.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffDirectoryRecord, 'id'>) }))
          .sort((a, b) => a.fullName.localeCompare(b.fullName))
      );
    } catch {
      notify('Could not load some management records. Confirm Super Admin sign-in.', 'error');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, isSuperAdmin, notify]);

  useEffect(() => {
    if (authReady && firebaseUser && isSuperAdmin) {
      loadAll();
    }
  }, [authReady, firebaseUser, isSuperAdmin, loadAll]);

  if (!authReady) {
    return <div className="p-16 text-center text-sm text-zinc-500">Verifying executive credentials...</div>;
  }

  const effectiveEmail =
    firebaseUser?.email ||
    firebaseUser?.providerData?.find((p) => p?.email)?.email ||
    profile?.email ||
    '';

  const isPendingDefaultMgmtEmail = Boolean(
    firebaseUser &&
      !isSuperAdmin &&
      (isSuperAdminEmail || SUPER_ADMIN_EMAILS.includes(effectiveEmail.toLowerCase()))
  );

  if (!firebaseUser || !profile || !isSuperAdmin) {
    if (isPendingDefaultMgmtEmail && firebaseUser) {
      return (
        <div className="max-w-lg mx-auto px-4 py-16 text-center">
          <div className="bg-white border border-amber-200 rounded-2xl p-8 shadow-sm space-y-4">
            <Mail className="w-10 h-10 text-amber-600 mx-auto" />
            <h1 className="font-display text-2xl font-bold text-zinc-900">Verify Your Management Email</h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              You are signed in as <strong className="text-zinc-900">{effectiveEmail}</strong>. Because this account used email/password sign-in, click the verification link sent to your inbox to activate full Management access — or continue with Google Sign-In for instant access.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await refreshAuthVerification();
                  } catch {
                    notify('Could not refresh verification status. Please try again.', 'error');
                  }
                }}
                className="px-5 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                I Have Verified — Refresh Access
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await resendVerificationEmail();
                  } catch {
                    notify('Please wait a moment before requesting another verification email.', 'error');
                  }
                }}
                className="px-5 py-2.5 border border-zinc-300 text-zinc-700 text-sm font-semibold rounded-lg hover:bg-zinc-50 cursor-pointer"
              >
                Resend Verification Email
              </button>
            </div>
            <div className="pt-2 border-t border-zinc-100 flex flex-col sm:flex-row gap-2.5 justify-center">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await signInWithGoogle();
                  } catch {
                    notify('Google sign-in was cancelled or failed.', 'error');
                  }
                }}
                className="px-5 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Continue with Google Instead (Instant Access)
              </button>
              <button
                type="button"
                onClick={() => logout()}
                className="px-4 py-2 text-xs text-zinc-500 hover:text-zinc-800 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <ShieldCheck className="w-10 h-10 text-[#4C1D95] mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-zinc-900">Super Admin Management Portal</h1>
        <p className="text-sm text-zinc-600 mt-2 mb-3">
          Access to the Management Portal is strictly restricted to Pluracore Super Administrators only.
        </p>
        <p className="text-xs text-zinc-500 mb-6">
          Authorized Super Admin accounts (Google or verified Email/Password):{' '}
          <span className="font-medium text-zinc-800">Aliyugentleahmed@gmail.com</span> &amp;{' '}
          <span className="font-medium text-zinc-800">Pluracorebusinesssolutions@gmail.com</span>.
        </p>
        {firebaseUser ? (
          <div className="space-y-3">
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              Signed in as <strong>{firebaseUser.email || 'Unknown account'}</strong>, which is not authorized to open the Management Portal.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                onClick={async () => {
                  await logout();
                  openAuthModal('management', 'login');
                }}
                className="px-5 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Switch to Super Admin Account
              </button>
              <button
                onClick={() => navigate('home')}
                className="px-4 py-2.5 border border-zinc-300 text-zinc-700 text-sm font-semibold rounded-lg cursor-pointer"
              >
                Back to Home
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => openAuthModal('management', 'login')}
            className="px-6 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Super Admin Sign In (Google / Email)
          </button>
        )}
      </div>
    );
  }

  const verifiedRevenue = orders
    .filter((o) => ['verified', 'in_progress', 'completed'].includes(o.status))
    .reduce((s, o) => s + o.totalAmount, 0);
  const pendingVerifications = orders.filter((o) => o.status === 'pending_verification').length;
  const pendingApprovals = enrollments.filter((e) => e.status === 'pending_approval').length;
  const pendingStaffApprovals = staffProfiles.filter((s) => s.status === 'pending_approval').length;
  const openTickets = tickets.filter((t) => t.status === 'open').length;

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedInitialCatalog();
      await loadAll();
    } finally {
      setSeeding(false);
    }
  };

  const navItems: Array<{ id: MgmtTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard },
    { id: 'service_software', label: 'Services Software Suite', icon: Wrench },
    { id: 'comms', label: `Email & WhatsApp Desk${openTickets ? ` (${openTickets})` : ''}`, icon: Mail },
    { id: 'editor', label: 'Visual Website Editor', icon: Paintbrush },
    { id: 'media_hub', label: 'Media, Files & Content Hub', icon: FolderOpen },
    { id: 'payments', label: `Payments & Orders${pendingVerifications ? ` (${pendingVerifications})` : ''}`, icon: CreditCard },
    { id: 'catalog', label: 'Domains, Services & Academy', icon: Layers },
    { id: 'pdf_templates', label: 'Certs, Transcripts & PDFs', icon: FileText },
    { id: 'people', label: 'Users, Staff & Tools', icon: Users },
  ];

  return (
    <div className="bg-[#FAFAFC] min-h-[85vh] py-8">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#2E1065] text-white rounded-xl p-6 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#E5C97B]">
              Pluracore Control Centre · {profile.role === 'super_admin' ? 'Super Administrator' : 'Management'}
            </p>
            <h1 className="font-display text-2xl font-bold mt-0.5">{profile.fullName}</h1>
            <p className="text-xs text-zinc-300 mt-0.5">{profile.email}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={loadAll}
              disabled={loading}
              className="px-3.5 py-2 border border-white/25 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button
              onClick={handleSeed}
              disabled={seeding}
              className="px-3.5 py-2 bg-[#C9A24B] text-[#18122B] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              {seeding ? 'Syncing Catalog...' : 'Publish Official Catalog to DB'}
            </button>
            <button
              onClick={logout}
              className="px-3.5 py-2 border border-white/25 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <aside className="lg:col-span-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-4 py-3 text-sm font-medium rounded-lg cursor-pointer transition-colors ${
                    tab === item.id
                      ? 'bg-[#4C1D95] text-white'
                      : 'text-zinc-700 hover:bg-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-left">{item.label}</span>
                </button>
              );
            })}
          </aside>

          <main className="lg:col-span-9 min-w-0">
            {tab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl border border-zinc-200 p-5">
                    <p className="text-xs text-zinc-500">Verified Revenue</p>
                    <p className="font-mono text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                      {formatCurrency(verifiedRevenue)}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-zinc-200 p-5">
                    <p className="text-xs text-zinc-500">Payments Awaiting Review</p>
                    <p className="font-mono text-2xl font-bold text-amber-700 mt-1 tabular-nums">
                      {pendingVerifications}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-zinc-200 p-5">
                    <p className="text-xs text-zinc-500">Student Approvals Pending</p>
                    <p className="font-mono text-2xl font-bold text-[#4C1D95] mt-1 tabular-nums">
                      {pendingApprovals}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-zinc-200 p-5">
                    <p className="text-xs text-zinc-500">Staff Approvals Pending</p>
                    <p className="font-mono text-2xl font-bold text-amber-700 mt-1 tabular-nums">
                      {pendingStaffApprovals}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-zinc-200 p-5">
                    <p className="text-xs text-zinc-500">Open Enquiries</p>
                    <p className="font-mono text-2xl font-bold text-zinc-900 mt-1 tabular-nums">
                      {openTickets}
                    </p>
                  </div>
                </div>

                {/* Direct Super Admin Portal Launcher */}
                <div className="bg-white rounded-xl border border-zinc-200 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-zinc-900">Direct Portal Access Hub</h2>
                    <span className="text-[11px] font-semibold text-[#4C1D95]">Super Admin Full Access</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {[
                      { label: 'Public Home', route: 'home' as const },
                      { label: 'Domains', route: 'domains' as const },
                      { label: 'Services', route: 'services' as const },
                      { label: 'Academy', route: 'academy' as const },
                      { label: 'Student Portal', route: 'student-portal' as const },
                      { label: 'Staff Portal', route: 'staff-portal' as const },
                      { label: 'Customer Portal', route: 'customer-portal' as const },
                    ].map((p) => (
                      <button
                        key={p.route}
                        type="button"
                        onClick={() => navigate(p.route)}
                        className="px-3 py-2 rounded-lg border border-zinc-200 bg-zinc-50 hover:border-[#4C1D95] hover:bg-[#F5F3FF] text-xs font-semibold text-zinc-800 hover:text-[#4C1D95] inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <span className="truncate">{p.label}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-zinc-200 p-6">
                  <h2 className="font-display text-lg font-bold text-zinc-900 mb-3">
                    Platform Configuration Snapshot
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-sm">
                    <div className="p-3.5 rounded-lg bg-zinc-50 border border-zinc-200">
                      <p className="text-xs text-zinc-500">Domain Extensions</p>
                      <p className="font-mono text-xl font-bold text-zinc-900 tabular-nums">{extensions.length}</p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-zinc-50 border border-zinc-200">
                      <p className="text-xs text-zinc-500">Published Services</p>
                      <p className="font-mono text-xl font-bold text-zinc-900 tabular-nums">{services.length}</p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-zinc-50 border border-zinc-200">
                      <p className="text-xs text-zinc-500">Academy Courses</p>
                      <p className="font-mono text-xl font-bold text-zinc-900 tabular-nums">{courses.length}</p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-zinc-50 border border-zinc-200">
                      <p className="text-xs text-zinc-500">Registered Users</p>
                      <p className="font-mono text-xl font-bold text-zinc-900 tabular-nums">{users.length}</p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-zinc-50 border border-zinc-200">
                      <p className="text-xs text-zinc-500">Payment Accounts</p>
                      <p className="font-mono text-xl font-bold text-zinc-900 tabular-nums">{paymentAccounts.length}</p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-zinc-50 border border-zinc-200">
                      <p className="text-xs text-zinc-500">Library Uploads</p>
                      <p className="font-mono text-xl font-bold text-zinc-900 tabular-nums">{mediaAssets.length}</p>
                    </div>
                  </div>
                  <p className="text-xs text-zinc-500 mt-4 leading-relaxed">
                    First-time setup tip: Click <strong>“Publish Official Catalog to DB”</strong> above once to persist all 3 official payment accounts (GTBank, OPay, FCMB), 21 domain extensions, 26 services, 4 digital products, and 20 academy courses into Cloud Firestore.
                  </p>
                </div>

                {/* Pending Registration Details & Purchase Approvals Desk */}
                <div className="bg-white rounded-xl border border-amber-200 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                        Always-On Approval Queue
                      </p>
                      <h2 className="font-display text-lg font-bold text-zinc-900">
                        Pending Registration Details &amp; Purchase Approvals
                      </h2>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('payments')}
                        className="px-3 py-1.5 rounded-lg bg-[#4C1D95] text-white text-xs font-semibold cursor-pointer"
                      >
                        Review Payments ({pendingVerifications})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('catalog')}
                        className="px-3 py-1.5 rounded-lg border border-[#4C1D95] text-[#4C1D95] text-xs font-semibold cursor-pointer"
                      >
                        Approve Students ({pendingApprovals})
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                    <div className="border border-zinc-200 rounded-lg divide-y divide-zinc-100">
                      <div className="px-4 py-2 bg-zinc-50 font-bold text-zinc-700">
                        Purchases &amp; Domain Orders Awaiting Approval
                      </div>
                      {orders.filter((o) => o.status === 'pending_verification' || o.status === 'awaiting_payment').slice(0, 5).length === 0 ? (
                        <p className="px-4 py-5 text-zinc-500">All customer orders are currently reviewed.</p>
                      ) : (
                        orders
                          .filter((o) => o.status === 'pending_verification' || o.status === 'awaiting_payment')
                          .slice(0, 5)
                          .map((o) => (
                            <div key={o.id} className="px-4 py-3 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-zinc-900">{o.customerName}</span>
                                <span className="font-mono font-bold text-[#4C1D95]">{formatCurrency(o.totalAmount, o.currency)}</span>
                              </div>
                              <p className="text-zinc-600">{o.customerEmail} · Ref: <span className="font-mono">{o.paymentReference}</span></p>
                              <p className="text-zinc-500">
                                Items: {o.items.map((i) => i.title).join(', ')}
                                {o.selectedBankName ? ` · Bank: ${o.selectedBankName}` : ''}
                              </p>
                            </div>
                          ))
                      )}
                    </div>
                    <div className="border border-zinc-200 rounded-lg divide-y divide-zinc-100">
                      <div className="px-4 py-2 bg-zinc-50 font-bold text-zinc-700">
                        Student &amp; Staff Registrations Awaiting Approval
                      </div>
                      {enrollments.filter((e) => e.status === 'pending_approval').slice(0, 5).length === 0 &&
                      staffProfiles.filter((s) => s.status === 'pending_approval').slice(0, 3).length === 0 ? (
                        <p className="px-4 py-5 text-zinc-500">No student or staff registrations pending approval.</p>
                      ) : (
                        <>
                          {enrollments
                            .filter((e) => e.status === 'pending_approval')
                            .slice(0, 5)
                            .map((enr) => (
                              <div key={enr.id} className="px-4 py-3 space-y-0.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-zinc-900">{enr.studentName}</span>
                                  <span className="px-1.5 py-0.5 rounded bg-purple-100 text-[#4C1D95] text-[10px] font-bold">Student</span>
                                </div>
                                <p className="text-zinc-600">{enr.studentEmail}{enr.phone ? ` · ${enr.phone}` : ''}</p>
                                <p className="text-zinc-500">Course: {enr.courseTitle}</p>
                              </div>
                            ))}
                          {staffProfiles
                            .filter((s) => s.status === 'pending_approval')
                            .slice(0, 3)
                            .map((st) => (
                              <div key={st.id} className="px-4 py-3 space-y-0.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-zinc-900">{st.fullName}</span>
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">Staff</span>
                                </div>
                                <p className="text-zinc-600">{st.email}{st.phone ? ` · ${st.phone}` : ''}</p>
                                <p className="text-zinc-500">Role / Dept: {st.department || st.jobTitle || 'Pending Review'}</p>
                              </div>
                            ))}
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <button
                    onClick={() => setTab('media_hub')}
                    className="p-5 bg-white rounded-xl border border-zinc-200 hover:border-[#4C1D95] text-left cursor-pointer"
                  >
                    <p className="font-display font-bold text-zinc-900">Media, Files &amp; Library Hub</p>
                    <p className="text-xs text-zinc-500 mt-1">Upload, edit, replace, or delete pictures, videos, PDFs &amp; books.</p>
                  </button>
                  <button
                    onClick={() => setTab('editor')}
                    className="p-5 bg-white rounded-xl border border-zinc-200 hover:border-[#4C1D95] text-left cursor-pointer"
                  >
                    <p className="font-display font-bold text-zinc-900">Edit Public Website</p>
                    <p className="text-xs text-zinc-500 mt-1">Change hero, promo videos, social media, and pages.</p>
                  </button>
                  <button
                    onClick={() => setTab('payments')}
                    className="p-5 bg-white rounded-xl border border-zinc-200 hover:border-[#4C1D95] text-left cursor-pointer"
                  >
                    <p className="font-display font-bold text-zinc-900">Verify Bank Payments</p>
                    <p className="text-xs text-zinc-500 mt-1">Inspect uploaded receipts, approve orders, and issue PDFs.</p>
                  </button>
                  <button
                    onClick={() => setTab('catalog')}
                    className="p-5 bg-white rounded-xl border border-zinc-200 hover:border-[#4C1D95] text-left cursor-pointer"
                  >
                    <p className="font-display font-bold text-zinc-900">Approve Students & Issue Certs</p>
                    <p className="text-xs text-zinc-500 mt-1">Grant access to 50-page textbooks and certificates.</p>
                  </button>
                  <button
                    onClick={() => {
                      setPdfSub('templates');
                      setTab('pdf_templates');
                    }}
                    className="p-5 bg-[#F5F3FF] rounded-xl border border-[#4C1D95]/30 hover:border-[#4C1D95] text-left cursor-pointer"
                  >
                    <p className="font-display font-bold text-[#2E1065]">Generate Certs &amp; Transcripts</p>
                    <p className="text-xs text-zinc-600 mt-1">Issue Transcript, Participation &amp; Completion PDFs anytime with QR authentication barcodes.</p>
                  </button>
                  <button
                    onClick={() => {
                      setPdfSub('library');
                      setTab('pdf_templates');
                    }}
                    className="p-5 bg-white rounded-xl border border-zinc-200 hover:border-[#4C1D95] text-left cursor-pointer"
                  >
                    <p className="font-display font-bold text-zinc-900">PDF Library &amp; Templates</p>
                    <p className="text-xs text-zinc-500 mt-1">View/download all site PDFs and edit certificate &amp; transcript templates.</p>
                  </button>
                  <button
                    onClick={() => setTab('comms')}
                    className="p-5 bg-white rounded-xl border border-zinc-200 hover:border-[#4C1D95] text-left cursor-pointer"
                  >
                    <p className="font-display font-bold text-zinc-900">Email &amp; WhatsApp Desk</p>
                    <p className="text-xs text-zinc-500 mt-1">Read &amp; reply to direct emails and WhatsApp widget messages.</p>
                  </button>
                </div>
              </div>
            )}

            {tab === 'comms' && <CommunicationsTab tickets={tickets} onRefresh={loadAll} />}

            {tab === 'service_software' && (
              <ServiceSoftwareSuite tickets={tickets} onRefreshTickets={loadAll} />
            )}
            {tab === 'editor' && <VisualEditorTab />}
            {tab === 'media_hub' && (
              <MediaContentHubTab
                mediaAssets={mediaAssets}
                libraryResources={libraryResources}
                onRefresh={loadAll}
              />
            )}
            {tab === 'payments' && <PaymentsAndOrdersTab orders={orders} onRefresh={loadAll} />}
            {tab === 'catalog' && (
              <CatalogAndAcademyTab
                users={users}
                enrollments={enrollments}
                domainRecords={domainRecords}
                classSchedules={classSchedules}
                submissions={submissions}
                forumPosts={forumPosts}
                onRefresh={loadAll}
              />
            )}
            {tab === 'pdf_templates' && (
              <PdfAndTemplatesTab
                orders={orders}
                enrollments={enrollments}
                certificates={certificates}
                businessDocs={businessDocs}
                mediaAssets={mediaAssets}
                initialSub={pdfSub}
                onRefresh={loadAll}
              />
            )}
            {tab === 'people' && (
              <PeopleAndToolsTab
                users={users}
                staffProfiles={staffProfiles}
                tasks={tasks}
                tickets={tickets}
                messages={messages}
                announcements={announcements}
                businessDocs={businessDocs}
                auditLogs={auditLogs}
                onRefresh={loadAll}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
