import { useEffect, useState } from "react";
import API, { resolveImageUrl } from "../services/api";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";

function Dashboard() {
  const [profile, setProfile] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        navigate("/");
        return;
      }

      const decoded = jwtDecode(token);
      const email = decoded.sub;

      const response = await API.get(`/users/email/${email}`);
      setProfile(response.data);
    } catch (error) {
      localStorage.removeItem("token");
      navigate("/");
    }
  };

  if (!profile) {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[#F8FAFC] dark:bg-[#090D16]">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-indigo-600" />
      </div>
    );
  }

  const score = profile.devScore || 0;
  const nextMilestone = score >= 200 ? 200 : score >= 100 ? 200 : score >= 50 ? 100 : 50;
  const nextLabel =
    score >= 200 ? "GOLD MAXED 🏅" : score >= 100 ? "GOLD (200)" : score >= 50 ? "SILVER (100)" : "BRONZE (50)";
  const pct = Math.min(100, Math.round((score / nextMilestone) * 100));

  const quickActions = [
    { icon: "🚀", title: "Explore Projects", desc: "Browse builds, like & comment", path: "/projects" },
    { icon: "➕", title: "Publish Project", desc: "Showcase your latest work", path: "/create-project" },
    { icon: "💬", title: "Real-Time Chat", desc: "Message fellow developers", path: "/chat" },
    { icon: "🏆", title: "Leaderboard", desc: "See top DevScore ranks", path: "/leaderboard" },
    { icon: "🔥", title: "Activity Feed", desc: "Latest updates from network", path: "/activity" },
    { icon: "🤝", title: "Find Developers", desc: "Discover & follow peers", path: "/suggested" },
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 sm:py-8 px-4 sm:px-6 transition-colors">
      <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn">
        {/* HERO PROFILE CARD */}
        <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-8">
          <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-indigo-500/10 dark:bg-indigo-500/15 blur-3xl" />

          <div className="relative flex flex-col md:flex-row items-center md:items-start justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5 text-center sm:text-left">
              <img
                src={
                  resolveImageUrl(profile.profileImage) ||
                  `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.name)}&background=6366f1&color=fff`
                }
                alt={profile.name}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border-2 border-indigo-200 dark:border-slate-700 shadow-md"
              />

              <div>
                <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 mb-2">
                  🏅 {profile.badge} • Rank #{profile.rank}
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  Welcome, {profile.name}
                </h1>
                <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl">
                  {profile.bio || "Complete your profile bio, links, and skills to stand out."}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-2.5 shrink-0">
              <button
                onClick={() => navigate("/chat")}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-500 hover:opacity-95 text-white font-semibold text-sm shadow-sm transition"
              >
                💬 Open Chat
              </button>
              <button
                onClick={() => navigate(`/profile/${profile.id}`)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold text-sm transition"
              >
                View Profile
              </button>
            </div>
          </div>

          {/* STATS ROW */}
          <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">DevScore</p>
              <p className="text-2xl font-extrabold text-teal-600 dark:text-teal-400 mt-1">{score}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Global Rank</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">#{profile.rank}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Projects</p>
              <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">{profile.projects}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Followers</p>
              <p className="text-2xl font-extrabold text-purple-600 dark:text-purple-400 mt-1">{profile.followers}</p>
            </div>
          </div>

          {/* BADGE PROGRESS BAR */}
          <div className="mt-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-4">
            <div className="flex justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              <span>Next Milestone: {nextLabel}</span>
              <span>{score} / {nextMilestone} pts</span>
            </div>
            <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-teal-400 via-cyan-500 to-indigo-500 transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        {/* QUICK NAVIGATION GRID */}
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white mb-3">
            Quick Workspace
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {quickActions.map((item) => (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className="text-left p-5 rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-cyan-500/60 shadow-sm hover:shadow-md transition group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl">{item.icon}</span>
                  <span className="text-slate-400 group-hover:text-indigo-500 dark:group-hover:text-cyan-400 transition">
                    →
                  </span>
                </div>
                <h3 className="mt-3 font-bold text-slate-900 dark:text-white text-base">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {item.desc}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
