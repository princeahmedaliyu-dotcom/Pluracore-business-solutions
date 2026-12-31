import React, { useState, useRef, useEffect } from 'react';
import {
  ShoppingCart,
  Menu,
  X,
  User,
  LogOut,
  ShieldCheck,
  GraduationCap,
  Briefcase,
  ChevronDown,
  LayoutDashboard,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { CORE_DIVISIONS } from '../data/divisions';
import { AppRoute } from '../types/pluracore';

export const Navbar: React.FC = () => {
  const {
    route,
    navigate,
    settings,
    pages,
    profile: user,
    cart,
    setCartOpen,
    openAuthModal,
    logout,
    isSuperAdmin,
  } = usePlatform();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const servicesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (servicesRef.current && !servicesRef.current.contains(e.target as Node)) {
        setServicesOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const navItems: Array<{ label: string; route: AppRoute }> = [
    { label: settings.navLabels.academy || 'Academy', route: 'academy' },
    { label: settings.navLabels.portfolio || 'Portfolio', route: 'portfolio' },
    { label: settings.navLabels.insights || 'Insights', route: 'insights' },
    { label: settings.navLabels.about || 'About', route: 'about' },
    { label: settings.navLabels.contact || 'Contact', route: 'contact' },
  ];

  const mobileLinks: Array<{ label: string; route: AppRoute }> = [
    { label: 'Home', route: 'home' },
    { label: 'About Pluracore', route: 'about' },
    { label: 'Pluracore Academy', route: 'academy' },
    { label: 'Business Solutions', route: 'business-solutions' },
    { label: 'Software & Digital Products', route: 'software' },
    { label: 'Website Development', route: 'web-development' },
    { label: 'CV, Résumé & Portfolio', route: 'cv-services' },
    { label: 'Interview Training', route: 'interview-training' },
    { label: 'Business Analytics', route: 'business-analytics' },
    { label: 'Projects / Portfolio', route: 'portfolio' },
    { label: 'Insights / Resources', route: 'insights' },
    { label: 'Contact Us', route: 'contact' },
  ];

  const customNavPages = pages.filter((p) => p.published && p.showInNav);

  const isServicesActive =
    route === 'services' ||
    route === 'business-solutions' ||
    route === 'software' ||
    route === 'web-development' ||
    route === 'cv-services' ||
    route === 'interview-training' ||
    route === 'business-analytics';

  const getPrimaryPortal = (): { label: string; route: AppRoute } => {
    if (!user) return { label: 'Portals', route: 'customer-portal' };
    if (isSuperAdmin || user.role === 'management' || user.role === 'super_admin') {
      return { label: 'Management Portal', route: 'management-portal' };
    }
    if (user.role === 'staff' || user.role === 'instructor') {
      return { label: 'Staff Portal', route: 'staff-portal' };
    }
    if (user.role === 'student') {
      return { label: 'Student Portal', route: 'student-portal' };
    }
    return { label: 'Customer Portal', route: 'customer-portal' };
  };

  const primaryPortal = getPrimaryPortal();

  const handleGo = (r: AppRoute, slug?: string) => {
    navigate(r, slug);
    setMobileOpen(false);
    setServicesOpen(false);
    setPortalOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-zinc-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <button
          onClick={() => handleGo('home')}
          className="flex items-center gap-2.5 text-left group shrink-0 cursor-pointer"
        >
          <img
            src={settings.logoUrl}
            alt={settings.companyName}
            className="w-9 h-9 rounded-md object-cover border border-[#C9A24B]/40"
          />
          <div className="leading-tight hidden sm:block">
            <div className="text-[13px] font-extrabold tracking-tight text-[#18122B] group-hover:text-[#4C1D95] transition-colors whitespace-nowrap">
              PLURACORE
            </div>
            <div className="text-[10px] font-semibold tracking-[0.12em] uppercase text-[#C9A24B] whitespace-nowrap">
              Business Solutions
            </div>
          </div>
        </button>

        {/* Desktop Single-Line Navigation */}
        <nav className="hidden lg:flex items-center gap-5">
          {/* Grouped Services Dropdown */}
          <div className="relative" ref={servicesRef}>
            <button
              onClick={() => setServicesOpen((v) => !v)}
              className={`inline-flex items-center gap-1 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isServicesActive ? 'text-[#4C1D95] font-semibold' : 'text-zinc-600 hover:text-[#18122B]'
              }`}
            >
              <span>{settings.navLabels.services || 'Services'}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {servicesOpen && (
              <div className="absolute left-0 mt-3 w-72 bg-white border border-zinc-200 rounded-xl shadow-xl py-2 z-50">
                <button
                  onClick={() => handleGo('services')}
                  className="w-full text-left px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#4C1D95] hover:bg-purple-50 cursor-pointer"
                >
                  All Services Overview
                </button>
                <div className="my-1 border-t border-zinc-100" />
                {CORE_DIVISIONS.map((div) => (
                  <button
                    key={div.id}
                    onClick={() => handleGo(div.route)}
                    className={`w-full text-left px-4 py-2 text-xs flex flex-col hover:bg-zinc-50 cursor-pointer ${
                      route === div.route ? 'bg-purple-50/70 text-[#4C1D95]' : 'text-zinc-700'
                    }`}
                  >
                    <span className="font-semibold">{div.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {navItems.map((item) => (
            <button
              key={item.route}
              onClick={() => handleGo(item.route)}
              className={`text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                route === item.route
                  ? 'text-[#4C1D95] font-semibold'
                  : 'text-zinc-600 hover:text-[#18122B]'
              }`}
            >
              {item.label}
            </button>
          ))}

          {customNavPages.slice(0, 2).map((p) => (
            <button
              key={p.id}
              onClick={() => handleGo('page', p.slug)}
              className="text-[13px] font-medium whitespace-nowrap shrink-0 text-zinc-600 hover:text-[#18122B] cursor-pointer"
            >
              {p.title}
            </button>
          ))}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            onClick={() => setCartOpen(true)}
            aria-label="Open cart"
            className="relative p-2 rounded-lg text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            {cart.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#4C1D95] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {cart.length}
              </span>
            )}
          </button>

          {user ? (
            <div className="relative hidden sm:block">
              <button
                onClick={() => setPortalOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4C1D95] text-white text-xs font-semibold hover:bg-[#3B0764] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>{primaryPortal.label}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {portalOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-zinc-200 rounded-xl shadow-xl py-1.5 z-50">
                  <div className="px-3.5 py-2 border-b border-zinc-100">
                    <p className="text-xs font-bold text-[#18122B] truncate">{user.fullName}</p>
                    <p className="text-[11px] text-zinc-500 truncate">{user.email}</p>
                  </div>
                  <button
                    onClick={() => handleGo(primaryPortal.route)}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 flex items-center gap-2 cursor-pointer"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-[#4C1D95]" />
                    Open {primaryPortal.label}
                  </button>
                  {isSuperAdmin && (
                    <>
                      <button
                        onClick={() => handleGo('customer-portal')}
                        className="w-full text-left px-3.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50 flex items-center gap-2 cursor-pointer"
                      >
                        <User className="w-3.5 h-3.5" /> Customer Portal
                      </button>
                      <button
                        onClick={() => handleGo('student-portal')}
                        className="w-full text-left px-3.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50 flex items-center gap-2 cursor-pointer"
                      >
                        <GraduationCap className="w-3.5 h-3.5" /> Student Portal
                      </button>
                      <button
                        onClick={() => handleGo('staff-portal')}
                        className="w-full text-left px-3.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50 flex items-center gap-2 cursor-pointer"
                      >
                        <Briefcase className="w-3.5 h-3.5" /> Staff Portal
                      </button>
                      <button
                        onClick={() => handleGo('management-portal')}
                        className="w-full text-left px-3.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50 flex items-center gap-2 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" /> Management Portal
                      </button>
                    </>
                  )}
                  <div className="border-t border-zinc-100 mt-1 pt-1">
                    <button
                      onClick={() => {
                        logout();
                        setPortalOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => openAuthModal('customer')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#4C1D95] text-white text-xs font-semibold hover:bg-[#3B0764] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          )}

          <button
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 rounded-lg text-zinc-700 hover:bg-zinc-100 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Exposing All 12 Core Destinations */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-zinc-200 bg-white px-4 py-4 space-y-1 max-h-[80vh] overflow-y-auto">
          {mobileLinks.map((item) => (
            <button
              key={item.route}
              onClick={() => handleGo(item.route)}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium ${
                route === item.route
                  ? 'bg-purple-50 text-[#4C1D95] font-semibold'
                  : 'text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-3 mt-2 border-t border-zinc-100 space-y-2">
            {user ? (
              <>
                <button
                  onClick={() => handleGo(primaryPortal.route)}
                  className="w-full py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg"
                >
                  Open {primaryPortal.label}
                </button>
                <button
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                  }}
                  className="w-full py-2 border border-zinc-300 text-zinc-700 text-sm font-medium rounded-lg"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <button
                onClick={() => {
                  openAuthModal('customer');
                  setMobileOpen(false);
                }}
                className="w-full py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg"
              >
                Sign In / Portals
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
