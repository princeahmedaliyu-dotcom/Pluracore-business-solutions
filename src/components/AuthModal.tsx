import React, { useState } from 'react';
import { ShieldCheck, GraduationCap, Briefcase, UserCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { SUPER_ADMIN_EMAILS } from '../data/defaults';
import { Modal } from './BrandUI';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    authModalPortal,
    authModalMode,
    openAuthModal,
    closeAuthModal,
    signInWithGoogle,
    loginWithEmail,
    registerWithEmail,
    sendPasswordReset,
    courses,
    navigate,
  } = usePlatform();

  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(authModalMode || 'login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('Nigeria');
  const [password, setPassword] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id || '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  React.useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode || 'login');
      setErrorMsg('');
      setInfoMsg('');
    }
  }, [authModalOpen, authModalMode]);

  const portalMeta = {
    customer: { title: 'Customer Portal', icon: UserCheck, desc: 'Purchase services, software solutions, digital products, and track orders.' },
    student: { title: 'Student Portal (Academy)', icon: GraduationCap, desc: 'Inside Academy Portal: registered courses, textbooks, assigned staff & classmates chat.' },
    staff: { title: 'Staff Portal', icon: Briefcase, desc: 'Authorized Pluracore employees and instructors workspace.' },
    management: { title: 'Management Portal', icon: ShieldCheck, desc: 'Executive control center for administrators only.' },
  };

  const active = portalMeta[authModalPortal];
  const Icon = active.icon;

  const routeAfterAuth = (role: string, targetEmail?: string) => {
    const isDefaultMgmt = Boolean(
      targetEmail && SUPER_ADMIN_EMAILS.includes(targetEmail.trim().toLowerCase())
    );
    if (role === 'super_admin' || role === 'management' || isDefaultMgmt) {
      navigate('management-portal');
    } else if (authModalPortal === 'staff' && (role === 'staff' || role === 'instructor')) {
      navigate('staff-portal');
    } else if (authModalPortal === 'student' || role === 'student') {
      navigate('student-portal');
    } else {
      navigate('customer-portal');
    }
  };

  const formatAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('operation-not-allowed')) {
      return 'Email/Password sign-in is not yet enabled in the Firebase Console. Please use "Continue with Google" right now, or enable Email/Password under Firebase Console → Authentication → Sign-in method.';
    }
    if (raw.includes('invalid-credential') || raw.includes('wrong-password')) {
      return 'Invalid email or password. Please try again or reset your password.';
    }
    if (raw.includes('email-already-in-use')) {
      return 'An account with this email already exists. Switch to Sign In instead.';
    }
    if (raw.includes('weak-password')) {
      return 'Password should be at least 6 characters long.';
    }
    if (raw.includes('popup-closed-by-user')) {
      return 'Sign-in window was closed before completing authentication.';
    }
    return raw.replace(/^Firebase:\s*/i, '');
  };

  const handleGoogle = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      const p = await signInWithGoogle('customer');
      routeAfterAuth(p.role, p.email);
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      if (mode === 'reset') {
        await sendPasswordReset(email);
        setInfoMsg('Password reset instructions have been sent to your email.');
        return;
      }
      if (mode === 'login') {
        const p = await loginWithEmail(email, password);
        routeAfterAuth(p.role, p.email || email);
        return;
      }
      if (authModalPortal === 'staff') {
        setErrorMsg('Please use the Staff Registration Portal to submit your staff application.');
        return;
      }
      if (authModalPortal === 'management') {
        const cleanEmail = email.trim().toLowerCase();
        if (!SUPER_ADMIN_EMAILS.includes(cleanEmail)) {
          setErrorMsg(
            'Only the default management emails (Pluracorebusinesssolutions@gmail.com and Aliyugentleahmed@gmail.com) can set up Management access here. Assigned managers should sign in with their provisioned credentials.'
          );
          return;
        }
        const p = await registerWithEmail({
          fullName: fullName.trim() || 'Pluracore Management',
          email: email.trim(),
          phone: phone.trim() || '+2348136821445',
          country: country.trim() || 'Nigeria',
          password,
          role: 'customer',
        });
        setInfoMsg(
          'Management email account created! Check your inbox and click the verification link, then return here or use Continue with Google for immediate full Management access.'
        );
        routeAfterAuth(p.role, p.email);
        return;
      }
      const p = await registerWithEmail({
        fullName,
        email,
        phone,
        country,
        password,
        role: 'customer',
        selectedCourseId: authModalPortal === 'student' ? selectedCourseId : undefined,
      });
      routeAfterAuth(p.role, p.email || email);
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={authModalOpen}
      onClose={closeAuthModal}
      title={active.title}
      subtitle={active.desc}
      maxWidth="max-w-lg"
    >
      {/* Portal Switcher Tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 bg-zinc-100 rounded-lg mb-5">
        {(['customer', 'student', 'staff', 'management'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => {
              openAuthModal(p);
              setErrorMsg('');
              setInfoMsg('');
              if (p === 'staff' && mode === 'register') {
                setMode('login');
              }
            }}
            className={`py-2 px-2 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
              authModalPortal === p
                ? 'bg-white text-[#4C1D95] shadow-sm font-semibold'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3 p-3.5 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] mb-5">
        <Icon className="w-5 h-5 text-[#4C1D95] shrink-0" />
        <div className="text-xs text-zinc-700 leading-relaxed">
          {authModalPortal === 'management' &&
            'Full Management access is enabled for both Google Sign-In and Email/Password Sign-In using Pluracorebusinesssolutions@gmail.com or Aliyugentleahmed@gmail.com (email/password requires clicking the one-time inbox verification link).'}
          {authModalPortal === 'staff' && (
            <div className="space-y-1.5">
              <span>
                Sign in with your approved Pluracore staff credentials. New staff members can apply through the Staff Registration Portal.
              </span>
              <button
                type="button"
                onClick={() => {
                  closeAuthModal();
                  navigate('staff-portal');
                }}
                className="block text-[#4C1D95] font-semibold underline cursor-pointer"
              >
                Open Staff Registration Portal &rarr;
              </button>
            </div>
          )}
          {authModalPortal === 'student' && (
            <div className="space-y-1.5">
              <span>
                Create your account with <strong>email &amp; password</strong> to access the Academy Portal immediately. Once Management approves your registration, your <strong>Student ID</strong>, <strong>Username</strong>, and <strong>Default Access Code</strong> are sent directly to your email.
              </span>
              <button
                type="button"
                onClick={() => {
                  closeAuthModal();
                  navigate('academy');
                }}
                className="block text-[#4C1D95] font-semibold underline cursor-pointer"
              >
                Open Academy Registration Form &rarr;
              </button>
            </div>
          )}
          {authModalPortal === 'customer' &&
            'Create an account with email and password or sign in before proceeding to checkout and payment.'}
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 p-3 mb-4 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {infoMsg && (
        <div className="flex items-start gap-2.5 p-3 mb-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{infoMsg}</span>
        </div>
      )}

      {/* Primary Google Sign-In */}
      <button
        type="button"
        disabled={submitting}
        onClick={handleGoogle}
        className="w-full py-2.5 px-4 border border-zinc-300 rounded-lg bg-white hover:bg-zinc-50 text-sm font-medium text-zinc-900 flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60"
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
        </svg>
        Continue with Google
      </button>

      <div className="my-5 flex items-center gap-3 text-xs text-zinc-400">
        <span className="h-px bg-zinc-200 flex-1" />
        <span>or use email / student username</span>
        <span className="h-px bg-zinc-200 flex-1" />
      </div>

      {/* Mode Switch */}
      <div className="flex items-center gap-4 text-sm font-medium border-b border-zinc-200 mb-4">
        <button
          type="button"
          onClick={() => { setMode('login'); setErrorMsg(''); }}
          className={`pb-2 border-b-2 transition-colors cursor-pointer ${mode === 'login' ? 'border-[#4C1D95] text-[#4C1D95]' : 'border-transparent text-zinc-500'}`}
        >
          Sign In
        </button>
        {(authModalPortal === 'customer' || authModalPortal === 'student' || authModalPortal === 'management') && (
          <button
            type="button"
            onClick={() => { setMode('register'); setErrorMsg(''); }}
            className={`pb-2 border-b-2 transition-colors cursor-pointer ${mode === 'register' ? 'border-[#4C1D95] text-[#4C1D95]' : 'border-transparent text-zinc-500'}`}
          >
            {authModalPortal === 'management' ? 'Set Email Password' : 'Create Account'}
          </button>
        )}
        <button
          type="button"
          onClick={() => { setMode('reset'); setErrorMsg(''); }}
          className={`pb-2 border-b-2 transition-colors cursor-pointer ${mode === 'reset' ? 'border-[#4C1D95] text-[#4C1D95]' : 'border-transparent text-zinc-500'}`}
        >
          Reset Password
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === 'register' && (
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Full Name</label>
            <input
              required
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Amina Bello"
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">
            {mode === 'login' ? 'Email, Student ID, or Username' : 'Email Address'}
          </label>
          <input
            required
            type={mode === 'login' ? 'text' : 'email'}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={mode === 'login' ? 'you@email.com, PLR-STU-2026-..., or plr.name.123' : 'you@company.com'}
            className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
          />
          {mode === 'login' && authModalPortal === 'student' && (
            <p className="text-[11px] text-zinc-500 mt-1">
              Approved students can sign in with their registered email, generated Student ID, or auto-generated username (e.g. <span className="font-mono">plr.firstname.lastname.123</span>).
            </p>
          )}
        </div>

        {mode === 'register' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Phone Number</label>
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+234 800 000 0000"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Country</label>
                <input
                  required
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Nigeria"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                />
              </div>
            </div>

            {authModalPortal === 'student' && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Selected Course</label>
                <select
                  value={selectedCourseId}
                  onChange={(e) => setSelectedCourseId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.duration})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </>
        )}

        {mode !== 'reset' && (
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Password</label>
            <input
              required
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 px-4 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
        >
          {submitting
            ? 'Processing...'
            : mode === 'reset'
            ? 'Send Password Reset Link'
            : mode === 'register'
            ? authModalPortal === 'management'
              ? 'Create Management Email Login'
              : 'Create Account'
            : `Sign In to ${active.title}`}
        </button>
      </form>
    </Modal>
  );
};
