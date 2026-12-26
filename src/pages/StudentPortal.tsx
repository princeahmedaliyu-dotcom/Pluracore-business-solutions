import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Video,
  Award,
  MessageSquare,
  Send,
  GraduationCap,
  CheckCircle2,
  Lock,
  ExternalLink,
  LogOut,
  FileDown,
  Megaphone,
  ClipboardCheck,
  Trash2,
  Pin,
  KeyRound,
  FileSpreadsheet,
  ShieldCheck,
  Mail,
  Phone,
  Library,
  Users,
  Briefcase,
} from 'lucide-react';
import { updatePassword } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, makeSafeId, handleFirestoreError, OperationType } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { DEFAULT_BOOK_AUTHOR } from '../data/defaults';
import { formatDate, formatDateTime, safeExternalUrl } from '../lib/format';
import {
  downloadCertificatePdf,
  downloadCourseTextbookPdf,
  downloadTranscriptPdf,
} from '../lib/pdfGenerator';
import { formatStatusLabel, statusTextStyle } from '../components/BrandUI';
import { DirectContactDesk } from '../components/DirectContactDesk';
import { StudentLibrary } from '../components/StudentLibrary';
import { StudentAdminDesk } from '../components/StudentAdminDesk';
import {
  Announcement,
  Assignment,
  AssignmentSubmission,
  Certificate,
  ClassSchedule,
  CoursePeer,
  CourseStaffAssignment,
  DirectMessage,
  Enrollment,
  ForumPost,
  ForumReply,
  LibraryResource,
  UserProfile,
} from '../types/pluracore';

type Tab = 'courses' | 'library' | 'classmates' | 'classroom' | 'assignments' | 'quiz' | 'forum' | 'messages' | 'desk' | 'announcements' | 'certificates' | 'security' | 'admin';

