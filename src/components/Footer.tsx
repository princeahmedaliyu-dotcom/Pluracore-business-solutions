import React from 'react';
import { Mail, Phone, MapPin, ShieldCheck, GraduationCap, Briefcase, UserCheck } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { BRAND_TAGLINE } from '../data/divisions';

export const Footer: React.FC = () => {
  const { settings, navigate, openAuthModal, profile: user } = usePlatform();

  const activeSocials = settings.socialLinks.filter((s) => s.active && s.url);

  return (
    <footer className="bg-[#18122B] text-zinc-300 border-t border-[#4C1D95]/40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand Column */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <img
                src={settings.logoUrl}
                alt={settings.companyName}
                className="w-10 h-10 rounded-md object-cover border border-[#C9A24B]/50"
              />
              <div>
                <p className="text-sm font-bold text-white tracking-tight">PLURACORE</p>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E5C97B]">
                  Business Solutions
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-zinc-400">{BRAND_TAGLINE}</p>
            <div className="space-y-2 text-xs text-zinc-300 pt-1">
              <a
                href={`mailto:${settings.officialEmail}`}
                className="flex items-center gap-2 hover:text-[#E5C97B] transition-colors"
              >
                <Mail className="w-3.5 h-3.5 text-[#C9A24B] shrink-0" />
                <span className="truncate">{settings.officialEmail}</span>
              </a>
              <a
                href={`https://wa.me/${settings.whatsappNumber.replace(/[^\d]/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 hover:text-[#E5C97B] transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-[#C9A24B] shrink-0" />
                <span>{settings.whatsappNumber}</span>
              </a>
              <div className="flex items-start gap-2 text-zinc-400">
                <MapPin className="w-3.5 h-3.5 text-[#C9A24B] shrink-0 mt-0.5" />
                <span>{settings.officeAddress}</span>
              </div>
            </div>
          </div>

          {/* Core Services */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#E5C97B]">
              Core Divisions
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <button onClick={() => navigate('academy')} className="hover:text-white transition-colors cursor-pointer">
                  Pluracore Academy
                </button>
              </li>
              <li>
                <button onClick={() => navigate('business-solutions')} className="hover:text-white transition-colors cursor-pointer">
                  Business Solutions & Consulting
                </button>
              </li>
              <li>
                <button onClick={() => navigate('software')} className="hover:text-white transition-colors cursor-pointer">
                  Software & Digital Products
                </button>
              </li>
              <li>
                <button onClick={() => navigate('web-development')} className="hover:text-white transition-colors cursor-pointer">
                  Website Design & Development
                </button>
              </li>
              <li>
                <button onClick={() => navigate('cv-services')} className="hover:text-white transition-colors cursor-pointer">
                  CV, Résumé & Portfolio Services
                </button>
              </li>
              <li>
                <button onClick={() => navigate('interview-training')} className="hover:text-white transition-colors cursor-pointer">
                  Interview Training
                </button>
              </li>
              <li>
                <button onClick={() => navigate('business-analytics')} className="hover:text-white transition-colors cursor-pointer">
                  Business Analytics
                </button>
              </li>
            </ul>
          </div>

          {/* Company & Resources */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#E5C97B]">
              Company
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <button onClick={() => navigate('about')} className="hover:text-white transition-colors cursor-pointer">
                  About Pluracore
                </button>
              </li>
              <li>
                <button onClick={() => navigate('services')} className="hover:text-white transition-colors cursor-pointer">
                  All Services Catalog
                </button>
              </li>
              <li>
                <button onClick={() => navigate('portfolio')} className="hover:text-white transition-colors cursor-pointer">
                  Projects & Portfolio
                </button>
              </li>
              <li>
                <button onClick={() => navigate('insights')} className="hover:text-white transition-colors cursor-pointer">
                  Insights & Resources
                </button>
              </li>
              <li>
                <button onClick={() => navigate('contact')} className="hover:text-white transition-colors cursor-pointer">
                  Contact Us
                </button>
              </li>
              <li>
                <button onClick={() => navigate('privacy')} className="hover:text-white transition-colors cursor-pointer">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button onClick={() => navigate('terms')} className="hover:text-white transition-colors cursor-pointer">
                  Terms of Service
                </button>
              </li>
            </ul>
          </div>

          {/* Secure Portals & Social */}
          <div className="space-y-4">
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#E5C97B]">
                Platform Portals
              </h3>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    onClick={() => (user ? navigate('customer-portal') : openAuthModal('customer'))}
                    className="flex items-center gap-2 hover:text-white transition-colors cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-[#C9A24B]" />
                    <span>Customer Portal</span>
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => (user ? navigate('student-portal') : openAuthModal('student'))}
                    className="flex items-center gap-2 hover:text-white transition-colors cursor-pointer"
                  >
                    <GraduationCap className="w-3.5 h-3.5 text-[#C9A24B]" />
                    <span>Student & Academy Portal</span>
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => (user ? navigate('staff-portal') : openAuthModal('staff'))}
                    className="flex items-center gap-2 hover:text-white transition-colors cursor-pointer"
                  >
                    <Briefcase className="w-3.5 h-3.5 text-[#C9A24B]" />
                    <span>Staff Portal</span>
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => (user ? navigate('management-portal') : openAuthModal('management'))}
                    className="flex items-center gap-2 hover:text-white transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#C9A24B]" />
                    <span>Management Portal</span>
                  </button>
                </li>
              </ul>
            </div>

            {activeSocials.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-white/10">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                  Connect
                </h3>
                <div className="flex flex-wrap gap-2">
                  {activeSocials.map((soc) => (
                    <a
                      key={soc.id}
                      href={soc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1 text-[11px] bg-white/5 hover:bg-white/15 border border-white/10 rounded text-zinc-200 transition-colors"
                    >
                      {soc.label}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-400">
          <p>{settings.footerNote}</p>
          <div className="flex items-center gap-4">
            <button onClick={() => navigate('privacy')} className="hover:text-white cursor-pointer">
              Privacy Policy
            </button>
            <button onClick={() => navigate('terms')} className="hover:text-white cursor-pointer">
              Terms of Service
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
