import { useEffect, useState } from "react";
import API, { resolveImageUrl } from "../services/api";
import { useNavigate } from "react-router-dom";
import { useToast } from "../context/ToastContext";

function Leaderboard() {
  const [leaders, setLeaders] = useState([]);
  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    fetchLeaderboard();
  }, []);

  const fetchLeaderboard = async () => {
    try {
      const response = await API.get("/users/leaderboard");
      setLeaders(response.data);
    } catch (error) {
      showToast("Unauthorized. Please login again.", "error");
      navigate("/");
    }
  };

  const getRankStyle = (rank) => {
    if (rank === 1) {
      return "bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-yellow-500/15 dark:to-amber-500/10 border-amber-300 dark:border-yellow-500/40 text-amber-900 dark:text-yellow-300";
    }
    if (rank === 2) {
      return "bg-gradient-to-r from-slate-100 to-gray-50 dark:from-slate-400/15 dark:to-slate-500/10 border-slate-300 dark:border-slate-500/40 text-slate-900 dark:text-slate-200";
    }
    if (rank === 3) {
      return "bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-500/15 dark:to-amber-500/10 border-orange-300 dark:border-orange-500/40 text-orange-900 dark:text-orange-300";
    }
    return "bg-white dark:bg-slate-900/90 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100";
  };

  const getMedal = (rank) => {
    if (rank === 1) return "🥇";
    if (rank === 2) return "🥈";
    if (rank === 3) return "🥉";
    return `#${rank}`;
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 sm:py-8 px-4 sm:px-6 transition-colors">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-6 sm:mb-8">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            🏆 Nexora Leaderboard
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Top developers ranked by DevScore
          </p>
        </div>

        <div className="space-y-3">
          {leaders.map((user) => (
            <div
              key={user.id}
              onClick={() => navigate(`/profile/${user.id}`)}
              className={`flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 px-4 sm:px-6 py-4 rounded-2xl border shadow-sm cursor-pointer transition-all hover:scale-[1.01] hover:shadow-md ${getRankStyle(user.rank)}`}
            >
              <div className="flex items-center gap-3 sm:gap-4">
                <span className="text-lg sm:text-xl font-extrabold w-9 text-center">
                  {getMedal(user.rank)}
                </span>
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
                <span className="font-bold text-sm sm:text-base">{user.name}</span>
              </div>

              <div className="flex justify-between sm:justify-end items-center gap-4 text-xs sm:text-sm font-semibold pl-12 sm:pl-0">
                <span className="px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10">
                  ⚡ {user.devScore} pts
                </span>
                <span className="px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10">
                  🏅 {user.badge}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default Leaderboard;
