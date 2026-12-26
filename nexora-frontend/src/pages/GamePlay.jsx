import { Suspense, lazy, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import API, { resolveImageUrl } from "../services/api";
import { useToast } from "../context/ToastContext";
import { ArrowLeft, Trophy } from "lucide-react";
import { GAMES_CATALOG } from "./games/gamesCatalog";

const SnakeGame = lazy(() => import("./games/SnakeGame"));
const MemoryMatchGame = lazy(() => import("./games/MemoryMatchGame"));

function GamePlay() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const game = GAMES_CATALOG.find((g) => g.slug === slug);
  const [stat, setStat] = useState({ highScore: 0, gamesPlayed: 0 });
  const [leaderboard, setLeaderboard] = useState([]);

  const loadGameData = async () => {
    if (!game) return;
    try {
      const [scoresRes, lbRes] = await Promise.all([
        API.get("/games/my-scores"),
        API.get(`/games/${game.slug}/leaderboard`),
      ]);
      const mine = scoresRes.data?.[game.slug];
      if (mine) setStat(mine);
      setLeaderboard(lbRes.data || []);
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    loadGameData();
  }, [slug]);

  const handleScoreSubmit = async (score) => {
    if (!game || typeof score !== "number" || score < 0) return;
    try {
      const res = await API.post(`/games/${game.slug}/score`, { score: Math.round(score) });
      setStat({
        highScore: res.data.highScore,
        gamesPlayed: res.data.gamesPlayed,
      });
      if (res.data.newRecord && score > 0) {
        showToast(`New ${game.title} High Score: ${Math.round(score)} ${game.unit}!`, "success");
      }
      const lbRes = await API.get(`/games/${game.slug}/leaderboard`);
      setLeaderboard(lbRes.data || []);
    } catch {
      // ignore if unauthenticated
    }
  };

  if (!game) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] p-8 text-center">
        <p className="text-slate-600 dark:text-slate-300 mb-4">Game not found.</p>
        <button
          onClick={() => navigate("/games")}
          className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-semibold"
        >
          Back to Dev Arcade
        </button>
      </div>
    );
  }

  const renderGame = () => {
    switch (slug) {
      case "snake":
        return <SnakeGame onScoreSubmit={handleScoreSubmit} />;
      case "memory-match":
        return <MemoryMatchGame onScoreSubmit={handleScoreSubmit} />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-4 sm:px-6 py-6 transition-colors">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/games")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Arcade</span>
            </button>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <span>{game.icon}</span>
              <span>{game.title}</span>
            </h1>
          </div>

          <div className="flex items-center gap-3 text-xs sm:text-sm">
            <span className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold">
              Best: {stat.highScore} {game.unit}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
              Played: {stat.gamesPlayed}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm">
            <Suspense fallback={<div className="py-16 text-center text-sm text-slate-400">Loading game...</div>}>
              {renderGame()}
            </Suspense>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <h2 className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white mb-3">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>Top Players</span>
            </h2>
            {leaderboard.length === 0 ? (
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Play a round to claim #1 on the leaderboard!
              </p>
            ) : (
              <div className="space-y-2">
                {leaderboard.map((row) => {
                  const avatar = resolveImageUrl(row.profileImage);
                  return (
                    <div
                      key={row.userId}
                      onClick={() => navigate(`/profile/${row.userId}`)}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                          #{row.rank}
                        </span>
                        {avatar ? (
                          <img
                            src={avatar}
                            alt={row.name}
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {row.name?.charAt(0)?.toUpperCase()}
                          </div>
                        )}
                        <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {row.name}
                        </span>
                      </div>
                      <span className="text-xs sm:text-sm font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0">
                        {row.highScore} {game.unit}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default GamePlay;
