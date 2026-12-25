import React, { useEffect, useState } from 'react';
import {
  Users,
  Briefcase,
  ClipboardList,
  MessageSquare,
  FileText,
  ShieldAlert,
  Download,
  Send,
  Megaphone,
  PlugZap,
  Plus,
  Trash2,
  Pencil,
  UserPlus,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import { deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import { db, makeSafeId } from '../../lib/firebase';
import { usePlatform } from '../../context/PlatformContext';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  generateStaffId,
  makeStaffEmailKey,
} from '../../lib/format';
import { downloadQuotationPdf } from '../../lib/pdfGenerator';
import { deleteStudentProfileCascade } from '../../lib/studentAdmin';
import { Modal, formatStatusLabel, statusTextStyle } from '../../components/BrandUI';
import {
  Announcement,
  AuditLog,
  BusinessDoc,
  DirectMessage,
  StaffDirectoryRecord,
  StaffTask,
  SupportTicket,
  UserProfile,
  UserRole,
} from '../../types/pluracore';

interface Props {
  users: UserProfile[];
  staffProfiles: StaffDirectoryRecord[];
  tasks: StaffTask[];
  tickets: SupportTicket[];
  messages: DirectMessage[];
  announcements: Announcement[];
  businessDocs: BusinessDoc[];
  auditLogs: AuditLog[];
  onRefresh: () => Promise<void>;
}

interface IntegrationStatusResponse {
  registrar?: { configured: boolean; provider: string; lookupMode: string; requiredEnvVars: string[] };
  email?: { configured: boolean; provider: string; requiredEnvVars: string[] };
  gemini?: { configured: boolean; requiredEnvVars: string[] };
}

type StaffFormState = {
  isEditing: boolean;
  existingDocId: string;
  staffId: string;
  fullName: string;
  email: string;
  role: 'staff' | 'instructor' | 'management';
  status: 'pending_approval' | 'active' | 'on_leave' | 'suspended' | 'rejected';
  department: string;
  jobTitle: string;
  phone: string;
  altPhone: string;
  country: string;
  address: string;
  employmentType: 'Full-Time' | 'Part-Time' | 'Contract' | 'Remote' | 'Hybrid';
  startDate: string;
  qualification: string;
  bio: string;
  responsibilities: string;
  specifications: string;
  emergencyContactName: string;
  emergencyContactRelationship: string;
  emergencyContactPhone: string;
};

const emptyStaffForm = (): StaffFormState => ({
  isEditing: false,
  existingDocId: '',
  staffId: generateStaffId(),
  fullName: '',
  email: '',
  role: 'staff',
  status: 'active',
  department: 'Operations',
  jobTitle: '',
  phone: '',
  altPhone: '',
  country: 'Nigeria',
  address: '',
  employmentType: 'Full-Time',
  startDate: new Date().toISOString().slice(0, 10),
  qualification: '',
  bio: '',
  responsibilities: '',
  specifications: '',
  emergencyContactName: '',
  emergencyContactRelationship: '',
  emergencyContactPhone: '',
});

export const PeopleAndToolsTab: React.FC<Props> = ({
  users,
  staffProfiles,
  tasks,
  tickets,
  messages,
  announcements,
  businessDocs,
  auditLogs,
  onRefresh,
}) => {
  const { settings, firebaseUser, profile, logAudit, notify } = usePlatform();
  const [sub, setSub] = useState<'users' | 'staff' | 'tasks' | 'tickets' | 'messages' | 'announcements' | 'tools' | 'integrations' | 'audit'>('users');

  // Full Staff Directory management state
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [staffForm, setStaffForm] = useState<StaffFormState>(() => emptyStaffForm());
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffFilter, setStaffFilter] = useState<'all' | StaffDirectoryRecord['status']>('all');
  const [staffActionBusyId, setStaffActionBusyId] = useState<string | null>(null);
  const [deleteStaffTarget, setDeleteStaffTarget] = useState<StaffDirectoryRecord | null>(null);
  const [deleteStaffBusy, setDeleteStaffBusy] = useState(false);
  const [deleteUserTarget, setDeleteUserTarget] = useState<UserProfile | null>(null);
  const [deleteUserBusy, setDeleteUserBusy] = useState(false);

  const [newTask, setNewTask] = useState({
    assigneeId: users[0]?.uid || '',
    department: 'Operations',
    title: '',
    description: '',
    priority: 'medium' as StaffTask['priority'],
    dueDate: '',
  });

  const [deptDrafts, setDeptDrafts] = useState<Record<string, { department: string; jobTitle: string }>>({});
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});
  const [msgReplies, setMsgReplies] = useState<Record<string, string>>({});

  const [annForm, setAnnForm] = useState({ title: '', body: '', audience: 'all' as Announcement['audience'] });

  const [docForm, setDocForm] = useState({
    docType: 'quotation' as BusinessDoc['docType'],
    title: '',
    clientName: '',
    clientEmail: '',
    notes: '',
  });
  const [lineItems, setLineItems] = useState<Array<{ description: string; qty: number; unitPrice: number }>>([
    { description: 'Professional Service Scope', qty: 1, unitPrice: 150000 },
  ]);

  const [integrations, setIntegrations] = useState<IntegrationStatusResponse | null>(null);

  useEffect(() => {
    if (sub === 'integrations' && !integrations) {
      fetch('/api/integrations/status')
        .then((r) => r.json())
        .then((d) => setIntegrations(d))
        .catch(() => null);
    }
  }, [sub, integrations]);

  const updateUserRole = async (u: UserProfile, role: UserRole) => {
    await updateDoc(doc(db, 'users', u.uid), { role, updatedAt: new Date().toISOString() });
    await logAudit('USER_ROLE_CHANGED', u.email, `Role updated to ${role}`);
    await onRefresh();
    notify(`Updated ${u.fullName} to ${formatStatusLabel(role)}.`, 'success');
  };

  const saveUserMeta = async (u: UserProfile) => {
    const draft = deptDrafts[u.uid];
    if (!draft) return;
    await updateDoc(doc(db, 'users', u.uid), {
      department: draft.department.trim(),
      jobTitle: draft.jobTitle.trim(),
      updatedAt: new Date().toISOString(),
    });
    await onRefresh();
    notify(`Updated department/title for ${u.fullName}.`, 'success');
  };

  const toggleSuspend = async (u: UserProfile) => {
    await updateDoc(doc(db, 'users', u.uid), { suspended: !u.suspended, updatedAt: new Date().toISOString() });
    await logAudit('USER_SUSPENSION_TOGGLED', u.email, `Suspended: ${!u.suspended}`);
    await onRefresh();
    notify(`${u.fullName} account status updated.`, 'info');
  };

  const executeDeleteUser = async () => {
    if (!deleteUserTarget) return;
    if (deleteUserTarget.role === 'super_admin') {
      notify('Super Administrator accounts cannot be deleted.', 'error');
      setDeleteUserTarget(null);
      return;
    }
    setDeleteUserBusy(true);
    try {
      const result = await deleteStudentProfileCascade(deleteUserTarget);
      await logAudit(
        'USER_PROFILE_DELETED',
        deleteUserTarget.email,
        `Deleted profile ${deleteUserTarget.fullName} (${result.removedEnrollments} enrollments, ${result.removedPeers} cohort records)`
      );
      const removedName = deleteUserTarget.fullName;
      setDeleteUserTarget(null);
      await onRefresh();
      notify(
        `Deleted ${removedName} along with ${result.removedEnrollments} enrollment(s) and ${result.removedPeers} classmate record(s).`,
        'success'
      );
    } catch {
      notify('Could not delete user profile. Confirm Management sign-in.', 'error');
    } finally {
      setDeleteUserBusy(false);
    }
  };

  const openAddStaffModal = () => {
    setStaffForm(emptyStaffForm());
    setStaffModalOpen(true);
  };

  const openEditStaffModal = (rec: StaffDirectoryRecord) => {
    setStaffForm({
      isEditing: true,
      existingDocId: rec.id,
      staffId: rec.staffId || generateStaffId(),
      fullName: rec.fullName || '',
      email: rec.email || '',
      role: rec.role || 'staff',
      status: rec.status || 'active',
      department: rec.department || '',
      jobTitle: rec.jobTitle || '',
      phone: rec.phone || '',
      altPhone: rec.altPhone || '',
      country: rec.country || 'Nigeria',
      address: rec.address || '',
      employmentType: rec.employmentType || 'Full-Time',
      startDate: rec.startDate || '',
      qualification: rec.qualification || '',
      bio: rec.bio || '',
      responsibilities: rec.responsibilities || '',
      specifications: rec.specifications || '',
      emergencyContactName: rec.emergencyContactName || '',
      emergencyContactRelationship: rec.emergencyContactRelationship || '',
      emergencyContactPhone: rec.emergencyContactPhone || '',
    });
    setStaffModalOpen(true);
  };

  const prefillFromExistingUser = (uid: string) => {
    const picked = users.find((u) => u.uid === uid);
    if (!picked) return;
    setStaffForm((prev) => ({
      ...prev,
      fullName: picked.fullName || prev.fullName,
      email: picked.email || prev.email,
      phone: picked.phone || prev.phone,
      altPhone: picked.altPhone || prev.altPhone,
      country: picked.country || prev.country || 'Nigeria',
      address: picked.address || prev.address,
      department: picked.department || prev.department,
      jobTitle: picked.jobTitle || prev.jobTitle,
      staffId: picked.staffId || prev.staffId,
      employmentType:
        picked.employmentType === 'Full-Time' ||
        picked.employmentType === 'Part-Time' ||
        picked.employmentType === 'Contract' ||
        picked.employmentType === 'Remote' ||
        picked.employmentType === 'Hybrid'
          ? picked.employmentType
          : prev.employmentType,
      startDate: picked.startDate || prev.startDate,
      qualification: picked.qualification || prev.qualification,
      bio: picked.bio || prev.bio,
      responsibilities: picked.responsibilities || prev.responsibilities,
      specifications: picked.specifications || prev.specifications,
      emergencyContactName: picked.emergencyContactName || prev.emergencyContactName,
      emergencyContactRelationship: picked.emergencyContactRelationship || prev.emergencyContactRelationship,
      emergencyContactPhone: picked.emergencyContactPhone || prev.emergencyContactPhone,
      role:
        picked.role === 'instructor' || picked.role === 'management'
          ? picked.role
          : 'staff',
    }));
  };

  const saveStaffRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = staffForm.email.trim().toLowerCase();
    const cleanName = staffForm.fullName.trim();
    const cleanStaffId = staffForm.staffId.trim() || generateStaffId();
    if (!cleanEmail || !cleanName) {
      notify('Full name and email address are required.', 'error');
      return;
    }
    setStaffSaving(true);
    const now = new Date().toISOString();
    const docId = makeStaffEmailKey(cleanEmail);
    const matchedUser = users.find((u) => u.email.trim().toLowerCase() === cleanEmail);

    const payload: StaffDirectoryRecord = {
      id: docId,
      staffId: cleanStaffId,
      fullName: cleanName,
      email: cleanEmail,
      role: staffForm.role,
      status: staffForm.status,
      department: staffForm.department.trim(),
      jobTitle: staffForm.jobTitle.trim(),
      phone: staffForm.phone.trim(),
      altPhone: staffForm.altPhone.trim(),
      country: staffForm.country.trim() || 'Nigeria',
      address: staffForm.address.trim(),
      employmentType: staffForm.employmentType,
      startDate: staffForm.startDate.trim(),
      qualification: staffForm.qualification.trim(),
      bio: staffForm.bio.trim(),
      responsibilities: staffForm.responsibilities.trim(),
      specifications: staffForm.specifications.trim(),
      emergencyContactName: staffForm.emergencyContactName.trim(),
      emergencyContactRelationship: staffForm.emergencyContactRelationship.trim(),
      emergencyContactPhone: staffForm.emergencyContactPhone.trim(),
      linkedUid: matchedUser?.uid || undefined,
      addedBy: profile?.fullName || 'Management',
      createdAt: now,
      updatedAt: now,
    };

    try {
      const existing = staffProfiles.find((s) => s.id === docId);
      if (existing?.createdAt) {
        payload.createdAt = existing.createdAt;
      }
      if (staffForm.status === 'active') {
        payload.approvedBy = existing?.approvedBy || profile?.fullName || 'Management';
        payload.approvedAt = existing?.approvedAt || now;
      }
      await setDoc(doc(db, 'staffProfiles', docId), payload);

      // Sync matching user account (never overwrite super_admin; only grant staff role when active)
      if (matchedUser && matchedUser.role !== 'super_admin') {
        const shouldGrantStaff = staffForm.status === 'active' || staffForm.status === 'on_leave';
        await updateDoc(doc(db, 'users', matchedUser.uid), {
          role: shouldGrantStaff ? staffForm.role : 'customer',
          staffId: cleanStaffId,
          fullName: cleanName,
          department: payload.department,
          jobTitle: payload.jobTitle,
          phone: payload.phone,
          altPhone: payload.altPhone,
          country: payload.country,
          address: payload.address,
          employmentType: payload.employmentType,
          startDate: payload.startDate,
          qualification: payload.qualification,
          bio: payload.bio,
          responsibilities: payload.responsibilities,
          specifications: payload.specifications,
          emergencyContactName: payload.emergencyContactName,
          emergencyContactRelationship: payload.emergencyContactRelationship,
          emergencyContactPhone: payload.emergencyContactPhone,
          staffStatus: staffForm.status,
          suspended: staffForm.status === 'suspended',
          updatedAt: now,
        });
      }

      // If editing and email key changed, remove old doc
      if (staffForm.isEditing && staffForm.existingDocId && staffForm.existingDocId !== docId) {
        await deleteDoc(doc(db, 'staffProfiles', staffForm.existingDocId)).catch(() => null);
      }

      await logAudit(
        staffForm.isEditing ? 'STAFF_UPDATED' : 'STAFF_ADDED',
        cleanStaffId,
        `${cleanName} (${cleanEmail}) — ${staffForm.role} · ${staffForm.department} (${staffForm.status})`
      );
      setStaffModalOpen(false);
      await onRefresh();
      notify(
        matchedUser
          ? `Saved ${cleanName} (${cleanStaffId}) and synced their registered account.`
          : `Saved ${cleanName} (${cleanStaffId}). Full staff access activates automatically on their first verified sign-in.`,
        'success'
      );
    } catch {
      notify('Could not save staff record. Confirm Management sign-in.', 'error');
    } finally {
      setStaffSaving(false);
    }
  };

  const approveStaffMember = async (rec: StaffDirectoryRecord) => {
    setStaffActionBusyId(rec.id);
    const now = new Date().toISOString();
    const assignedStaffId = !rec.staffId || rec.staffId === 'PENDING' ? generateStaffId() : rec.staffId;
    const matchedUser = users.find(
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
          body: `Congratulations ${rec.fullName}! Your staff registration as ${rec.jobTitle || rec.role} (${rec.department || 'Operations'}) has been approved. You now have full access to your Staff Portal details and Student Portal management.`,
          type: 'system',
          read: false,
          createdAt: now,
        });
      }
      await logAudit('STAFF_APPROVED', assignedStaffId, `Approved staff member: ${rec.fullName} (${rec.email})`);
      await onRefresh();
      notify(`Approved ${rec.fullName} (${assignedStaffId})! Staff & Student Portal access is now active.`, 'success');
    } catch {
      notify('Could not approve staff member. Confirm Management sign-in.', 'error');
    } finally {
      setStaffActionBusyId(null);
    }
  };

  const rejectStaffMember = async (rec: StaffDirectoryRecord) => {
    setStaffActionBusyId(rec.id);
    const now = new Date().toISOString();
    const matchedUser = users.find(
      (u) => u.uid === rec.linkedUid || u.email.trim().toLowerCase() === rec.email.trim().toLowerCase()
    );
    try {
      await updateDoc(doc(db, 'staffProfiles', rec.id), {
        status: 'rejected',
        updatedAt: now,
      });
      if (matchedUser && matchedUser.role !== 'super_admin') {
        await updateDoc(doc(db, 'users', matchedUser.uid), {
          role: 'customer',
          staffStatus: 'rejected',
          updatedAt: now,
        });
      }
      await logAudit('STAFF_REJECTED', rec.staffId || rec.id, `Rejected staff application: ${rec.fullName} (${rec.email})`);
      await onRefresh();
      notify(`Marked ${rec.fullName}'s staff registration as rejected.`, 'info');
    } catch {
      notify('Could not reject staff registration.', 'error');
    } finally {
      setStaffActionBusyId(null);
    }
  };

  const executeDeleteStaff = async () => {
    if (!deleteStaffTarget) return;
    setDeleteStaffBusy(true);
    try {
      await deleteDoc(doc(db, 'staffProfiles', deleteStaffTarget.id));
      const matchedUser = users.find(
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
      await logAudit(
        'STAFF_DELETED',
        deleteStaffTarget.staffId,
        `Deleted staff member: ${deleteStaffTarget.fullName} (${deleteStaffTarget.email})`
      );
      const removedName = deleteStaffTarget.fullName;
      setDeleteStaffTarget(null);
      await onRefresh();
      notify(`Deleted ${removedName} from the Staff Directory and revoked staff access.`, 'success');
    } catch {
      notify('Could not delete staff profile.', 'error');
    } finally {
      setDeleteStaffBusy(false);
    }
  };

  const assignTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const assignee = users.find((u) => u.uid === newTask.assigneeId) || users[0];
    if (!assignee) {
      notify('Select a valid staff member first.', 'error');
      return;
    }
    const id = makeSafeId('tsk');
    await setDoc(doc(db, 'staffTasks', id), {
      assigneeId: assignee.uid,
      assigneeName: assignee.fullName,
      department: newTask.department,
      title: newTask.title.trim(),
      description: newTask.description.trim(),
      priority: newTask.priority,
      status: 'todo',
      dueDate: newTask.dueDate,
      updatedAt: new Date().toISOString(),
    });
    setNewTask({ ...newTask, title: '', description: '', dueDate: '' });
    await logAudit('TASK_ASSIGNED', assignee.email, newTask.title);
    await onRefresh();
    notify(`Task assigned to ${assignee.fullName}.`, 'success');
  };

  const respondTicket = async (t: SupportTicket) => {
    const resp = (replyMap[t.id] || '').trim();
    if (!resp) return;
    await updateDoc(doc(db, 'supportTickets', t.id), {
      response: resp,
      status: 'resolved',
    });
    setReplyMap({ ...replyMap, [t.id]: '' });
    await logAudit('TICKET_RESOLVED', t.id, t.subject);
    await onRefresh();
    notify('Ticket response saved and marked resolved.', 'success');
  };

  const replyDirectMessage = async (original: DirectMessage) => {
    const body = (msgReplies[original.id] || '').trim();
    if (!body || !firebaseUser) return;
    const id = makeSafeId('msg');
    await setDoc(doc(db, 'messages', id), {
      senderId: firebaseUser.uid,
      senderName: `${profile?.fullName || 'Management'} (Management)`,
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
    await onRefresh();
    notify('Direct message reply sent.', 'success');
  };

  const publishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const id = makeSafeId('ann');
    await setDoc(doc(db, 'announcements', id), {
      title: annForm.title.trim(),
      body: annForm.body.trim(),
      audience: annForm.audience,
      authorName: profile?.fullName || 'Pluracore Management',
      createdBy: firebaseUser.uid,
      createdAt: new Date().toISOString(),
    });
    setAnnForm({ title: '', body: '', audience: 'all' });
    await onRefresh();
    notify('Announcement published.', 'success');
  };

  const deleteAnnouncement = async (id: string) => {
    await deleteDoc(doc(db, 'announcements', id));
    await onRefresh();
    notify('Announcement deleted.', 'info');
  };

  const computedTotal = lineItems.reduce((sum, r) => sum + (Number(r.qty) || 0) * (Number(r.unitPrice) || 0), 0);

  const createBusinessDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = makeSafeId('doc');
    const cleanItems = lineItems.filter((i) => i.description.trim());
    const record: BusinessDoc = {
      id,
      docType: docForm.docType,
      reference: `PLR-${docForm.docType.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-6)}`,
      title: docForm.title.trim(),
      clientName: docForm.clientName.trim(),
      clientEmail: docForm.clientEmail.trim(),
      notes: docForm.notes.trim(),
      lineItems: cleanItems,
      totalAmount: computedTotal,
      status: 'issued',
      createdBy: firebaseUser?.uid || 'management',
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'businessDocs', id), record);
    downloadQuotationPdf(record, settings);
    setDocForm({ ...docForm, title: '', clientName: '', clientEmail: '', notes: '' });
    await onRefresh();
    notify('Official Pluracore document generated & saved.', 'success');
  };

  const exportUsersCsv = () => {
    const header = 'Full Name,Email,Phone,Country,Role,Department,Job Title,Suspended\n';
    const rows = users
      .map((u) => `"${u.fullName}","${u.email}","${u.phone || ''}","${u.country || ''}","${u.role}","${u.department || ''}","${u.jobTitle || ''}","${Boolean(u.suspended)}"`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pluracore-users-directory.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1 p-1 bg-zinc-200/70 rounded-lg">
        {[
          { id: 'users' as const, label: `Users (${users.length})`, icon: Users },
          { id: 'staff' as const, label: `Staff Directory (${staffProfiles.length}${staffProfiles.filter((s) => s.status === 'pending_approval').length ? ` · ${staffProfiles.filter((s) => s.status === 'pending_approval').length} pending` : ''})`, icon: Briefcase },
          { id: 'tasks' as const, label: `Tasks (${tasks.length})`, icon: ClipboardList },
          { id: 'tickets' as const, label: `Support (${tickets.length})`, icon: MessageSquare },
          { id: 'messages' as const, label: `Inbox (${messages.length})`, icon: Send },
          { id: 'announcements' as const, label: `Announcements (${announcements.length})`, icon: Megaphone },
          { id: 'tools' as const, label: 'Business Tools', icon: FileText },
          { id: 'integrations' as const, label: 'Integrations', icon: PlugZap },
          { id: 'audit' as const, label: 'Audit Logs', icon: ShieldAlert },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setSub(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                sub === t.id ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {sub === 'users' && (
        <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-zinc-900">Customers, Students, Staff & Roles</h3>
            <button onClick={exportUsersCsv} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-zinc-300 text-xs font-semibold rounded-lg cursor-pointer">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 border-b border-zinc-200 text-xs text-zinc-600">
                <tr>
                  <th className="text-left px-5 py-3">User</th>
                  <th className="text-left px-5 py-3">Role</th>
                  <th className="text-left px-5 py-3">Department / Title</th>
                  <th className="text-right px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {users.map((u) => {
                  const meta = deptDrafts[u.uid] || { department: u.department || '', jobTitle: u.jobTitle || '' };
                  return (
                    <tr key={u.uid}>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-zinc-900">{u.fullName}</p>
                        <p className="text-xs text-zinc-500">{u.email}</p>
                      </td>
                      <td className="px-5 py-3">
                        <select
                          disabled={u.role === 'super_admin'}
                          value={u.role}
                          onChange={(e) => updateUserRole(u, e.target.value as UserRole)}
                          className="px-2.5 py-1 text-xs border border-zinc-300 rounded-md bg-white disabled:opacity-60"
                        >
                          <option value="customer">Customer</option>
                          <option value="student">Student</option>
                          <option value="instructor">Instructor</option>
                          <option value="staff">Staff</option>
                          <option value="management">Management</option>
                          {u.role === 'super_admin' && <option value="super_admin">Super Admin</option>}
                        </select>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            placeholder="Dept"
                            value={meta.department}
                            onChange={(e) => setDeptDrafts((prev) => ({ ...prev, [u.uid]: { ...meta, department: e.target.value } }))}
                            className="w-28 px-2 py-1 text-xs border border-zinc-300 rounded-md"
                          />
                          <input
                            placeholder="Job Title"
                            value={meta.jobTitle}
                            onChange={(e) => setDeptDrafts((prev) => ({ ...prev, [u.uid]: { ...meta, jobTitle: e.target.value } }))}
                            className="w-28 px-2 py-1 text-xs border border-zinc-300 rounded-md"
                          />
                          <button type="button" onClick={() => saveUserMeta(u)} className="text-xs font-semibold text-[#4C1D95] cursor-pointer">
                            Save
                          </button>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {u.role !== 'super_admin' && (
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => toggleSuspend(u)}
                              className={`text-xs font-semibold cursor-pointer ${u.suspended ? 'text-emerald-700' : 'text-amber-700'}`}
                            >
                              {u.suspended ? 'Restore' : 'Suspend'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteUserTarget(u)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-800 cursor-pointer"
                              title="Permanently delete user/student profile and records"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sub === 'staff' && (() => {
        const pendingCount = staffProfiles.filter((s) => s.status === 'pending_approval').length;
        const visibleStaff = staffProfiles.filter((s) => staffFilter === 'all' || s.status === staffFilter);
        return (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-zinc-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-bold text-zinc-900">
                Staff Portal Directory, Approvals &amp; HR Records
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5 max-w-2xl">
                Review self-registered staff applications, approve or delete staff members, or add full employee records. Approved active staff automatically gain access to their Staff Portal profile and Student Portal management.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddStaffModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0"
            >
              <UserPlus className="w-4 h-4" /> Add Staff Member
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {([
              { id: 'all', label: `All (${staffProfiles.length})` },
              { id: 'pending_approval', label: `Pending Approval (${pendingCount})` },
              { id: 'active', label: `Active (${staffProfiles.filter((s) => s.status === 'active').length})` },
              { id: 'on_leave', label: `On Leave (${staffProfiles.filter((s) => s.status === 'on_leave').length})` },
              { id: 'suspended', label: `Suspended (${staffProfiles.filter((s) => s.status === 'suspended').length})` },
              { id: 'rejected', label: `Rejected (${staffProfiles.filter((s) => s.status === 'rejected').length})` },
            ] as const).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStaffFilter(f.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                  staffFilter === f.id
                    ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                    : f.id === 'pending_approval' && pendingCount > 0
                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                    : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {visibleStaff.length === 0 ? (
            <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center space-y-3">
              <Briefcase className="w-9 h-9 text-zinc-300 mx-auto" />
              <p className="text-sm font-semibold text-zinc-800">
                {staffProfiles.length === 0 ? 'No staff directory records yet.' : 'No staff records match this filter.'}
              </p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Staff can self-register inside the Staff Portal, or Management can click “Add Staff Member” above to register a team member with position, department, responsibilities, and specifications.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {visibleStaff.map((rec) => {
                const matchedUser = users.find(
                  (u) => u.uid === rec.linkedUid || u.email.trim().toLowerCase() === rec.email.trim().toLowerCase()
                );
                const busy = staffActionBusyId === rec.id;
                return (
                  <div key={rec.id} className={`bg-white rounded-xl border p-5 space-y-3 ${rec.status === 'pending_approval' ? 'border-amber-300 ring-1 ring-amber-200' : 'border-zinc-200'}`}>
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
                              : rec.status === 'on_leave'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-red-50 text-red-700 border-red-200'
                          }`}>
                            {formatStatusLabel(rec.status)}
                          </span>
                          <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-zinc-100 text-zinc-700">
                            {formatStatusLabel(rec.role)}
                          </span>
                        </div>
                        <h4 className="font-display text-base font-bold text-zinc-900 truncate">{rec.fullName}</h4>
                        <p className="text-xs text-zinc-600">
                          {rec.jobTitle || 'Team Member'}{rec.department ? ` · ${rec.department}` : ''}{rec.employmentType ? ` · ${rec.employmentType}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditStaffModal(rec)}
                          className="p-1.5 border border-zinc-200 rounded-lg text-[#4C1D95] hover:bg-[#F5F3FF] cursor-pointer"
                          title="Edit staff details"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteStaffTarget(rec)}
                          className="p-1.5 border border-red-200 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Delete staff member"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-600 bg-zinc-50 rounded-lg p-3 border border-zinc-100">
                      <p className="truncate"><strong>Email:</strong> {rec.email}</p>
                      <p><strong>Phone:</strong> {rec.phone || '—'}{rec.altPhone ? ` / ${rec.altPhone}` : ''}</p>
                      <p><strong>Start Date:</strong> {rec.startDate ? formatDate(rec.startDate) : '—'}</p>
                      <p><strong>Qualification:</strong> {rec.qualification || '—'}</p>
                      <p className="sm:col-span-2"><strong>Address:</strong> {rec.address || '—'}{rec.country ? `, ${rec.country}` : ''}</p>
                      <p className="sm:col-span-2">
                        <strong>Emergency Contact:</strong>{' '}
                        {rec.emergencyContactName
                          ? `${rec.emergencyContactName}${rec.emergencyContactRelationship ? ` (${rec.emergencyContactRelationship})` : ''}${rec.emergencyContactPhone ? ` · ${rec.emergencyContactPhone}` : ''}`
                          : '—'}
                      </p>
                    </div>

                    {(rec.responsibilities || rec.specifications) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {rec.responsibilities && (
                          <div className="bg-[#FAFAFC] border border-zinc-200 rounded-lg p-2.5">
                            <p className="font-bold text-[#2E1065] mb-0.5">Responsibilities</p>
                            <p className="text-zinc-600 whitespace-pre-line">{rec.responsibilities}</p>
                          </div>
                        )}
                        {rec.specifications && (
                          <div className="bg-[#FAFAFC] border border-zinc-200 rounded-lg p-2.5">
                            <p className="font-bold text-[#2E1065] mb-0.5">Specifications / Skills</p>
                            <p className="text-zinc-600 whitespace-pre-line">{rec.specifications}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {rec.bio && (
                      <p className="text-xs text-zinc-600 leading-relaxed">{rec.bio}</p>
                    )}

                    <div className="pt-2 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      {rec.status === 'pending_approval' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => approveStaffMember(rec)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> {busy ? 'Approving...' : 'Approve Staff'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => rejectStaffMember(rec)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      ) : matchedUser ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Registered Account Linked ({rec.status === 'active' ? 'Active Access' : formatStatusLabel(rec.status)})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                          <Clock className="w-3.5 h-3.5" /> Activates Automatically on Verified Sign-In
                        </span>
                      )}
                      {rec.approvedBy ? (
                        <span className="text-zinc-400">Approved by {rec.approvedBy}</span>
                      ) : rec.addedBy ? (
                        <span className="text-zinc-400">Added by {rec.addedBy}</span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        );
      })()}

      {sub === 'tasks' && (
        <div className="space-y-6">
          <form onSubmit={assignTask} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-zinc-900">Assign Duty / Task to Staff</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select value={newTask.assigneeId} onChange={(e) => setNewTask({ ...newTask, assigneeId: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
                {users.map((u) => <option key={u.uid} value={u.uid}>{u.fullName} ({u.role})</option>)}
              </select>
              <input required placeholder="Task title" value={newTask.title} onChange={(e) => setNewTask({ ...newTask, title: e.target.value })} className="sm:col-span-2 px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              <input type="date" value={newTask.dueDate} onChange={(e) => setNewTask({ ...newTask, dueDate: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            </div>
            <textarea required rows={2} placeholder="Task instructions..." value={newTask.description} onChange={(e) => setNewTask({ ...newTask, description: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
              Assign Task
            </button>
          </form>

          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            {tasks.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No tasks assigned yet.</p>
            ) : (
              tasks.map((t) => (
                <div key={t.id} className="p-5 flex justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-zinc-900">{t.title}</p>
                    <p className="text-xs text-zinc-500">{t.assigneeName} · {t.department} · Due {formatDate(t.dueDate)}</p>
                    {t.reportText && <p className="text-xs text-zinc-700 mt-1.5 bg-zinc-50 p-2 rounded">Report: {t.reportText}</p>}
                  </div>
                  <span className={`text-xs shrink-0 ${statusTextStyle(t.status)}`}>{formatStatusLabel(t.status)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {sub === 'tickets' && (
        <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
          {tickets.length === 0 ? (
            <p className="p-6 text-sm text-zinc-500">No support enquiries received yet.</p>
          ) : (
            tickets.map((t) => (
              <div key={t.id} className="p-5 space-y-2.5">
                <div className="flex justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-zinc-900">{t.subject}</h4>
                    <p className="text-xs text-zinc-500">{t.name} ({t.email || t.phone || 'No contact'}) · {t.category} · {formatDate(t.createdAt)}</p>
                  </div>
                  <span className={`text-xs ${statusTextStyle(t.status)}`}>{formatStatusLabel(t.status)}</span>
                </div>
                <p className="text-sm text-zinc-700">{t.message}</p>
                {t.response ? (
                  <p className="text-xs bg-emerald-50 text-emerald-900 p-2.5 rounded-lg">Replied: {t.response}</p>
                ) : (
                  <div className="flex gap-2 pt-1">
                    <input
                      placeholder="Write support response..."
                      value={replyMap[t.id] || ''}
                      onChange={(e) => setReplyMap({ ...replyMap, [t.id]: e.target.value })}
                      className="flex-1 px-3 py-1.5 text-xs border border-zinc-300 rounded-lg"
                    />
                    <button onClick={() => respondTicket(t)} className="px-3.5 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                      Reply & Resolve
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {sub === 'messages' && (
        <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
          <div className="px-6 py-4 border-b border-zinc-200 font-display text-base font-bold text-zinc-900">
            Management & Academy Messages Inbox ({messages.length})
          </div>
          {messages.length === 0 ? (
            <p className="p-6 text-sm text-zinc-500">No direct messages received yet.</p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="p-5 space-y-2">
                <p className="text-xs text-zinc-500">
                  From <strong>{m.senderName}</strong> to {m.recipientName} · {formatDateTime(m.createdAt)}
                </p>
                <h4 className="text-sm font-bold text-zinc-900">{m.subject}</h4>
                <p className="text-sm text-zinc-700 whitespace-pre-line">{m.body}</p>
                {m.senderId !== firebaseUser?.uid && (
                  <div className="flex gap-2 pt-1">
                    <input
                      placeholder="Write reply..."
                      value={msgReplies[m.id] || ''}
                      onChange={(e) => setMsgReplies((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      className="flex-1 px-3 py-1.5 text-xs border border-zinc-300 rounded-lg"
                    />
                    <button type="button" onClick={() => replyDirectMessage(m)} className="px-3.5 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                      Reply
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {sub === 'announcements' && (
        <div className="space-y-6">
          <form onSubmit={publishAnnouncement} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-zinc-900">Publish Platform Announcement</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input required placeholder="Headline" value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} className="sm:col-span-2 px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              <select value={annForm.audience} onChange={(e) => setAnnForm({ ...annForm, audience: e.target.value as Announcement['audience'] })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
                <option value="all">Everyone</option>
                <option value="customers">Customers</option>
                <option value="students">Students</option>
                <option value="staff">Staff</option>
              </select>
            </div>
            <textarea required rows={3} placeholder="Announcement message..." value={annForm.body} onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
              Publish Announcement
            </button>
          </form>

          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            {announcements.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No announcements published yet.</p>
            ) : (
              announcements.map((a) => (
                <div key={a.id} className="p-5 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#4C1D95] font-medium capitalize">{a.audience} · {a.authorName} · {formatDate(a.createdAt)}</p>
                    <h4 className="text-sm font-bold text-zinc-900 mt-0.5">{a.title}</h4>
                    <p className="text-sm text-zinc-700 mt-1 whitespace-pre-line">{a.body}</p>
                  </div>
                  <button type="button" onClick={() => deleteAnnouncement(a.id)} className="text-red-600 cursor-pointer shrink-0">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {sub === 'tools' && (
        <div className="space-y-6">
          <form onSubmit={createBusinessDoc} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-zinc-900">Line-Item Invoice / Quotation / Document Builder</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <select value={docForm.docType} onChange={(e) => setDocForm({ ...docForm, docType: e.target.value as BusinessDoc['docType'] })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
                <option value="quotation">Quotation</option>
                <option value="invoice">Custom Invoice</option>
                <option value="letter">Business Correspondence</option>
                <option value="report">Executive Report</option>
              </select>
              <input required placeholder="Document Title" value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              <input required placeholder="Client Name" value={docForm.clientName} onChange={(e) => setDocForm({ ...docForm, clientName: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              <input placeholder="Client Email" value={docForm.clientEmail} onChange={(e) => setDocForm({ ...docForm, clientEmail: e.target.value })} className="px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            </div>

            <div className="space-y-2 border border-zinc-200 rounded-lg p-4 bg-zinc-50">
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs font-semibold text-zinc-700">Line Items</p>
                <button
                  type="button"
                  onClick={() => setLineItems((prev) => [...prev, { description: '', qty: 1, unitPrice: 0 }])}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#4C1D95] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Row
                </button>
              </div>
              {lineItems.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    placeholder="Description"
                    value={row.description}
                    onChange={(e) => {
                      const next = [...lineItems];
                      next[idx] = { ...row, description: e.target.value };
                      setLineItems(next);
                    }}
                    className="col-span-6 px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="Qty"
                    value={row.qty}
                    onChange={(e) => {
                      const next = [...lineItems];
                      next[idx] = { ...row, qty: Number(e.target.value) };
                      setLineItems(next);
                    }}
                    className="col-span-2 px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Unit Price"
                    value={row.unitPrice}
                    onChange={(e) => {
                      const next = [...lineItems];
                      next[idx] = { ...row, unitPrice: Number(e.target.value) };
                      setLineItems(next);
                    }}
                    className="col-span-3 px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setLineItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 text-red-600 cursor-pointer justify-self-end"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <div className="pt-2 border-t border-zinc-200 flex justify-between text-sm font-bold text-zinc-900">
                <span>Total Amount</span>
                <span className="font-mono tabular-nums">{formatCurrency(computedTotal)}</span>
              </div>
            </div>

            <textarea rows={2} placeholder="Terms, deliverables, or correspondence body..." value={docForm.notes} onChange={(e) => setDocForm({ ...docForm, notes: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
              Save & Download PDF
            </button>
          </form>

          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            {businessDocs.map((d) => (
              <div key={d.id} className="px-5 py-3 flex justify-between items-center">
                <div>
                  <p className="text-sm font-semibold text-zinc-900">{d.title}</p>
                  <p className="text-xs text-zinc-500 capitalize">{d.docType} · {d.reference} · {d.clientName}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-bold tabular-nums">{formatCurrency(d.totalAmount)}</span>
                  <button onClick={() => downloadQuotationPdf(d, settings)} className="text-xs font-semibold text-[#4C1D95] cursor-pointer">
                    Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'integrations' && (
        <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-zinc-900">External Integrations & API Activation Checklist</h3>
          <p className="text-xs text-zinc-600">
            Live status returned from the server backend. Add any missing environment variables in your deployment configuration to activate full third-party automation.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50 space-y-2">
              <p className="text-sm font-bold text-zinc-900">Domain Registrar Reseller</p>
              <p className={`text-xs font-semibold ${integrations?.registrar?.configured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {integrations?.registrar?.configured ? `Active (${integrations.registrar.provider})` : 'Lookup active (RDAP/DNS) — API keys required for automated purchase'}
              </p>
              <p className="font-mono text-[11px] text-zinc-600">
                {(integrations?.registrar?.requiredEnvVars || ['REGISTRAR_PROVIDER', 'REGISTRAR_RESELLER_ID', 'REGISTRAR_API_KEY', 'REGISTRAR_TEST_MODE']).join(', ')}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50 space-y-2">
              <p className="text-sm font-bold text-zinc-900">Transactional Email (Resend)</p>
              <p className={`text-xs font-semibold ${integrations?.email?.configured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {integrations?.email?.configured ? `Active (${integrations.email.provider})` : 'Credentials needed for automated emails'}
              </p>
              <p className="font-mono text-[11px] text-zinc-600">
                {(integrations?.email?.requiredEnvVars || ['EMAIL_PROVIDER', 'EMAIL_API_KEY', 'EMAIL_FROM']).join(', ')}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50 space-y-2">
              <p className="text-sm font-bold text-zinc-900">AI Curriculum Outline Helper</p>
              <p className={`text-xs font-semibold ${integrations?.gemini?.configured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {integrations?.gemini?.configured ? 'Active (Gemini 2.5 Flash)' : 'Server key not set'}
              </p>
              <p className="font-mono text-[11px] text-zinc-600">
                {(integrations?.gemini?.requiredEnvVars || ['GEMINI_API_KEY']).join(', ')}
              </p>
            </div>
          </div>
        </div>
      )}

      {sub === 'audit' && (
        <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
          {auditLogs.length === 0 ? (
            <p className="p-6 text-sm text-zinc-500">No administrative audit entries yet.</p>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="px-5 py-3 text-xs">
                <p className="font-semibold text-zinc-900">{log.action} · <span className="font-mono text-[#4C1D95]">{log.target}</span></p>
                <p className="text-zinc-600 mt-0.5">{log.details}</p>
                <p className="text-zinc-400 mt-0.5">{log.actorEmail} · {formatDateTime(log.createdAt)}</p>
              </div>
            ))
          )}
        </div>
      )}

      {/* Add / Edit Staff Member Modal */}
      <Modal
        open={staffModalOpen}
        onClose={() => !staffSaving && setStaffModalOpen(false)}
        title={staffForm.isEditing ? `Edit Staff Record — ${staffForm.fullName}` : 'Add Staff Member to Staff Portal'}
        subtitle="Enter full staff profile details. Active staff gain access to both the Staff Portal and Student Portal management."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={saveStaffRecord} className="space-y-4 text-xs">
          {!staffForm.isEditing && users.length > 0 && (
            <div className="p-3 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] space-y-1.5">
              <label className="block font-semibold text-[#2E1065]">
                Optional: Prefill from an existing registered user
              </label>
              <select
                defaultValue=""
                onChange={(e) => prefillFromExistingUser(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-[#DDD6FE] rounded-lg"
              >
                <option value="">Select existing user (or leave blank to add brand-new staff)</option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.fullName} ({u.email}) — {formatStatusLabel(u.role)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Staff ID *</label>
              <input
                required
                value={staffForm.staffId}
                onChange={(e) => setStaffForm({ ...staffForm, staffId: e.target.value })}
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Portal Role *</label>
              <select
                value={staffForm.role}
                onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as StaffFormState['role'] })}
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white"
              >
                <option value="staff">Staff (Staff + Student Portal Access)</option>
                <option value="instructor">Instructor (Staff + Student Portal Access)</option>
                <option value="management">Management</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Employment Status *</label>
              <select
                value={staffForm.status}
                onChange={(e) => setStaffForm({ ...staffForm, status: e.target.value as StaffFormState['status'] })}
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white"
              >
                <option value="pending_approval">Pending Approval</option>
                <option value="active">Active</option>
                <option value="on_leave">On Leave</option>
                <option value="suspended">Suspended</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Full Name *</label>
              <input
                required
                value={staffForm.fullName}
                onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
                placeholder="e.g. Amina Bello"
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Official Email Address *</label>
              <input
                required
                type="email"
                value={staffForm.email}
                onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                placeholder="staff@example.com"
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Department</label>
              <input
                value={staffForm.department}
                onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })}
                placeholder="e.g. Academy, Operations"
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Job Title</label>
              <input
                value={staffForm.jobTitle}
                onChange={(e) => setStaffForm({ ...staffForm, jobTitle: e.target.value })}
                placeholder="e.g. Academic Officer"
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Employment Type</label>
              <select
                value={staffForm.employmentType}
                onChange={(e) => setStaffForm({ ...staffForm, employmentType: e.target.value as StaffFormState['employmentType'] })}
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white"
              >
                <option>Full-Time</option>
                <option>Part-Time</option>
                <option>Contract</option>
                <option>Remote</option>
                <option>Hybrid</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Phone Number</label>
              <input
                value={staffForm.phone}
                onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                placeholder="+234..."
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Alternative Phone</label>
              <input
                value={staffForm.altPhone}
                onChange={(e) => setStaffForm({ ...staffForm, altPhone: e.target.value })}
                placeholder="Optional"
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Start Date</label>
              <input
                type="date"
                value={staffForm.startDate}
                onChange={(e) => setStaffForm({ ...staffForm, startDate: e.target.value })}
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-zinc-700 mb-1">Residential Address</label>
              <input
                value={staffForm.address}
                onChange={(e) => setStaffForm({ ...staffForm, address: e.target.value })}
                placeholder="Street, city, state"
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Country</label>
              <input
                value={staffForm.country}
                onChange={(e) => setStaffForm({ ...staffForm, country: e.target.value })}
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Highest Qualification / Certifications</label>
              <input
                value={staffForm.qualification}
                onChange={(e) => setStaffForm({ ...staffForm, qualification: e.target.value })}
                placeholder="e.g. B.Sc Computer Science, PMP"
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Bio / Summary</label>
              <input
                value={staffForm.bio}
                onChange={(e) => setStaffForm({ ...staffForm, bio: e.target.value })}
                placeholder="Brief professional background"
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Key Responsibilities</label>
              <textarea
                rows={3}
                value={staffForm.responsibilities}
                onChange={(e) => setStaffForm({ ...staffForm, responsibilities: e.target.value })}
                placeholder="List core duties, student portal management tasks, client support scope..."
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">Specifications &amp; Technical Skills</label>
              <textarea
                rows={3}
                value={staffForm.specifications}
                onChange={(e) => setStaffForm({ ...staffForm, specifications: e.target.value })}
                placeholder="Tools, languages, certifications, specialization areas..."
                className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2.5">
            <p className="font-bold text-zinc-900">Emergency Contact Information</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                placeholder="Emergency Contact Name"
                value={staffForm.emergencyContactName}
                onChange={(e) => setStaffForm({ ...staffForm, emergencyContactName: e.target.value })}
                className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
              />
              <input
                placeholder="Relationship (e.g. Spouse, Sibling)"
                value={staffForm.emergencyContactRelationship}
                onChange={(e) => setStaffForm({ ...staffForm, emergencyContactRelationship: e.target.value })}
                className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
              />
              <input
                placeholder="Emergency Phone Number"
                value={staffForm.emergencyContactPhone}
                onChange={(e) => setStaffForm({ ...staffForm, emergencyContactPhone: e.target.value })}
                className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-zinc-100">
            <button
              type="button"
              disabled={staffSaving}
              onClick={() => setStaffModalOpen(false)}
              className="px-4 py-2 border border-zinc-300 text-zinc-700 font-semibold rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={staffSaving}
              className="px-5 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {staffSaving ? 'Saving...' : staffForm.isEditing ? 'Update Staff Record' : 'Save Staff Member'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Staff Record Confirmation Modal */}
      <Modal
        open={Boolean(deleteStaffTarget)}
        onClose={() => !deleteStaffBusy && setDeleteStaffTarget(null)}
        title="Delete Staff Member?"
        subtitle="Removes this staff record and revokes their staff portal access."
        maxWidth="max-w-md"
      >
        {deleteStaffTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-zinc-700 leading-relaxed">
              Are you sure you want to delete <strong>{deleteStaffTarget.fullName}</strong> ({deleteStaffTarget.staffId} · {deleteStaffTarget.email})?
            </p>
            <p className="text-xs text-zinc-600 bg-zinc-50 border border-zinc-200 rounded-lg p-3">
              Their Staff Directory entry will be removed and any linked account (excluding Super Admins) will automatically be reset to standard customer access.
            </p>
            <div className="flex justify-end gap-2.5 pt-2 border-t border-zinc-100">
              <button
                type="button"
                disabled={deleteStaffBusy}
                onClick={() => setDeleteStaffTarget(null)}
                className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteStaffBusy}
                onClick={executeDeleteStaff}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
              >
                {deleteStaffBusy ? 'Removing...' : 'Remove Staff Record'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete User / Student Profile Confirmation Modal */}
      <Modal
        open={Boolean(deleteUserTarget)}
        onClose={() => !deleteUserBusy && setDeleteUserTarget(null)}
        title="Delete User / Student Profile?"
        subtitle="Permanently deletes this profile and associated student enrollments, submissions, and classmate records."
        maxWidth="max-w-md"
      >
        {deleteUserTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-zinc-700 leading-relaxed">
              Are you sure you want to permanently delete <strong>{deleteUserTarget.fullName}</strong> ({deleteUserTarget.email})?
            </p>
            <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
              This removes their profile document, enrollments, course classmate links, username index, and assignment submissions. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2.5 pt-2 border-t border-zinc-100">
              <button
                type="button"
                disabled={deleteUserBusy}
                onClick={() => setDeleteUserTarget(null)}
                className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteUserBusy}
                onClick={executeDeleteUser}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleteUserBusy ? 'Deleting...' : 'Delete Profile Permanently'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
