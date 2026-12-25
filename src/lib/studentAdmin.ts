import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { buildMailtoLink, makeUsernameKey } from './format';
import { Course, CoursePeer, CourseStaffAssignment, Enrollment, UserProfile } from '../types/pluracore';

export function makeCoursePeerId(courseId: string, uid: string): string {
  return `${courseId}__${uid}`;
}

export function makeCourseStaffId(courseId: string, staffUid: string): string {
  return `${courseId}__${staffUid}`;
}

export async function assignStaffToCourse(
  course: Pick<Course, 'id' | 'title'>,
  staffUser: Pick<UserProfile, 'uid' | 'fullName' | 'jobTitle' | 'department' | 'role'>,
  assignedBy?: string
): Promise<CourseStaffAssignment> {
  const id = makeCourseStaffId(course.id, staffUser.uid);
  const now = new Date().toISOString();
  const safeRole: CourseStaffAssignment['role'] =
    staffUser.role === 'super_admin' ||
    staffUser.role === 'management' ||
    staffUser.role === 'instructor'
      ? staffUser.role
      : 'staff';
  const record: CourseStaffAssignment = {
    id,
    courseId: course.id,
    courseTitle: course.title,
    staffUid: staffUser.uid,
    staffName: staffUser.fullName || 'Pluracore Instructor',
    staffTitle: staffUser.jobTitle || (safeRole === 'instructor' ? 'Academy Instructor' : 'Assigned Staff'),
    department: staffUser.department || 'Academy Operations',
    role: safeRole,
    active: true,
    assignedBy: assignedBy || '',
    assignedAt: now,
    updatedAt: now,
  };
  await setDoc(doc(db, 'courseStaffAssignments', id), record, { merge: true });
  return record;
}

export async function removeStaffFromCourse(courseId: string, staffUid: string): Promise<void> {
  if (!courseId || !staffUid) return;
  await deleteDoc(doc(db, 'courseStaffAssignments', makeCourseStaffId(courseId, staffUid))).catch(() => null);
}

export interface ApprovalEmailResult {
  sent: boolean;
  configured: boolean;
  subject: string;
  body: string;
  mailtoUrl: string;
  message: string;
}

