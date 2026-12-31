import React, { useState } from 'react';
import { X, Building2 } from 'lucide-react';
import { PLURACORE_ASSETS } from '../data/defaults';

export const SafeImage: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}> = ({ src, alt, className = '', fallbackLabel }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F5F3FF] via-white to-[#EDE9FE] text-[#4C1D95] border border-[#E4E4EE] ${className}`}
        aria-label={alt}
      >
        <Building2 className="w-8 h-8 opacity-60 mb-2" />
        {fallbackLabel && (
          <span className="text-xs font-medium text-center px-4 text-zinc-600">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const PluracoreLogo: React.FC<{
  logoUrl?: string;
  compact?: boolean;
  light?: boolean;
}> = ({ logoUrl, compact = false, light = false }) => {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <img
        src={logoUrl || PLURACORE_ASSETS.logo}
        alt="Pluracore Business Solutions logo"
        referrerPolicy="no-referrer"
        className={`${
          compact ? 'w-10 h-10' : 'w-12 h-12'
        } object-contain rounded-lg bg-white p-0.5 border border-zinc-200/80 shrink-0 shadow-xs`}
      />
      <span
        className={`font-display font-bold tracking-tight ${
          compact ? 'text-lg' : 'text-xl'
        } ${light ? 'text-white' : 'text-zinc-900'}`}
      >
        {compact ? 'Pluracore' : 'PLURACORE'}
      </span>
    </span>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'max-w-xl', children }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} bg-white rounded-xl border border-zinc-200 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-zinc-200 shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold text-zinc-900">{title}</h2>
            {subtitle && <p className="text-sm text-zinc-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};

export function statusTextStyle(status: string): string {
  const s = status.toLowerCase();
  if (['verified', 'approved', 'completed', 'active', 'available', 'resolved', 'registered', 'payment_confirmed'].includes(s)) {
    return 'text-emerald-700 font-semibold';
  }
  if (['pending_verification', 'pending_approval', 'in_progress', 'in_review', 'submitted', 'pending', 'sandbox', 'processing', 'refund_pending'].includes(s)) {
    return 'text-amber-700 font-semibold';
  }
  if (['rejected', 'suspended', 'failed'].includes(s)) {
    return 'text-red-700 font-semibold';
  }
  if (['not_configured'].includes(s)) {
    return 'text-slate-600 font-semibold';
  }
  return 'text-zinc-600 font-medium';
}

export function formatStatusLabel(status: string): string {
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}
