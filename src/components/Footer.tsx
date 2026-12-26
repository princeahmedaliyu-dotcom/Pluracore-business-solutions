import React from 'react';
import { Mail, MessageCircle, ArrowUpRight } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { PluracoreLogo } from './BrandUI';
import { buildWhatsAppLink, safeExternalUrl } from '../lib/format';

export const Footer: React.FC = () => {
  const { settings, navigate, openAuthModal, profile, isStaff, isManagement, isSuperAdminEmail } = usePlatform();
  const activeSocials = settings.socialLinks.filter((s) => s.active && s.url);

  const openPortal = (portal: 'customer' | 'student' | 'staff' | 'management') => {
    if (!profile) {
      openAuthModal(portal);
      return;
    }
    if (portal === 'management') {
      isManagement || isSuperAdminEmail ? navigate('management-portal') : openAuthModal('management');
    } else if (portal === 'staff') {
      isStaff ? navigate('staff-portal') : openAuthModal('staff');
    } else if (portal === 'student') {
      navigate('student-portal');
    } else {
      navigate('customer-portal');
    }
  };

  return (
    <footer className="bg-[#18122B] text-zinc-300 border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand Column */}
          <div>
            <PluracoreLogo logoUrl={settings.logoUrl} light />
            <p className="text-sm text-zinc-300 mt-4 leading-relaxed">
              {settings.tagline}
            </p>
            <p className="text-xs text-zinc-400 mt-3 leading-relaxed">
              {settings.officeAddress}
            </p>
            <div className="mt-5 space-y-2 text-sm">
              <a
                href={`mailto:${settings.officialEmail}`}
                className="flex items-center gap-2 text-zinc-200 hover:text-white transition-colors break-all"
              >
                <Mail className="w-4 h-4 text-[#C9A24B] shrink-0" />
                <span>{settings.officialEmail}</span>
              </a>
              <a
                href={buildWhatsAppLink(settings.whatsappNumber)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-zinc-200 hover:text-white transition-colors tabular-nums"
              >
                <MessageCircle className="w-4 h-4 text-[#C9A24B] shrink-0" />
                <span>{settings.whatsappNumber}</span>
              </a>
            </div>
          </div>

          {/* Public Platform */}
          <div>
            <h3 className="font-display text-sm font-semibold text-white mb-4">Platform</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button onClick={() => navigate('home')} className="hover:text-white cursor-pointer">
                  Homepage
                </button>
              </li>
              <li>
                <button onClick={() => navigate('domains')} className="hover:text-white cursor-pointer">
                  Domains & Registration
                </button>
              </li>
              <li>
                <button onClick={() => navigate('services')} className="hover:text-white cursor-pointer">
                  Products & Services
                </button>
              </li>
              <li>
                <button onClick={() => navigate('academy')} className="hover:text-white cursor-pointer">
                  Pluracore Digital Academy
                </button>
              </li>
              <li>
                <button onClick={() => navigate('about')} className="hover:text-white cursor-pointer">
                  About Pluracore
                </button>
              </li>
              <li>
                <button onClick={() => navigate('contact')} className="hover:text-white cursor-pointer">
                  Direct Email & Contact Desk
                </button>
              </li>
            </ul>
          </div>

          {/* Dedicated Portals */}
          <div>
            <h3 className="font-display text-sm font-semibold text-white mb-4">Dedicated Portals</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button onClick={() => openPortal('customer')} className="hover:text-white cursor-pointer">
                  Customer Portal
                </button>
              </li>
              <li>
                <button onClick={() => openPortal('student')} className="hover:text-white cursor-pointer">
                  Student Portal
                </button>
              </li>
              <li>
                <button onClick={() => openPortal('staff')} className="hover:text-white cursor-pointer">
                  Staff Portal
                </button>
              </li>
              <li>
                <button onClick={() => openPortal('management')} className="hover:text-white cursor-pointer">
                  Management Portal
                </button>
              </li>
            </ul>
          </div>

          {/* Social & Compliance */}
          <div>
            <h3 className="font-display text-sm font-semibold text-white mb-4">Connect</h3>
            {activeSocials.length === 0 ? (
              <p className="text-sm text-zinc-400">Social profiles can be updated in Management Settings.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 text-sm">
                {activeSocials.map((s) => (
                  <a
                    key={s.id}
                    href={safeExternalUrl(s.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-zinc-300 hover:text-white transition-colors"
                  >
                    <span>{s.label}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
                  </a>
                ))}
              </div>
            )}
            <p className="text-xs text-zinc-400 mt-6 leading-relaxed">
              Official payments are verified manually against Pluracore’s designated bank accounts prior to order fulfillment or certificate release. Data handling follows strict role-based access and privacy controls.
            </p>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-400">
          <p>{settings.footerNote}</p>
          <p>Official Headquarters · Royal Purple Edition</p>
        </div>
      </div>
    </footer>
  );
};
