import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { AppRoute } from '../types/pluracore';

const PORTAL_LINKS: Array<{ label: string; route: AppRoute }> = [
  { label: 'Home', route: 'home' },
  { label: 'Domains', route: 'domains' },
  { label: 'Services', route: 'services' },
  { label: 'Academy Portal', route: 'academy' },
  { label: 'Academy · Student Portal', route: 'student-portal' },
  { label: 'Staff Portal', route: 'staff-portal' },
  { label: 'Customer Portal', route: 'customer-portal' },
  { label: 'Management Portal', route: 'management-portal' },
];

export const SuperAdminBar: React.FC = () => {
  const { isSuperAdmin, route, navigate } = usePlatform();
  if (!isSuperAdmin) return null;

  return (
    <div className="bg-[#0F172A] text-white border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex items-center gap-3 overflow-x-auto no-scrollbar">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#E5C97B] whitespace-nowrap shrink-0 pr-2 border-r border-white/15">
          <ShieldCheck className="w-3.5 h-3.5" />
          Super Admin Access
        </span>
        <div className="flex items-center gap-1">
          {PORTAL_LINKS.map((item) => {
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#4C1D95] text-white font-semibold'
                    : 'text-zinc-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