export async function sendStudentApprovalEmail(params: {
  studentName: string;
  studentEmail: string;
  courseTitle: string;
  studentIdCode: string;
  studentUsername: string;
  defaultPassword: string;
  authToken?: string;
  officialEmail?: string;
}): Promise<ApprovalEmailResult> {
  const portalUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/#/student-portal`
      : 'https://pluracore.com/#/student-portal';

  const subject = `Admission Approved — Student Portal Credentials (${params.courseTitle})`;
  const body = [
    `Dear ${params.studentName},`,
    ``,
    `Congratulations! Your admission to ${params.courseTitle} at Pluracore Business Solutions Academy has been approved by Management.`,
    ``,
    `Your Student Portal Credentials:`,
    `- Student ID: ${params.studentIdCode}`,
    `- Username: ${params.studentUsername}`,
    `- Default Access Code / Temp Password: ${params.defaultPassword}`,
    `- Registered Email: ${params.studentEmail}`,
    `- Student Portal (inside Academy): ${portalUrl}`,
    ``,
    `How to Sign In:`,
    `Open the Academy Portal and select the "Student Portal" tab. You may sign in using your Registered Email, Student ID, or Username together with the password you created during registration.`,
    `Please keep your Default Access Code safe for student verification and academy desk requests. If you ever forget your login password, click "Forgot Password" on the sign-in screen to receive a password reset link.`,
    ``,
    `Inside your Student Portal, you can access:`,
    `- Your registered course modules, textbooks, live classes, quizzes & assignments`,
    `- Full Academy Digital Library`,
    `- Direct Messaging with fellow students taking your exact same course`,
    `- Direct Messaging with staff members/instructors assigned to teach your course`,
    ``,
    `Warm regards,`,
    `Pluracore Business Solutions Academy`,
    params.officialEmail ? `Official Desk: ${params.officialEmail}` : '',
  ]
    .filter((line) => line !== undefined)
    .join('\n')
    .trim();

  const mailtoUrl = buildMailtoLink(params.studentEmail, subject, body);

  if (!params.authToken) {
    return {
      sent: false,
      configured: false,
      subject,
      body,
      mailtoUrl,
      message: 'Credentials generated. Use "Open in Email App" or copy and send directly to the student.',
    };
  }

  try {
    const res = await fetch('/api/email/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.authToken}`,
      },
      body: JSON.stringify({
        to: params.studentEmail,
        subject,
        body,
        replyTo: params.officialEmail || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      return {
        sent: true,
        configured: true,
        subject,
        body,
        mailtoUrl,
        message: `Approval email sent automatically to ${params.studentEmail}.`,
      };
    }
    return {
      sent: false,
      configured: Boolean(data.configured),
      subject,
      body,
      mailtoUrl,
      message:
        data.message ||
        'Automated email dispatch is not yet configured. Use "Open in Email App" to send the credentials directly.',
    };
  } catch {
    return {
      sent: false,
      configured: false,
      subject,
      body,
      mailtoUrl,
      message: 'Could not reach the automated email endpoint. Use "Open in Email App" to deliver the credentials.',
    };
  }
}

export async function syncCoursePeer(
  enrollment: Pick<Enrollment, 'courseId' | 'courseTitle' | 'studentId' | 'studentName' | 'studentIdCode'>,
  status: CoursePeer['status'] = 'approved'
): Promise<void> {
  if (!enrollment.courseId || !enrollment.studentId) return;
  const peerId = makeCoursePeerId(enrollment.courseId, enrollment.studentId);
  const now = new Date().toISOString();
  const peerDoc: CoursePeer = {
    id: peerId,
    uid: enrollment.studentId,
    fullName: enrollment.studentName || 'Pluracore Student',
    studentIdCode: enrollment.studentIdCode || '',
    courseId: enrollment.courseId,
    courseTitle: enrollment.courseTitle || '',
    role: 'student',
    status,
    joinedAt: now,
    updatedAt: now,
  };
  await setDoc(doc(db, 'coursePeers', peerId), peerDoc, { merge: true });
}

export async function removeCoursePeer(courseId: string, uid: string): Promise<void> {
  if (!courseId || !uid) return;
  await deleteDoc(doc(db, 'coursePeers', makeCoursePeerId(courseId, uid))).catch(() => null);
}

/**
 * Permanently deletes a student/user profile and associated student enrollment/cohort records.
 * Never deletes a super_admin account.
 */
export async function deleteStudentProfileCascade(
  target: Pick<UserProfile, 'uid' | 'role' | 'username' | 'studentId'>
): Promise<{ removedEnrollments: number; removedPeers: number }> {
  if (!target.uid || target.role === 'super_admin') {
    throw new Error('Super Administrator accounts cannot be deleted.');
  }

  let removedEnrollments = 0;
  let removedPeers = 0;

  // 1. Delete matching enrollments
  const enrSnap = await getDocs(query(collection(db, 'enrollments'), where('studentId', '==', target.uid)));
  for (const d of enrSnap.docs) {
    const enr = d.data() as Enrollment;
    if (enr.studentUsername) {
      await deleteDoc(doc(db, 'usernameIndex', makeUsernameKey(enr.studentUsername))).catch(() => null);
    }
    if (enr.studentIdCode) {
      await deleteDoc(doc(db, 'usernameIndex', makeUsernameKey(enr.studentIdCode))).catch(() => null);
    }
    await deleteDoc(doc(db, 'enrollments', d.id)).catch(() => null);
    removedEnrollments++;
  }

  // 2. Delete matching coursePeers records
  const peerSnap = await getDocs(query(collection(db, 'coursePeers'), where('uid', '==', target.uid)));
  for (const d of peerSnap.docs) {
    await deleteDoc(doc(db, 'coursePeers', d.id)).catch(() => null);
    removedPeers++;
  }

  // 3. Delete matching assignment submissions
  const subSnap = await getDocs(query(collection(db, 'assignmentSubmissions'), where('studentId', '==', target.uid)));
  for (const d of subSnap.docs) {
    await deleteDoc(doc(db, 'assignmentSubmissions', d.id)).catch(() => null);
  }

  // 4. Delete username & Student ID indexes if stored on user profile
  if (target.username) {
    await deleteDoc(doc(db, 'usernameIndex', makeUsernameKey(target.username))).catch(() => null);
  }
  if (target.studentId) {
    await deleteDoc(doc(db, 'usernameIndex', makeUsernameKey(target.studentId))).catch(() => null);
  }

  // 5. Delete primary user profile document
  await deleteDoc(doc(db, 'users', target.uid));

  return { removedEnrollments, removedPeers };
}
