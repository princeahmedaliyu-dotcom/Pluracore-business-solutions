import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Landmark, Download, Eye, Trash2, Plus, Search, ExternalLink } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { auth, db, makeSafeId } from '../../lib/firebase';
import { usePlatform } from '../../context/PlatformContext';
import { formatCurrency, formatDateTime, safeExternalUrl } from '../../lib/format';
import { downloadReceiptPdf } from '../../lib/pdfGenerator';
import { Modal, formatStatusLabel, statusTextStyle } from '../../components/BrandUI';
import { PdfCanvasViewer } from '../../components/PdfCanvasViewer';
import { Order, PaymentAccount } from '../../types/pluracore';

interface Props {
  orders: Order[];
  onRefresh: () => Promise<void>;
}

export const PaymentsAndOrdersTab: React.FC<Props> = ({ orders, onRefresh }) => {
  const { paymentAccounts, refreshPaymentAccounts, settings, logAudit, notify } = usePlatform();
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [txRef, setTxRef] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [bankEdits, setBankEdits] = useState<PaymentAccount[]>(paymentAccounts);
  const [newAcc, setNewAcc] = useState({ bankName: '', accountName: '', accountNumber: '', instructions: '' });
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<'all' | Order['status']>('all');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBankEdits(paymentAccounts);
  }, [paymentAccounts]);

  const verifyOrder = async (
    order: Order,
    nextStatus: 'verified' | 'rejected' | 'completed' | 'refund_pending'
  ) => {
    setBusy(true);
    try {
      const now = new Date().toISOString();

      // Idempotent payment ledger record on confirmation
      if (nextStatus === 'verified') {
        const evtId = makeSafeId('pevt');
        await setDoc(doc(db, 'paymentEvents', evtId), {
          orderId: order.id,
          paymentReference: order.paymentReference,
          amount: order.totalAmount,
          currency: order.currency,
          action: 'payment_confirmed',
          actorEmail: auth.currentUser?.email || '',
          createdAt: now,
        });
      }

      const finalOrderStatus: Order['status'] = nextStatus === 'verified' ? 'verified' : nextStatus;

      if (nextStatus === 'verified') {
        const enrSnap = await getDocs(query(collection(db, 'enrollments'), where('orderId', '==', order.id)));
        for (const e of enrSnap.docs) {
          await updateDoc(doc(db, 'enrollments', e.id), { status: 'pending_approval', updatedAt: now });
        }
      }

      await updateDoc(doc(db, 'orders', order.id), {
        status: finalOrderStatus,
        ...(finalOrderStatus === 'refund_pending' ? { refundStatus: 'refund_pending', refundReason: 'Refund review initiated by Management.' } : {}),
        transactionRef: txRef.trim() || order.transactionRef || '',
        adminNote: adminNote.trim() || order.adminNote || '',
        updatedAt: now,
      });

      await setDoc(doc(db, 'notifications', makeSafeId('ntf')), {
        userId: order.userId,
        title: `Order ${order.paymentReference}: ${formatStatusLabel(finalOrderStatus)}`,
        body:
          finalOrderStatus === 'verified'
            ? 'Your payment has been confirmed. Your official receipt is now ready.'
            : finalOrderStatus === 'rejected'
            ? adminNote.trim() || 'Your payment proof could not be verified. Please re-upload clear evidence.'
            : `Order status updated to ${formatStatusLabel(finalOrderStatus)}.`,
        type: 'payment',
        read: false,
        createdAt: now,
      });

      await logAudit(`ORDER_${finalOrderStatus.toUpperCase()}`, order.paymentReference, `Amount: ${order.totalAmount}, TxRef: ${txRef}`);
      setSelectedOrder(null);
      setTxRef('');
      setAdminNote('');
      await onRefresh();
      notify(`Order ${order.paymentReference} → ${formatStatusLabel(finalOrderStatus)}.`, finalOrderStatus === 'refund_pending' ? 'error' : 'success');
    } catch {
      notify('Could not update order status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const markOrderRefunded = async (order: Order) => {
    setBusy(true);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'rejected',
        refundStatus: 'refunded',
        adminNote: adminNote.trim() || 'Refund completed to customer.',
        updatedAt: now,
      });
      await setDoc(doc(db, 'notifications', makeSafeId('ntf')), {
        userId: order.userId,
        title: `Refund Completed: ${order.paymentReference}`,
        body: adminNote.trim() || 'Your refund has been processed by Pluracore Management.',
        type: 'payment',
        read: false,
        createdAt: now,
      });
      setSelectedOrder(null);
      await onRefresh();
      notify(`Marked ${order.paymentReference} as refunded.`, 'info');
    } finally {
      setBusy(false);
    }
  };

  const saveBankAccount = async (acc: PaymentAccount) => {
    await setDoc(doc(db, 'paymentAccounts', acc.id), {
      ...acc,
      updatedAt: new Date().toISOString(),
    });
    await refreshPaymentAccounts();
    await logAudit('PAYMENT_ACCOUNT_UPDATED', acc.bankName, `Updated account details for ${acc.bankName}`);
    notify(`${acc.bankName} payment account saved.`, 'success');
  };

  const addBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAcc.bankName.trim() || !newAcc.accountName.trim() || !newAcc.accountNumber.trim()) return;
    const id = makeSafeId('bank');
    await setDoc(doc(db, 'paymentAccounts', id), {
      id,
      bankName: newAcc.bankName.trim(),
      accountName: newAcc.accountName.trim(),
      accountNumber: newAcc.accountNumber.trim(),
      currency: 'NGN',
      instructions: newAcc.instructions.trim() || 'Transfer exact amount and upload proof of payment.',
      active: true,
      updatedAt: new Date().toISOString(),
    });
    setNewAcc({ bankName: '', accountName: '', accountNumber: '', instructions: '' });
    await refreshPaymentAccounts();
    await logAudit('PAYMENT_ACCOUNT_ADDED', newAcc.bankName.trim(), newAcc.accountNumber.trim());
    notify(`Added ${newAcc.bankName.trim()} payment account.`, 'success');
  };

  const deleteBankAccount = async (acc: PaymentAccount) => {
    await deleteDoc(doc(db, 'paymentAccounts', acc.id));
    await refreshPaymentAccounts();
    await logAudit('PAYMENT_ACCOUNT_DELETED', acc.bankName, acc.accountNumber);
    notify(`Deleted ${acc.bankName} account.`, 'info');
  };

  const deleteOrder = async (ord: Order) => {
    await deleteDoc(doc(db, 'orders', ord.id));
    await logAudit('ORDER_DELETED', ord.paymentReference, `Deleted order record (${ord.customerEmail})`);
    await onRefresh();
    notify(`Deleted order ${ord.paymentReference}.`, 'info');
  };

  const filteredOrders = orders.filter((o) => {
    if (orderFilter !== 'all' && o.status !== orderFilter) return false;
    if (orderSearch.trim()) {
      const q = orderSearch.toLowerCase();
      return `${o.paymentReference} ${o.customerName} ${o.customerEmail} ${o.selectedBankName || ''}`.toLowerCase().includes(q);
    }
    return true;
  });

  // Financial report aggregates
  const verifiedTotal = orders
    .filter((o) => ['verified', 'payment_confirmed', 'funding_required', 'processing', 'registered', 'in_progress', 'completed'].includes(o.status))
    .reduce((s, o) => s + o.totalAmount, 0);
  const pendingTotal = orders
    .filter((o) => o.status === 'pending_verification')
    .reduce((s, o) => s + o.totalAmount, 0);

  const chartData = [
    { label: 'Verified Revenue', amount: verifiedTotal },
    { label: 'Awaiting Verification', amount: pendingTotal },
    {
      label: 'Awaiting Payment',
      amount: orders.filter((o) => o.status === 'awaiting_payment').reduce((s, o) => s + o.totalAmount, 0),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Financial Report */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 grid grid-cols-1 gap-4">
          <div className="bg-white rounded-xl border border-zinc-200 p-5">
            <p className="text-xs text-zinc-500">Confirmed / Verified Revenue</p>
            <p className="font-mono text-3xl font-bold text-emerald-700 mt-1 tabular-nums">
              {formatCurrency(verifiedTotal)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-zinc-200 p-5">
            <p className="text-xs text-zinc-500">Pending Manual Verification</p>
            <p className="font-mono text-3xl font-bold text-amber-700 mt-1 tabular-nums">
              {formatCurrency(pendingTotal)}
            </p>
          </div>
        </div>
        <div className="lg:col-span-7 bg-white rounded-xl border border-zinc-200 p-5">
          <h3 className="font-display text-sm font-bold text-zinc-900 mb-3">Payment Pipeline Breakdown (NGN)</h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: unknown) => formatCurrency(Number(v) || 0)} />
                <Bar dataKey="amount" fill="#4C1D95" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Payment Verification Table */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-zinc-900">
              All Payment Records &amp; Verification Queue
            </h3>
            <p className="text-xs text-zinc-500">{filteredOrders.length} of {orders.length} records shown</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search ref, email, bank..."
                className="pl-8 pr-3 py-1.5 text-xs border border-zinc-300 rounded-lg"
              />
            </div>
            <select
              value={orderFilter}
              onChange={(e) => setOrderFilter(e.target.value as 'all' | Order['status'])}
              className="px-3 py-1.5 text-xs border border-zinc-300 rounded-lg bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="awaiting_payment">Pending Payment</option>
              <option value="pending_verification">Pending Verification</option>
              <option value="payment_confirmed">Payment Confirmed</option>
              <option value="funding_required">Funding Required</option>
              <option value="processing">Processing</option>
              <option value="registered">Registered</option>
              <option value="verified">Verified</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
              <option value="refund_pending">Refund Pending</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>
        {filteredOrders.length === 0 ? (
          <p className="p-8 text-sm text-zinc-500">No matching payment records found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 border-b border-zinc-200 text-xs text-zinc-600">
                <tr>
                  <th className="text-left px-5 py-3">Reference</th>
                  <th className="text-left px-5 py-3">Customer</th>
                  <th className="text-left px-5 py-3">Bank</th>
                  <th className="text-right px-5 py-3">Amount</th>
                  <th className="text-left px-5 py-3">Status</th>
                  <th className="text-right px-5 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-zinc-50/70">
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-zinc-900">{o.paymentReference}</td>
                    <td className="px-5 py-3">
                      <p className="font-medium text-zinc-900">{o.customerName}</p>
                      <p className="text-xs text-zinc-500">{o.customerEmail}</p>
                    </td>
                    <td className="px-5 py-3 text-xs text-zinc-600">{o.selectedBankName || '—'}</td>
                    <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums">
                      {formatCurrency(o.totalAmount, o.currency)}
                    </td>
                    <td className={`px-5 py-3 text-xs ${statusTextStyle(o.status)}`}>
                      {formatStatusLabel(o.status)}
                    </td>
                    <td className="px-5 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() => {
                          setSelectedOrder(o);
                          setTxRef(o.transactionRef || '');
                          setAdminNote(o.adminNote || '');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#4C1D95] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Review
                      </button>
                      {['verified', 'in_progress', 'completed'].includes(o.status) && (
                        <button
                          onClick={() => downloadReceiptPdf(o, settings)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> Receipt
                        </button>
                      )}
                      <button
                        onClick={() => deleteOrder(o)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-800 cursor-pointer"
                        title="Delete payment record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Official Bank Account Configuration */}
      <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Landmark className="w-5 h-5 text-[#4C1D95]" />
            <h3 className="font-display text-lg font-bold text-zinc-900">
              All Payment Accounts ({bankEdits.length})
            </h3>
          </div>
        </div>
        <p className="text-xs text-zinc-500">
          Add, edit, activate/hide, or delete bank accounts shown during Customer Portal checkout and on generated PDF invoices.
        </p>

        <form onSubmit={addBankAccount} className="p-4 rounded-lg border border-[#DDD6FE] bg-[#F5F3FF]/50 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input required placeholder="Bank Name (e.g. Zenith Bank)" value={newAcc.bankName} onChange={(e) => setNewAcc({ ...newAcc, bankName: e.target.value })} className="sm:col-span-3 px-3 py-2 text-xs bg-white border border-zinc-300 rounded-md" />
          <input required placeholder="Account Name" value={newAcc.accountName} onChange={(e) => setNewAcc({ ...newAcc, accountName: e.target.value })} className="sm:col-span-3 px-3 py-2 text-xs bg-white border border-zinc-300 rounded-md" />
          <input required placeholder="Account Number" value={newAcc.accountNumber} onChange={(e) => setNewAcc({ ...newAcc, accountNumber: e.target.value })} className="sm:col-span-2 px-3 py-2 text-xs font-mono bg-white border border-zinc-300 rounded-md" />
          <input placeholder="Transfer note (optional)" value={newAcc.instructions} onChange={(e) => setNewAcc({ ...newAcc, instructions: e.target.value })} className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-zinc-300 rounded-md" />
          <button type="submit" className="sm:col-span-2 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-md cursor-pointer inline-flex items-center justify-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add Account
          </button>
        </form>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {bankEdits.map((acc, idx) => (
            <div key={acc.id} className="p-4 rounded-lg border border-zinc-200 bg-zinc-50 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acc.active !== false}
                    onChange={(e) => {
                      const next = [...bankEdits];
                      next[idx] = { ...acc, active: e.target.checked };
                      setBankEdits(next);
                    }}
                  />
                  Active
                </label>
                <button
                  type="button"
                  onClick={() => deleteBankAccount(acc)}
                  className="text-red-600 hover:text-red-800 cursor-pointer p-1"
                  title="Delete account"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                value={acc.bankName}
                onChange={(e) => {
                  const next = [...bankEdits];
                  next[idx] = { ...acc, bankName: e.target.value };
                  setBankEdits(next);
                }}
                className="w-full px-3 py-1.5 text-sm font-bold bg-white border border-zinc-300 rounded-md"
              />
              <input
                value={acc.accountName}
                onChange={(e) => {
                  const next = [...bankEdits];
                  next[idx] = { ...acc, accountName: e.target.value };
                  setBankEdits(next);
                }}
                className="w-full px-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
              />
              <input
                value={acc.accountNumber}
                onChange={(e) => {
                  const next = [...bankEdits];
                  next[idx] = { ...acc, accountNumber: e.target.value };
                  setBankEdits(next);
                }}
                className="w-full px-3 py-1.5 text-sm font-mono font-bold bg-white border border-zinc-300 rounded-md"
              />
              <button
                onClick={() => saveBankAccount(acc)}
                className="w-full py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-md cursor-pointer"
              >
                Save {acc.bankName}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Review Evidence Modal */}
      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Verify Payment: ${selectedOrder?.paymentReference || ''}`}
        subtitle={selectedOrder ? `${selectedOrder.customerName} · ${formatDateTime(selectedOrder.createdAt)}` : ''}
      >
        {selectedOrder && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-zinc-50 border border-zinc-200 text-xs space-y-1">
              <p><strong>Amount:</strong> {formatCurrency(selectedOrder.totalAmount, selectedOrder.currency)}</p>
              <p><strong>Selected Bank:</strong> {selectedOrder.selectedBankName || 'Not selected'} ({selectedOrder.selectedAccountNumber || '—'})</p>
              <p><strong>Customer Note:</strong> {selectedOrder.paymentNote || 'None'}</p>
              <p><strong>Evidence File:</strong> {selectedOrder.evidenceName || 'None uploaded'}</p>
            </div>

            {selectedOrder.evidenceUrl && selectedOrder.evidenceUrl.startsWith('data:image/') && (
              <div className="border border-zinc-200 rounded-lg overflow-hidden">
                <img src={selectedOrder.evidenceUrl} alt="Submitted payment evidence" className="w-full max-h-72 object-contain bg-zinc-50" />
              </div>
            )}
            {selectedOrder.evidenceUrl && selectedOrder.evidenceUrl.startsWith('data:application/pdf') && (
              <PdfCanvasViewer
                src={selectedOrder.evidenceUrl}
                title={selectedOrder.evidenceName || 'Payment Proof PDF'}
                heightClass="h-80"
              />
            )}
            {selectedOrder.evidenceUrl && !selectedOrder.evidenceUrl.startsWith('data:') && (
              <a
                href={safeExternalUrl(selectedOrder.evidenceUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4C1D95] underline"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Open Submitted Payment Proof
              </a>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Bank Transaction / Session Reference</label>
              <input
                value={txRef}
                onChange={(e) => setTxRef(e.target.value)}
                placeholder="Paste verified bank transaction ID"
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Admin Note (visible to customer)</label>
              <textarea
                rows={2}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Confirmation or rejection reason"
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
              <button
                disabled={busy}
                onClick={() => verifyOrder(selectedOrder, 'verified')}
                className="py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" /> Confirm Paid
              </button>
              <button
                disabled={busy}
                onClick={() => verifyOrder(selectedOrder, 'completed')}
                className="py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Mark Completed
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  selectedOrder.status === 'refund_pending'
                    ? markOrderRefunded(selectedOrder)
                    : verifyOrder(selectedOrder, 'rejected')
                }
                className="py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                {selectedOrder.status === 'refund_pending' ? 'Mark Refunded' : 'Reject'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
