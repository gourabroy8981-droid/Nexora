import { createContext, useContext, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Gamepad2, Play, X } from "lucide-react";

const STORAGE_KEY = "nexora_active_game";
const ActiveGameContext = createContext(null);

export function ActiveGameProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeGame, setActiveGame] = useState(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      if (activeGame) {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(activeGame));
      } else {
        sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage quota
    }
  }, [activeGame]);

  const registerActiveGame = (info) => {
    if (!info?.path) return;
    setActiveGame(info);
  };

  const clearActiveGame = () => {
    setActiveGame(null);
  };

  const currentFull = `${location.pathname}${location.search}`;
  const isOnGamePage =
    activeGame &&
    (currentFull === activeGame.path || location.pathname === activeGame.basePath);

  return (
    <ActiveGameContext.Provider value={{ activeGame, registerActiveGame, clearActiveGame }}>
      {children}
      {activeGame && !isOnGamePage && localStorage.getItem("token") && (
        <div className="fixed bottom-20 left-3 sm:bottom-5 sm:left-5 z-40 flex items-center gap-2 pl-3 pr-2 py-2 rounded-2xl bg-slate-900/95 dark:bg-[#111827]/95 text-white border border-indigo-500/50 shadow-2xl backdrop-blur-md max-w-[calc(100vw-24px)]">
          <Gamepad2 className="w-4 h-4 text-indigo-400 shrink-0" />
          <button
            type="button"
            onClick={() => navigate(activeGame.path)}
            className="flex items-center gap-2 text-left min-w-0"
          >
            <div className="min-w-0">
              <p className="text-xs font-extrabold truncate max-w-[140px]">
                {activeGame.title}
              </p>
              <p className="text-[10px] text-emerald-400 font-semibold truncate">
                {activeGame.subtitle || "Tap to Resume"}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-[11px] font-bold shrink-0">
              <Play className="w-3 h-3 fill-current" />
              <span>Resume</span>
            </span>
          </button>
          <button
            type="button"
            onClick={clearActiveGame}
            className="p-1 rounded-lg text-slate-400 hover:text-white"
            title="Dismiss active game"
            aria-label="Dismiss active game"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </ActiveGameContext.Provider>
  );
}

export function useActiveGame() {
  return useContext(ActiveGameContext);
}
