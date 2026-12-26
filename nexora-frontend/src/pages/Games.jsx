import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import API, { resolveImageUrl } from "../services/api";
import {
  GAMES_CATALOG,
  MULTIPLAYER_GAMES_CATALOG,
  PARTY_GAMES_CATALOG,
} from "./games/gamesCatalog";
import {
  Gamepad2,
  Loader2,
  PartyPopper,
  Play,
  Search,
  Swords,
  Trophy,
  X,
  Zap,
} from "lucide-react";

function Games() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const mode = tabParam === "multiplayer" || tabParam === "party" ? tabParam : "single";
  const setMode = (next) => {
    setSearchParams(next === "single" ? {} : { tab: next });
  };

  const [myScores, setMyScores] = useState({});
  const [scoresLoading, setScoresLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [leaderboardModal, setLeaderboardModal] = useState({
    open: false,
    game: null,
    rows: [],
    loading: false,
  });

  const navigate = useNavigate();

  useEffect(() => {
    setScoresLoading(true);
    API.get("/games/my-scores")
      .then((res) => setMyScores(res.data || {}))
      .catch(() => {})
      .finally(() => setScoresLoading(false));
  }, []);

  const openLeaderboard = async (game) => {
    setLeaderboardModal({ open: true, game, rows: [], loading: true });
    try {
      const res = await API.get(`/games/${game.slug}/leaderboard`);
      setLeaderboardModal({
        open: true,
        game,
        rows: res.data || [],
        loading: false,
      });
    } catch {
      setLeaderboardModal({ open: true, game, rows: [], loading: false });
    }
  };

  const arcadeStats = useMemo(() => {
    const entries = Object.values(myScores || {});
    const totalPlayed = entries.reduce((sum, s) => sum + (s.gamesPlayed || 0), 0);
    const bestScore = entries.reduce((max, s) => Math.max(max, s.highScore || 0), 0);
    return { totalPlayed, bestScore };
  }, [myScores]);

  const filterList = (list) => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (g) =>
        (g.title || "").toLowerCase().includes(q) ||
        (g.category || "").toLowerCase().includes(q) ||
        (g.description || "").toLowerCase().includes(q)
    );
  };

  const filteredSingle = useMemo(() => filterList(GAMES_CATALOG), [search]);
  const filteredMulti = useMemo(() => filterList(MULTIPLAYER_GAMES_CATALOG), [search]);
  const filteredParty = useMemo(() => filterList(PARTY_GAMES_CATALOG), [search]);

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-3 sm:px-6 py-4 sm:py-8 transition-colors">
      <div className="max-w-6xl mx-auto space-y-5 sm:space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Gamepad2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                Nexora Dev Arcade
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Play solo mini-games or challenge developers in 1v1 and Party rooms.
              </p>
            </div>
          </div>

          {/* Arcade Summary Strip */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs font-semibold">
              <Zap className="w-4 h-4 text-amber-500" />
              <span className="text-slate-500 dark:text-slate-400">Best Score:</span>
              <span className="font-extrabold text-slate-900 dark:text-white">
                {scoresLoading ? "..." : `${arcadeStats.bestScore} pts`}
              </span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs font-semibold">
              <Trophy className="w-4 h-4 text-indigo-500" />
              <span className="text-slate-500 dark:text-slate-400">Games Played:</span>
              <span className="font-extrabold text-slate-900 dark:text-white">
                {scoresLoading ? "..." : arcadeStats.totalPlayed}
              </span>
            </div>
          </div>
        </div>

        {/* Mode Tabs + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="grid grid-cols-3 sm:inline-flex p-1 rounded-xl bg-slate-200/80 dark:bg-slate-800/80 w-full sm:w-fit gap-1">
            <button
              type="button"
              onClick={() => setMode("single")}
              className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-sm font-bold transition truncate ${
                mode === "single"
                  ? "bg-white dark:bg-[#111827] text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">Single ({GAMES_CATALOG.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("multiplayer")}
              className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-sm font-bold transition truncate ${
                mode === "multiplayer"
                  ? "bg-white dark:bg-[#111827] text-emerald-600 dark:text-emerald-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <Swords className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">1v1 ({MULTIPLAYER_GAMES_CATALOG.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("party")}
              className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-sm font-bold transition truncate ${
                mode === "party"
                  ? "bg-white dark:bg-[#111827] text-amber-600 dark:text-amber-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <PartyPopper className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="truncate">Party ({PARTY_GAMES_CATALOG.length})</span>
            </button>
          </div>

          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search games..."
              className="w-full pl-9 pr-8 py-2 rounded-xl text-xs sm:text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Game Grids */}
        {mode === "single" ? (
          filteredSingle.length === 0 ? (
            <EmptyGames onReset={() => setSearch("")} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredSingle.map((game) => {
                const stat = myScores[game.slug] || { highScore: 0, gamesPlayed: 0 };
                return (
                  <div
                    key={game.slug}
                    className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
                  >
                    <div className={`h-2 bg-gradient-to-r ${game.gradient}`} />
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-12 h-12 rounded-xl bg-gradient-to-br ${game.gradient} flex items-center justify-center text-2xl shadow-sm shrink-0`}
                        >
                          {game.icon}
                        </div>
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                            {game.category}
                          </span>
                          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                            {game.title}
                          </h2>
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-3 flex-1">
                        {game.description}
                      </p>

                      <div className="grid grid-cols-2 gap-2.5 mt-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                        <div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Best Score</p>
                          <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {scoresLoading ? "..." : `${stat.highScore} ${game.unit}`}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">Played</p>
                          <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {scoresLoading
                              ? "..."
                              : `${stat.gamesPlayed} ${stat.gamesPlayed === 1 ? "time" : "times"}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex gap-2.5 mt-4">
                        <button
                          type="button"
                          onClick={() => navigate(`/games/${game.slug}`)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          Play Now
                        </button>
                        <button
                          type="button"
                          onClick={() => openLeaderboard(game)}
                          className="inline-flex items-center gap-1.5 py-2 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold transition"
                        >
                          <Trophy className="w-4 h-4 text-amber-500" />
                          Ranks
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : mode === "multiplayer" ? (
          filteredMulti.length === 0 ? (
            <EmptyGames onReset={() => setSearch("")} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredMulti.map((game) => (
                <div
                  key={game.slug}
                  onClick={() => navigate(`/games/lobby/${game.slug}`)}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:border-emerald-400/70 cursor-pointer transition flex flex-col"
                >
                  <div className={`h-2 bg-gradient-to-r ${game.gradient}`} />
                  <div className="p-5 flex-1 flex flex-col">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-12 h-12 rounded-xl bg-gradient-to-br ${game.gradient} flex items-center justify-center text-2xl shadow-sm shrink-0`}
                      >
                        {game.icon}
                      </div>
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                          {game.category}
                        </span>
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                          {game.title}
                        </h2>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-3 flex-1">
                      {game.description}
                    </p>

                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/games/lobby/${game.slug}`);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        Open Game Lobby
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : filteredParty.length === 0 ? (
          <EmptyGames onReset={() => setSearch("")} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredParty.map((game) => (
              <div
                key={game.slug}
                onClick={() => navigate(`/games/party-lobby/${game.slug}`)}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:border-amber-400/70 cursor-pointer transition flex flex-col"
              >
                <div className={`h-2 bg-gradient-to-r ${game.gradient}`} />
                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-12 h-12 rounded-xl bg-gradient-to-br ${game.gradient} flex items-center justify-center text-2xl shadow-sm shrink-0`}
                    >
                      {game.icon}
                    </div>
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        {game.category}
                      </span>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        {game.title}
                      </h2>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-3 flex-1">
                    {game.description}
                  </p>

                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/games/party-lobby/${game.slug}`);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold transition"
                    >
                      <PartyPopper className="w-4 h-4" />
                      Open Party Lobby
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Leaderboard Modal */}
      {leaderboardModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                {leaderboardModal.game?.title} Top 10
              </h3>
              <button
                type="button"
                onClick={() =>
                  setLeaderboardModal({ open: false, game: null, rows: [], loading: false })
                }
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {leaderboardModal.loading ? (
              <div className="flex items-center justify-center gap-2 text-sm text-slate-500 py-8">
                <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
                Loading leaderboard...
              </div>
            ) : leaderboardModal.rows.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                No scores yet. Be the first to set a record!
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {leaderboardModal.rows.map((row) => {
                  const avatar = resolveImageUrl(row.profileImage);
                  return (
                    <div
                      key={row.userId}
                      onClick={() => {
                        setLeaderboardModal({ open: false, game: null, rows: [], loading: false });
                        navigate(`/profile/${row.userId}`);
                      }}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 text-center font-extrabold text-sm text-indigo-600 dark:text-indigo-400">
                          #{row.rank}
                        </span>
                        {avatar ? (
                          <img
                            src={avatar}
                            alt={row.name}
                            className="w-9 h-9 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-xs shrink-0">
                            {row.name?.charAt(0)?.toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {row.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {row.gamesPlayed} played
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0">
                        {row.highScore} {leaderboardModal.game?.unit}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function EmptyGames({ onReset }) {
  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
      <p className="text-sm text-slate-500 dark:text-slate-400">No games matched your search.</p>
      <button
        type="button"
        onClick={onReset}
        className="mt-3 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition"
      >
        Show All Games
      </button>
    </div>
  );
}

export default Games;
