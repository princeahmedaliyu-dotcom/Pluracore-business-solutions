import React, { useState } from 'react';
import { Trash2, X, ArrowRight, ShoppingBag, ShieldCheck } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { cartTotal, formatCurrency } from '../lib/format';

export const CartDrawer: React.FC = () => {
  const {
    cart,
    cartOpen,
    setCartOpen,
    removeFromCart,
    profile,
    openAuthModal,
    createOrderFromCart,
    navigate,
    notify,
  } = usePlatform();
  const [creating, setCreating] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'paystack' | 'bank_transfer'>('bank_transfer');

  if (!cartOpen) return null;

  const subtotal = cartTotal(cart);
  const hasCourseInCart = cart.some((item) => item.kind === 'course');
  const estimatedGatewayFee =
    paymentMethod === 'paystack'
      ? Math.min(2000, Math.round(subtotal * 0.015 + (subtotal >= 2500 ? 100 : 0)))
      : 0;
  const totalPayable = subtotal + estimatedGatewayFee;

  const handleProceed = async () => {
    if (!profile) {
      setCartOpen(false);
      notify(
        hasCourseInCart
          ? 'Please create your student account with an email and password before continuing to payment.'
          : 'Please create an account with your email and password before continuing to payment.',
        'info'
      );
      openAuthModal(hasCourseInCart ? 'student' : 'customer', 'register');
      return;
    }

    setCreating(true);
    try {
      await createOrderFromCart({
        paymentMethod,
        includeGatewayFee: paymentMethod === 'paystack',
      });
      navigate('customer-portal');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create order.', 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/45" onClick={() => setCartOpen(false)}>
      <div
        className="w-full max-w-md bg-white h-full flex flex-col border-l border-zinc-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-zinc-900">Your Cart</h2>
            <p className="text-xs text-zinc-500 tabular-nums">{cart.length} item(s) selected</p>
          </div>
          <button
            onClick={() => setCartOpen(false)}
            aria-label="Close cart"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {cart.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag className="w-10 h-10 text-zinc-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-zinc-800">Your cart is empty</p>
              <p className="text-xs text-zinc-500 mt-1 mb-5">
                Browse our services, digital products, or academy courses to get started.
              </p>
              <button
                onClick={() => {
                  setCartOpen(false);
                  navigate('services');
                }}
                className="px-4 py-2 text-sm font-medium bg-[#4C1D95] text-white rounded-lg cursor-pointer"
              >
                Explore Services
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {cart.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-lg border border-zinc-200 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-[#4C1D95] font-medium capitalize">{item.kind}</p>
                      <p className="text-sm font-semibold text-zinc-900 truncate">{item.title}</p>
                      {item.subtitle && <p className="text-xs text-zinc-500 mt-0.5">{item.subtitle}</p>}
                      <p className="text-sm font-mono font-semibold text-zinc-900 mt-2 tabular-nums">
                        {formatCurrency(item.price, item.currency)}
                      </p>
                    </div>
                    <button
                      onClick={() => removeFromCart(item.id)}
                      aria-label={`Remove ${item.title}`}
                      className="p-1.5 text-zinc-400 hover:text-red-600 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {profile && (
                <div className="space-y-2 text-xs">
                  <p className="font-semibold text-zinc-700">Preferred Payment Method</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('bank_transfer')}
                      className={`px-3 py-2 rounded-lg border text-left font-medium cursor-pointer ${
                        paymentMethod === 'bank_transfer'
                          ? 'border-[#4C1D95] bg-[#F5F3FF] text-[#4C1D95]'
                          : 'border-zinc-200 text-zinc-600'
                      }`}
                    >
                      Official Bank Transfer
                      <span className="block text-[10px] font-normal text-zinc-500">Zero gateway fee</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('paystack')}
                      className={`px-3 py-2 rounded-lg border text-left font-medium cursor-pointer ${
                        paymentMethod === 'paystack'
                          ? 'border-[#4C1D95] bg-[#F5F3FF] text-[#4C1D95]'
                          : 'border-zinc-200 text-zinc-600'
                      }`}
                    >
                      Pay Online (Paystack)
                      <span className="block text-[10px] font-normal text-zinc-500">Est. fee shown below</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-6 border-t border-zinc-200 bg-zinc-50 space-y-3">
            <div className="space-y-1 text-xs">
              <div className="flex items-center justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatCurrency(subtotal)}</span>
              </div>
              {estimatedGatewayFee > 0 && (
                <div className="flex items-center justify-between text-zinc-600">
                  <span>Estimated Paystack Fee</span>
                  <span className="font-mono tabular-nums">{formatCurrency(estimatedGatewayFee)}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-2 border-t border-zinc-200">
                <span className="text-sm font-semibold text-zinc-800">Total Payable</span>
                <span className="font-mono text-xl font-bold text-zinc-900 tabular-nums">
                  {formatCurrency(totalPayable)}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-zinc-500 inline-flex items-start gap-1.5 leading-relaxed">
              <ShieldCheck className="w-3.5 h-3.5 text-[#4C1D95] shrink-0 mt-0.5" />
              <span>
                {profile
                  ? 'Orders are processed and official receipts are issued once payment is verified by Pluracore Management.'
                  : 'Create an account with your email and password first so your services, courses, invoices, and receipts are safely linked.'}
              </span>
            </p>
            <button
              disabled={creating}
              onClick={handleProceed}
              className="w-full py-3 px-4 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {creating
                ? 'Creating Order...'
                : profile
                  ? paymentMethod === 'paystack'
                    ? 'Create Order & Pay Online'
                    : 'Create Order & View Bank Details'
                  : 'Create Account to Continue to Payment'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
