import React from 'react';
import { Lock, LogIn, ShieldCheck, X } from 'lucide-react';

interface GoogleAuthModalProps {
  open: boolean;
  actionLabel?: string;
  busy?: boolean;
  errorMessage?: string;
  isFirebaseConfigured: boolean;
  onSignInWithGoogle: () => void;
  onClose: () => void;
}

export const GoogleAuthModal: React.FC<GoogleAuthModalProps> = ({
  open,
  actionLabel,
  busy = false,
  errorMessage,
  isFirebaseConfigured,
  onSignInWithGoogle,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#C5A45E]/50 bg-white dark:bg-[#232323] text-black dark:text-white shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#9E7B32] dark:text-[#DFBE76]" />
            <h3 className="text-sm font-semibold">Google Sign-In Required to Participate</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Close sign in dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-neutral-700 dark:text-neutral-200 leading-relaxed">
            You are currently browsing Almodear in <strong>View-Only Mode</strong>. Sign in with
            your Google account to{' '}
            <strong>{actionLabel || 'participate in the network economy'}</strong>.
          </p>

          <div className="p-3 rounded-xl border border-[#C5A45E]/35 bg-[#FAF6EC]/80 dark:bg-[#2A261E]/80 text-xs text-neutral-700 dark:text-neutral-300 space-y-1">
            <div>
              <strong>View without login:</strong> Browse the Network Map, Market menus, Supply &amp;
              Demand lists, live Hour Value, Associations, and Logistics.
            </div>
            <div>
              <strong>Google login unlocks:</strong> Pinning locations, posting listings, placing
              orders, P2P exchange, messaging, logging hours, and profile camera verification.
            </div>
          </div>

          {!isFirebaseConfigured && (
            <div className="p-3 rounded-xl border border-amber-400/60 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200">
              Firebase authentication keys (<code>VITE_FIREBASE_API_KEY</code> /{' '}
              <code>VITE_FIREBASE_PROJECT_ID</code>) are not configured in this environment yet, so
              participation remains locked in View-Only Mode.
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-xl border border-red-400/50 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {errorMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/5"
            >
              Keep Viewing Only
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onSignInWithGoogle}
              className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526] disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5" />
              {busy ? 'Signing in...' : 'Sign in with Google'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface GuestViewOnlyCardProps {
  title: string;
  description: string;
  actionLabel?: string;
  onSignInClick: () => void;
}

export const GuestViewOnlyCard: React.FC<GuestViewOnlyCardProps> = ({
  title,
  description,
  actionLabel = 'Sign in with Google',
  onSignInClick,
}) => (
  <div className="rounded-2xl border border-[#C5A45E]/45 bg-[#FAF6EC] dark:bg-[#2A261E] p-6 sm:p-8 text-center max-w-xl mx-auto space-y-4">
    <div className="w-12 h-12 rounded-2xl bg-[#9E7B32]/15 border border-[#C5A45E]/40 flex items-center justify-center mx-auto">
      <Lock className="w-5 h-5 text-[#9E7B32] dark:text-[#DFBE76]" />
    </div>
    <div className="space-y-1.5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
        {description}
      </p>
    </div>
    <button
      type="button"
      onClick={onSignInClick}
      className="px-5 py-2.5 rounded-xl bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#846526]"
    >
      <LogIn className="w-4 h-4" />
      {actionLabel}
    </button>
  </div>
);
