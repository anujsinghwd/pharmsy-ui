import { useEffect, useState } from 'react';
import {
  Download,
  Monitor,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type InstallPlatform = 'android' | 'ios' | 'desktop';

const DISMISS_STORAGE_KEY = 'meddesk_pwa_install_dismissed_until';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Capture early beforeinstallprompt events fired before React finishes mounting.
let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    cachedDeferredPrompt = event as BeforeInstallPromptEvent;
  });
}

function detectPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIos) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

function isStandaloneInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    nav.standalone === true ||
    document.referrer.startsWith('android-app://')
  );
}

function isCurrentlyDismissed(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const until = Number(raw);
    if (!Number.isFinite(until)) return false;
    return Date.now() < until;
  } catch {
    return false;
  }
}

export function PwaInstallBanner() {
  const { user, isAuthenticated, isSuperAdmin } = useAuth();
  const [platform] = useState<InstallPlatform>(() => detectPlatform());
  const [installed, setInstalled] = useState<boolean>(() => isStandaloneInstalled());
  const [dismissed, setDismissed] = useState<boolean>(() => isCurrentlyDismissed());
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() => cachedDeferredPrompt);
  const [showInstructions, setShowInstructions] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standaloneMq = window.matchMedia('(display-mode: standalone)');
    const wcoMq = window.matchMedia('(display-mode: window-controls-overlay)');
    const handleDisplayChange = () => {
      if (isStandaloneInstalled()) {
        setInstalled(true);
      }
    };

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      cachedDeferredPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      cachedDeferredPrompt = null;
      setInstalled(true);
      setDeferredPrompt(null);
      setShowInstructions(false);
    };

    if (cachedDeferredPrompt && !deferredPrompt) {
      setDeferredPrompt(cachedDeferredPrompt);
    }

    standaloneMq.addEventListener?.('change', handleDisplayChange);
    wcoMq.addEventListener?.('change', handleDisplayChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      standaloneMq.removeEventListener?.('change', handleDisplayChange);
      wcoMq.removeEventListener?.('change', handleDisplayChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [deferredPrompt]);

  if (installed || dismissed) {
    return null;
  }

  function handleDismiss() {
    setDismissed(true);
    setShowInstructions(false);
    try {
      localStorage.setItem(
        DISMISS_STORAGE_KEY,
        String(Date.now() + DISMISS_TTL_MS),
      );
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
  }

  async function handleInstallClick() {
    const promptEvent = deferredPrompt ?? cachedDeferredPrompt;
    if (platform !== 'ios' && promptEvent) {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      cachedDeferredPrompt = null;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setInstalled(true);
      }
      return;
    }
    setShowInstructions(true);
  }

  const hasBottomNav = Boolean(
    isAuthenticated && !isSuperAdmin && !user?.subscription?.isExpired,
  );

  const subtitle =
    platform === 'ios'
      ? 'Add to iPhone/iPad home screen for quick launch'
      : deferredPrompt
        ? 'Install for faster billing & full-screen app access'
        : platform === 'android'
          ? 'Add to Android home screen for quick launch'
          : 'Install MedDesk on your computer for quick access';

  return (
    <>
      <div
        role="region"
        aria-label="Install MedDesk"
        className={`fixed inset-x-3 z-40 print:hidden lg:inset-x-auto lg:right-5 lg:bottom-4 lg:w-[372px] ${
          hasBottomNav
            ? 'bottom-[calc(4.25rem+env(safe-area-inset-bottom))]'
            : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom))]'
        }`}
      >
        <div className="mx-auto flex max-w-md items-center gap-2.5 rounded-2xl border border-teal-200 bg-white/95 p-2.5 shadow-lg backdrop-blur-xs lg:max-w-none">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-teal-200 bg-teal-50">
            <img
              src="/pwa-icon.svg"
              alt="MedDesk"
              className="h-6 w-6 rounded"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-slate-900">
              Install MedDesk
            </div>
            <div className="text-[11px] leading-snug text-slate-500">
              {subtitle}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs hover:bg-teal-800 active:scale-[0.98]"
          >
            {deferredPrompt && platform !== 'ios' ? (
              <Download className="h-3.5 w-3.5" />
            ) : platform === 'desktop' ? (
              <Monitor className="h-3.5 w-3.5" />
            ) : (
              <Smartphone className="h-3.5 w-3.5" />
            )}
            <span>Install</span>
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install banner"
            className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Step-by-step Instructions Modal (iOS Safari, Android fallback, or Desktop fallback) */}
      {showInstructions && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 lg:backdrop-blur-[4px] p-3 sm:items-center print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="How to install MedDesk"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-4 shadow-xl pb-safe">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <img src="/pwa-icon.svg" alt="" className="h-6 w-6 rounded" />
                <h2 className="text-sm font-bold text-slate-900">
                  {platform === 'ios'
                    ? 'Install on iPhone / iPad'
                    : platform === 'android'
                      ? 'Install on Android'
                      : 'Install on Desktop'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                aria-label="Close install instructions"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {platform === 'ios' ? (
              <ol className="mt-3 space-y-2.5 text-xs text-slate-700">
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-700 text-[11px] font-bold text-white">
                    1
                  </span>
                  <div className="flex-1">
                    Tap the{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                      Share <Share className="inline h-3.5 w-3.5 text-teal-700" />
                    </span>{' '}
                    button in Safari&apos;s bottom/top browser bar.
                  </div>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-700 text-[11px] font-bold text-white">
                    2
                  </span>
                  <div className="flex-1">
                    Scroll down and tap{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                      Add to Home Screen{' '}
                      <PlusSquare className="inline h-3.5 w-3.5 text-teal-700" />
                    </span>
                    , then tap <span className="font-semibold">Add</span>.
                  </div>
                </li>
              </ol>
            ) : platform === 'android' ? (
              <ol className="mt-3 space-y-2.5 text-xs text-slate-700">
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-700 text-[11px] font-bold text-white">
                    1
                  </span>
                  <div className="flex-1">
                    Tap the browser menu{' '}
                    <MoreVertical className="inline h-3.5 w-3.5 text-teal-700" /> in
                    the top-right corner of Chrome / Edge.
                  </div>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-700 text-[11px] font-bold text-white">
                    2
                  </span>
                  <div className="flex-1">
                    Tap{' '}
                    <span className="font-semibold text-slate-900">
                      Install app
                    </span>{' '}
                    or{' '}
                    <span className="font-semibold text-slate-900">
                      Add to Home screen
                    </span>
                    .
                  </div>
                </li>
              </ol>
            ) : (
              <ol className="mt-3 space-y-2.5 text-xs text-slate-700">
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-700 text-[11px] font-bold text-white">
                    1
                  </span>
                  <div className="flex-1">
                    <span className="font-semibold text-slate-900">
                      Chrome / Edge:
                    </span>{' '}
                    Click the <span className="font-semibold">Install</span> icon in
                    the right side of the address bar, or open menu{' '}
                    <MoreVertical className="inline h-3.5 w-3.5 text-teal-700" /> →{' '}
                    <span className="font-semibold">Install MedDesk</span>.
                  </div>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-700 text-[11px] font-bold text-white">
                    2
                  </span>
                  <div className="flex-1">
                    <span className="font-semibold text-slate-900">
                      Safari (macOS):
                    </span>{' '}
                    Click <span className="font-semibold">File → Add to Dock…</span>{' '}
                    in the menu bar.
                  </div>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="mt-4 w-full rounded-xl bg-teal-700 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
