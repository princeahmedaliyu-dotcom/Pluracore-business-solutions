import React, { useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  UserCheck,
  BookOpen,
  Users,
  IdCard,
} from 'lucide-react';
import { db, handleFirestoreError, makeSafeId, OperationType } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { Modal } from './BrandUI';
import { formatCurrency } from '../lib/format';
import { IdDocumentType } from '../types/pluracore';

interface Props {
  open: boolean;
  onClose: () => void;
  defaultCourseId?: string;
}

const ID_TYPES: IdDocumentType[] = [
  'NIN',
  "Voter's Card",
  'International Passport',
  "Driver's License",
  'National ID (International)',
  'Skipped / Manual Review',
];

const EDUCATION_LEVELS = [
  'Secondary / High School (SSCE/WAEC/NECO)',
  'OND / NCE / Diploma',
  'HND / Bachelor’s Degree (B.Sc / B.A)',
  'Postgraduate / Master’s Degree',
  'Doctorate (Ph.D)',
  'Professional Certification / Self-Taught',
];

export const StudentRegistrationModal: React.FC<Props> = ({ open, onClose, defaultCourseId }) => {
  const {
    courses,
    profile,
    firebaseUser,
    registerWithEmail,
    notify,
    navigate,
    addToCart,
  } = usePlatform();

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedRef, setSubmittedRef] = useState('');

  // Account creation (required if not signed in)
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Section 1: Personal Details
  const [surname, setSurname] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [email, setEmail] = useState(profile?.email || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [altPhone, setAltPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('Prefer not to say');
  const [nationality, setNationality] = useState(profile?.country || 'Nigeria');
  const [stateOfOrigin, setStateOfOrigin] = useState('');
  const [address, setAddress] = useState('');
  const [occupation, setOccupation] = useState('');
  const [educationLevel, setEducationLevel] = useState(EDUCATION_LEVELS[2]);

  // Section 2: Course & Intent
  const [courseId, setCourseId] = useState(defaultCourseId || courses[0]?.id || '');
  const [learningMode, setLearningMode] = useState<'Online Live' | 'Self-Paced' | 'Hybrid'>('Online Live');
  const [reasonToJoin, setReasonToJoin] = useState('');
  const [feeRef, setFeeRef] = useState('');

  // Section 3: Next of Kin
  const [nokName, setNokName] = useState('');
  const [nokRelationship, setNokRelationship] = useState('');
  const [nokPhone, setNokPhone] = useState('');
  const [nokAddress, setNokAddress] = useState('');

  // Section 4: Optional Identity Verification
  const [idType, setIdType] = useState<IdDocumentType>('NIN');
  const [idNumber, setIdNumber] = useState('');
  const [idIssuingCountry, setIdIssuingCountry] = useState('Nigeria');
  const [skipIdForNow, setSkipIdForNow] = useState(false);

  // Sync defaults when modal opens for a signed-in user or specific course
  React.useEffect(() => {
    if (!open) return;
    if (defaultCourseId) setCourseId(defaultCourseId);
    if (profile) {
      setEmail((prev) => prev || profile.email);
      setPhone((prev) => prev || profile.phone);
      const parts = (profile.fullName || '').trim().split(/\s+/);
      if (parts.length > 0 && !firstName && !surname) {
        setFirstName(parts[0] || '');
        if (parts.length > 1) setSurname(parts[parts.length - 1] || '');
        if (parts.length > 2) setMiddleName(parts.slice(1, -1).join(' '));
      }
    }
  }, [open, defaultCourseId, profile]);

  const selectedCourse = courses.find((c) => c.id === courseId) || courses[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!selectedCourse) {
      setErrorMsg('Please select a course of registration.');
      return;
    }
    const fullName = [firstName.trim(), middleName.trim(), surname.trim()].filter(Boolean).join(' ');
    if (fullName.length < 3) {
      setErrorMsg('Please provide your first name and surname.');
      return;
    }

    setSubmitting(true);
    try {
      let uid = firebaseUser?.uid;
      let finalEmail = firebaseUser?.email || email.trim();

      if (!uid) {
        if (!email.trim() || !email.includes('@')) {
          setErrorMsg('Please enter a valid email address to create your Academy Portal account.');
          setSubmitting(false);
          return;
        }
        if (!password || password.length < 6) {
          setErrorMsg('Please create an account password (minimum 6 characters).');
          setSubmitting(false);
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg('Password and Confirm Password do not match.');
          setSubmitting(false);
          return;
        }
        const created = await registerWithEmail({
          fullName,
          email: email.trim(),
          phone: phone.trim(),
          country: nationality.trim() || 'Nigeria',
          password,
          role: 'customer', // Strict gate: remains customer until Management verifies fee & approves!
          selectedCourseId: selectedCourse.id,
        });
        uid = created.uid;
        finalEmail = created.email;
      }

      const enrId = makeSafeId('enr');
      const now = new Date().toISOString();
      const effectiveIdType: IdDocumentType = skipIdForNow ? 'Skipped / Manual Review' : idType;
      const cleanIdNum = skipIdForNow ? '' : idNumber.trim().slice(0, 64);

      await setDoc(doc(db, 'enrollments', enrId), {
        studentId: uid,
        studentName: fullName.slice(0, 120),
        studentEmail: finalEmail.slice(0, 160),
        courseId: selectedCourse.id,
        courseTitle: selectedCourse.title,
        status: feeRef.trim() ? 'pending_approval' : 'pending_payment',
        feeVerified: false,
        feePaymentReference: feeRef.trim().slice(0, 60),
        surname: surname.trim().slice(0, 60),
        firstName: firstName.trim().slice(0, 60),
        middleName: middleName.trim().slice(0, 60),
        phone: phone.trim().slice(0, 40),
        altPhone: altPhone.trim().slice(0, 40),
        dateOfBirth: dateOfBirth.trim(),
        gender: gender.trim(),
        nationality: nationality.trim().slice(0, 80),
        stateOfOrigin: stateOfOrigin.trim().slice(0, 80),
        address: address.trim().slice(0, 400),
        occupation: occupation.trim().slice(0, 100),
        educationLevel,
        learningMode,
        reasonToJoin: reasonToJoin.trim().slice(0, 2000),
        nextOfKinName: nokName.trim().slice(0, 120),
        nextOfKinRelationship: nokRelationship.trim().slice(0, 60),
        nextOfKinPhone: nokPhone.trim().slice(0, 40),
        nextOfKinAddress: nokAddress.trim().slice(0, 400),
        idType: effectiveIdType,
        idNumber: cleanIdNum,
        idIssuingCountry: idIssuingCountry.trim().slice(0, 80),
        idVerificationStatus: cleanIdNum ? 'pending_manual' : 'not_provided',
        progressPercent: 0,
        completedModules: [],
        createdAt: now,
        updatedAt: now,
      });

      setSubmittedRef(enrId);
      notify('Academy registration submitted! Awaiting fee verification and Management approval.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'enrollments');
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit registration form.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setSubmittedRef('');
    setErrorMsg('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title="Pluracore Digital Academy — Full Student Registration"
      subtitle="Submit your verified details below. Official student status, Student ID, and username are issued ONLY after Management verifies your registration fee and approves your application."
      maxWidth="max-w-3xl"
    >
      {submittedRef ? (
        <div className="space-y-5 py-3">
          <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
            <div className="text-sm text-emerald-900 space-y-1.5">
              <p className="font-bold text-base">Account Ready & Application Received — Ref: {submittedRef}</p>
              <p>
                Your academy registration for <strong>{selectedCourse?.title}</strong> has been saved securely and queued for Management review.
              </p>
              <p>
                Your Academy Portal account is active now! After Management verifies your payment and approves your registration, the portal will automatically generate and send directly to <strong>{email || profile?.email}</strong>:
              </p>
              <ul className="list-disc pl-5 space-y-0.5 text-xs">
                <li><strong>Student ID</strong> (e.g. <span className="font-mono">PLR-STU-...</span>)</li>
                <li><strong>Auto-Generated Login Username</strong> (usable alongside your email &amp; Student ID to sign in)</li>
                <li><strong>Default Access Code / Temp Password</strong> (reference emailed directly to you)</li>
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 justify-end">
            {selectedCourse && !feeRef.trim() && (
              <button
                type="button"
                onClick={() => {
                  addToCart({
                    id: `course-${selectedCourse.id}`,
                    kind: 'course',
                    title: selectedCourse.title,
                    subtitle: `Registration Fee · ${selectedCourse.duration}`,
                    price: selectedCourse.fee,
                    currency: selectedCourse.currency,
                    meta: { courseId: selectedCourse.id },
                  });
                  resetAndClose();
                }}
                className="px-4 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Proceed to Pay Course Fee ({formatCurrency(selectedCourse.fee, selectedCourse.currency)})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                resetAndClose();
                navigate('student-portal');
              }}
              className="px-4 py-2.5 border border-zinc-300 text-zinc-800 text-sm font-semibold rounded-lg cursor-pointer"
            >
              Open Student Portal (Inside Academy)
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!firebaseUser && (
            <div className="p-4 rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] space-y-1">
              <p className="text-sm font-semibold text-[#2E1065]">Step 1: Create Your Academy Portal Account (Email &amp; Password Required)</p>
              <p className="text-xs text-zinc-600">
                Register using your email address and a private password below to access the Academy Portal immediately. After approval, your Student ID, Username, and default access code are generated and emailed directly to you.
              </p>
            </div>
          )}

          {/* Section 1: Personal Details */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#2E1065] border-b border-zinc-200 pb-2">
              <UserCheck className="w-4 h-4 text-[#4C1D95]" />
              1. Personal & Contact Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Surname *</label>
                <input required value={surname} onChange={(e) => setSurname(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="e.g. Bello" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">First Name *</label>
                <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="e.g. Amina" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Middle Name</label>
                <input value={middleName} onChange={(e) => setMiddleName(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="Optional" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Email Address *</label>
                <input required type="email" value={email} disabled={Boolean(firebaseUser?.email)} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg disabled:bg-zinc-100" placeholder="you@example.com" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Primary Phone / WhatsApp *</label>
                <input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="+234 800 000 0000" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Alternate Phone</label>
                <input type="tel" value={altPhone} onChange={(e) => setAltPhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="Optional" />
              </div>
            </div>

            {!firebaseUser && (
              <div className="p-3.5 rounded-lg bg-[#FAFAFC] border border-[#DDD6FE] space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#2E1065] mb-1">
                      Create Password (min 6 chars) *
                    </label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                      placeholder="Set your private portal password"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#2E1065] mb-1">
                      Confirm Password *
                    </label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                      placeholder="Re-enter password"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-zinc-500">
                  Your email and password immediately unlock your Academy Portal account. Once approved, your Student ID, Username, and default access code are emailed directly to you.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Date of Birth *</label>
                <input required type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Gender</label>
                <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
                  <option>Female</option>
                  <option>Male</option>
                  <option>Prefer not to say</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Nationality *</label>
                <input required value={nationality} onChange={(e) => setNationality(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="Nigeria" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">State / Region *</label>
                <input required value={stateOfOrigin} onChange={(e) => setStateOfOrigin(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="e.g. Lagos State" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Full Residential Address *</label>
              <input required value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="Street, City, State, Country" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Current Occupation *</label>
                <input required value={occupation} onChange={(e) => setOccupation(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="e.g. Student, Entrepreneur, Accountant" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Highest Education Level *</label>
                <select value={educationLevel} onChange={(e) => setEducationLevel(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
                  {EDUCATION_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Section 2: Course & Study Intent */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#2E1065] border-b border-zinc-200 pb-2">
              <BookOpen className="w-4 h-4 text-[#4C1D95]" />
              2. Course of Registration & Career Goals
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Course of Registration *</label>
                <select required value={courseId} onChange={(e) => setCourseId(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} — {formatCurrency(c.fee, c.currency)} ({c.duration})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Preferred Learning Mode *</label>
                <select value={learningMode} onChange={(e) => setLearningMode(e.target.value as 'Online Live' | 'Self-Paced' | 'Hybrid')} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
                  <option value="Online Live">Online Live Classroom</option>
                  <option value="Self-Paced">Self-Paced (Textbook & Recorded)</option>
                  <option value="Hybrid">Hybrid (Live + Self-Paced)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Reason to Join & Career Goals *</label>
              <textarea required rows={3} value={reasonToJoin} onChange={(e) => setReasonToJoin(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="Explain why you want to take this program and what you hope to achieve..." />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Payment Reference (if you already transferred the fee — optional)</label>
              <input value={feeRef} onChange={(e) => setFeeRef(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" placeholder="e.g. PLR-261222-ABC123 (leave blank to pay after submitting)" />
            </div>
          </section>

          {/* Section 3: Next of Kin */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#2E1065] border-b border-zinc-200 pb-2">
              <Users className="w-4 h-4 text-[#4C1D95]" />
              3. Next of Kin / Emergency Contact
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Full Name *</label>
                <input required value={nokName} onChange={(e) => setNokName(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="Next of kin name" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Relationship *</label>
                <input required value={nokRelationship} onChange={(e) => setNokRelationship(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="e.g. Parent, Spouse, Sibling" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Phone Number *</label>
                <input required type="tel" value={nokPhone} onChange={(e) => setNokPhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="+234 ..." />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Next of Kin Address *</label>
              <input required value={nokAddress} onChange={(e) => setNokAddress(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="Full residential address of next of kin" />
            </div>
          </section>

          {/* Section 4: Optional Identity Verification */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#2E1065] border-b border-zinc-200 pb-2">
              <IdCard className="w-4 h-4 text-[#4C1D95]" />
              4. Recognized Identity Verification (Optional)
            </h3>
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                You may submit NIN, Voter&apos;s Card, International Passport, Driver&apos;s License, or an International National ID. If any external verification site is experiencing downtime, you may leave this optional or check &ldquo;Skip for now&rdquo; so Management can verify manually later. Your ID details are visible only to you and Management.
              </span>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={skipIdForNow}
                onChange={(e) => setSkipIdForNow(e.target.checked)}
                className="rounded border-zinc-300 text-[#4C1D95] focus:ring-[#4C1D95]"
              />
              Skip identity number for now (complete manually with Management later)
            </label>

            {!skipIdForNow && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">ID Document Type</label>
                  <select value={idType} onChange={(e) => setIdType(e.target.value as IdDocumentType)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
                    {ID_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">ID Number (Optional)</label>
                  <input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" placeholder="Leave blank if unavailable" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Issuing Country</label>
                  <input value={idIssuingCountry} onChange={(e) => setIdIssuingCountry(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" placeholder="Nigeria" />
                </div>
              </div>
            )}
          </section>

          <div className="pt-4 border-t border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-zinc-500">
              Submitting creates a pending application. Official student status activates after Management verifies your fee.
            </p>
            <div className="flex gap-2 justify-end shrink-0">
              <button type="button" onClick={resetAndClose} className="px-4 py-2.5 border border-zinc-300 text-zinc-700 text-sm font-medium rounded-lg cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? 'Creating Account & Submitting...'
                  : firebaseUser
                    ? 'Submit Academy Registration'
                    : 'Create Account & Submit Registration'}
              </button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
};