interface StudentPortalProps {
  embedded?: boolean;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({ embedded = false }) => {
  const {
    profile,
    firebaseUser,
    authReady,
    openAuthModal,
    courses,
    settings,
    isManagement,
    isSuperAdmin,
    isStaff,
    isInstructor,
    sendPasswordReset,
    refreshPublicData,
    notify,
    logout,
    navigate,
  } = usePlatform();

  const [tab, setTab] = useState<Tab>('courses');
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [allEnrollments, setAllEnrollments] = useState<Enrollment[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allCertificates, setAllCertificates] = useState<Certificate[]>([]);
  const [peers, setPeers] = useState<CoursePeer[]>([]);
  const [assignedStaff, setAssignedStaff] = useState<CourseStaffAssignment[]>([]);
  const [libraryResources, setLibraryResources] = useState<LibraryResource[]>([]);
  const [classes, setClasses] = useState<ClassSchedule[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [replies, setReplies] = useState<ForumReply[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  const [newPost, setNewPost] = useState({ title: '', body: '', category: 'General Discussion', courseId: '' });
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [subDrafts, setSubDrafts] = useState<Record<string, { text: string; url: string }>>({});
  const [msgForm, setMsgForm] = useState<{
    channel: 'desk' | 'peer' | 'staff';
    courseId: string;
    courseTitle: string;
    recipientId: string;
    recipientName: string;
    subject: string;
    body: string;
  }>({
    channel: 'desk',
    courseId: '',
    courseTitle: '',
    recipientId: 'management-desk',
    recipientName: 'Academic Support Desk',
    subject: '',
    body: '',
  });
  const [generatingPdfId, setGeneratingPdfId] = useState<string | null>(null);
  const [quizCourseId, setQuizCourseId] = useState('');
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizScore, setQuizScore] = useState<{ correct: number; total: number; percent: number } | null>(null);
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [resetPhone, setResetPhone] = useState('');

  const loadAll = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const canAdmin = isManagement || isSuperAdmin;
      const [enrSnap, clsSnap, asgSnap, subSnap, certSnap, postSnap, repSnap, msgSnap, annSnap, libSnap] = await Promise.all([
        getDocs(query(collection(db, 'enrollments'), where('studentId', '==', firebaseUser.uid), limit(40))),
        getDocs(query(collection(db, 'classSchedules'), limit(40))),
        getDocs(query(collection(db, 'assignments'), limit(40))),
        getDocs(query(collection(db, 'assignmentSubmissions'), where('studentId', '==', firebaseUser.uid), limit(50))),
        getDocs(query(collection(db, 'certificates'), where('studentId', '==', firebaseUser.uid), limit(30))),
        getDocs(query(collection(db, 'forumPosts'), limit(80))),
        getDocs(query(collection(db, 'forumReplies'), limit(120))),
        canAdmin
          ? getDocs(query(collection(db, 'messages'), limit(100)))
          : getDocs(query(collection(db, 'messages'), where('participants', 'array-contains', firebaseUser.uid), limit(80))),
        getDocs(query(collection(db, 'announcements'), limit(40))),
        canAdmin
          ? getDocs(query(collection(db, 'libraryResources'), limit(100)))
          : getDocs(query(collection(db, 'libraryResources'), where('published', '==', true), limit(100))),
      ]);

      const myEnrs = enrSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Enrollment, 'id'>) }));
      setEnrollments(myEnrs);
      setClasses(clsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassSchedule, 'id'>) })));
      setAssignments(asgSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Assignment, 'id'>) })));
      setSubmissions(subSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentSubmission, 'id'>) })));
      setCertificates(certSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Certificate, 'id'>) })));
      setLibraryResources(
        libSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<LibraryResource, 'id'>) }))
          .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))
      );
      setPosts(
        postSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ForumPost, 'id'>) }))
          .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt.localeCompare(a.createdAt))
      );
      setReplies(repSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ForumReply, 'id'>) })));
      setMessages(
        msgSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DirectMessage, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setAnnouncements(
        annSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }))
          .filter((a) => a.audience === 'all' || a.audience === 'students')
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );

      // Load strictly same-course peers & assigned teaching staff (or all for Staff/Management/Super Admin)
      if (isStaff || canAdmin) {
        const [peerSnap, staffAssignSnap] = await Promise.all([
          getDocs(query(collection(db, 'coursePeers'), limit(200))).catch(() => null),
          getDocs(query(collection(db, 'courseStaffAssignments'), limit(200))).catch(() => null),
        ]);
        if (peerSnap) {
          setPeers(peerSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CoursePeer, 'id'>) })));
        }
        if (staffAssignSnap) {
          setAssignedStaff(
            staffAssignSnap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<CourseStaffAssignment, 'id'>) }))
              .filter((a) => a.active)
          );
        }
      } else {
        const activeCourseIds = Array.from(
          new Set(myEnrs.filter((e) => e.status === 'approved' && !e.accessRestricted).map((e) => e.courseId))
        );
        const peerResults: CoursePeer[] = [];
        const staffResults: CourseStaffAssignment[] = [];
        for (const cid of activeCourseIds) {
          try {
            const ps = await getDocs(query(collection(db, 'coursePeers'), where('courseId', '==', cid), limit(100)));
            ps.docs.forEach((d) => {
              const data = { id: d.id, ...(d.data() as Omit<CoursePeer, 'id'>) };
              if (data.status === 'approved') peerResults.push(data);
            });
          } catch {
            // Peer doc may not exist yet for legacy enrollments before Admin sync
          }
          try {
            const ss = await getDocs(
              query(
                collection(db, 'courseStaffAssignments'),
                where('courseId', '==', cid),
                where('active', '==', true),
                limit(50)
              )
            );
            ss.docs.forEach((d) => {
              staffResults.push({ id: d.id, ...(d.data() as Omit<CourseStaffAssignment, 'id'>) });
            });
          } catch {
            // Assigned staff may not be set for this course yet
          }
        }
        setPeers(peerResults);
        setAssignedStaff(staffResults);
      }

      if (canAdmin) {
        const [allEnrS, allUsrS, allCertS] = await Promise.all([
          getDocs(query(collection(db, 'enrollments'), limit(150))).catch((err) => {
            handleFirestoreError(err, OperationType.LIST, 'enrollments', true);
            return null;
          }),
          getDocs(query(collection(db, 'users'), limit(150))).catch((err) => {
            handleFirestoreError(err, OperationType.LIST, 'users', true);
            return null;
          }),
          getDocs(query(collection(db, 'certificates'), limit(150))).catch((err) => {
            handleFirestoreError(err, OperationType.LIST, 'certificates', true);
            return null;
          }),
        ]);
        if (allEnrS) {
          setAllEnrollments(
            allEnrS.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Enrollment, 'id'>) }))
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        }
        if (allUsrS) {
          setAllUsers(allUsrS.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id })));
        }
        if (allCertS) {
          setAllCertificates(allCertS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Certificate, 'id'>) })));
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'student-portal', true);
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, isManagement, isSuperAdmin, isStaff]);

  useEffect(() => {
    if (authReady && firebaseUser) {
      loadAll();
    } else if (authReady) {
      setLoading(false);
    }
  }, [authReady, firebaseUser, loadAll]);

  if (!authReady) {
    return <div className="p-16 text-center text-sm text-zinc-500">Loading Student Portal...</div>;
  }

  if (!firebaseUser || !profile) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <GraduationCap className="w-10 h-10 text-[#4C1D95] mx-auto mb-3" />
        <h2 className="font-display text-2xl font-bold text-zinc-900">Approved Student Portal</h2>
        <p className="text-sm text-zinc-600 mt-2 mb-6">
          This portal is strictly for <strong>Approved Students</strong> who have received a generated Student ID and password from Management (plus assigned Staff &amp; Super Admin). Sign in below to access the full course library, same-course classmates chat, live classes, transcripts, and certificates.
        </p>
        <div className="flex flex-wrap gap-3 justify-center">
          <button
            onClick={() => openAuthModal('student', 'login')}
            className="px-6 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Approved Student Sign In
          </button>
          <button
            onClick={() => navigate('academy')}
            className="px-5 py-2.5 border border-zinc-300 text-zinc-700 text-sm font-semibold rounded-lg hover:bg-zinc-50 cursor-pointer"
          >
            Open Academy Portal (Apply)
          </button>
        </div>
      </div>
    );
  }

  const isEnrollmentRestricted = (enr: Enrollment): boolean => {
    const course = courses.find((c) => c.id === enr.courseId);
    return Boolean(enr.accessRestricted || course?.restricted);
  };

  const getRestrictionReason = (enr: Enrollment): string => {
    const course = courses.find((c) => c.id === enr.courseId);
    return (
      enr.restrictionReason?.trim() ||
      course?.restrictionReason?.trim() ||
      'Access to this subject is temporarily restricted by Management. Please contact Pluracore Admissions or Support for assistance.'
    );
  };

  const approvedCourseIds = new Set(
    isStaff
      ? courses.map((c) => c.id)
      : enrollments
          .filter((e) => e.status === 'approved' && !isEnrollmentRestricted(e))
          .map((e) => e.courseId)
  );

  const toggleModule = async (enr: Enrollment, moduleId: string) => {
    if (enr.status !== 'approved' || isEnrollmentRestricted(enr)) return;
    const course = courses.find((c) => c.id === enr.courseId);
    const total = course?.modules.length || 10;
    const current = new Set(enr.completedModules || []);
    if (current.has(moduleId)) current.delete(moduleId);
    else current.add(moduleId);
    const nextArr = Array.from(current);
    const pct = Math.min(100, Math.round((nextArr.length / total) * 100));
    await updateDoc(doc(db, 'enrollments', enr.id), {
      completedModules: nextArr,
      progressPercent: pct,
      updatedAt: new Date().toISOString(),
    });
    loadAll();
  };

  const handleDownloadTextbook = async (courseId: string) => {
    const course = courses.find((c) => c.id === courseId);
    if (!course) return;
    const matchingEnr = enrollments.find((e) => e.courseId === courseId);
    if (course.restricted || (matchingEnr && isEnrollmentRestricted(matchingEnr))) {
      notify('This subject is currently restricted by Management.', 'error');
      return;
    }
    if (course.customPdfUrl) {
      window.open(safeExternalUrl(course.customPdfUrl), '_blank', 'noopener,noreferrer');
      return;
    }
    setGeneratingPdfId(courseId);
    try {
      downloadCourseTextbookPdf(course, settings);
      notify(`Downloaded ${course.title} (${course.textbookPages}-page PDF textbook).`, 'success');
    } finally {
      setGeneratingPdfId(null);
    }
  };

  const createPost = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCourseId = newPost.courseId || approvedCourses[0]?.id || '';
    const id = makeSafeId('post');
    await setDoc(doc(db, 'forumPosts', id), {
      authorId: firebaseUser.uid,
      authorName: profile.fullName,
      authorRole: profile.role,
      courseId: targetCourseId,
      category: newPost.category,
      title: newPost.title.trim(),
      body: newPost.body.trim(),
      replyCount: 0,
      pinned: false,
      createdAt: new Date().toISOString(),
    });
    setNewPost({ title: '', body: '', category: 'General Discussion', courseId: targetCourseId });
    notify('Discussion posted to your course forum.', 'success');
    loadAll();
  };

  const submitReply = async (postId: string) => {
    const text = (replyDrafts[postId] || '').trim();
    if (!text) return;
    const rid = makeSafeId('rep');
    await setDoc(doc(db, 'forumReplies', rid), {
      postId,
      authorId: firebaseUser.uid,
      authorName: profile.fullName,
      authorRole: profile.role,
      body: text,
      createdAt: new Date().toISOString(),
    });
    await updateDoc(doc(db, 'forumPosts', postId), { replyCount: increment(1) });
    setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
    loadAll();
  };

  const approvedCourses = courses.filter((c) => approvedCourseIds.has(c.id));
  const selectedQuizCourse = approvedCourses.find((c) => c.id === quizCourseId) || approvedCourses[0];

  const quizQuestions = selectedQuizCourse
    ? [
        {
          q: `What is the primary learning goal of Chapter 1 ("${selectedQuizCourse.modules[0]?.title || 'Foundations'}")?`,
          options: [
            selectedQuizCourse.modules[0]?.summary || 'Establish core principles and clear project framing.',
            'Skip scoping and begin delivery without documentation.',
            'Ignore quality standards until after client handover.',
          ],
          answer: 0,
        },
        {
          q: `Which approach best aligns with Pluracore standards during ${selectedQuizCourse.title}?`,
          options: [
            'Ad-hoc changes without version tracking.',
            'Documented SOPs, structured QA checks, and measurable objectives.',
            'Delivering untested drafts directly to stakeholders.',
          ],
          answer: 1,
        },
        {
          q: `What key deliverable proves end-to-end mastery for your certificate in ${selectedQuizCourse.title}?`,
          options: [
            'Reading only the cover page of the textbook.',
            'Signing into the portal once.',
            'A documented Capstone Project reviewed against the grading rubric.',
          ],
          answer: 2,
        },
        {
          q: `How should you handle complex concepts covered in "${selectedQuizCourse.modules[4]?.title || 'Applied Practice'}"?`,
          options: [
            'Replicate the guided tutorial actively, discuss in the forum, and submit the lab exercise.',
            'Memorize acronyms without hands-on practice.',
            'Avoid asking instructors questions in live classes.',
          ],
          answer: 0,
        },
        {
          q: 'Which standing classification corresponds to 85%–100% on the Pluracore rubric?',
          options: ['Pass', 'Merit', 'Distinction'],
          answer: 2,
        },
      ]
    : [];

  const myPeers = peers.filter((p) => {
    if (isStaff || isManagement || isSuperAdmin) return true;
    return p.status === 'approved' && approvedCourseIds.has(p.courseId) && p.uid !== firebaseUser.uid;
  });

  const myAssignedStaff = assignedStaff.filter((a) => {
    if (isStaff || isManagement || isSuperAdmin) return a.active;
    return a.active && approvedCourseIds.has(a.courseId);
  });

  const visibleForumPosts = posts.filter((post) => {
    if (isStaff || isManagement || isSuperAdmin) return true;
    if (!post.courseId) return true;
    return approvedCourseIds.has(post.courseId);
  });

  const recipientOptions: Array<{ id: string; name: string }> = [
    { id: 'management-desk', name: 'Academic Support Desk' },
    ...approvedCourses.map((c) => ({
      id: c.instructorId || 'management-desk',
      name: `${c.instructorName} (${c.title})`,
    })),
  ];

  const handleSubmitAssignment = async (assignment: Assignment) => {
    const draft = subDrafts[assignment.id];
    const text = (draft?.text || '').trim();
    if (!text) {
      notify('Please enter your assignment answer or summary before submitting.', 'error');
      return;
    }
    const existingSub = submissions.find((s) => s.assignmentId === assignment.id);
    const id = existingSub?.id || makeSafeId('sub');
    const now = new Date().toISOString();
    try {
      if (existingSub && existingSub.status === 'submitted') {
        await updateDoc(doc(db, 'assignmentSubmissions', id), {
          submissionText: text,
          attachmentUrl: (draft?.url || '').trim(),
          submittedAt: now,
        });
      } else {
        await setDoc(doc(db, 'assignmentSubmissions', id), {
          assignmentId: assignment.id,
          assignmentTitle: assignment.title,
          courseId: assignment.courseId,
          studentId: firebaseUser.uid,
          studentName: profile.fullName,
          studentEmail: profile.email,
          submissionText: text,
          attachmentUrl: (draft?.url || '').trim(),
          status: 'submitted',
          submittedAt: now,
        });
      }
      setSubDrafts((prev) => ({ ...prev, [assignment.id]: { text: '', url: '' } }));
      notify('Assignment submitted successfully.', 'success');
      loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'assignmentSubmissions', true);
      notify('Could not submit assignment.', 'error');
    }
  };

  const togglePinPost = async (post: ForumPost) => {
    if (!isManagement && !isStaff) return;
    await updateDoc(doc(db, 'forumPosts', post.id), { pinned: !post.pinned });
    loadAll();
  };

  const handleDeletePost = async (post: ForumPost) => {
    if (post.authorId !== firebaseUser.uid && !isManagement && !isStaff) return;
    await deleteDoc(doc(db, 'forumPosts', post.id));
    notify('Forum post deleted.', 'info');
    loadAll();
  };

  const handleDeleteReply = async (reply: ForumReply) => {
    if (reply.authorId !== firebaseUser.uid && !isManagement && !isStaff) return;
    await deleteDoc(doc(db, 'forumReplies', reply.id));
    await updateDoc(doc(db, 'forumPosts', reply.postId), { replyCount: increment(-1) });
    loadAll();
  };

  const sendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgForm.subject.trim() || !msgForm.body.trim()) return;
    if (msgForm.channel === 'peer' && (!msgForm.recipientId || !msgForm.courseId)) {
      notify('Select a classmate from one of your approved courses.', 'error');
      return;
    }
    if (msgForm.channel === 'staff' && (!msgForm.recipientId || !msgForm.courseId)) {
      notify('Select a staff member / instructor assigned to your course.', 'error');
      return;
    }
    const id = makeSafeId('msg');
    const participants =
      msgForm.channel === 'peer' || msgForm.channel === 'staff'
        ? Array.from(new Set([firebaseUser.uid, msgForm.recipientId]))
        : Array.from(new Set([firebaseUser.uid, msgForm.recipientId, 'management-desk']));
    try {
      await setDoc(doc(db, 'messages', id), {
        senderId: firebaseUser.uid,
        senderName: profile.fullName,
        recipientId: msgForm.recipientId,
        recipientName: msgForm.recipientName,
        participants,
        channel: msgForm.channel,
        ...(msgForm.channel === 'peer' || msgForm.channel === 'staff'
          ? { courseId: msgForm.courseId, courseTitle: msgForm.courseTitle }
          : {}),
        subject: msgForm.subject.trim(),
        body: msgForm.body.trim(),
        read: false,
        createdAt: new Date().toISOString(),
      });
      setMsgForm((prev) => ({ ...prev, subject: '', body: '' }));
      notify(
        msgForm.channel === 'peer'
          ? `Direct message sent to classmate ${msgForm.recipientName}.`
          : msgForm.channel === 'staff'
          ? `Direct message sent to assigned instructor ${msgForm.recipientName}.`
          : 'Message sent to the Academy Desk.',
        'success'
      );
      loadAll();
    } catch {
      notify(
        msgForm.channel === 'peer'
          ? 'Peer messaging is restricted to approved students taking the same course.'
          : msgForm.channel === 'staff'
          ? 'Staff messaging is limited to instructors explicitly assigned to your approved course.'
          : 'Could not send message. Please try again.',
        'error'
      );
    }
  };

  const gradeQuiz = () => {
    if (!quizQuestions.length) return;
    let correct = 0;
    quizQuestions.forEach((q, idx) => {
      if (quizAnswers[idx] === q.answer) correct++;
    });
    const percent = Math.round((correct / quizQuestions.length) * 100);
    setQuizScore({ correct, total: quizQuestions.length, percent });
    notify(`Self-assessment completed: ${correct}/${quizQuestions.length} (${percent}%).`, percent >= 60 ? 'success' : 'info');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd.length < 6) {
      notify('New password must be at least 6 characters long.', 'error');
      return;
    }
    if (newPwd !== confirmPwd) {
      notify('Passwords do not match.', 'error');
      return;
    }
    if (!auth.currentUser) return;
    setPwdBusy(true);
    try {
      await updatePassword(auth.currentUser, newPwd);
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        passwordChangeRequired: false,
        updatedAt: new Date().toISOString(),
      });
      setNewPwd('');
      setConfirmPwd('');
      notify('Your portal password has been updated successfully.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('requires-recent-login')) {
        notify('For security, please sign out and sign back in (or use Email Reset below) before changing your password.', 'error');
      } else {
        notify('Could not update password. Try the Email Password Reset button below.', 'error');
      }
    } finally {
      setPwdBusy(false);
    }
  };

  const handlePhoneAssistedReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const phoneNum = (resetPhone || profile.phone || '').trim();
    if (!phoneNum) {
      notify('Enter your registered phone number so Management can verify and assist.', 'error');
      return;
    }
    const id = makeSafeId('tkt');
    await setDoc(doc(db, 'supportTickets', id), {
      userId: firebaseUser.uid,
      name: profile.fullName,
      email: profile.email,
      phone: phoneNum,
      category: 'Student Password Reset',
      subject: `Phone-Verified Password Reset — ${profile.studentId || profile.email}`,
      message: `Student requested a phone/WhatsApp-assisted password reset. Registered phone: ${phoneNum}, Student ID: ${profile.studentId || 'N/A'}, Username: ${profile.username || 'N/A'}.`,
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    setResetPhone('');
    notify('Password reset request sent to Management with your registered phone number.', 'success');
  };

  const handleDownloadTranscript = async (enr: Enrollment) => {
    if (isEnrollmentRestricted(enr)) {
      notify('Access to this subject transcript is currently restricted by Management.', 'error');
      return;
    }
    const course = courses.find((c) => c.id === enr.courseId);
    const matchedCert = certificates.find((c) => c.id === enr.certificateId || c.courseId === enr.courseId);
    await downloadTranscriptPdf(enr, course, settings, matchedCert?.certificateNumber);
    notify(`Downloaded official transcript for ${enr.courseTitle}.`, 'success');
  };

  const isApprovedStudent =
    Boolean(profile.studentId && profile.studentApproved === true) ||
    profile.studentApproved === true ||
    isManagement ||
    isSuperAdmin ||
    isStaff ||
    isInstructor ||
    approvedCourseIds.size > 0;

  if (!loading && !isApprovedStudent) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-2xl border border-amber-200 shadow-sm p-8 space-y-4">
          <Lock className="w-10 h-10 text-amber-600 mx-auto" />
          <h2 className="font-display text-2xl font-bold text-zinc-900">Approved Students Only</h2>
          <p className="text-sm text-zinc-600 leading-relaxed">
            Hello <strong>{profile.fullName}</strong>, your Academy account is active, but the standalone <strong>Approved Student Portal</strong> unlocks only after Management approves your application and issues your official <strong>Student ID</strong> and password.
          </p>
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 text-left space-y-1">
            <p className="font-bold">Next Steps:</p>
            <p>1. Submit your course fee &amp; payment proof in your Customer Portal (Orders).</p>
            <p>2. Management reviews your registration details and approves enrollment.</p>
            <p>3. You automatically receive your Student ID, username, and full library access here.</p>
          </div>
          <div className="flex flex-wrap gap-2.5 justify-center pt-2">
            <button
              type="button"
              onClick={() => navigate('academy')}
              className="px-5 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Return to Academy Portal
            </button>
            <button
              type="button"
              onClick={() => navigate('customer-portal')}
              className="px-4 py-2.5 border border-zinc-300 text-zinc-800 text-sm font-semibold rounded-lg hover:bg-zinc-50 cursor-pointer"
            >
              Check Orders &amp; Payment
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2.5 text-xs text-zinc-500 hover:text-zinc-800 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navTabs: Array<{ id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'courses', label: 'My Courses & Progress', icon: BookOpen },
    { id: 'library', label: 'Full Course Library', icon: Library },
    { id: 'classmates', label: 'Classmates & Staff', icon: Users },
    { id: 'classroom', label: 'Online Classroom', icon: Video },
    { id: 'assignments', label: 'Assignments', icon: CheckCircle2 },
    { id: 'quiz', label: 'Self-Assessment Quiz', icon: ClipboardCheck },
    { id: 'forum', label: 'Course Forum', icon: MessageSquare },
    { id: 'messages', label: 'Direct Messages', icon: Send },
    { id: 'desk', label: 'Email & WhatsApp Desk', icon: Mail },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'certificates', label: 'Certificates & Transcripts', icon: Award },
    { id: 'security', label: 'Security & Password', icon: KeyRound },
    ...(isManagement || isSuperAdmin ? [{ id: 'admin' as Tab, label: 'Admin Records & Samples', icon: ShieldCheck }] : []),
  ];

  return (
    <div className={embedded ? 'bg-[#FAFAFC] py-6' : 'bg-[#FAFAFC] min-h-[82vh] py-8'}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#2E1065] text-white rounded-xl p-6 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#E5C97B]">Approved Student Portal · Separate from Academy Admissions</p>
            <h2 className="font-display text-2xl font-bold mt-0.5">{profile.fullName}</h2>
            <p className="text-xs text-zinc-300 mt-0.5">
              {approvedCourseIds.size} approved course(s) · {myAssignedStaff.length} assigned instructor(s) · {certificates.length} certificate(s) · Book Author: {DEFAULT_BOOK_AUTHOR}
            </p>
            {(profile.studentId || profile.username) && (
              <p className="text-xs font-mono text-[#E5C97B] mt-1.5">
                {profile.studentId ? `Student ID: ${profile.studentId}` : ''}
                {profile.studentId && profile.username ? '  ·  ' : ''}
                {profile.username ? `Username: ${profile.username}` : ''}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => navigate('academy')}
              className="px-4 py-2 bg-white text-[#2E1065] text-xs font-semibold rounded-lg cursor-pointer"
            >
              Browse Courses
            </button>
            <button
              onClick={logout}
              className="px-3.5 py-2 border border-white/25 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>

        {isStaff && (
          <div className="mb-6 p-4 rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#2E1065]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5 text-[#4C1D95]" />
              <div>
                <p className="font-bold text-sm">Staff Management Mode Active</p>
                <p className="mt-0.5 text-zinc-700">
                  As registered Pluracore Staff, you have full preview access to all courses, textbooks, classroom sessions, and forum moderation. Open the Staff Portal to approve students, verify fees, grade exams, and issue certificates.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('staff-portal')}
                className="px-3.5 py-2 bg-[#4C1D95] text-white font-semibold rounded-lg cursor-pointer"
              >
                Manage Student Affairs
              </button>
              {isManagement && (
                <button
                  type="button"
                  onClick={() => navigate('management-portal')}
                  className="px-3.5 py-2 bg-white border border-[#4C1D95] text-[#4C1D95] font-semibold rounded-lg cursor-pointer"
                >
                  Management Portal
                </button>
              )}
            </div>
          </div>
        )}

        {!isApprovedStudent && (
          <div className="mb-6 p-6 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-amber-900">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5 text-amber-800" />
              <div>
                <p className="font-bold text-sm">This Portal Is Reserved for Approved Students</p>
                <p className="mt-1 leading-relaxed">
                  You become an official Approved Student (with Student ID, username, full digital library, same-course classmates messaging, live classes, and transcripts) after Management verifies your fee on the <strong>Academy Portal</strong>.
                </p>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={() => navigate('customer-portal')} className="px-3.5 py-2 bg-white border border-amber-300 text-amber-900 font-semibold rounded-lg cursor-pointer">
                Check Orders / Pay Fee
              </button>
              <button onClick={() => navigate('academy')} className="px-4 py-2 bg-[#4C1D95] text-white font-semibold rounded-lg cursor-pointer">
                Go to Academy Portal
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <aside className="lg:col-span-3 space-y-1">
            {navTabs.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium rounded-lg cursor-pointer ${
                    tab === t.id ? 'bg-[#4C1D95] text-white' : 'text-zinc-700 hover:bg-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </aside>

          <main className="lg:col-span-9 space-y-6">
            {loading ? (
              <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center text-sm text-zinc-500">
                Loading your classroom...
              </div>
            ) : (
              <>
                {tab === 'courses' && (
                  <div className="space-y-4">
                    {enrollments.length === 0 ? (
                      <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center">
                        <BookOpen className="w-9 h-9 text-zinc-300 mx-auto mb-3" />
                        <p className="text-sm font-medium text-zinc-800">No course applications yet.</p>
                        <p className="text-xs text-zinc-500 mt-1 mb-4">
                          Choose any course from Pluracore Digital Academy to apply and await Management approval.
                        </p>
                        <button
                          onClick={() => navigate('academy')}
                          className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Explore 20 Courses
                        </button>
                      </div>
                    ) : (
                      enrollments.map((enr) => {
                        const course = courses.find((c) => c.id === enr.courseId);
                        const approved = enr.status === 'approved';
                        const restricted = isEnrollmentRestricted(enr);
                        return (
                          <div key={enr.id} className={`bg-white rounded-xl border p-6 ${restricted ? 'border-amber-300' : 'border-zinc-200'}`}>
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className={`text-xs ${statusTextStyle(enr.status)}`}>
                                    {formatStatusLabel(enr.status)}
                                  </p>
                                  {restricted && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded bg-amber-100 text-amber-900 border border-amber-200">
                                      <Lock className="w-3 h-3" /> Restricted by Management
                                    </span>
                                  )}
                                </div>
                                <h2 className="font-display text-lg font-bold text-zinc-900 mt-0.5">
                                  {enr.courseTitle}
                                </h2>
                                {course && (
                                  <p className="text-xs text-zinc-500">
                                    Instructor: {course.instructorName} · {course.duration} · {course.textbookPages}-page PDF
                                  </p>
                                )}
                              </div>
                              {approved && !restricted ? (
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    disabled={generatingPdfId === enr.courseId}
                                    onClick={() => handleDownloadTextbook(enr.courseId)}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                                  >
                                    <FileDown className="w-4 h-4" />
                                    {generatingPdfId === enr.courseId ? 'Generating PDF...' : 'Download 50-Page Textbook'}
                                  </button>
                                  <button
                                    onClick={() => handleDownloadTranscript(enr)}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#4C1D95] text-[#4C1D95] bg-white text-xs font-semibold rounded-lg cursor-pointer"
                                  >
                                    <FileSpreadsheet className="w-4 h-4" /> Transcript PDF
                                  </button>
                                </div>
                              ) : restricted ? (
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
                                  <Lock className="w-3.5 h-3.5" /> Access Temporarily Restricted
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500 bg-zinc-100 px-3 py-2 rounded-lg">
                                  <Lock className="w-3.5 h-3.5" /> Unlocks upon Fee Verification &amp; Approval
                                </span>
                              )}
                            </div>

                            {restricted && (
                              <div className="mt-4 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-800" />
                                <div>
                                  <p className="font-bold">Subject Access Restricted by Management</p>
                                  <p className="mt-0.5 leading-relaxed">{getRestrictionReason(enr)}</p>
                                </div>
                              </div>
                            )}

                            {approved && !restricted && course && (
                              <div className="mt-5 pt-4 border-t border-zinc-100">
                                <div className="flex items-center justify-between text-xs mb-2">
                                  <span className="font-medium text-zinc-700">Learning Progress</span>
                                  <span className="font-mono font-bold text-[#4C1D95] tabular-nums">
                                    {enr.progressPercent}%
                                  </span>
                                </div>
                                <div className="w-full h-2 bg-zinc-100 rounded-full overflow-hidden mb-4">
                                  <div
                                    className="h-full bg-[#4C1D95] transition-all"
                                    style={{ width: `${enr.progressPercent}%` }}
                                  />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {course.modules.map((m, idx) => {
                                    const done = (enr.completedModules || []).includes(m.id);
                                    return (
                                      <button
                                        key={m.id}
                                        onClick={() => toggleModule(enr, m.id)}
                                        className={`text-left px-3 py-2 rounded-lg border text-xs flex items-center gap-2 cursor-pointer ${
                                          done
                                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                            : 'border-zinc-200 hover:bg-zinc-50 text-zinc-700'
                                        }`}
                                      >
                                        <CheckCircle2
                                          className={`w-4 h-4 shrink-0 ${done ? 'text-emerald-600' : 'text-zinc-300'}`}
                                        />
                                        <span className="truncate">Ch. {idx + 1}: {m.title}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {tab === 'classroom' && (
                  <div className="space-y-5">
                    <div className="bg-white rounded-xl border border-emerald-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-lg bg-[#15803D] text-white flex items-center justify-center shrink-0">
                          <Video className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-[#15803D] uppercase tracking-wider">Google Meet Video Classroom Ready</p>
                          <h2 className="font-display text-base font-bold text-zinc-900 mt-0.5">Join Live Classes Directly in Your Browser</h2>
                          <p className="text-xs text-zinc-600 mt-0.5">
                            No extra software required. Use the scheduled Google Meet links below—or join the permanent academy classroom room when your instructor starts a session.
                          </p>
                        </div>
                      </div>
                      {settings.defaultGoogleMeetUrl && isApprovedStudent ? (
                        <div className="flex flex-wrap gap-2 shrink-0">
                          <a
                            href={safeExternalUrl(settings.defaultGoogleMeetUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg"
                          >
                            Join Google Meet <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(settings.defaultGoogleMeetUrl || '');
                              notify('Google Meet classroom link copied.', 'success');
                            }}
                            className="px-3 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            Copy Link
                          </button>
                        </div>
                      ) : !isApprovedStudent ? (
                        <span className="text-xs font-semibold text-amber-700 shrink-0">
                          Unlocks after approval
                        </span>
                      ) : null}
                    </div>

                    <div className="bg-white rounded-xl border border-zinc-200 p-6">
                      <h2 className="font-display text-lg font-bold text-zinc-900 mb-4">
                        Scheduled Live Classes & Recordings
                      </h2>
                      {classes.filter((c) => approvedCourseIds.has(c.courseId)).length === 0 ? (
                        <p className="text-sm text-zinc-500">
                          Scheduled Google Meet, Jitsi, or Zoom live classes for your approved courses will appear here once published by your instructor or Management.
                        </p>
                      ) : (
                        <div className="divide-y divide-zinc-100">
                          {classes
                            .filter((c) => approvedCourseIds.has(c.courseId))
                            .map((cls) => (
                              <div key={cls.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                  <p className="text-xs font-semibold flex items-center gap-2">
                                    <span className={cls.platform === 'Google Meet' ? 'text-[#15803D]' : 'text-[#4C1D95]'}>
                                      {cls.platform}
                                    </span>
                                    <span className="text-zinc-400">·</span>
                                    <span className="text-zinc-600">{cls.courseTitle}</span>
                                  </p>
                                  <h3 className="text-sm font-bold text-zinc-900 mt-0.5">{cls.title}</h3>
                                  <p className="text-xs text-zinc-500">
                                    {formatDateTime(cls.scheduledAt)} · {cls.instructorName} · {cls.durationMinutes} min
                                  </p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  <a
                                    href={safeExternalUrl(cls.meetingUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-white text-xs font-semibold rounded-lg ${
                                      cls.platform === 'Google Meet'
                                        ? 'bg-[#15803D] hover:bg-[#166534]'
                                        : 'bg-[#4C1D95] hover:bg-[#3B0764]'
                                    }`}
                                  >
                                    {cls.platform === 'Google Meet' ? 'Join Google Meet' : 'Join Class'} <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(cls.meetingUrl);
                                      notify('Class meeting link copied.', 'success');
                                    }}
                                    className="px-3 py-2 border border-zinc-300 text-zinc-700 text-xs font-medium rounded-lg cursor-pointer"
                                  >
                                    Copy Link
                                  </button>
                                  {cls.recordedUrl && (
                                    <a
                                      href={safeExternalUrl(cls.recordedUrl)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-3.5 py-2 border border-zinc-300 text-xs font-medium rounded-lg"
                                    >
                                      Recording
                                    </a>
                                  )}
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {tab === 'assignments' && (
                  <div className="bg-white rounded-xl border border-zinc-200 p-6">
                    <h2 className="font-display text-lg font-bold text-zinc-900 mb-4">Assignments & Submissions</h2>
                    {assignments.filter((a) => approvedCourseIds.has(a.courseId)).length === 0 ? (
                      <p className="text-sm text-zinc-500">
                        No active assignments for your approved courses yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-zinc-200">
                        {assignments
                          .filter((a) => approvedCourseIds.has(a.courseId))
                          .map((a) => {
                            const sub = submissions.find((s) => s.assignmentId === a.id);
                            const draft = subDrafts[a.id] || { text: sub?.submissionText || '', url: sub?.attachmentUrl || '' };
                            return (
                              <div key={a.id} className="py-5 space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                  <div>
                                    <p className="text-xs text-[#4C1D95] font-medium">{a.courseTitle} · Due {formatDate(a.dueDate)}</p>
                                    <h3 className="text-sm font-bold text-zinc-900 mt-0.5">{a.title}</h3>
                                  </div>
                                  {sub && (
                                    <span className={`text-xs font-semibold ${sub.status === 'graded' ? 'text-emerald-700' : 'text-amber-700'}`}>
                                      {sub.status === 'graded' ? `Graded: ${sub.score ?? 0}%` : 'Submitted (Awaiting Grade)'}
                                    </span>
                                  )}
                                </div>
                                <p className="text-sm text-zinc-600">{a.instructions}</p>

                                {sub?.status === 'graded' ? (
                                  <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                                    <p><strong>Your Submission:</strong> {sub.submissionText}</p>
                                    {sub.feedback && <p><strong>Instructor Feedback:</strong> {sub.feedback}</p>}
                                  </div>
                                ) : (
                                  <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-3.5 space-y-2.5">
                                    <textarea
                                      rows={2}
                                      placeholder="Enter your solution summary or written answer..."
                                      value={draft.text}
                                      onChange={(e) => setSubDrafts((prev) => ({ ...prev, [a.id]: { ...draft, text: e.target.value } }))}
                                      className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                                    />
                                    <div className="flex flex-col sm:flex-row gap-2">
                                      <input
                                        type="url"
                                        placeholder="Optional Google Drive / GitHub / link to deliverable"
                                        value={draft.url}
                                        onChange={(e) => setSubDrafts((prev) => ({ ...prev, [a.id]: { ...draft, url: e.target.value } }))}
                                        className="flex-1 px-3 py-1.5 text-xs border border-zinc-300 rounded-lg bg-white"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleSubmitAssignment(a)}
                                        className="px-4 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                                      >
                                        {sub ? 'Update Submission' : 'Submit Assignment'}
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'quiz' && (
                  <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-lg font-bold text-zinc-900">Interactive Self-Assessment Quiz</h2>
                        <p className="text-xs text-zinc-500">Test your mastery before taking your final graded capstone evaluation.</p>
                      </div>
                      {approvedCourses.length > 0 && (
                        <select
                          value={selectedQuizCourse?.id || ''}
                          onChange={(e) => {
                            setQuizCourseId(e.target.value);
                            setQuizAnswers({});
                            setQuizScore(null);
                          }}
                          className="px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                        >
                          {approvedCourses.map((c) => (
                            <option key={c.id} value={c.id}>{c.title}</option>
                          ))}
                        </select>
                      )}
                    </div>
                    {approvedCourses.length === 0 ? (
                      <p className="text-sm text-zinc-500">Enroll and obtain Management approval for a course to unlock self-assessment quizzes.</p>
                    ) : (
                      <div className="space-y-4">
                        {quizQuestions.map((item, qIdx) => (
                          <div key={qIdx} className="p-4 rounded-lg border border-zinc-200 space-y-2.5">
                            <p className="text-sm font-semibold text-zinc-900">{qIdx + 1}. {item.q}</p>
                            <div className="space-y-1.5">
                              {item.options.map((opt, oIdx) => {
                                const picked = quizAnswers[qIdx] === oIdx;
                                const isRight = quizScore && oIdx === item.answer;
                                const isWrongPick = quizScore && picked && oIdx !== item.answer;
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    onClick={() => setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                                    className={`w-full text-left px-3 py-2 text-xs rounded-lg border cursor-pointer transition-colors ${
                                      isRight
                                        ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                                        : isWrongPick
                                        ? 'border-rose-400 bg-rose-50 text-rose-900'
                                        : picked
                                        ? 'border-[#4C1D95] bg-[#F5F3FF] text-[#2E1065] font-medium'
                                        : 'border-zinc-200 hover:bg-zinc-50 text-zinc-700'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                          <button
                            type="button"
                            onClick={gradeQuiz}
                            className="px-5 py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            Grade Self-Assessment
                          </button>
                          {quizScore && (
                            <p className="text-sm font-bold text-zinc-900 tabular-nums">
                              Score: {quizScore.correct}/{quizScore.total} ({quizScore.percent}%) — {quizScore.percent >= 80 ? 'Distinction Pace' : quizScore.percent >= 60 ? 'Ready to Progress' : 'Review Textbook Chapters'}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {tab === 'forum' && (
                  <div className="space-y-6">
                    <form onSubmit={createPost} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
                      <h2 className="font-display text-lg font-bold text-zinc-900">Start a Course Discussion</h2>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          required
                          placeholder="Discussion title"
                          value={newPost.title}
                          onChange={(e) => setNewPost({ ...newPost, title: e.target.value })}
                          className="sm:col-span-2 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                        <select
                          value={newPost.courseId || approvedCourses[0]?.id || ''}
                          onChange={(e) => setNewPost({ ...newPost, courseId: e.target.value })}
                          className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                        >
                          {approvedCourses.map((c) => (
                            <option key={c.id} value={c.id}>{c.title}</option>
                          ))}
                        </select>
                      </div>
                      <select
                        value={newPost.category}
                        onChange={(e) => setNewPost({ ...newPost, category: e.target.value })}
                        className="w-full sm:w-64 px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                      >
                        <option>General Discussion</option>
                        <option>Assignment Help</option>
                        <option>Project Feedback</option>
                        <option>Study Resources</option>
                      </select>
                      <textarea
                        required
                        rows={3}
                        placeholder="Share an idea, ask a question, or request peer feedback from classmates taking this course..."
                        value={newPost.body}
                        onChange={(e) => setNewPost({ ...newPost, body: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                      <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                        Post to Course Forum
                      </button>
                    </form>

                    <div className="space-y-4">
                      {visibleForumPosts.length === 0 ? (
                        <div className="bg-white rounded-xl border border-zinc-200 p-6 text-sm text-zinc-500">
                          No discussions for your approved course(s) yet. Start the first conversation above!
                        </div>
                      ) : (
                        visibleForumPosts.map((post) => {
                          const postReplies = replies.filter((r) => r.postId === post.id);
                          return (
                            <div key={post.id} className="bg-white rounded-xl border border-zinc-200 p-5 space-y-3">
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <p className="text-xs text-zinc-500">
                                    {post.pinned ? 'Pinned · ' : ''}{post.category} · {post.authorName} · {formatDate(post.createdAt)}
                                  </p>
                                  <h3 className="font-display text-base font-bold text-zinc-900 mt-0.5">{post.title}</h3>
                                  <p className="text-sm text-zinc-700 mt-1.5 whitespace-pre-line">{post.body}</p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {(isManagement || isStaff || isInstructor) && (
                                    <button
                                      type="button"
                                      onClick={() => togglePinPost(post)}
                                      title={post.pinned ? 'Unpin' : 'Pin post'}
                                      className="p-1.5 text-zinc-400 hover:text-[#4C1D95] cursor-pointer"
                                    >
                                      <Pin className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {(post.authorId === firebaseUser.uid || isManagement || isStaff) && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePost(post)}
                                      title="Delete post"
                                      className="p-1.5 text-zinc-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                              {postReplies.length > 0 && (
                                <div className="pt-3 border-t border-zinc-100 space-y-2">
                                  {postReplies.map((r) => (
                                    <div key={r.id} className="p-3 rounded-lg bg-zinc-50 text-xs flex items-start justify-between gap-2">
                                      <div>
                                        <span className="font-semibold text-zinc-900">{r.authorName}:</span>{' '}
                                        <span className="text-zinc-700">{r.body}</span>
                                      </div>
                                      {(r.authorId === firebaseUser.uid || isManagement || isStaff) && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteReply(r)}
                                          className="text-zinc-400 hover:text-rose-600 cursor-pointer shrink-0"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                              <div className="flex gap-2 pt-2">
                                <input
                                  type="text"
                                  placeholder="Write a reply..."
                                  value={replyDrafts[post.id] || ''}
                                  onChange={(e) => setReplyDrafts({ ...replyDrafts, [post.id]: e.target.value })}
                                  className="flex-1 px-3 py-1.5 text-xs border border-zinc-300 rounded-lg"
                                />
                                <button
                                  type="button"
                                  onClick={() => submitReply(post.id)}
                                  className="px-3 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                                >
                                  Reply
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {tab === 'classmates' && (
                  <div className="space-y-6">
                    {/* Assigned Teaching Staff */}
                    <div className="space-y-4">
                      <div className="bg-white rounded-xl border border-[#DDD6FE] p-5">
                        <h2 className="font-display text-lg font-bold text-[#2E1065] flex items-center gap-2">
                          <Briefcase className="w-5 h-5 text-[#4C1D95]" />
                          {isStaff || isManagement || isSuperAdmin ? 'All Assigned Teaching Staff' : 'My Assigned Teaching Staff & Instructors'}
                        </h2>
                        <p className="text-xs text-zinc-600 mt-1">
                          Chat directly with the staff members and instructors Management has assigned to teach your registered course(s).
                        </p>
                      </div>

                      {myAssignedStaff.length === 0 ? (
                        <div className="bg-white rounded-xl border border-zinc-200 p-6 text-center text-xs text-zinc-500">
                          No teaching staff have been assigned to your course yet. Once Management assigns instructors, they will appear here with direct chat access.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {myAssignedStaff.map((staff) => (
                            <div key={staff.id} className="bg-white rounded-xl border border-[#DDD6FE] p-4 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-zinc-900 truncate">{staff.staffName}</p>
                                <p className="text-xs text-[#4C1D95] font-medium truncate">
                                  {staff.staffTitle || staff.role} · {staff.courseTitle}
                                </p>
                                {staff.department && (
                                  <p className="text-[11px] text-zinc-500 mt-0.5 truncate">{staff.department}</p>
                                )}
                              </div>
                              {staff.staffUid !== firebaseUser.uid && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMsgForm({
                                      channel: 'staff',
                                      courseId: staff.courseId,
                                      courseTitle: staff.courseTitle,
                                      recipientId: staff.staffUid,
                                      recipientName: `${staff.staffName} (${staff.courseTitle})`,
                                      subject: `Question on ${staff.courseTitle}`,
                                      body: '',
                                    });
                                    setTab('messages');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0"
                                >
                                  <Send className="w-3.5 h-3.5" /> Message Staff
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Same-Course Classmates */}
                    <div className="space-y-4">
                      <div className="bg-white rounded-xl border border-zinc-200 p-5">
                        <h2 className="font-display text-lg font-bold text-zinc-900">
                          {isStaff || isManagement || isSuperAdmin ? 'All Course Cohorts & Classmates' : 'My Same-Course Classmates'}
                        </h2>
                        <p className="text-xs text-zinc-500 mt-1">
                          Privacy enforced: students can only see and direct-message fellow approved students taking the <strong>same course</strong>. Contact details (email, phone, NIN) remain completely private.
                        </p>
                      </div>

                      {myPeers.length === 0 ? (
                        <div className="bg-white rounded-xl border border-zinc-200 p-8 text-center text-sm text-zinc-500">
                          No classmates appear in your course cohort yet. Once Management approves fellow students in your course, they will appear here automatically.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {myPeers.map((peer) => (
                            <div key={peer.id} className="bg-white rounded-xl border border-zinc-200 p-4 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-zinc-900 truncate">{peer.fullName}</p>
                                <p className="text-xs text-[#4C1D95] font-medium truncate">{peer.courseTitle}</p>
                                {peer.studentIdCode && (
                                  <p className="text-[11px] font-mono text-zinc-500 mt-0.5">ID: {peer.studentIdCode}</p>
                                )}
                              </div>
                              {peer.uid !== firebaseUser.uid && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMsgForm({
                                      channel: 'peer',
                                      courseId: peer.courseId,
                                      courseTitle: peer.courseTitle,
                                      recipientId: peer.uid,
                                      recipientName: `${peer.fullName} (${peer.courseTitle})`,
                                      subject: `Hello from ${peer.courseTitle}`,
                                      body: '',
                                    });
                                    setTab('messages');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0"
                                >
                                  <Send className="w-3.5 h-3.5" /> Message
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {tab === 'messages' && (
                  <div className="space-y-6">
                    <form onSubmit={sendDirectMessage} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3.5">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                        <h2 className="font-display text-lg font-bold text-zinc-900">Direct Messaging</h2>
                        <div className="flex flex-wrap gap-1 p-1 bg-zinc-100 rounded-lg text-xs font-semibold">
                          <button
                            type="button"
                            onClick={() => {
                              const firstStaff = myAssignedStaff.find((s) => s.staffUid !== firebaseUser.uid);
                              setMsgForm((prev) => ({
                                ...prev,
                                channel: 'staff',
                                courseId: firstStaff?.courseId || '',
                                courseTitle: firstStaff?.courseTitle || '',
                                recipientId: firstStaff?.staffUid || '',
                                recipientName: firstStaff ? `${firstStaff.staffName} (${firstStaff.courseTitle})` : '',
                              }));
                            }}
                            className={`px-3 py-1 rounded cursor-pointer ${
                              msgForm.channel === 'staff' ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
                            }`}
                          >
                            Assigned Staff ({myAssignedStaff.filter((s) => s.staffUid !== firebaseUser.uid).length})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const firstPeer = myPeers.find((p) => p.uid !== firebaseUser.uid);
                              setMsgForm((prev) => ({
                                ...prev,
                                channel: 'peer',
                                courseId: firstPeer?.courseId || '',
                                courseTitle: firstPeer?.courseTitle || '',
                                recipientId: firstPeer?.uid || '',
                                recipientName: firstPeer ? `${firstPeer.fullName} (${firstPeer.courseTitle})` : '',
                              }));
                            }}
                            className={`px-3 py-1 rounded cursor-pointer ${
                              msgForm.channel === 'peer' ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
                            }`}
                          >
                            Same-Course Classmates ({myPeers.filter((p) => p.uid !== firebaseUser.uid).length})
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setMsgForm((prev) => ({
                                ...prev,
                                channel: 'desk',
                                courseId: '',
                                courseTitle: '',
                                recipientId: 'management-desk',
                                recipientName: 'Academic Support Desk',
                              }))
                            }
                            className={`px-3 py-1 rounded cursor-pointer ${
                              msgForm.channel === 'desk' ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
                            }`}
                          >
                            Academy Desk
                          </button>
                        </div>
                      </div>

                      {msgForm.channel === 'desk' ? (
                        <select
                          value={msgForm.recipientName}
                          onChange={(e) => {
                            const picked = recipientOptions.find((o) => o.name === e.target.value) || recipientOptions[0];
                            setMsgForm({ ...msgForm, recipientId: picked.id, recipientName: picked.name });
                          }}
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                        >
                          {recipientOptions.map((o, idx) => (
                            <option key={`${o.id}-${idx}`} value={o.name}>{o.name}</option>
                          ))}
                        </select>
                      ) : msgForm.channel === 'staff' ? (
                        <select
                          required
                          value={msgForm.recipientId ? `${msgForm.courseId}__${msgForm.recipientId}` : ''}
                          onChange={(e) => {
                            const [cid, uid] = e.target.value.split('__');
                            const picked = myAssignedStaff.find((s) => s.courseId === cid && s.staffUid === uid);
                            if (picked) {
                              setMsgForm({
                                ...msgForm,
                                courseId: picked.courseId,
                                courseTitle: picked.courseTitle,
                                recipientId: picked.staffUid,
                                recipientName: `${picked.staffName} (${picked.courseTitle})`,
                              });
                            }
                          }}
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                        >
                          <option value="">Select an instructor / staff assigned to your course...</option>
                          {myAssignedStaff
                            .filter((s) => s.staffUid !== firebaseUser.uid)
                            .map((s) => (
                              <option key={s.id} value={`${s.courseId}__${s.staffUid}`}>
                                {s.staffName} ({s.staffTitle || s.role}) — {s.courseTitle}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <select
                          required
                          value={msgForm.recipientId ? `${msgForm.courseId}__${msgForm.recipientId}` : ''}
                          onChange={(e) => {
                            const [cid, uid] = e.target.value.split('__');
                            const picked = myPeers.find((p) => p.courseId === cid && p.uid === uid);
                            if (picked) {
                              setMsgForm({
                                ...msgForm,
                                courseId: picked.courseId,
                                courseTitle: picked.courseTitle,
                                recipientId: picked.uid,
                                recipientName: `${picked.fullName} (${picked.courseTitle})`,
                              });
                            }
                          }}
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                        >
                          <option value="">Select a classmate from your approved course...</option>
                          {myPeers
                            .filter((p) => p.uid !== firebaseUser.uid)
                            .map((p) => (
                              <option key={p.id} value={`${p.courseId}__${p.uid}`}>
                                {p.fullName} — {p.courseTitle} {p.studentIdCode ? `(${p.studentIdCode})` : ''}
                              </option>
                            ))}
                        </select>
                      )}

                      <input
                        required
                        placeholder="Subject"
                        value={msgForm.subject}
                        onChange={(e) => setMsgForm({ ...msgForm, subject: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                      <textarea
                        required
                        rows={3}
                        placeholder={
                          msgForm.channel === 'peer'
                            ? 'Write a private message to your classmate taking the same course...'
                            : msgForm.channel === 'staff'
                            ? 'Write a direct message to the staff member / instructor assigned to your course...'
                            : 'Write your private message to the Pluracore Academy Desk...'
                        }
                        value={msgForm.body}
                        onChange={(e) => setMsgForm({ ...msgForm, body: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                      <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                        Send Message
                      </button>
                    </form>

                    <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
                      {messages.length === 0 ? (
                        <p className="p-6 text-sm text-zinc-500">No direct messages yet.</p>
                      ) : (
                        messages.map((m) => (
                          <div key={m.id} className="p-5">
                            <p className="text-xs text-zinc-500 flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  m.channel === 'peer'
                                    ? 'bg-[#F5F3FF] text-[#4C1D95]'
                                    : 'bg-zinc-100 text-zinc-700'
                                }`}
                              >
                                {m.channel === 'peer' ? `Peer · ${m.courseTitle || 'Same Course'}` : 'Academy Desk'}
                              </span>
                              <span>
                                From {m.senderName} to {m.recipientName} · {formatDateTime(m.createdAt)}
                              </span>
                            </p>
                            <h3 className="text-sm font-bold text-zinc-900 mt-1">{m.subject}</h3>
                            <p className="text-sm text-zinc-700 mt-1 whitespace-pre-line">{m.body}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {tab === 'announcements' && (
                  <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
                    <div className="px-6 py-4 border-b border-zinc-200">
                      <h2 className="font-display text-lg font-bold text-zinc-900">Academy Announcements</h2>
                    </div>
                    {announcements.length === 0 ? (
                      <p className="p-6 text-sm text-zinc-500">No announcements published yet.</p>
                    ) : (
                      <div className="divide-y divide-zinc-100">
                        {announcements.map((a) => (
                          <div key={a.id} className="p-5">
                            <p className="text-xs text-[#4C1D95] font-medium">{a.authorName} · {formatDate(a.createdAt)}</p>
                            <h3 className="font-display text-base font-bold text-zinc-900 mt-0.5">{a.title}</h3>
                            <p className="text-sm text-zinc-700 mt-1.5 whitespace-pre-line">{a.body}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'certificates' && (
                  <div className="space-y-6">
                    <div className="bg-white rounded-xl border border-zinc-200 p-6">
                      <h2 className="font-display text-lg font-bold text-zinc-900 mb-4">My Issued Certificates</h2>
                      {certificates.length === 0 ? (
                        <p className="text-sm text-zinc-500">
                          Completed and participation certificates issued by Pluracore Management will appear here for PDF download and verification.
                        </p>
                      ) : (
                        <div className="divide-y divide-zinc-100">
                          {certificates.map((cert) => (
                            <div key={cert.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2 font-mono text-xs mb-0.5">
                                  <span className="text-[#4C1D95] font-semibold">Cert. No: {cert.certificateNumber}</span>
                                  {cert.studentIdCode && (
                                    <span className="text-zinc-600">· Student ID: {cert.studentIdCode}</span>
                                  )}
                                </div>
                                <h3 className="font-display text-base font-bold text-zinc-900">{cert.courseTitle}</h3>
                                <p className="text-xs text-zinc-500">
                                  {cert.certificateType === 'participation' ? 'Participation' : 'Completion'} · Standing: {cert.grade} · Issued {formatDate(cert.issuedAt)}
                                </p>
                              </div>
                              <button
                                onClick={() => downloadCertificatePdf(cert, settings)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                <Award className="w-4 h-4" /> Download Certificate PDF
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white rounded-xl border border-zinc-200 p-6">
                      <h2 className="font-display text-lg font-bold text-zinc-900 mb-4">Academic Transcripts</h2>
                      {enrollments.filter((e) => e.status === 'approved').length === 0 ? (
                        <p className="text-sm text-zinc-500">Official transcripts unlock once your course registration is approved by Management.</p>
                      ) : (
                        <div className="divide-y divide-zinc-100">
                          {enrollments
                            .filter((e) => e.status === 'approved')
                            .map((enr) => {
                              const restricted = isEnrollmentRestricted(enr);
                              return (
                                <div key={enr.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                  <div>
                                    <p className="font-semibold text-sm text-zinc-900">{enr.courseTitle}</p>
                                    <p className="text-xs text-zinc-500 font-mono">
                                      ID: {enr.studentIdCode || 'Pending'} · Progress: {enr.progressPercent}%
                                      {typeof enr.examScore === 'number' ? ` · Exam: ${enr.examScore}%` : ''}
                                    </p>
                                  </div>
                                  {restricted ? (
                                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                                      <Lock className="w-3.5 h-3.5" /> Restricted by Management
                                    </span>
                                  ) : (
                                    <button
                                      onClick={() => handleDownloadTranscript(enr)}
                                      className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#4C1D95] text-[#4C1D95] bg-white text-xs font-semibold rounded-lg cursor-pointer"
                                    >
                                      <FileSpreadsheet className="w-4 h-4" /> Download Transcript PDF
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {tab === 'security' && (
                  <div className="space-y-6 max-w-2xl">
                    {(profile.studentId || profile.username || profile.onboardingNotice) && (
                      <div className="p-4 rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] text-xs text-[#2E1065] space-y-2.5">
                        <p className="font-bold">Official Student Login &amp; Identity Credentials</p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div className="bg-white rounded-lg p-2.5 border border-[#DDD6FE]">
                            <span className="block text-[10px] uppercase text-zinc-500">Student ID</span>
                            <span className="font-mono font-bold text-[#4C1D95]">{profile.studentId || 'Pending Approval'}</span>
                          </div>
                          <div className="bg-white rounded-lg p-2.5 border border-[#DDD6FE]">
                            <span className="block text-[10px] uppercase text-zinc-500">Login Username</span>
                            <span className="font-mono font-bold text-zinc-900">{profile.username || 'Pending Approval'}</span>
                          </div>
                          <div className="bg-white rounded-lg p-2.5 border border-[#DDD6FE]">
                            <span className="block text-[10px] uppercase text-zinc-500">Onboarding Code</span>
                            <span className="font-mono font-bold text-zinc-900">
                              {enrollments.find((e) => e.tempAccessCode)?.tempAccessCode || 'Issued on Approval'}
                            </span>
                          </div>
                        </div>
                        {profile.onboardingNotice && <p className="text-zinc-700">{profile.onboardingNotice}</p>}
                        <p className="text-[11px] text-zinc-600">
                          You can sign in anytime using either your registered email (<strong>{profile.email}</strong>) or your generated username above. Your Student ID is distinct from your Certificate Number issued upon graduation.
                        </p>
                      </div>
                    )}

                    <form onSubmit={handleChangePassword} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
                      <h2 className="font-display text-lg font-bold text-zinc-900">Change Your Password</h2>
                      <p className="text-xs text-zinc-500">
                        Update your private portal password anytime. You can also use your registered email or phone number below if you forgot your password.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          required
                          type="password"
                          minLength={6}
                          placeholder="New password (min 6 chars)"
                          value={newPwd}
                          onChange={(e) => setNewPwd(e.target.value)}
                          className="px-3 py-2.5 text-sm border border-zinc-300 rounded-lg"
                        />
                        <input
                          required
                          type="password"
                          minLength={6}
                          placeholder="Confirm new password"
                          value={confirmPwd}
                          onChange={(e) => setConfirmPwd(e.target.value)}
                          className="px-3 py-2.5 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                      <button type="submit" disabled={pwdBusy} className="px-5 py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60">
                        {pwdBusy ? 'Updating Password...' : 'Update Password'}
                      </button>
                    </form>

                    <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
                      <h3 className="font-display text-base font-bold text-zinc-900 flex items-center gap-2">
                        <Mail className="w-4 h-4 text-[#4C1D95]" /> Reset Using Registered Email
                      </h3>
                      <p className="text-xs text-zinc-500">
                        Send a secure password reset link directly to <strong>{profile.email}</strong>.
                      </p>
                      <button
                        type="button"
                        onClick={() => sendPasswordReset(profile.email)}
                        className="px-4 py-2 border border-[#4C1D95] text-[#4C1D95] text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Send Reset Link to {profile.email}
                      </button>
                    </div>

                    <form onSubmit={handlePhoneAssistedReset} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
                      <h3 className="font-display text-base font-bold text-zinc-900 flex items-center gap-2">
                        <Phone className="w-4 h-4 text-[#4C1D95]" /> Reset Assistance via Registered Phone / WhatsApp
                      </h3>
                      <p className="text-xs text-zinc-500">
                        If you cannot access your email inbox, request Management assistance verified with your registered phone number.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="tel"
                          placeholder={profile.phone || '+234 800 000 0000'}
                          value={resetPhone}
                          onChange={(e) => setResetPhone(e.target.value)}
                          className="flex-1 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                        <button type="submit" className="px-4 py-2 bg-[#2E1065] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap">
                          Request Phone Reset Help
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {tab === 'library' && (
                  <StudentLibrary
                    enrollments={enrollments}
                    courses={courses}
                    certificates={certificates}
                    libraryResources={libraryResources}
                    settings={settings}
                    isStaffView={isStaff}
                    isAdmin={isManagement || isSuperAdmin}
                    isApprovedStudent={isApprovedStudent}
                    userEmail={profile.email}
                    onRefreshCatalog={refreshPublicData}
                    onRefreshLibrary={loadAll}
                    onBrowseAcademy={() => navigate('academy')}
                    onNotify={notify}
                  />
                )}

                {tab === 'admin' && (isManagement || isSuperAdmin) && (
                  <StudentAdminDesk
                    enrollments={allEnrollments}
                    users={allUsers}
                    certificates={allCertificates}
                    courses={courses}
                    settings={settings}
                    adminName={profile.fullName}
                    onRefresh={loadAll}
                    onNotify={notify}
                  />
                )}

                {tab === 'desk' && (
                  <DirectContactDesk
                    heading="Student Direct Email & WhatsApp Desk"
                    subtitle={`Email ${settings.officialEmail} directly or send a customized WhatsApp message to ${settings.whatsappNumber} without leaving your Student Portal.`}
                    defaultCategory="Pluracore Digital Academy"
                    contextTag={profile.studentId || 'Student Portal'}
                    compact
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
