import { useRef, useState } from "react";
import { RefreshCw } from "lucide-react";

export default function PullToRefresh({ onRefresh, children }) {
  const startYRef = useRef(null);
  const [pullDist, setPullDist] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const handleTouchStart = (e) => {
    if (refreshing || window.scrollY > 2) return;
    startYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e) => {
    if (startYRef.current === null || refreshing) return;
    if (window.scrollY > 2) {
      startYRef.current = null;
      setPullDist(0);
      return;
    }
    const dy = e.touches[0].clientY - startYRef.current;
    if (dy > 10) {
      setPullDist(Math.min(72, dy * 0.55));
    }
  };

  const handleTouchEnd = async () => {
    const dist = pullDist;
    startYRef.current = null;
    if (dist >= 48 && !refreshing) {
      setRefreshing(true);
      setPullDist(44);
      try {
        await onRefresh?.();
      } finally {
        setRefreshing(false);
        setPullDist(0);
      }
    } else {
      setPullDist(0);
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        startYRef.current = null;
        setPullDist(0);
      }}
    >
      {(pullDist > 0 || refreshing) && (
        <div
          style={{ height: `${pullDist}px` }}
          className="flex items-center justify-center overflow-hidden transition-all duration-150 sm:hidden"
        >
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-600/15 text-indigo-600 dark:text-indigo-300 text-xs font-bold">
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>{refreshing ? "Refreshing..." : pullDist >= 48 ? "Release to refresh" : "Pull to refresh"}</span>
          </span>
        </div>
      )}
      {children}
    </div>
  );
}
