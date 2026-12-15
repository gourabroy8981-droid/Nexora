import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import API, { resolveImageUrl } from "../services/api";
import { GAMES_CATALOG, MULTIPLAYER_GAMES_CATALOG, PARTY_GAMES_CATALOG } from "./games/gamesCatalog";

function Games() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const mode = tabParam === "multiplayer" || tabParam === "party" ? tabParam : "single";
  const setMode = (next) => {
    setSearchParams(next === "single" ? {} : { tab: next });
  };
  const [myScores, setMyScores] = useState({});
  const [leaderboardModal, setLeaderboardModal] = useState({
    open: false,
    game: null,
    rows: [],
    loading: false,
  });

  const navigate = useNavigate();

  useEffect(() => {
    API.get("/games/my-scores")
      .then((res) => setMyScores(res.data || {}))
      .catch(() => {});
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

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-4 sm:px-6 py-6 md:py-8 transition-colors">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              🎮 Nexora Dev Arcade
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Play solo mini-games or open any multiplayer game to play vs AI, 2P offline, or invite friends.
            </p>
          </div>

          {/* Single vs Multiplayer vs Party Tabs */}
          <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-200/80 dark:bg-slate-800/80 w-fit gap-1">
            <button
              onClick={() => setMode("single")}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition ${
                mode === "single"
                  ? "bg-white dark:bg-[#111827] text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              🕹️ Single ({GAMES_CATALOG.length})
            </button>
            <button
              onClick={() => setMode("multiplayer")}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition ${
                mode === "multiplayer"
                  ? "bg-white dark:bg-[#111827] text-emerald-600 dark:text-emerald-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              ⚔️ 1v1 ({MULTIPLAYER_GAMES_CATALOG.length})
            </button>
            <button
              onClick={() => setMode("party")}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition ${
                mode === "party"
                  ? "bg-white dark:bg-[#111827] text-amber-600 dark:text-amber-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              🎉 Party 2–6P ({PARTY_GAMES_CATALOG.length})
            </button>
          </div>
        </div>

        {mode === "single" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {GAMES_CATALOG.map((game) => {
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
                          {stat.highScore} {game.unit}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Played</p>
                        <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {stat.gamesPlayed} {stat.gamesPlayed === 1 ? "time" : "times"}
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2.5 mt-4">
                      <button
                        onClick={() => navigate(`/games/${game.slug}`)}
                        className="flex-1 py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition"
                      >
                        Play Now
                      </button>
                      <button
                        onClick={() => openLeaderboard(game)}
                        className="py-2 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold transition"
                      >
                        🏆 Ranks
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : mode === "multiplayer" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {MULTIPLAYER_GAMES_CATALOG.map((game) => (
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
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/games/lobby/${game.slug}`);
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition"
                    >
                      ▶ Open Game Lobby
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {PARTY_GAMES_CATALOG.map((game) => (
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
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/games/party-lobby/${game.slug}`);
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold transition"
                    >
                      🎉 Open Party Lobby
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
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {leaderboardModal.game?.icon} {leaderboardModal.game?.title} Top 10
              </h3>
              <button
                onClick={() =>
                  setLeaderboardModal({ open: false, game: null, rows: [], loading: false })
                }
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white text-xl"
              >
                ✕
              </button>
            </div>

            {leaderboardModal.loading ? (
              <p className="text-sm text-slate-500 py-6 text-center">Loading leaderboard...</p>
            ) : leaderboardModal.rows.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                No scores yet. Be the first to set a record!
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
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

export default Games;
