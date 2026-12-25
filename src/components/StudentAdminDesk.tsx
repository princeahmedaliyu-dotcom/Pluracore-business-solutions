import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  FileSpreadsheet,
  RefreshCw,
  Search,
  Trash2,
  UserX,
  XCircle,
} from 'lucide-react';
import { collection, deleteDoc, doc, getDocs, limit, query, setDoc, updateDoc } from 'firebase/firestore';
import { db, makeSafeId } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import {
  generateCertificateNumber,
  generateDefaultStudentPassword,
  generateStudentId,
  generateStudentUsername,
  gradeFromScore,
  makeUsernameKey,
} from '../lib/format';
import { downloadCertificatePdf, downloadTranscriptPdf } from '../lib/pdfGenerator';
import {
  assignStaffToCourse,
  deleteStudentProfileCascade,
  removeCoursePeer,
  removeStaffFromCourse,
  sendStudentApprovalEmail,
  syncCoursePeer,
} from '../lib/studentAdmin';
import {
  ApprovalCredentialPayload,
  ApprovalCredentialsModal,
} from './ApprovalCredentialsModal';
import { Modal, formatStatusLabel, statusTextStyle } from './BrandUI';
import { SampleCredentialsPanel } from './SampleCredentialsPanel';
import {
  Certificate,
  Course,
  CourseStaffAssignment,
  Enrollment,
  SiteSettings,
  UserProfile,
} from '../types/pluracore';

interface Props {
  enrollments: Enrollment[];
  users: UserProfile[];
  certificates: Certificate[];
  courses: Course[];
  settings: SiteSettings;
  adminName: string;
  onRefresh: () => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const StudentAdminDesk: React.FC<Props> = ({
  enrollments,
  users,
  certificates,
  courses,
  settings,
  adminName,
  onRefresh,
  onNotify,
}) => {
  const { firebaseUser } = usePlatform();
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncingPeers, setSyncingPeers] = useState(false);

  const [deleteEnrTarget, setDeleteEnrTarget] = useState<Enrollment | null>(null);
  const [deleteUserTarget, setDeleteUserTarget] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [approvalCreds, setApprovalCreds] = useState<ApprovalCredentialPayload | null>(null);
  const [staffAssignments, setStaffAssignments] = useState<CourseStaffAssignment[]>([]);
  const [assignCourseId, setAssignCourseId] = useState(courses[0]?.id || '');
  const [assignStaffUid, setAssignStaffUid] = useState('');

  const staffCandidates = useMemo(
    () => users.filter((u) => ['staff', 'instructor', 'management', 'super_admin'].includes(u.role)),
    [users]
  );

