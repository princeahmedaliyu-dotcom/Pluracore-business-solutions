import React, { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  Check,
  FileText,
  Download,
  Globe,
  ShoppingBag,
  MessageSquare,
  Bell,
  User,
  LogOut,
  Upload,
  CheckCircle2,
  AlertCircle,
  Megaphone,
  RefreshCw,
  Mail,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, makeSafeId, handleFirestoreError, OperationType } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { formatCurrency, formatDate, safeExternalUrl } from '../lib/format';
import { downloadDigitalProductPdf, downloadInvoicePdf, downloadReceiptPdf } from '../lib/pdfGenerator';
import { Modal, formatStatusLabel, statusTextStyle } from '../components/BrandUI';
import { DirectContactDesk } from '../components/DirectContactDesk';
import {
  Announcement,
  DomainRecord,
  NotificationItem,
  Order,
  SupportTicket,
} from '../types/pluracore';

type Tab = 'orders' | 'domains' | 'downloads' | 'tickets' | 'desk' | 'notifications' | 'announcements' | 'profile';

export const CustomerPortal: React.FC = () => {
  const {
    profile,
    firebaseUser,
    authReady,
    openAuthModal,
    paymentAccounts,
    extensions,
    products,
    addToCart,
    setCartOpen,
    settings,
    notify,
    logout,
    resendVerificationEmail,
    navigate,
  } = usePlatform();

  const [tab, setTab] = useState<Tab>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [domains, setDomains] = useState<DomainRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  const [payOrder, setPayOrder] = useState<Order | null>(null);
  const [selectedBankId, setSelectedBankId] = useState<string>('');
  const [evidenceName, setEvidenceName] = useState('');
  const [evidenceDataUrl, setEvidenceDataUrl] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [submittedConfirmation, setSubmittedConfirmation] = useState('');

  const [newTicket, setNewTicket] = useState({ subject: '', category: 'Order Support', message: '' });
  const [profileForm, setProfileForm] = useState({ fullName: '', phone: '', country: '' });

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const queries = [
        getDocs(query(collection(db, 'orders'), where('userId', '==', firebaseUser.uid), limit(50))),
        getDocs(query(collection(db, 'domainRecords'), where('userId', '==', firebaseUser.uid), limit(50))),
        getDocs(query(collection(db, 'supportTickets'), where('userId', '==', firebaseUser.uid), limit(40))),
        getDocs(query(collection(db, 'notifications'), where('userId', '==', firebaseUser.uid), limit(40))),
        getDocs(query(collection(db, 'announcements'), limit(40))),
      ];
      if (firebaseUser.email && firebaseUser.emailVerified) {
        queries.push(
          getDocs(
            query(
              collection(db, 'domainRecords'),
              where('ownerEmail', '==', firebaseUser.email.toLowerCase()),
              limit(30)
            )
          )
        );
      }
      const results = await Promise.all(queries);
      const [ordSnap, domSnap, tktSnap, notSnap, annSnap, domByEmailSnap] = results;
      const ordList = ordSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setOrders(ordList);
      const domMap = new Map<string, DomainRecord>();
      domSnap.docs.forEach((d) => domMap.set(d.id, { id: d.id, ...(d.data() as Omit<DomainRecord, 'id'>) }));
      if (domByEmailSnap) {
        domByEmailSnap.docs.forEach((d) => domMap.set(d.id, { id: d.id, ...(d.data() as Omit<DomainRecord, 'id'>) }));
      }
      setDomains(Array.from(domMap.values()));
      setTickets(
        tktSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setNotifs(
        notSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setAnnouncements(
        annSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }))
          .filter((a) => a.audience === 'all' || a.audience === 'customers')
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'orders', true);
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (profile) {
      setProfileForm({
        fullName: profile.fullName || '',
        phone: profile.phone || '',
        country: profile.country || 'Nigeria',
      });
    }
  }, [profile]);

  useEffect(() => {
    if (authReady && firebaseUser) {
      loadData();
    } else if (authReady) {
      setLoading(false);
    }
  }, [authReady, firebaseUser, loadData]);

  useEffect(() => {
    const activeBanks = paymentAccounts.filter((a) => a.active !== false);
    if ((!selectedBankId || !activeBanks.some((b) => b.id === selectedBankId)) && activeBanks.length > 0) {
      setSelectedBankId(activeBanks[0].id);
    }
  }, [paymentAccounts, selectedBankId]);

  if (!authReady) {
    return <div className="p-16 text-center text-sm text-zinc-500">Loading Customer Portal...</div>;
  }

  if (!firebaseUser || !profile) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <ShoppingBag className="w-10 h-10 text-[#4C1D95] mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-zinc-900">Customer Portal</h1>
        <p className="text-sm text-zinc-600 mt-2 mb-6">
          Sign in or create an account to view orders, official bank payment instructions, domains, invoices, receipts, and downloads.
        </p>
        <button
          onClick={() => openAuthModal('customer')}
          className="px-6 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const verifiedDownloads = orders
    .filter((o) => ['verified', 'in_progress', 'completed'].includes(o.status))
    .flatMap((o) => o.items.filter((i) => i.kind === 'product').map((i) => ({ ...i, orderRef: o.paymentReference })));

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    notify(
      id.startsWith('dns-')
        ? 'Full DNS setup details copied to clipboard.'
        : id.startsWith('ns-')
        ? 'Nameservers copied to clipboard.'
        : 'Account number copied to clipboard.',
      'success'
    );
    setTimeout(() => setCopiedId(''), 2000);
  };

  const handleEvidenceFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 180 * 1024) {
      notify('Please compress image evidence under 180 KB for instant upload.', 'error');
      return;
    }
    setEvidenceName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEvidenceDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const submitPaymentProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payOrder) return;
    const activeBanks = paymentAccounts.filter((a) => a.active !== false);
    const bank = activeBanks.find((b) => b.id === selectedBankId) || activeBanks[0];
    if (!bank) return;
    setSubmittingPay(true);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'orders', payOrder.id), {
        selectedBankId: bank.id,
        selectedBankName: bank.bankName,
        selectedAccountNumber: bank.accountNumber,
        evidenceName: evidenceName || 'Bank transfer confirmation',
        evidenceUrl: evidenceDataUrl || '',
        paymentNote: paymentNote.trim(),
        status: 'pending_verification',
        updatedAt: now,
      });
      setSubmittedConfirmation(
        'Your payment has been submitted successfully and is awaiting verification by Pluracore Business Solutions.'
      );
      setPayOrder(null);
      setEvidenceName('');
      setEvidenceDataUrl('');
      setPaymentNote('');
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${payOrder.id}`, true);
      notify('Could not submit payment evidence. Ensure file is under 180 KB.', 'error');
    } finally {
      setSubmittingPay(false);
    }
  };

  const submitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = makeSafeId('tkt');
    await setDoc(doc(db, 'supportTickets', id), {
      userId: firebaseUser.uid,
      name: profile.fullName,
      email: profile.email,
      phone: profile.phone || '',
      category: newTicket.category,
      subject: newTicket.subject.trim(),
      message: newTicket.message.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    setNewTicket({ subject: '', category: 'Order Support', message: '' });
    notify('Support ticket submitted.', 'success');
    loadData();
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateDoc(doc(db, 'users', firebaseUser.uid), {
      fullName: profileForm.fullName.trim(),
      phone: profileForm.phone.trim(),
      country: profileForm.country.trim(),
      updatedAt: new Date().toISOString(),
    });
    notify('Profile updated successfully.', 'success');
  };

  const unreadNotifCount = notifs.filter((n) => !n.read).length;

  const markNotifRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
      setNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`, true);
    }
  };

  const handleRenewDomain = (d: DomainRecord) => {
    const ext = extensions.find((e) => e.extension.toLowerCase() === d.extension.toLowerCase());
    const renewPrice = ext?.renewalPrice || d.price || 15000;
    addToCart({
      id: `dom-renew-${d.domainName}-${Date.now()}`,
      kind: 'domain',
      title: `Renew ${d.domainName}`,
      subtitle: `1-year domain renewal (${d.extension})`,
      price: renewPrice,
      currency: ext?.currency || 'NGN',
      meta: { domainName: d.domainName, extension: d.extension, action: 'renew' },
    });
    setCartOpen(true);
    notify(`Added 1-year renewal for ${d.domainName} to cart.`, 'info');
  };

  const handleDownloadProduct = (item: { id: string; title: string; subtitle?: string; meta?: Record<string, string | number> }) => {
    const prod = products.find((p) => p.id === item.id || p.title === item.title);
    const externalUrl = prod?.downloadUrl && !prod.downloadUrl.startsWith('internal:') ? prod.downloadUrl : '';
    if (externalUrl) {
      const safe = safeExternalUrl(externalUrl);
      if (safe && safe !== '#') {
        window.open(safe, '_blank', 'noopener,noreferrer');
        return;
      }
    }
    downloadDigitalProductPdf(
      item.title,
      prod?.fileLabel || item.subtitle || 'Corporate Resource Package',
      prod?.category || 'Digital Product',
      settings
    );
    notify(`Downloaded ${item.title} PDF package.`, 'success');
  };

  const navTabs: Array<{ id: Tab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'orders', label: 'Orders & Checkout', icon: ShoppingBag },
    { id: 'domains', label: 'My Domains', icon: Globe },
    { id: 'downloads', label: 'Downloads', icon: Download },
    { id: 'tickets', label: 'Support Tickets', icon: MessageSquare },
    { id: 'desk', label: 'Email & WhatsApp Desk', icon: Mail },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifCount },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'profile', label: 'Account Profile', icon: User },
  ];

  return (
    <div className="bg-[#FAFAFC] min-h-[82vh] py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header Bar */}
        <div className="bg-white rounded-xl border border-zinc-200 p-6 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#4C1D95]">Customer Portal</p>
            <h1 className="font-display text-2xl font-bold text-zinc-900 mt-0.5">
              {profile.fullName}
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">{profile.email} · {profile.country}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {!firebaseUser.emailVerified && (
              <button
                onClick={resendVerificationEmail}
                className="px-3.5 py-2 text-xs font-medium border border-amber-300 text-amber-800 bg-amber-50 rounded-lg cursor-pointer"
              >
                Verify Email
              </button>
            )}
            <button
              onClick={() => navigate('domains')}
              className="px-4 py-2 text-xs font-semibold bg-[#4C1D95] text-white rounded-lg cursor-pointer"
            >
              Order Domain
            </button>
            <button
              onClick={logout}
              className="px-3.5 py-2 text-xs font-medium border border-zinc-300 text-zinc-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>

        {submittedConfirmation && (
          <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3 text-sm text-emerald-900">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{submittedConfirmation}</p>
              <p className="text-xs text-emerald-800 mt-1">
                Receipts become downloadable only after Pluracore Management confirms receipt of funds in our official account.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Sidebar */}
          <aside className="lg:col-span-3 space-y-1">
            {navTabs.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`w-full flex items-center justify-between gap-2 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                    tab === t.id
                      ? 'bg-[#4C1D95] text-white'
                      : 'text-zinc-700 hover:bg-white hover:text-zinc-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t.label}</span>
                  </span>
                  {t.badge ? (
                    <span className={`font-mono text-[11px] font-bold tabular-nums ${tab === t.id ? 'text-[#E5C97B]' : 'text-[#4C1D95]'}`}>
                      {t.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </aside>

          {/* Main Panel */}
          <main className="lg:col-span-9 space-y-6">
            {loading ? (
              <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center text-sm text-zinc-500">
                Loading your records...
              </div>
            ) : (
              <>
                {tab === 'orders' && (
                  <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
                    <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
                      <h2 className="font-display text-lg font-bold text-zinc-900">
                        Orders & Payment Records
                      </h2>
                      <span className="text-xs text-zinc-500 tabular-nums">{orders.length} order(s)</span>
                    </div>
                    {orders.length === 0 ? (
                      <div className="p-10 text-center">
                        <p className="text-sm text-zinc-600 mb-4">You have not placed any orders yet.</p>
                        <button
                          onClick={() => navigate('services')}
                          className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Browse Services
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-zinc-100">
                        {orders.map((order) => (
                          <div key={order.id} className="p-6 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <p className="font-mono text-sm font-bold text-zinc-900">
                                  {order.paymentReference}
                                </p>
                                <p className="text-xs text-zinc-500">
                                  {formatDate(order.createdAt)} · {order.items.length} item(s)
                                  {order.selectedBankName ? ` · ${order.selectedBankName}` : ''}
                                </p>
                              </div>
                              <div className="sm:text-right">
                                <p className="font-mono text-base font-bold text-zinc-900 tabular-nums">
                                  {formatCurrency(order.totalAmount, order.currency)}
                                </p>
                                <p className={`text-xs ${statusTextStyle(order.status)}`}>
                                  {formatStatusLabel(order.status)}
                                </p>
                              </div>
                            </div>

                            <div className="text-xs text-zinc-600 bg-zinc-50 rounded-lg p-3 space-y-1">
                              {order.items.map((item) => (
                                <div key={item.id} className="flex justify-between gap-3">
                                  <span>{item.title} ({item.kind})</span>
                                  <span className="font-mono tabular-nums">{formatCurrency(item.price)}</span>
                                </div>
                              ))}
                            </div>

                            {order.adminNote && (
                              <div className="flex items-start gap-2 text-xs text-zinc-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                                <span>Management note: {order.adminNote}</span>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {(order.status === 'awaiting_payment' || order.status === 'rejected') && (
                                <button
                                  onClick={() => {
                                    setPayOrder(order);
                                    setSubmittedConfirmation('');
                                  }}
                                  className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                                >
                                  {order.status === 'rejected' ? 'Resubmit Payment Proof' : 'Pay & Upload Evidence'}
                                </button>
                              )}
                              <button
                                onClick={() => downloadInvoicePdf(order, settings, paymentAccounts)}
                                className="px-3.5 py-2 border border-zinc-300 text-zinc-700 hover:bg-zinc-50 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" /> Download Invoice
                              </button>
                              {['verified', 'in_progress', 'completed'].includes(order.status) && (
                                <button
                                  onClick={() => downloadReceiptPdf(order, settings)}
                                  className="px-3.5 py-2 border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" /> Official Receipt
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'domains' && (
                  <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
                    <div className="px-6 py-4 border-b border-zinc-200">
                      <h2 className="font-display text-lg font-bold text-zinc-900">Purchased Domains & Renewals</h2>
                    </div>
                    {domains.length === 0 ? (
                      <div className="p-10 text-center text-sm text-zinc-500">
                        No domain records yet. Search our domain marketplace to register or transfer a domain.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="bg-zinc-50 border-b border-zinc-200 text-xs text-zinc-600">
                            <tr>
                              <th className="text-left px-6 py-3">Domain</th>
                              <th className="text-left px-6 py-3">Action</th>
                              <th className="text-left px-6 py-3">Status</th>
                              <th className="text-left px-6 py-3">Expires</th>
                              <th className="text-right px-6 py-3">Renewal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100">
                            {domains.map((d) => (
                              <tr key={d.id} className={d.revoked ? 'bg-red-50/40' : ''}>
                                <td className="px-6 py-3.5">
                                  <p className="font-semibold text-zinc-900">{d.domainName}</p>
                                  {d.revoked ? (
                                    <p className="text-[11px] font-semibold text-red-700 mt-0.5">
                                      Access revoked by Management
                                    </p>
                                  ) : (
                                    <div className="space-y-1.5 mt-1">
                                      {d.nameservers && (
                                        <div className="flex flex-wrap items-center gap-2">
                                          <p className="text-[11px] font-mono text-zinc-600">NS: {d.nameservers}</p>
                                          <button
                                            type="button"
                                            onClick={() => handleCopy(d.nameservers || '', `ns-${d.id}`)}
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold border border-zinc-300 rounded bg-zinc-50 hover:bg-zinc-100 cursor-pointer"
                                          >
                                            <Copy className="w-2.5 h-2.5" />
                                            {copiedId === `ns-${d.id}` ? 'Copied' : 'Copy NS'}
                                          </button>
                                        </div>
                                      )}
                                      {d.cpanelUrl && (
                                        <a
                                          href={safeExternalUrl(d.cpanelUrl)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-[11px] font-semibold text-[#4C1D95] underline block"
                                        >
                                          Open DNS / Control Panel &rarr;
                                        </a>
                                      )}
                                      {d.accessNotes && (
                                        <div className="p-2.5 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] space-y-1.5 max-w-md">
                                          <pre className="text-[11px] text-zinc-700 whitespace-pre-wrap font-mono leading-relaxed">
                                            {d.accessNotes}
                                          </pre>
                                          <button
                                            type="button"
                                            onClick={() => handleCopy(d.accessNotes || '', `dns-${d.id}`)}
                                            className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold bg-[#4C1D95] text-white rounded cursor-pointer"
                                          >
                                            <Copy className="w-3 h-3" />
                                            {copiedId === `dns-${d.id}` ? 'Copied Setup Details' : 'Copy Full DNS Setup Details'}
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td className="px-6 py-3.5 capitalize text-zinc-600">{d.action}</td>
                                <td className={`px-6 py-3.5 text-xs ${statusTextStyle(d.status)}`}>
                                  {d.revoked ? 'Revoked' : formatStatusLabel(d.status)}
                                </td>
                                <td className="px-6 py-3.5 text-xs text-zinc-500 tabular-nums">
                                  {formatDate(d.expiresAt)}
                                </td>
                                <td className="px-6 py-3.5 text-right">
                                  {!d.revoked && (
                                    <button
                                      type="button"
                                      onClick={() => handleRenewDomain(d)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#4C1D95] border border-[#DDD6FE] hover:bg-[#F5F3FF] rounded-lg cursor-pointer whitespace-nowrap"
                                    >
                                      <RefreshCw className="w-3 h-3" /> Renew
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {tab === 'downloads' && (
                  <div className="bg-white rounded-xl border border-zinc-200 p-6">
                    <h2 className="font-display text-lg font-bold text-zinc-900 mb-4">Downloadable Products</h2>
                    {verifiedDownloads.length === 0 ? (
                      <p className="text-sm text-zinc-500">
                        Digital product kits unlock here automatically after your payment is verified by Pluracore Management.
                      </p>
                    ) : (
                      <div className="divide-y divide-zinc-100">
                        {verifiedDownloads.map((item) => (
                          <div key={`${item.orderRef}-${item.id}`} className="py-3.5 flex items-center justify-between gap-4">
                            <div>
                              <p className="font-semibold text-sm text-zinc-900">{item.title}</p>
                              <p className="text-xs text-zinc-500">Order {item.orderRef} · {item.subtitle || 'Digital Kit'}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDownloadProduct(item)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5" /> Download PDF
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'tickets' && (
                  <div className="space-y-6">
                    <form onSubmit={submitTicket} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
                      <h2 className="font-display text-lg font-bold text-zinc-900">Open a Support Ticket</h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          required
                          placeholder="Subject"
                          value={newTicket.subject}
                          onChange={(e) => setNewTicket({ ...newTicket, subject: e.target.value })}
                          className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                        <select
                          value={newTicket.category}
                          onChange={(e) => setNewTicket({ ...newTicket, category: e.target.value })}
                          className="px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                        >
                          <option>Order Support</option>
                          <option>Domain DNS & Setup</option>
                          <option>Payment Verification</option>
                          <option>Service Request</option>
                        </select>
                      </div>
                      <textarea
                        required
                        rows={3}
                        placeholder="Describe your request..."
                        value={newTicket.message}
                        onChange={(e) => setNewTicket({ ...newTicket, message: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                      <button type="submit" className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                        Submit Ticket
                      </button>
                    </form>

                    <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
                      {tickets.length === 0 ? (
                        <p className="p-6 text-sm text-zinc-500">No support tickets yet.</p>
                      ) : (
                        tickets.map((t) => (
                          <div key={t.id} className="p-5">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-sm font-bold text-zinc-900">{t.subject}</h3>
                              <span className={`text-xs ${statusTextStyle(t.status)}`}>{formatStatusLabel(t.status)}</span>
                            </div>
                            <p className="text-xs text-zinc-500 mt-0.5">{t.category} · {formatDate(t.createdAt)}</p>
                            <p className="text-sm text-zinc-700 mt-2">{t.message}</p>
                            {t.response && (
                              <div className="mt-3 p-3 rounded-lg bg-[#F5F3FF] text-xs text-zinc-800">
                                <strong>Pluracore Support:</strong> {t.response}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {tab === 'notifications' && (
                  <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
                    <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
                      <h2 className="font-display text-lg font-bold text-zinc-900">Notifications</h2>
                      <span className="text-xs text-zinc-500 tabular-nums">{unreadNotifCount} unread</span>
                    </div>
                    {notifs.length === 0 ? (
                      <p className="p-6 text-sm text-zinc-500">No notifications yet.</p>
                    ) : (
                      <div className="divide-y divide-zinc-100">
                        {notifs.map((n) => (
                          <div key={n.id} className={`p-5 flex items-start justify-between gap-4 ${n.read ? 'bg-white' : 'bg-[#F5F3FF]/50'}`}>
                            <div>
                              <p className={`text-sm ${n.read ? 'font-medium text-zinc-800' : 'font-bold text-zinc-900'}`}>{n.title}</p>
                              <p className="text-xs text-zinc-600 mt-1">{n.body}</p>
                              <p className="text-[11px] text-zinc-400 mt-1.5">{formatDate(n.createdAt)}</p>
                            </div>
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => markNotifRead(n.id)}
                                className="px-3 py-1.5 text-xs font-semibold text-[#4C1D95] border border-[#DDD6FE] bg-white rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Mark as Read
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'announcements' && (
                  <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
                    <div className="px-6 py-4 border-b border-zinc-200">
                      <h2 className="font-display text-lg font-bold text-zinc-900">Company Announcements</h2>
                    </div>
                    {announcements.length === 0 ? (
                      <p className="p-6 text-sm text-zinc-500">No announcements published right now.</p>
                    ) : (
                      <div className="divide-y divide-zinc-100">
                        {announcements.map((a) => (
                          <div key={a.id} className="p-5">
                            <p className="text-xs text-[#4C1D95] font-medium">
                              {a.authorName} · {formatDate(a.createdAt)}
                            </p>
                            <h3 className="font-display text-base font-bold text-zinc-900 mt-0.5">{a.title}</h3>
                            <p className="text-sm text-zinc-700 mt-1.5 whitespace-pre-line">{a.body}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'profile' && (
                  <form onSubmit={saveProfile} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4 max-w-xl">
                    <h2 className="font-display text-lg font-bold text-zinc-900">Account Profile</h2>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Full Name</label>
                      <input
                        required
                        value={profileForm.fullName}
                        onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Phone Number</label>
                      <input
                        value={profileForm.phone}
                        onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Country</label>
                      <input
                        value={profileForm.country}
                        onChange={(e) => setProfileForm({ ...profileForm, country: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <button type="submit" className="px-5 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer">
                      Save Changes
                    </button>
                  </form>
                )}

                {tab === 'desk' && (
                  <DirectContactDesk
                    heading="Direct Email & WhatsApp Desk"
                    subtitle={`Email ${settings.officialEmail} directly or send a customized WhatsApp message to ${settings.whatsappNumber} without leaving your portal.`}
                    defaultCategory="General Enquiry"
                    contextTag="Customer Portal"
                    compact
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>

      {/* Official 3-Account Bank Transfer Checkout Modal */}
      <Modal
        open={Boolean(payOrder)}
        onClose={() => setPayOrder(null)}
        title="Official Bank Transfer Checkout"
        subtitle={payOrder ? `Payment Reference: ${payOrder.paymentReference}` : ''}
        maxWidth="max-w-2xl"
      >
        {payOrder && (
          <form onSubmit={submitPaymentProof} className="space-y-5">
            <div className="p-4 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs text-zinc-600">Amount Payable</p>
                <p className="font-mono text-2xl font-bold text-[#2E1065] tabular-nums">
                  {formatCurrency(payOrder.totalAmount, payOrder.currency)}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs text-zinc-600">Unique Payment Reference</p>
                <p className="font-mono text-base font-bold text-zinc-900">{payOrder.paymentReference}</p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-zinc-800 mb-2.5">
                1. Select your preferred official Pluracore bank account:
              </p>
              <div className="grid grid-cols-1 gap-3">
                {paymentAccounts.filter((a) => a.active !== false).map((acc) => {
                  const selected = selectedBankId === acc.id;
                  return (
                    <div
                      key={acc.id}
                      onClick={() => setSelectedBankId(acc.id)}
                      className={`p-4 rounded-lg border-2 cursor-pointer transition-colors ${
                        selected ? 'border-[#4C1D95] bg-[#F5F3FF]/60' : 'border-zinc-200 hover:border-zinc-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-display text-sm font-bold text-zinc-900">{acc.bankName}</p>
                          <p className="text-xs text-zinc-600 mt-0.5">Account Name: <strong>{acc.accountName}</strong></p>
                          <p className="font-mono text-lg font-bold text-[#4C1D95] mt-1 tabular-nums">
                            {acc.accountNumber}
                          </p>
                          <p className="text-[11px] text-zinc-500 mt-1">{acc.instructions}</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopy(acc.accountNumber, acc.id);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-zinc-300 bg-white rounded-md hover:bg-zinc-50 cursor-pointer shrink-0"
                        >
                          {copiedId === acc.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedId === acc.id ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-800 mb-1.5">
                2. Upload payment evidence (screenshot/receipt image, max 180 KB)
              </label>
              <label className="flex items-center justify-center gap-2 p-4 border-2 border-dashed border-zinc-300 rounded-lg cursor-pointer hover:border-[#4C1D95] text-sm text-zinc-600">
                <Upload className="w-4 h-4 text-[#4C1D95]" />
                <span>{evidenceName || 'Choose payment receipt image...'}</span>
                <input type="file" accept="image/*" onChange={handleEvidenceFile} className="sr-only" />
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-800 mb-1.5">
                3. Transfer Narration / Session ID (optional)
              </label>
              <input
                type="text"
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                placeholder="Sender name or bank transfer reference"
                className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={submittingPay}
              className="w-full py-3 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {submittingPay ? 'Submitting Payment...' : 'Submit Payment for Verification'}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
};
