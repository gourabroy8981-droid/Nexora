import { useEffect } from "react";
import { AlertTriangle, Sparkles, Trash2 } from "lucide-react";

/**
 * Reusable confirmation modal replacing browser-default window.confirm().
 */
function ConfirmModal({
  open,
  title = "Confirm Action",
  message = "Are you sure you want to proceed?",
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "danger",
  icon,
  loading = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !loading) {
        onCancel?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const variantStyles = {
    danger: {
      badge: "bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400",
      button: "bg-red-600 hover:bg-red-700 text-white shadow-red-600/20",
      DefaultIcon: Trash2,
    },
    warning: {
      badge: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
      button: "bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20",
      DefaultIcon: AlertTriangle,
    },
    primary: {
      badge: "bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400",
      button: "bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/20",
      DefaultIcon: Sparkles,
    },
  };

  const styles = variantStyles[variant] || variantStyles.danger;
  const DefaultIcon = styles.DefaultIcon;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn"
      onClick={() => !loading && onCancel?.()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-4">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${styles.badge}`}
          >
            {icon || <DefaultIcon className="w-5 h-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <h3
              id="confirm-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-white"
            >
              {title}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {message}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-sm font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`px-4 py-2 rounded-xl text-sm font-semibold shadow-lg transition disabled:opacity-50 ${styles.button}`}
          >
            {loading ? "Please wait..." : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmModal;
