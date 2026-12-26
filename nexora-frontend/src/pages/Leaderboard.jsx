import { useEffect, useMemo, useState } from "react";
import API, { resolveImageUrl } from "../services/api";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { useToast } from "../context/ToastContext";
import { Award, Crown, Medal, Search, Trophy, X, Zap } from "lucide-react";

const BADGE_FILTERS = ["ALL", "GOLD", "SILVER", "BRONZE"];

function Leaderboard() {
  const [leaders, setLeaders] = useState([]);
  const [myId, setMyId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [badgeFilter, setBadgeFilter] = useState("ALL");

  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    fetchLeaderboard();
  }, []);

  const fetchLeaderboard = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        navigate("/");
        return;
      }

      const [leaderRes, meRes] = await Promise.all([
        API.get("/users/leaderboard"),
        (() => {
          try {
            const email = jwtDecode(token)?.sub;
            return email ? API.get(`/users/email/${email}`) : Promise.resolve(null);
          } catch {
            return Promise.resolve(null);
          }
        })(),
      ]);

      setLeaders(leaderRes.data || []);
      if (meRes?.data?.id) {
        setMyId(meRes.data.id);
      }
    } catch (error) {
      showToast("Unauthorized. Please login again.", "error");
      navigate("/");
    } finally {
      setLoading(false);
    }
  };

  const myEntry = useMemo(
    () => (myId ? leaders.find((u) => u.id === myId) : null),
    [leaders, myId]
  );

  const topThree = useMemo(() => {
    if (search.trim() || badgeFilter !== "ALL") return [];
    return leaders.slice(0, 3);
  }, [leaders, search, badgeFilter]);

  const filteredLeaders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leaders.filter((u) => {
      if (badgeFilter !== "ALL" && u.badge !== badgeFilter) return false;
      if (q && !(u.name || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [leaders, search, badgeFilter]);

  const getRankStyle = (rank, isMe) => {
    const ring = isMe ? "ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-[#090D16]" : "";
    if (rank === 1) {
      return `bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-yellow-500/15 dark:to-amber-500/10 border-amber-300 dark:border-yellow-500/40 text-amber-900 dark:text-yellow-300 ${ring}`;
    }
    if (rank === 2) {
      return `bg-gradient-to-r from-slate-100 to-gray-50 dark:from-slate-400/15 dark:to-slate-500/10 border-slate-300 dark:border-slate-500/40 text-slate-900 dark:text-slate-200 ${ring}`;
    }
    if (rank === 3) {
      return `bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-500/15 dark:to-amber-500/10 border-orange-300 dark:border-orange-500/40 text-orange-900 dark:text-orange-300 ${ring}`;
    }
    return `bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 ${ring}`;
  };

  const renderRankBadge = (rank) => {
    if (rank === 1) return <Crown className="w-5 h-5 text-amber-500 mx-auto" />;
    if (rank === 2) return <Medal className="w-5 h-5 text-slate-400 mx-auto" />;
    if (rank === 3) return <Medal className="w-5 h-5 text-orange-500 mx-auto" />;
    return <span className="text-sm font-extrabold text-slate-500 dark:text-slate-400">#{rank}</span>;
  };

  const podiumOrder =
    topThree.length === 3 ? [topThree[1], topThree[0], topThree[2]] : topThree;

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 sm:py-8 px-4 sm:px-6 transition-colors">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 mb-3">
            <Trophy className="w-6 h-6" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Nexora Leaderboard
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Top developers ranked by DevScore
          </p>
        </div>

        {/* Your Rank Summary Banner */}
        {!loading && myEntry && (
          <div
            onClick={() => navigate(`/profile/${myEntry.id}`)}
            className="bg-gradient-to-r from-indigo-600 to-cyan-500 rounded-2xl p-4 sm:p-5 text-white shadow-md cursor-pointer flex flex-wrap items-center justify-between gap-3 hover:opacity-95 transition"
          >
            <div className="flex items-center gap-3">
              <div className="px-3 py-1.5 rounded-xl bg-white/20 backdrop-blur-sm text-sm font-extrabold">
                #{myEntry.rank}
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-white/80 font-semibold">
                  Your Current Rank
                </p>
                <p className="text-base font-bold">{myEntry.name}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs sm:text-sm font-bold">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-white/20">
                <Zap className="w-4 h-4" />
                {myEntry.devScore} pts
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-white/20">
                <Award className="w-4 h-4" />
                {myEntry.badge}
              </span>
            </div>
          </div>
        )}

        {/* Search & Badge Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {BADGE_FILTERS.map((badge) => (
              <button
                key={badge}
                type="button"
                onClick={() => setBadgeFilter(badge)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  badgeFilter === badge
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                {badge === "ALL" ? "All Badges" : badge}
              </button>
            ))}
          </div>

          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search developer..."
              className="w-full pl-9 pr-8 py-1.5 rounded-xl text-xs sm:text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <LeaderboardSkeleton />
        ) : (
          <>
            {/* Top 3 Podium */}
            {podiumOrder.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                {podiumOrder.map((user) => {
                  const avatar = resolveImageUrl(user.profileImage);
                  const isFirst = user.rank === 1;
                  return (
                    <div
                      key={user.id}
                      onClick={() => navigate(`/profile/${user.id}`)}
                      className={`rounded-2xl border p-5 text-center cursor-pointer transition-all hover:shadow-md ${getRankStyle(
                        user.rank,
                        user.id === myId
                      )} ${isFirst ? "sm:pb-7 sm:pt-6" : ""}`}
                    >
                      <div className="mb-2">{renderRankBadge(user.rank)}</div>
                      {avatar ? (
                        <img
                          src={avatar}
                          alt={user.name}
                          className={`mx-auto rounded-2xl object-cover border-2 border-white dark:border-slate-800 shadow ${
                            isFirst ? "w-16 h-16" : "w-14 h-14"
                          }`}
                        />
                      ) : (
                        <div
                          className={`mx-auto rounded-2xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white font-bold flex items-center justify-center shadow ${
                            isFirst ? "w-16 h-16 text-xl" : "w-14 h-14 text-lg"
                          }`}
                        >
                          {user.name?.charAt(0)?.toUpperCase()}
                        </div>
                      )}
                      <h3 className="mt-3 font-bold text-sm sm:text-base truncate">
                        {user.name}
                      </h3>
                      <p className="text-xs font-extrabold mt-1 inline-flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5 text-amber-500" />
                        {user.devScore} pts
                      </p>
                      <div className="mt-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-black/5 dark:bg-white/10">
                          <Award className="w-3 h-3" />
                          {user.badge}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Full Rankings List */}
            {filteredLeaders.length === 0 ? (
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No developers matched your filter.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredLeaders.map((user) => {
                  const isMe = user.id === myId;
                  return (
                    <div
                      key={user.id}
                      onClick={() => navigate(`/profile/${user.id}`)}
                      className={`flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 px-4 sm:px-6 py-4 rounded-2xl border shadow-sm cursor-pointer transition-all hover:shadow-md ${getRankStyle(
                        user.rank,
                        isMe
                      )}`}
                    >
                      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <div className="w-9 text-center shrink-0">
                          {renderRankBadge(user.rank)}
                        </div>
                        {resolveImageUrl(user.profileImage) ? (
                          <img
                            src={resolveImageUrl(user.profileImage)}
                            alt={user.name}
                            className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500 text-white font-bold flex items-center justify-center shrink-0">
                            {user.name?.charAt(0)?.toUpperCase()}
                          </div>
                        )}
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-sm sm:text-base truncate">
                            {user.name}
                          </span>
                          {isMe && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white shrink-0">
                              You
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex justify-between sm:justify-end items-center gap-3 text-xs sm:text-sm font-semibold pl-12 sm:pl-0 shrink-0">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10">
                          <Zap className="w-3.5 h-3.5 text-amber-500" />
                          {user.devScore} pts
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10">
                          <Award className="w-3.5 h-3.5 text-indigo-500" />
                          {user.badge}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function LeaderboardSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-44 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl"
          />
        ))}
      </div>
      {[1, 2, 3, 4].map((item) => (
        <div
          key={item}
          className="h-16 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl"
        />
      ))}
    </div>
  );
}

export default Leaderboard;
