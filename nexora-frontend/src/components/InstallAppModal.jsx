import { useEffect, useState } from "react";

export function usePwaInstall() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(() =>
    typeof window !== "undefined" &&
    (window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator.standalone === true)
  );
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
      setShowGuide(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const triggerInstall = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice.catch(() => {});
      setInstallPrompt(null);
    } else {
      setShowGuide(true);
    }
  };

  return {
    isStandalone,
    hasNativePrompt: Boolean(installPrompt),
    showGuide,
    setShowGuide,
    triggerInstall,
  };
}

export function InstallAppModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <span>📲</span> Install Nexora Mobile App
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
          >
            ✕
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          Install Nexora on your phone or desktop for a full-screen app experience — no app store needed!
        </p>

        <div className="space-y-3 text-xs sm:text-sm">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
            <p className="font-bold text-slate-900 dark:text-white mb-1">🤖 Android (Chrome / Edge)</p>
            <p className="text-slate-600 dark:text-slate-300">
              Tap the <strong>⋮ Menu</strong> in the top-right corner and select{" "}
              <strong>&ldquo;Install app&rdquo;</strong> or <strong>&ldquo;Add to Home screen&rdquo;</strong>.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
            <p className="font-bold text-slate-900 dark:text-white mb-1">🍎 iPhone / iPad (Safari)</p>
            <p className="text-slate-600 dark:text-slate-300">
              Tap the <strong>Share (⬆️)</strong> button at the bottom of Safari and choose{" "}
              <strong>&ldquo;Add to Home Screen&rdquo;</strong>.
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold transition"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
