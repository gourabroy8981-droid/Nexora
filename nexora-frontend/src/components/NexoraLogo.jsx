export function NexoraIcon({ className = "w-9 h-9" }) {
  return (
    <div
      className={`${className} rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-cyan-500 p-1.5 flex items-center justify-center shadow-md shadow-indigo-500/20 shrink-0`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="w-full h-full text-white"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 2L3 7v10l9 5 9-5V7l-9-5z" strokeOpacity="0.45" />
        <path d="M8 16V8l8 8V8" />
      </svg>
    </div>
  );
}

export function NexoraWordmark({ showBadge = false, size = "md" }) {
  const textSize =
    size === "lg"
      ? "text-2xl sm:text-3xl"
      : size === "sm"
      ? "text-base"
      : "text-lg sm:text-xl";

  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`${textSize} font-black tracking-tight bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-500 dark:from-indigo-400 dark:via-violet-400 dark:to-cyan-400 bg-clip-text text-transparent`}
      >
        Nexora
      </span>
      {showBadge && (
        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/30">
          DEV
        </span>
      )}
    </span>
  );
}

export default function NexoraLogo({ showBadge = false, size = "md", iconOnly = false }) {
  const iconSize = size === "lg" ? "w-10 h-10" : size === "sm" ? "w-8 h-8" : "w-9 h-9";
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <NexoraIcon className={iconSize} />
      {!iconOnly && <NexoraWordmark showBadge={showBadge} size={size} />}
    </div>
  );
}
