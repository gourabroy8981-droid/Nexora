import { useEffect, useMemo, useState } from "react";
import API, { resolveImageUrl } from "../services/api";
import { jwtDecode } from "jwt-decode";
import { useNavigate } from "react-router-dom";
import { useToast } from "../context/ToastContext";
import {
  Loader2,
  MessageSquare,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react";

const BADGE_FILTERS = ["ALL", "GOLD", "SILVER", "BRONZE"];

function SuggestedDeveloper() {
  const [developers, setDevelopers] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [tab, setTab] = useState("discover"); // "discover" | "following" | "all"
  const [badgeFilter, setBadgeFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("score"); // "score" | "name"
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    fetchDevelopers();
  }, []);

  const fetchDevelopers = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("token");
      if (!token) {
        navigate("/");
        return;
      }

      const decoded = jwtDecode(token);
      const email = decoded.sub;

      const userResponse = await API.get(`/users/email/${email}`);
      const userId = userResponse.data.id;
      setCurrentUserId(userId);

      try {
        const response = await API.get(`/users/${userId}/developers`);
        setDevelopers(response.data || []);
      } catch (err) {
        if (err.response?.status === 404) {
          const fallback = await API.get(`/users/${userId}/suggested`);
          setDevelopers(fallback.data || []);
          showToast("Restart backend to load full developer directory.", "info");
        } else {
          throw err;
        }
      }
    } catch (error) {
      if (error.response?.status === 401 || error.response?.status === 403) {
        navigate("/");
      } else {
        showToast("Failed to load developers", "error");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFollowToggle = async (dev) => {
    if (!currentUserId || busyId === dev.id) return;
    setBusyId(dev.id);
    try {
      if (dev.following) {
        await API.delete(`/users/${currentUserId}/unfollow/${dev.id}`);
        setDevelopers((prev) =>
          prev.map((d) => (d.id === dev.id ? { ...d, following: false } : d))
        );
        showToast(`Unfollowed ${dev.name}`, "success");
      } else {
        await API.post(`/users/${currentUserId}/follow/${dev.id}`);
        setDevelopers((prev) =>
          prev.map((d) => (d.id === dev.id ? { ...d, following: true } : d))
        );
        showToast(`Following ${dev.name}!`, "success");
      }
    } catch (error) {
      showToast(error.response?.data || "Could not update follow status", "error");
    } finally {
      setBusyId(null);
    }
  };

  const getBadgeStyle = (badge) => {
    switch (badge) {
      case "GOLD":
        return "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 border-yellow-500/30";
      case "SILVER":
        return "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-400/30";
      case "BRONZE":
        return "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30";
      default:
        return "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700";
    }
  };

  const discoverCount = developers.filter((d) => !d.following).length;
  const followingCount = developers.filter((d) => d.following).length;

  const filteredDevelopers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return developers
      .filter((d) => {
        if (tab === "discover") return !d.following;
        if (tab === "following") return d.following;
        return true;
      })
      .filter((d) => (badgeFilter === "ALL" ? true : d.badge === badgeFilter))
      .filter((d) => {
        if (!q) return true;
        return `${d.name || ""} ${d.bio || ""}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (sortBy === "name") {
          return (a.name || "").localeCompare(b.name || "");
        }
        return (b.devScore || 0) - (a.devScore || 0);
      });
  }, [developers, tab, badgeFilter, search, sortBy]);

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-4 sm:px-6 py-6 md:py-8 transition-colors duration-200">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white">
                Developers
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Discover developers and manage who you follow
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or bio..."
              className="w-full pl-9 pr-8 py-2 text-sm rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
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

        {/* Filter Tabs + Badge & Sort Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-6">
          <div className="flex flex-wrap gap-2">
            {[
              { id: "discover", label: `Discover (${discoverCount})` },
              { id: "following", label: `Following (${followingCount})` },
              { id: "all", label: `All (${developers.length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                  tab === item.id
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1">
              {BADGE_FILTERS.map((badge) => (
                <button
                  key={badge}
                  type="button"
                  onClick={() => setBadgeFilter(badge)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    badgeFilter === badge
                      ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                      : "bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {badge === "ALL" ? "All" : badge}
                </button>
              ))}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 outline-none"
            >
              <option value="score">Sort: Top DevScore</option>
              <option value="name">Sort: Name (A-Z)</option>
            </select>
          </div>
        </div>

        {loading ? (
          <DevelopersSkeleton />
        ) : filteredDevelopers.length === 0 ? (
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
              {tab === "discover" && !search && badgeFilter === "ALL"
                ? "You are following all registered developers!"
                : "No developers matched your filter."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredDevelopers.map((dev) => {
              const avatarUrl = resolveImageUrl(dev.profileImage);
              return (
                <div
                  key={dev.id}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-4 transition-all duration-200 hover:shadow-md"
                >
                  <div
                    onClick={() => navigate(`/profile/${dev.id}`)}
                    className="flex items-center gap-3.5 min-w-0 cursor-pointer"
                  >
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={dev.name}
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center text-white font-bold text-base shrink-0">
                        {dev.name?.charAt(0)?.toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate hover:text-indigo-500 transition">
                          {dev.name}
                        </h3>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${getBadgeStyle(
                            dev.badge
                          )}`}
                        >
                          {dev.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {dev.bio || `DevScore: ${dev.devScore} pts`}
                      </p>
                      <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5 inline-flex items-center gap-1">
                        <Zap className="w-3 h-3 text-amber-500" />
                        {dev.devScore} pts
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate(`/chat/${dev.id}`)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-cyan-500 hover:text-slate-950 transition"
                      title={`Message ${dev.name}`}
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleFollowToggle(dev)}
                      disabled={busyId === dev.id}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-xl transition disabled:opacity-60 ${
                        dev.following
                          ? "bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white hover:bg-rose-500 hover:text-white"
                          : "bg-indigo-600 text-white hover:bg-indigo-500"
                      }`}
                    >
                      {busyId === dev.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : dev.following ? (
                        <UserCheck className="w-3.5 h-3.5" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5" />
                      )}
                      {busyId === dev.id ? "..." : dev.following ? "Following" : "Follow"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function DevelopersSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
      {[1, 2, 3, 4, 5, 6].map((item) => (
        <div
          key={item}
          className="h-24 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl"
        />
      ))}
    </div>
  );
}

export default SuggestedDeveloper;