  const loadAssignments = React.useCallback(async () => {
    try {
      const snap = await getDocs(query(collection(db, 'courseStaffAssignments'), limit(300)));
      setStaffAssignments(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CourseStaffAssignment, 'id'>) }))
          .filter((a) => a.active)
      );
    } catch {
      // ignore
    }
  }, []);

  React.useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  const handleAssignStaffCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const course = courses.find((c) => c.id === assignCourseId);
    const staffUser = staffCandidates.find((u) => u.uid === assignStaffUid);
    if (!course || !staffUser) return;
    setBusyId('assign-staff');
    try {
      await assignStaffToCourse(course, staffUser, adminName);
      onNotify(`Assigned ${staffUser.fullName} to teach ${course.title}.`, 'success');
      setAssignStaffUid('');
      await loadAssignments();
    } catch {
      onNotify('Could not assign staff to course.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveStaffCourse = async (assign: CourseStaffAssignment) => {
    try {
      await removeStaffFromCourse(assign.courseId, assign.staffUid);
      onNotify(`Removed ${assign.staffName} from ${assign.courseTitle}.`, 'info');
      await loadAssignments();
    } catch {
      onNotify('Could not remove staff assignment.', 'error');
    }
  };

  const filteredEnrollments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrollments.filter((e) => {
      if (!q) return true;
      return `${e.studentName} ${e.studentEmail} ${e.studentIdCode || ''} ${e.courseTitle} ${e.status}`
        .toLowerCase()
        .includes(q);
    });
  }, [enrollments, search]);

  const studentUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => u.role !== 'super_admin')
      .filter((u) => {
        if (!q) return true;
        return `${u.fullName} ${u.email} ${u.studentId || ''} ${u.role}`
          .toLowerCase()
          .includes(q);
      });
  }, [users, search]);

  const handleSyncAllPeers = async () => {
    setSyncingPeers(true);
    try {
      let count = 0;
      for (const enr of enrollments) {
        if (enr.status === 'approved' && !enr.accessRestricted) {
          await syncCoursePeer(enr, 'approved');
          count++;
        }
      }
      onNotify(`Synced ${count} approved student peer record(s) across course cohorts.`, 'success');
      await onRefresh();
    } catch {
      onNotify('Could not sync peer directory records.', 'error');
    } finally {
      setSyncingPeers(false);
    }
  };

  const handleApproveEnrollment = async (enr: Enrollment) => {
    setBusyId(`app-${enr.id}`);
    try {
      const studentIdCode = enr.studentIdCode || generateStudentId();
      const studentUsername = enr.studentUsername || generateStudentUsername(enr.studentName);
      const tempAccessCode = enr.tempAccessCode || generateDefaultStudentPassword();
      const now = new Date().toISOString();

      await updateDoc(doc(db, 'enrollments', enr.id), {
        status: 'approved',
        feeVerified: true,
        studentIdCode,
        studentUsername,
        tempAccessCode,
        approvedBy: adminName,
        approvedAt: now,
        updatedAt: now,
      });

      await updateDoc(doc(db, 'users', enr.studentId), {
        role: 'student',
        studentId: studentIdCode,
        username: studentUsername,
        studentApproved: true,
        passwordChangeRequired: true,
        onboardingNotice: `Approved for ${enr.courseTitle}. Student ID: ${studentIdCode} | Username: ${studentUsername} | Access Code: ${tempAccessCode}.`,
        updatedAt: now,
      }).catch(() => null);

      const indexPayload = {
        email: enr.studentEmail.toLowerCase(),
        studentIdCode,
        userId: enr.studentId,
        role: 'student',
        updatedAt: now,
      };
      await setDoc(doc(db, 'usernameIndex', makeUsernameKey(studentUsername)), indexPayload);
      await setDoc(doc(db, 'usernameIndex', makeUsernameKey(studentIdCode)), indexPayload);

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

      onNotify(emailResult.sent ? `Approved ${enr.studentName} & emailed credentials!` : `Approved ${enr.studentName}! Credentials ready.`, 'success');
      await onRefresh();
    } catch {
      onNotify('Could not approve enrollment.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectEnrollment = async (enr: Enrollment) => {
    setBusyId(`rej-${enr.id}`);
    try {
      await updateDoc(doc(db, 'enrollments', enr.id), {
        status: 'rejected',
        updatedAt: new Date().toISOString(),
      });
      await removeCoursePeer(enr.courseId, enr.studentId);
      onNotify(`Rejected enrollment for ${enr.studentName}.`, 'info');
      await onRefresh();
    } catch {
      onNotify('Could not reject enrollment.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleIssueCertificate = async (enr: Enrollment, certType: 'completion' | 'participation') => {
    setBusyId(`cert-${certType}-${enr.id}`);
    try {
      const course = courses.find((c) => c.id === enr.courseId);
      const certId = makeSafeId('cert');
      const certNumber = generateCertificateNumber();
      const grade =
        certType === 'participation'
          ? 'Active Participant'
          : gradeFromScore(enr.examScore ?? 85).grade;
      const cert: Certificate = {
        id: certId,
        certificateNumber: certNumber,
        studentId: enr.studentId,
        studentIdCode: enr.studentIdCode || generateStudentId(),
        studentName: enr.studentName,
        courseId: enr.courseId,
        courseTitle: enr.courseTitle,
        certificateType: certType,
        duration: course?.duration || '8 Weeks',
        grade,
        issuedBy: adminName,
        issuedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'certificates', certId), cert);
      await updateDoc(doc(db, 'enrollments', enr.id), {
        certificateId: certId,
        updatedAt: new Date().toISOString(),
      });
      await downloadCertificatePdf(cert, settings);
      onNotify(`Issued & printed ${certType} certificate (${certNumber}) for ${enr.studentName}.`, 'success');
      await onRefresh();
    } catch {
      onNotify('Could not issue certificate.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handlePrintTranscript = async (enr: Enrollment) => {
    const course = courses.find((c) => c.id === enr.courseId);
    const matchedCert = certificates.find((c) => c.id === enr.certificateId || c.courseId === enr.courseId && c.studentId === enr.studentId);
    await downloadTranscriptPdf(enr, course, settings, matchedCert?.certificateNumber);
    onNotify(`Printed official transcript for ${enr.studentName}.`, 'success');
  };

  const executeDeleteEnrollment = async () => {
    if (!deleteEnrTarget) return;
    setDeleting(true);
    try {
      await removeCoursePeer(deleteEnrTarget.courseId, deleteEnrTarget.studentId);
      await deleteDoc(doc(db, 'enrollments', deleteEnrTarget.id));
      onNotify(`Deleted enrollment for ${deleteEnrTarget.studentName}.`, 'info');
      setDeleteEnrTarget(null);
      await onRefresh();
    } catch {
      onNotify('Could not delete enrollment.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const executeDeleteUserProfile = async () => {
    if (!deleteUserTarget) return;
    setDeleting(true);
    try {
      await deleteStudentProfileCascade(deleteUserTarget);
      onNotify(`Permanently deleted profile & student records for ${deleteUserTarget.fullName}.`, 'info');
      setDeleteUserTarget(null);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete student profile.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sample Reference Panel right inside Student Portal for Admin review/showcase */}
      <SampleCredentialsPanel
        courses={courses}
        settings={settings}
        onNotify={onNotify}
        title="Ready-Made Sample Certificate & Transcript (Reference)"
      />

      {/* Search & Peer Cohort Sync */}
      <div className="bg-white rounded-xl border border-zinc-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search students, IDs, emails, or courses..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 text-xs border border-zinc-300 rounded-lg"
          />
        </div>
        <button
          type="button"
          disabled={syncingPeers}
          onClick={handleSyncAllPeers}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncingPeers ? 'animate-spin' : ''}`} />
          Sync Same-Course Classmates
        </button>
      </div>

      {/* Assign Teaching Staff to Registered Courses */}
      <div className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-zinc-900">
            Assign Staff / Instructors to Courses
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            Students registered in a course can chat directly with every staff member assigned to that course.
          </p>
        </div>
        <form onSubmit={handleAssignStaffCourse} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={assignCourseId}
            onChange={(e) => setAssignCourseId(e.target.value)}
            className="px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
          <select
            required
            value={assignStaffUid}
            onChange={(e) => setAssignStaffUid(e.target.value)}
            className="px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
          >
            <option value="">Select staff / instructor...</option>
            {staffCandidates.map((u) => (
              <option key={u.uid} value={u.uid}>{u.fullName} ({u.role})</option>
            ))}
          </select>
          <button
            type="submit"
            disabled={busyId === 'assign-staff' || !assignStaffUid}
            className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
          >
            Assign to Course
          </button>
        </form>
        {staffAssignments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {staffAssignments.map((a) => (
              <span
                key={a.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F5F3FF] border border-[#DDD6FE] text-xs text-[#2E1065]"
              >
                <strong>{a.staffName}</strong>
                <span className="text-zinc-500">→ {a.courseTitle}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveStaffCourse(a)}
                  className="text-zinc-400 hover:text-red-600 cursor-pointer"
                  title="Remove assignment"
                >
                  <XCircle className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Enrollments, Certificates & Transcripts */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200">
          <h3 className="font-display text-base font-bold text-zinc-900">
            Student Enrollments, Transcripts &amp; Certificates ({filteredEnrollments.length})
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            Approve registrations, issue &amp; print Completion/Participation certificates and transcripts, or delete applications directly from the Student Portal.
          </p>
        </div>
        <div className="divide-y divide-zinc-100">
          {filteredEnrollments.length === 0 ? (
            <p className="p-6 text-sm text-zinc-500 text-center">No matching enrollments found.</p>
          ) : (
            filteredEnrollments.map((enr) => (
              <div key={enr.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={statusTextStyle(enr.status)}>{formatStatusLabel(enr.status)}</span>
                    {enr.studentIdCode && (
                      <span className="font-mono text-[#4C1D95] font-semibold">ID: {enr.studentIdCode}</span>
                    )}
                    {enr.studentUsername && (
                      <span className="font-mono text-zinc-500">@{enr.studentUsername}</span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-zinc-900 mt-0.5">{enr.studentName}</p>
                  <p className="text-xs text-zinc-500">{enr.studentEmail} · {enr.courseTitle}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {enr.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={busyId === `app-${enr.id}`}
                      onClick={() => handleApproveEnrollment(enr)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                  )}
                  {enr.status !== 'rejected' && enr.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={busyId === `rej-${enr.id}`}
                      onClick={() => handleRejectEnrollment(enr)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-amber-300 text-amber-800 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  )}
                  {enr.status === 'approved' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handlePrintTranscript(enr)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#4C1D95] text-[#4C1D95] text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" /> Transcript
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `cert-completion-${enr.id}`}
                        onClick={() => handleIssueCertificate(enr, 'completion')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" /> Completion Cert
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `cert-participation-${enr.id}`}
                        onClick={() => handleIssueCertificate(enr, 'participation')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#C9A24B] text-[#1A0A3B] text-xs font-bold rounded-lg cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" /> Participation
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteEnrTarget(enr)}
                    title="Delete enrollment application"
                    className="p-1.5 border border-red-200 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Delete Any Student Profile & Details */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200">
          <h3 className="font-display text-base font-bold text-zinc-900">
            Student &amp; User Profiles ({studentUsers.length})
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            Permanently remove any student profile and their enrollment/cohort records anytime. Super Admin accounts are protected.
          </p>
        </div>
        <div className="divide-y divide-zinc-100">
          {studentUsers.map((u) => (
            <div key={u.uid} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-zinc-900">
                  {u.fullName}{' '}
                  <span className="text-[11px] font-medium uppercase px-2 py-0.5 rounded bg-zinc-100 text-zinc-600 ml-1">
                    {u.role}
                  </span>
                </p>
                <p className="text-xs text-zinc-500">
                  {u.email}
                  {u.studentId ? ` · ID: ${u.studentId}` : ''}
                  {u.username ? ` · @${u.username}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteUserTarget(u)}
                className="inline-flex items-center gap-1 px-3 py-1.5 border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold rounded-lg cursor-pointer self-start sm:self-center"
              >
                <UserX className="w-3.5 h-3.5" /> Delete Profile
              </button>
            </div>
          ))}
        </div>
      </div>

      <Modal
        open={Boolean(deleteEnrTarget)}
        onClose={() => setDeleteEnrTarget(null)}
        title="Delete Student Application?"
        subtitle={deleteEnrTarget?.studentName || ''}
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs text-zinc-700">
          <p>
            Remove <strong>{deleteEnrTarget?.studentName}</strong>&apos;s application for{' '}
            <strong>{deleteEnrTarget?.courseTitle}</strong> and revoke same-course cohort access?
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteEnrTarget(null)} className="px-4 py-2 border border-zinc-300 rounded-lg cursor-pointer">
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={executeDeleteEnrollment}
              className="px-4 py-2 bg-red-600 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {deleting ? 'Deleting...' : 'Delete Application'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteUserTarget)}
        onClose={() => setDeleteUserTarget(null)}
        title="Delete Student Profile Permanently?"
        subtitle={deleteUserTarget?.email || ''}
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs text-zinc-700">
          <p>
            This permanently deletes <strong>{deleteUserTarget?.fullName}</strong>&apos;s profile along with all of their enrollments, same-course cohort links, assignment submissions, and generated username index.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteUserTarget(null)} className="px-4 py-2 border border-zinc-300 rounded-lg cursor-pointer">
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={executeDeleteUserProfile}
              className="px-4 py-2 bg-red-600 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {deleting ? 'Deleting...' : 'Delete Profile Permanently'}
            </button>
          </div>
        </div>
      </Modal>

      <ApprovalCredentialsModal data={approvalCreds} onClose={() => setApprovalCreds(null)} />
    </div>
  );
};
