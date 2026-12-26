import React, { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { PluracoreLogo } from './BrandUI';
import { AppRoute } from '../types/pluracore';

export const Navbar: React.FC = () => {
  const {
    route,
    navigate,
    settings,
    pages,
    cart,
    setCartOpen,
    profile,
    isManagement,
    isSuperAdminEmail,
    isStaff,
    openAuthModal,
  } = usePlatform();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ label: string; target: AppRoute }> = [
    { label: settings.navLabels.domains || 'Domains', target: 'domains' },
    { label: settings.navLabels.services || 'Services', target: 'services' },
    { label: settings.navLabels.academy || 'Academy', target: 'academy' },
    { label: 'Student Portal', target: 'student-portal' },
    { label: settings.navLabels.about || 'About', target: 'about' },
    { label: settings.navLabels.contact || 'Contact', target: 'contact' },
  ];

  const handlePortalClick = () => {
    if (!profile) {
      openAuthModal('customer');
      return;
    }
    if (isManagement || isSuperAdminEmail) {
      navigate('management-portal');
    } else if (isStaff) {
      navigate('staff-portal');
    } else if (profile.role === 'student') {
      navigate('student-portal');
    } else {
      navigate('customer-portal');
    }
  };

  const portalLabel = !profile
    ? 'Sign In'
    : isManagement || isSuperAdminEmail
    ? 'Management'
    : isStaff
    ? 'Staff Portal'
    : profile.role === 'student'
    ? 'Student Portal'
    : 'My Portal';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-zinc-200/90">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          onClick={() => navigate('home')}
          className="cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4C1D95] rounded-md"
        >
          <PluracoreLogo logoUrl={settings.logoUrl} compact />
        </button>

        {/* Zone 2: concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium text-zinc-600">
          {navItems.map((item) => {
            const active = route === item.target;
            return (
              <button
                key={item.target}
                onClick={() => navigate(item.target)}
                className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors py-1 border-b-2 ${
                  active
                    ? 'text-[#4C1D95] border-[#4C1D95] font-semibold'
                    : 'border-transparent hover:text-zinc-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {pages
            .filter((p) => p.showInNav && p.published)
            .slice(0, 2)
            .map((p) => (
              <button
                key={p.id}
                onClick={() => navigate('page', p.slug)}
                className="whitespace-nowrap shrink-0 cursor-pointer hover:text-zinc-900 py-1 border-b-2 border-transparent"
              >
                {p.title}
              </button>
            ))}
        </nav>

        {/* Zone 3: Primary action + compact cart trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setCartOpen(true)}
            aria-label="Open shopping cart"
            className="relative p-2 rounded-lg text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-5 h-5" />
            {cart.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#4C1D95] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                {cart.length}
              </span>
            )}
          </button>

          <button
            onClick={handlePortalClick}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-[#4C1D95] hover:bg-[#3B0764] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {portalLabel}
          </button>

          <button
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-lg text-zinc-700 hover:bg-zinc-100"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-white border-t border-zinc-200 px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.target}
              onClick={() => {
                navigate(item.target);
                setMobileOpen(false);
              }}
              className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                route === item.target
                  ? 'bg-[#F5F3FF] text-[#4C1D95]'
                  : 'text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-zinc-200 grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                setMobileOpen(false);
                profile ? navigate('customer-portal') : openAuthModal('customer');
              }}
              className="px-3 py-2 text-sm font-medium rounded-lg border border-zinc-200 text-zinc-800"
            >
              Customer Portal
            </button>
            <button
              onClick={() => {
                setMobileOpen(false);
                profile ? navigate('student-portal') : openAuthModal('student');
              }}
              className="px-3 py-2 text-sm font-medium rounded-lg border border-zinc-200 text-zinc-800"
            >
              Student Portal
            </button>
            <button
              onClick={() => {
                setMobileOpen(false);
                profile && isStaff ? navigate('staff-portal') : openAuthModal('staff');
              }}
              className="px-3 py-2 text-sm font-medium rounded-lg border border-zinc-200 text-zinc-800"
            >
              Staff Portal
            </button>
            <button
              onClick={() => {
                setMobileOpen(false);
                profile && (isManagement || isSuperAdminEmail) ? navigate('management-portal') : openAuthModal('management');
              }}
              className="px-3 py-2 text-sm font-medium rounded-lg bg-[#4C1D95] text-white"
            >
              Management
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
