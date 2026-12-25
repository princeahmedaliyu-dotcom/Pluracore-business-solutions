import React, { useState } from 'react';
import { Trash2, X, ArrowRight, ShoppingBag } from 'lucide-react';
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

  if (!cartOpen) return null;

  const total = cartTotal(cart);

  const hasCourseInCart = cart.some((item) => item.kind === 'course');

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
      await createOrderFromCart();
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
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {cart.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag className="w-10 h-10 text-zinc-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-zinc-800">Your cart is empty</p>
              <p className="text-xs text-zinc-500 mt-1 mb-5">
                Search for a domain, browse services, or enroll in an academy course.
              </p>
              <button
                onClick={() => {
                  setCartOpen(false);
                  navigate('domains');
                }}
                className="px-4 py-2 text-sm font-medium bg-[#4C1D95] text-white rounded-lg"
              >
                Search Domains
              </button>
            </div>
          ) : (
            cart.map((item) => (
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
                  className="p-1.5 text-zinc-400 hover:text-red-600 rounded-md"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-6 border-t border-zinc-200 bg-zinc-50 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-zinc-600">Total Payable</span>
              <span className="font-mono text-xl font-bold text-zinc-900 tabular-nums">
                {formatCurrency(total)}
              </span>
            </div>
            <p className="text-xs text-zinc-500">
              {profile
                ? 'Proceeding creates an order with a unique reference and displays Pluracore’s 3 official bank accounts for transfer.'
                : 'Before continuing to payment, you must create an account with your email and password so you can always log in to your portal.'}
            </p>
            <button
              disabled={creating}
              onClick={handleProceed}
              className="w-full py-3 px-4 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {creating
                ? 'Creating Order...'
                : profile
                  ? 'Proceed to Bank Checkout'
                  : 'Create Account to Continue to Payment'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
