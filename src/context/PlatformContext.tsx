import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  makeSafeId,
  OperationType,
  testConnection,
} from '../lib/firebase';
import {
  DEFAULT_COURSES,
  DEFAULT_DOMAIN_EXTENSIONS,
  DEFAULT_PRODUCTS,
  DEFAULT_SERVICES,
  DEFAULT_SITE_SETTINGS,
  OFFICIAL_PAYMENT_ACCOUNTS,
  SUPER_ADMIN_EMAILS,
} from '../data/defaults';
import {
  AppRoute,
  CartItem,
  Course,
  DomainExtension,
  Order,
  PaymentAccount,
  ProductItem,
  ServiceItem,
  SitePage,
  SiteSettings,
  StaffDirectoryRecord,
  UserProfile,
  UserRole,
} from '../types/pluracore';
import { makeStaffEmailKey, makeUsernameKey } from '../lib/format';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface RegisterPayload {
  fullName: string;
  email: string;
  phone: string;
  country: string;
  password: string;
  role: 'customer' | 'student';
  selectedCourseId?: string;
}

interface PlatformContextValue {
  route: AppRoute;
  activePageSlug: string | null;
  navigate: (route: AppRoute, pageSlug?: string) => void;
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  isSuperAdmin: boolean;
  isSuperAdminEmail: boolean;
  isManagement: boolean;
  isStaff: boolean;
  isApprovedStaff: boolean;
  isInstructor: boolean;
  settings: SiteSettings;
  pages: SitePage[];
  paymentAccounts: PaymentAccount[];
  extensions: DomainExtension[];
  services: ServiceItem[];
  products: ProductItem[];
  courses: Course[];
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  authModalOpen: boolean;
  authModalPortal: 'customer' | 'student' | 'staff' | 'management';
  authModalMode: 'login' | 'register' | 'reset';
  openAuthModal: (portal?: 'customer' | 'student' | 'staff' | 'management', mode?: 'login' | 'register' | 'reset') => void;
  closeAuthModal: () => void;
  addToCart: (item: CartItem) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  signInWithGoogle: (intendedRole?: 'customer' | 'student') => Promise<UserProfile>;
  loginWithEmail: (identifier: string, password: string) => Promise<UserProfile>;
  registerWithEmail: (payload: RegisterPayload) => Promise<UserProfile>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthVerification: () => Promise<UserProfile | null>;
  logout: () => Promise<void>;
  refreshPublicData: () => Promise<void>;
  refreshPaymentAccounts: () => Promise<void>;
  seedInitialCatalog: () => Promise<void>;
  logAudit: (action: string, target: string, details: string) => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  toast: ToastState | null;
  clearToast: () => void;
  createOrderFromCart: () => Promise<Order>;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

const CART_STORAGE_KEY = 'pluracore_cart_v1';

function parseHash(): { route: AppRoute; slug: string | null } {
  const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
  const hash = rawHash.split('?')[0].trim();
  if (!hash || hash === 'home') return { route: 'home', slug: null };
  if (hash.startsWith('page/')) {
    return { route: 'page', slug: hash.slice(5) };
  }
  const valid: AppRoute[] = [
    'home',
    'domains',
    'services',
    'academy',
    'about',
    'contact',
    'customer-portal',
    'student-portal',
    'staff-portal',
    'management-portal',
  ];
  return valid.includes(hash as AppRoute)
    ? { route: hash as AppRoute, slug: null }
    : { route: 'home', slug: null };
}

function getAuthEmail(user: User | null | undefined, fallbackEmail?: string | null): string | null {
  if (!user) return null;
  const direct = user.email?.trim();
  if (direct) return direct;
  const fromProvider = user.providerData?.find((p) => p?.email?.trim())?.email?.trim();
  if (fromProvider) return fromProvider;
  const fromFallback = fallbackEmail?.trim();
  if (fromFallback) return fromFallback;
  return null;
}

function isGoogleLinked(user: User | null | undefined): boolean {
  if (!user) return false;
  return Boolean(user.providerData?.some((p) => p?.providerId === 'google.com'));
}

function isEmailSuperAdminMatch(email?: string | null): boolean {
  if (!email) return false;
  return SUPER_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

function isEmailSuperAdmin(email?: string | null, verified?: boolean): boolean {
  if (!email || !verified) return false;
  return isEmailSuperAdminMatch(email);
}

export const PlatformProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = parseHash();
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [activePageSlug, setActivePageSlug] = useState<string | null>(initial.slug);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [pages, setPages] = useState<SitePage[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccount[]>(OFFICIAL_PAYMENT_ACCOUNTS);
  const [extensions, setExtensions] = useState<DomainExtension[]>(DEFAULT_DOMAIN_EXTENSIONS);
  const [services, setServices] = useState<ServiceItem[]>(DEFAULT_SERVICES);
  const [products, setProducts] = useState<ProductItem[]>(DEFAULT_PRODUCTS);
  const [courses, setCourses] = useState<Course[]>(DEFAULT_COURSES);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalPortal, setAuthModalPortal] = useState<'customer' | 'student' | 'staff' | 'management'>('customer');
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'reset'>('login');
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHash();
      setRoute(parsed.route);
      setActivePageSlug(parsed.slug);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute, pageSlug?: string) => {
    setRoute(nextRoute);
    setActivePageSlug(pageSlug || null);
    window.location.hash = nextRoute === 'page' && pageSlug ? `#/page/${pageSlug}` : `#/${nextRoute}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Load startup connection check
  useEffect(() => {
    testConnection();
  }, []);

  const refreshPublicData = useCallback(async () => {
    let remoteCatalogManaged = false;
    let removedCourseIds: string[] = [];
    let removedServiceIds: string[] = [];
    let removedProductIds: string[] = [];

    try {
      const settingsSnap = await getDoc(doc(db, 'siteSettings', 'main'));
      if (settingsSnap.exists()) {
        const remote = settingsSnap.data() as Partial<SiteSettings>;
        remoteCatalogManaged = Boolean(remote.catalogManaged);
        removedCourseIds = Array.isArray(remote.removedCourseIds) ? remote.removedCourseIds : [];
        removedServiceIds = Array.isArray(remote.removedServiceIds) ? remote.removedServiceIds : [];
        removedProductIds = Array.isArray(remote.removedProductIds) ? remote.removedProductIds : [];
        const logoUrl =
          !remote.logoUrl || remote.logoUrl.includes('pluracore_logo_1797968466934.jpg')
            ? DEFAULT_SITE_SETTINGS.logoUrl
            : remote.logoUrl;
        setSettings((prev) => ({
          ...prev,
          ...remote,
          logoUrl,
          navLabels: { ...prev.navLabels, ...(remote.navLabels || {}) },
          registrarConfig: { ...prev.registrarConfig, ...(remote.registrarConfig || {}) },
        }));
      }
    } catch {
      // Keep default branding if not yet seeded
    }

    try {
      const [extSnap, srvSnap, prodSnap, crsSnap, pgSnap] = await Promise.all([
        getDocs(query(collection(db, 'domainExtensions'), limit(50))),
        getDocs(query(collection(db, 'services'), where('published', '==', true), limit(50))),
        getDocs(query(collection(db, 'products'), where('published', '==', true), limit(40))),
        getDocs(query(collection(db, 'courses'), where('published', '==', true), limit(40))),
        getDocs(query(collection(db, 'sitePages'), where('published', '==', true), limit(25))),
      ]);
      if (!extSnap.empty) {
        setExtensions(extSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DomainExtension, 'id'>) })));
      }
      if (!srvSnap.empty || remoteCatalogManaged) {
        setServices(
          srvSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceItem, 'id'>) }))
            .filter((s) => !removedServiceIds.includes(s.id))
        );
      } else if (removedServiceIds.length > 0) {
        setServices(DEFAULT_SERVICES.filter((s) => !removedServiceIds.includes(s.id)));
      }
      if (!prodSnap.empty || remoteCatalogManaged) {
        setProducts(
          prodSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ProductItem, 'id'>) }))
            .filter((p) => !removedProductIds.includes(p.id))
        );
      } else if (removedProductIds.length > 0) {
        setProducts(DEFAULT_PRODUCTS.filter((p) => !removedProductIds.includes(p.id)));
      }
      if (!crsSnap.empty || remoteCatalogManaged) {
        setCourses(
          crsSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Course, 'id'>) }))
            .filter((c) => !removedCourseIds.includes(c.id))
        );
      } else if (removedCourseIds.length > 0) {
        setCourses(DEFAULT_COURSES.filter((c) => !removedCourseIds.includes(c.id)));
      }
      if (!pgSnap.empty) {
        setPages(
          pgSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<SitePage, 'id'>) }))
            .sort((a, b) => (a.navOrder || 99) - (b.navOrder || 99))
        );
      }
    } catch {
      // Keep defaults when Firestore collections are empty or offline
    }
  }, []);

  const refreshPaymentAccounts = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const snap = await getDocs(query(collection(db, 'paymentAccounts'), limit(10)));
      if (!snap.empty) {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentAccount, 'id'>) }))
          .sort((a, b) => a.displayOrder - b.displayOrder);
        setPaymentAccounts(list);
      } else {
        setPaymentAccounts(OFFICIAL_PAYMENT_ACCOUNTS);
      }
    } catch {
      setPaymentAccounts(OFFICIAL_PAYMENT_ACCOUNTS);
    }
  }, []);

  useEffect(() => {
    refreshPublicData();
  }, [refreshPublicData]);

  // Apply live CMS branding colors, fonts, and SEO metadata immediately
  useEffect(() => {
    document.documentElement.style.setProperty('--color-royal-800', settings.primaryColor || '#4C1D95');
    document.documentElement.style.setProperty('--color-gold-500', settings.accentColor || '#C9A24B');
    if (settings.seoTitle) {
      document.title = settings.seoTitle;
    }
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && settings.seoDescription) {
      metaDesc.setAttribute('content', settings.seoDescription);
    }
  }, [settings.primaryColor, settings.accentColor, settings.seoTitle, settings.seoDescription]);

  const ensureUserProfile = useCallback(
    async (user: User, intendedRole: 'customer' | 'student' = 'customer', extra?: Partial<UserProfile>): Promise<UserProfile> => {
      const userRef = doc(db, 'users', user.uid);
      const resolvedAuthEmail = getAuthEmail(user, extra?.email);
      const trustedVerified = Boolean(user.emailVerified || isGoogleLinked(user));
      const isBootstrapAdmin = isEmailSuperAdmin(resolvedAuthEmail, trustedVerified);
      const now = new Date().toISOString();

      if (isBootstrapAdmin) {
        setDoc(
          doc(db, 'admins', user.uid),
          {
            uid: user.uid,
            email: resolvedAuthEmail || '',
            role: 'super_admin',
            updatedAt: now,
          },
          { merge: true }
        ).catch(() => null);
      }

      // Check for a Management-created staff directory profile matching this verified email
      let staffInvite: StaffDirectoryRecord | null = null;
      if (resolvedAuthEmail && trustedVerified && !isBootstrapAdmin) {
        try {
          const staffSnap = await getDoc(doc(db, 'staffProfiles', makeStaffEmailKey(resolvedAuthEmail)));
          if (staffSnap.exists()) {
            const candidate = staffSnap.data() as StaffDirectoryRecord;
            if (
              candidate.status === 'active' &&
              (candidate.role === 'staff' || candidate.role === 'instructor' || candidate.role === 'management')
            ) {
              staffInvite = candidate;
            }
          }
        } catch {
          // Non-fatal: continue with regular user resolution
        }
      }

      const staffFields: Partial<UserProfile> = staffInvite
        ? {
            role: staffInvite.role,
            staffId: staffInvite.staffId,
            fullName: staffInvite.fullName || extra?.fullName || user.displayName || user.email?.split('@')[0] || 'Pluracore Staff',
            phone: staffInvite.phone || extra?.phone || '',
            altPhone: staffInvite.altPhone || '',
            country: staffInvite.country || extra?.country || 'Nigeria',
            address: staffInvite.address || '',
            department: staffInvite.department || '',
            jobTitle: staffInvite.jobTitle || '',
            employmentType: staffInvite.employmentType || '',
            startDate: staffInvite.startDate || '',
            qualification: staffInvite.qualification || '',
            bio: staffInvite.bio || '',
            responsibilities: staffInvite.responsibilities || '',
            specifications: staffInvite.specifications || '',
            emergencyContactName: staffInvite.emergencyContactName || '',
            emergencyContactPhone: staffInvite.emergencyContactPhone || '',
            emergencyContactRelationship: staffInvite.emergencyContactRelationship || '',
            staffStatus: staffInvite.status,
            suspended: false,
          }
        : {};

      try {
        const existingSnap = await getDoc(userRef);
        if (existingSnap.exists()) {
          const data = existingSnap.data() as UserProfile;
          const resolvedRole: UserRole = isBootstrapAdmin
            ? 'super_admin'
            : staffInvite && data.role !== 'super_admin'
              ? staffInvite.role
              : data.role;

          if (isBootstrapAdmin && (data.role !== 'super_admin' || (!data.email && resolvedAuthEmail))) {
            try {
              await updateDoc(userRef, {
                role: 'super_admin',
                ...(resolvedAuthEmail ? { email: resolvedAuthEmail } : {}),
                emailVerified: trustedVerified,
                updatedAt: now,
              });
            } catch {
              // Token claim may still be refreshing; return super_admin in memory so user lands in Management Portal
            }
            return {
              ...data,
              email: data.email || resolvedAuthEmail || '',
              role: 'super_admin',
              emailVerified: trustedVerified,
            };
          } else if (
            staffInvite &&
            data.role !== 'super_admin' &&
            (data.role !== staffInvite.role || !data.staffId || data.staffId !== staffInvite.staffId)
          ) {
            await updateDoc(userRef, {
              ...staffFields,
              emailVerified: trustedVerified,
              updatedAt: now,
            });
            return { ...data, ...staffFields, role: resolvedRole, emailVerified: trustedVerified };
          }
          return {
            ...data,
            email: data.email || resolvedAuthEmail || '',
            role: resolvedRole,
            emailVerified: trustedVerified,
          };
        }
      } catch (readErr) {
        // Never fall through to setDoc on a read failure: if the document already exists,
        // setDoc would evaluate allow update and could fail or risk overwriting role/profile data.
        handleFirestoreError(readErr, OperationType.GET, `users/${user.uid}`, true);
        const fallbackEmail =
          user.email || user.providerData?.find((p) => p.email)?.email || extra?.email || '';
        return {
          uid: user.uid,
          fullName:
            staffInvite?.fullName ||
            extra?.fullName ||
            user.displayName ||
            (fallbackEmail ? fallbackEmail.split('@')[0] : 'Pluracore User'),
          email: fallbackEmail,
          phone: staffInvite?.phone || extra?.phone || '',
          country: staffInvite?.country || extra?.country || 'Nigeria',
          role: isBootstrapAdmin ? 'super_admin' : staffInvite ? staffInvite.role : 'customer',
          selectedCourseId: extra?.selectedCourseId || '',
          studentApproved: false,
          suspended: false,
          emailVerified: user.emailVerified,
          createdAt: now,
          updatedAt: now,
          ...(staffInvite ? staffFields : {}),
        };
      }

      const resolvedEmail = resolvedAuthEmail || '';
      const newProfile: UserProfile = {
        uid: user.uid,
        fullName:
          staffInvite?.fullName ||
          extra?.fullName ||
          user.displayName ||
          (resolvedEmail ? resolvedEmail.split('@')[0] : 'Pluracore User'),
        email: resolvedEmail,
        phone: staffInvite?.phone || extra?.phone || '',
        country: staffInvite?.country || extra?.country || 'Nigeria',
        role: isBootstrapAdmin ? 'super_admin' : staffInvite ? staffInvite.role : 'customer',
        selectedCourseId: extra?.selectedCourseId || '',
        studentApproved: false,
        suspended: false,
        emailVerified: trustedVerified,
        createdAt: now,
        updatedAt: now,
        ...(staffInvite ? staffFields : {}),
      };
      try {
        await setDoc(userRef, newProfile);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`, true);
      }
      return newProfile;
    },
    []
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        const p = await ensureUserProfile(user);
        setProfile(p);
        refreshPaymentAccounts();
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [ensureUserProfile, refreshPaymentAccounts]);

  const effectiveAuthEmail = getAuthEmail(firebaseUser, profile?.email);
  const isSuperAdminEmail = Boolean(firebaseUser && isEmailSuperAdminMatch(effectiveAuthEmail));
  const isSuperAdmin = Boolean(
    firebaseUser &&
      (isEmailSuperAdmin(effectiveAuthEmail, Boolean(firebaseUser.emailVerified || isGoogleLinked(firebaseUser))) ||
        (profile?.role === 'super_admin' && isSuperAdminEmail))
  );
  const isManagement = isSuperAdmin || profile?.role === 'management';
  const isInstructor = isManagement || profile?.role === 'instructor';
  const isStaff = isManagement || profile?.role === 'staff' || profile?.role === 'instructor';
  const isApprovedStaff = Boolean(
    isManagement ||
      (isStaff &&
        !profile?.suspended &&
        profile?.staffStatus !== 'pending_approval' &&
        profile?.staffStatus !== 'rejected' &&
        profile?.staffStatus !== 'suspended' &&
        (profile?.staffStatus === 'active' || Boolean(profile?.staffId)))
  );

  const openAuthModal = useCallback(
    (
      portal: 'customer' | 'student' | 'staff' | 'management' = 'customer',
      mode: 'login' | 'register' | 'reset' = 'login'
    ) => {
      setAuthModalPortal(portal);
      setAuthModalMode(mode);
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  const signInWithGoogle = useCallback(
    async (intendedRole: 'customer' | 'student' = 'customer') => {
      const cred = await signInWithPopup(auth, googleProvider);
      try {
        await cred.user.reload();
        await cred.user.getIdToken(true);
      } catch {
        // Proceed with credential user if reload fails transiently
      }
      const activeUser = auth.currentUser || cred.user;
      setFirebaseUser(activeUser);
      const p = await ensureUserProfile(activeUser, intendedRole);
      setProfile(p);
      setAuthModalOpen(false);
      await refreshPaymentAccounts();
      notify(`Welcome back, ${p.fullName}.`, 'success');
      return p;
    },
    [ensureUserProfile, notify, refreshPaymentAccounts]
  );

  const loginWithEmail = useCallback(
    async (identifier: string, password: string) => {
      const clean = identifier.trim();
      let resolvedEmail = clean;
      if (!clean.includes('@')) {
        const key = makeUsernameKey(clean);
        if (!key) {
          throw new Error('Enter a valid email address or generated student username.');
        }
        const idxSnap = await getDoc(doc(db, 'usernameIndex', key));
        if (!idxSnap.exists() || !idxSnap.data()?.email) {
          throw new Error('No approved student account matched that username. Check your Student ID approval notice or sign in with your email address.');
        }
        resolvedEmail = String(idxSnap.data().email).trim().toLowerCase();
      }
      const cred = await signInWithEmailAndPassword(auth, resolvedEmail, password);
      try {
        await cred.user.reload();
        await cred.user.getIdToken(true);
      } catch {
        // Proceed with credential user if reload fails transiently
      }
      const activeUser = auth.currentUser || cred.user;
      setFirebaseUser(activeUser);
      const p = await ensureUserProfile(activeUser);
      setProfile(p);
      setAuthModalOpen(false);
      await refreshPaymentAccounts();
      notify(`Signed in as ${p.fullName}.`, 'success');
      return p;
    },
    [ensureUserProfile, notify, refreshPaymentAccounts]
  );

  const registerWithEmail = useCallback(
    async (payload: RegisterPayload) => {
      const cred = await createUserWithEmailAndPassword(auth, payload.email.trim(), payload.password);
      await updateProfile(cred.user, { displayName: payload.fullName.trim() });
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // non-blocking
      }
      const p = await ensureUserProfile(cred.user, payload.role, {
        fullName: payload.fullName.trim(),
        phone: payload.phone.trim(),
        country: payload.country.trim(),
        selectedCourseId: payload.selectedCourseId || '',
      });
      setProfile(p);
      setAuthModalOpen(false);
      await refreshPaymentAccounts();
      notify('Account created! Please check your email inbox for verification.', 'success');
      return p;
    },
    [ensureUserProfile, notify, refreshPaymentAccounts]
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
    notify('Password reset link sent to your email address.', 'success');
  }, [notify]);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    notify('Verification email sent.', 'success');
  }, [notify]);

  const refreshAuthVerification = useCallback(async (): Promise<UserProfile | null> => {
    if (!auth.currentUser) return null;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const refreshedUser = auth.currentUser;
    setFirebaseUser(refreshedUser);
    const p = await ensureUserProfile(refreshedUser);
    setProfile(p);
    await refreshPaymentAccounts();
    if (refreshedUser.emailVerified) {
      notify('Email verified! Your account permissions have been refreshed.', 'success');
    } else {
      notify('Your email is still pending verification. Please open the verification link in your inbox first.', 'info');
    }
    return p;
  }, [ensureUserProfile, notify, refreshPaymentAccounts]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    notify('You have been signed out safely.', 'info');
    navigate('home');
  }, [navigate, notify]);

  const addToCart = useCallback(
    (item: CartItem) => {
      setCart((prev) => {
        if (prev.some((x) => x.id === item.id)) {
          notify(`${item.title} is already in your cart.`, 'info');
          return prev;
        }
        notify(`Added ${item.title} to your cart.`, 'success');
        return [...prev, item];
      });
      setCartOpen(true);
    },
    [notify]
  );

  const removeFromCart = useCallback((id: string) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const logAudit = useCallback(async (action: string, target: string, details: string) => {
    if (!auth.currentUser) return;
    try {
      const id = makeSafeId('aud');
      await setDoc(doc(db, 'auditLogs', id), {
        actorId: auth.currentUser.uid,
        actorEmail: auth.currentUser.email || '',
        action: action.slice(0, 100),
        target: target.slice(0, 160),
        details: details.slice(0, 600),
        createdAt: new Date().toISOString(),
      });
    } catch {
      // Non-fatal
    }
  }, []);

  const seedInitialCatalog = useCallback(async () => {
    if (!isManagement) {
      notify('Only Management can initialize the central database.', 'error');
      return;
    }
    const now = new Date().toISOString();
    const batch1 = writeBatch(db);
    batch1.set(doc(db, 'siteSettings', 'main'), {
      ...settings,
      catalogManaged: true,
      removedCourseIds: [],
      removedServiceIds: [],
      removedProductIds: [],
      updatedAt: now,
    });
    OFFICIAL_PAYMENT_ACCOUNTS.forEach((acc) => {
      batch1.set(doc(db, 'paymentAccounts', acc.id), { ...acc, updatedAt: now });
    });
    DEFAULT_DOMAIN_EXTENSIONS.forEach((ext) => {
      batch1.set(doc(db, 'domainExtensions', ext.id), ext);
    });
    await batch1.commit();

    const batch2 = writeBatch(db);
    DEFAULT_SERVICES.forEach((srv) => {
      batch2.set(doc(db, 'services', srv.id), { ...srv, updatedAt: now });
    });
    DEFAULT_PRODUCTS.forEach((prod) => {
      batch2.set(doc(db, 'products', prod.id), prod);
    });
    await batch2.commit();

    const batch3 = writeBatch(db);
    DEFAULT_COURSES.forEach((crs) => {
      batch3.set(doc(db, 'courses', crs.id), crs);
    });
    await batch3.commit();

    await logAudit('CATALOG_INITIALIZED', 'Database', 'Published official settings, 3 payment accounts, 21 extensions, 26 services, 4 products, and 20 academy courses.');
    await refreshPublicData();
    await refreshPaymentAccounts();
    notify('Central Pluracore database initialized with all official records.', 'success');
  }, [isManagement, logAudit, notify, refreshPaymentAccounts, refreshPublicData, settings]);

  const createOrderFromCart = useCallback(async (): Promise<Order> => {
    if (!firebaseUser || !profile) {
      openAuthModal('customer');
      throw new Error('Please sign in or create an account before placing an order.');
    }
    if (cart.length === 0) {
      throw new Error('Your shopping cart is empty.');
    }
    const orderId = makeSafeId('ord');
    const now = new Date().toISOString();
    const refCode = `PLR-${now.slice(2, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const totalAmount = cart.reduce((s, item) => s + item.price, 0);

    const newOrder: Order = {
      id: orderId,
      userId: firebaseUser.uid,
      customerName: profile.fullName,
      customerEmail: profile.email,
      items: cart,
      totalAmount,
      currency: 'NGN',
      paymentReference: refCode,
      status: 'awaiting_payment',
      createdAt: now,
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'orders', orderId), newOrder);
      // Create linked pending domain records & student enrollments
      for (const item of cart) {
        if (item.kind === 'domain') {
          const domId = makeSafeId('dom');
          const exp = new Date();
          exp.setFullYear(exp.getFullYear() + 1);
          await setDoc(doc(db, 'domainRecords', domId), {
            userId: firebaseUser.uid,
            orderId,
            domainName: String(item.meta?.domain || item.title),
            extension: String(item.meta?.extension || '.com'),
            action: (item.meta?.action as 'register' | 'renew' | 'transfer') || 'register',
            price: item.price,
            status: 'pending_payment',
            registeredAt: now,
            expiresAt: exp.toISOString(),
          });
        }
        if (item.kind === 'course') {
          const enrId = makeSafeId('enr');
          await setDoc(doc(db, 'enrollments', enrId), {
            studentId: firebaseUser.uid,
            studentName: profile.fullName,
            studentEmail: profile.email,
            courseId: String(item.meta?.courseId || item.id.replace('course-', '')),
            courseTitle: item.title,
            orderId,
            status: 'pending_payment',
            progressPercent: 0,
            completedModules: [],
            createdAt: now,
            updatedAt: now,
          });
        }
      }
      clearCart();
      setCartOpen(false);
      notify(`Order ${refCode} created. Select a payment bank to complete transfer.`, 'success');
      return newOrder;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
      throw err;
    }
  }, [cart, clearCart, firebaseUser, notify, openAuthModal, profile]);

  return (
    <PlatformContext.Provider
      value={{
        route,
        activePageSlug,
        navigate,
        authReady,
        firebaseUser,
        profile,
        isSuperAdmin,
        isSuperAdminEmail,
        isManagement,
        isStaff,
        isApprovedStaff,
        isInstructor,
        settings,
        pages,
        paymentAccounts,
        extensions,
        services,
        products,
        courses,
        cart,
        cartOpen,
        setCartOpen,
        authModalOpen,
        authModalPortal,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        addToCart,
        removeFromCart,
        clearCart,
        signInWithGoogle,
        loginWithEmail,
        registerWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshAuthVerification,
        logout,
        refreshPublicData,
        refreshPaymentAccounts,
        seedInitialCatalog,
        logAudit,
        notify,
        toast,
        clearToast,
        createOrderFromCart,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
};

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
