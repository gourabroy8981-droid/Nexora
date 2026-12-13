import { useEffect, useState } from "react";
import API, { resolveImageUrl } from "../services/api";
import { jwtDecode } from "jwt-decode";
import { useNavigate } from "react-router-dom";
import { useToast } from "../context/ToastContext";

function SuggestedDeveloper() {
  const [developers, setDevelopers] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [tab, setTab] = useState("discover"); // "discover" | "following" | "all"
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

  const filteredDevelopers = developers
    .filter((d) => {
      if (tab === "discover") return !d.following;
      if (tab === "following") return d.following;
      return true;
    })
    .filter((d) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return `${d.name || ""} ${d.bio || ""}`.toLowerCase().includes(q);
    });

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-4 sm:px-6 py-6 md:py-8 transition-colors duration-200">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white">
              Developers
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Discover newly registered developers and manage who you follow
            </p>
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search developers..."
            className="w-full sm:w-64 px-3.5 py-2 text-sm rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2 mb-6">
          {[
            { id: "discover", label: `Discover (${discoverCount})` },
            { id: "following", label: `Following (${followingCount})` },
            { id: "all", label: `All (${developers.length})` },
          ].map((item) => (
            <button
              key={item.id}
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

        {loading ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading developers...</p>
        ) : filteredDevelopers.length === 0 ? (
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
              {tab === "discover"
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
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getBadgeStyle(
                            dev.badge
                          )}`}
                        >
                          {dev.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {dev.bio || `DevScore: ${dev.devScore} pts`}
                      </p>
                      <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5">
                        ⚡ {dev.devScore} pts
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => navigate(`/profile/${dev.id}`)}
                      className="px-3 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition"
                    >
                      View
                    </button>

                    <button
                      onClick={() => handleFollowToggle(dev)}
                      disabled={busyId === dev.id}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition disabled:opacity-60 ${
                        dev.following
                          ? "bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white hover:bg-rose-500 hover:text-white"
                          : "bg-indigo-600 text-white hover:bg-indigo-500"
                      }`}
                    >
                      {busyId === dev.id ? "..." : dev.following ? "Unfollow" : "Follow"}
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

export default SuggestedDeveloper;
