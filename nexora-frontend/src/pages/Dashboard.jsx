import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import {
  Activity,
  ArrowRight,
  Award,
  CheckCircle2,
  Circle,
  Code2,
  Film,
  Flame,
  FolderGit2,
  Gamepad2,
  Heart,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Rocket,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import API, { resolveImageUrl } from "../services/api";
import { useToast } from "../context/ToastContext";

function formatTimeAgo(iso) {
  if (!iso) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function getAvatar(name, img) {
  return (
    resolveImageUrl(img) ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(name || "U")}&background=4f46e5&color=fff`
  );
}

function Dashboard() {
  const [profile, setProfile] = useState(null);
  const [summary, setSummary] = useState(null);
  const [projects, setProjects] = useState([]);
  const [posts, setPosts] = useState([]);
  const [activities, setActivities] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [suggested, setSuggested] = useState([]);
  const [followingIds, setFollowingIds] = useState({});

  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        navigate("/");
        return;
      }

      const decoded = jwtDecode(token);
      const email = decoded.sub;
      const profileRes = await API.get(`/users/email/${email}`);
      const me = profileRes.data;
      setProfile(me);

      const [summaryRes, projRes, postsRes, actRes, lbRes, sugRes] = await Promise.allSettled([
        API.get("/users/me/dashboard-summary"),
        API.get("/projects/paged?page=0&size=3&sort=popular"),
        API.get("/posts?type=ALL"),
        API.get("/activity"),
        API.get("/users/leaderboard"),
        API.get(`/users/${me.id}/suggested`),
      ]);

      if (summaryRes.status === "fulfilled") setSummary(summaryRes.value.data);
      if (projRes.status === "fulfilled") {
        setProjects(projRes.value.data?.content || projRes.value.data || []);
      }
      if (postsRes.status === "fulfilled") {
        setPosts((postsRes.value.data || []).slice(0, 2));
      }
      if (actRes.status === "fulfilled") {
        setActivities((actRes.value.data || []).slice(0, 5));
      }
      if (lbRes.status === "fulfilled") {
        setLeaderboard((lbRes.value.data || []).slice(0, 3));
      }
      if (sugRes.status === "fulfilled") {
        setSuggested((sugRes.value.data || []).slice(0, 3));
      }
    } catch {
      localStorage.removeItem("token");
      navigate("/");
    }
  };

  const handleFollowToggle = async (targetId) => {
    if (!profile?.id) return;
    const isFollowing = Boolean(followingIds[targetId]);
    try {
      if (isFollowing) {
        await API.delete(`/users/${profile.id}/unfollow/${targetId}`);
        setFollowingIds((prev) => ({ ...prev, [targetId]: false }));
      } else {
        await API.post(`/users/${profile.id}/follow/${targetId}`);
        setFollowingIds((prev) => ({ ...prev, [targetId]: true }));
        showToast("Following developer!", "success");
      }
    } catch {
      showToast("Could not update follow status", "error");
    }
  };

  if (!profile) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto space-y-6 animate-pulse">
          <div className="h-56 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <div className="h-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
              <div className="h-48 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
            </div>
            <div className="space-y-4">
              <div className="h-44 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
              <div className="h-52 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const score = profile.devScore || 0;
  const nextMilestone = score >= 200 ? 200 : score >= 100 ? 200 : score >= 50 ? 100 : 50;
  const nextLabel =
    score >= 200 ? "GOLD MAXED" : score >= 100 ? "GOLD (200)" : score >= 50 ? "SILVER (100)" : "BRONZE (50)";
  const pct = Math.min(100, Math.round((score / nextMilestone) * 100));

  const checklist = [
    { label: "Profile photo added", done: Boolean(summary?.hasImage ?? profile.profileImage) },
    { label: "Developer bio written", done: Boolean(summary?.hasBio ?? profile.bio) },
    { label: "Skills listed", done: (summary?.skillsCount ?? 0) > 0 },
    {
      label: "GitHub or Portfolio linked",
      done: Boolean(summary?.hasLinks ?? (profile.githubLink || profile.portfolioLink)),
    },
  ];
  const completedCount = checklist.filter((c) => c.done).length;
  const completionPct = Math.round((completedCount / checklist.length) * 100);

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 sm:py-8 px-4 sm:px-6 transition-colors">
      <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn">
        {/* HERO PROFILE CARD */}
        <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-7">
          <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-indigo-500/10 dark:bg-indigo-500/15 blur-3xl" />

          <div className="relative flex flex-col lg:flex-row items-center lg:items-start justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5 text-center sm:text-left">
              <img
                src={getAvatar(profile.name, profile.profileImage)}
                alt={profile.name}
                onClick={() => navigate(`/profile/${profile.id}`)}
                className="w-20 h-20 sm:w-22 sm:h-22 rounded-2xl object-cover border-2 border-indigo-200 dark:border-slate-700 shadow-md cursor-pointer"
              />

              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 mb-2">
                  <Award className="w-3.5 h-3.5" />
                  <span>
                    {profile.badge} • Rank #{profile.rank}
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  Welcome back, {profile.name}
                </h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 max-w-xl">
                  {profile.bio || "Complete your profile bio, links, and skills to stand out."}
                </p>
              </div>
            </div>

            {/* ACTION BUTTONS */}
            <div className="flex flex-wrap justify-center lg:justify-end gap-2 shrink-0 w-full lg:w-auto">
              <button
                onClick={() => navigate("/create-project")}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs sm:text-sm shadow-sm transition"
              >
                <Plus className="w-4 h-4" />
                New Project
              </button>
              <button
                onClick={() => navigate("/posts")}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-semibold text-xs sm:text-sm shadow-sm transition"
              >
                <Film className="w-4 h-4" />
                Post / Reel
              </button>
              <button
                onClick={() => navigate("/chat")}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-500 hover:opacity-95 text-white font-semibold text-xs sm:text-sm shadow-sm transition"
              >
                <MessageSquare className="w-4 h-4" />
                Chat
              </button>
            </div>
          </div>

          {/* STATS ROW */}
          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span>DevScore</span>
                <Zap className="w-4 h-4 text-teal-500" />
              </div>
              <p className="text-2xl font-extrabold text-teal-600 dark:text-teal-400 mt-1">{score}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span>Global Rank</span>
                <Trophy className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                #{profile.rank}
              </p>
            </div>
            <div
              onClick={() => navigate(`/profile/${profile.id}`)}
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 cursor-pointer hover:border-indigo-400 transition"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span>Projects & Posts</span>
                <FolderGit2 className="w-4 h-4 text-indigo-500" />
              </div>
              <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">
                {profile.projects}{" "}
                <span className="text-sm font-semibold text-slate-400">
                  / {summary?.postsCount ?? 0}
                </span>
              </p>
            </div>
            <div
              onClick={() => navigate(`/profile/${profile.id}`)}
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 cursor-pointer hover:border-purple-400 transition"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span>Followers</span>
                <Users className="w-4 h-4 text-purple-500" />
              </div>
              <p className="text-2xl font-extrabold text-purple-600 dark:text-purple-400 mt-1">
                {profile.followers}
              </p>
            </div>
          </div>

          {/* BADGE PROGRESS BAR */}
          <div className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-4">
            <div className="flex justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              <span>Next Milestone: {nextLabel}</span>
              <span>
                {score} / {nextMilestone} pts
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-teal-400 via-cyan-500 to-indigo-500 transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        {/* LIVE 2-COLUMN WORKSPACE */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* LEFT COLUMN (2/3) */}
          <div className="lg:col-span-2 space-y-6">
            {/* TRENDING PROJECTS */}
            <section className="rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Rocket className="w-4 h-4 text-cyan-500" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Popular Projects
                  </h2>
                </div>
                <button
                  onClick={() => navigate("/projects")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Explore all <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {projects.length === 0 ? (
                <div className="p-6 text-center rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 dark:text-slate-400">
                  No projects published yet.{" "}
                  <button
                    onClick={() => navigate("/create-project")}
                    className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
                  >
                    Publish the first one
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {projects.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => navigate(`/projects/${p.id}`)}
                      className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-cyan-500/60 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                          {p.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                          {p.description || "Built on Nexora"}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            by {p.ownerName}
                          </span>
                          {p.techStack &&
                            p.techStack
                              .split(",")
                              .slice(0, 3)
                              .map((t, i) => (
                                <span
                                  key={i}
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                                >
                                  {t.trim()}
                                </span>
                              ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="w-3.5 h-3.5 text-rose-500" />
                          {p.likeCount ?? 0}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
                          {p.commentCount ?? 0}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* RECENT POSTS & REELS */}
            <section className="rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-amber-500" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Latest Posts & Reels
                  </h2>
                </div>
                <button
                  onClick={() => navigate("/posts")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Open feed <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {posts.length === 0 ? (
                <p className="p-5 text-center rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 dark:text-slate-400">
                  No posts or reels yet. Share a photo or coding reel!
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {posts.map((post) => {
                    const mediaSrc = post.mediaUrl ? resolveImageUrl(post.mediaUrl) : null;
                    return (
                      <div
                        key={post.id}
                        onClick={() => navigate("/posts")}
                        className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 overflow-hidden cursor-pointer hover:border-indigo-400 transition flex flex-col justify-between"
                      >
                        {mediaSrc && (
                          <div className="h-32 bg-slate-900 relative overflow-hidden">
                            {post.mediaType === "VIDEO" ? (
                              <video
                                src={mediaSrc}
                                className="w-full h-full object-cover opacity-85"
                                muted
                              />
                            ) : (
                              <img
                                src={mediaSrc}
                                alt={post.caption || "Post"}
                                className="w-full h-full object-cover"
                              />
                            )}
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-bold bg-black/70 text-white">
                              {post.mediaType === "VIDEO" ? "REEL" : "PHOTO"}
                            </span>
                          </div>
                        )}
                        <div className="p-3 space-y-2">
                          <div className="flex items-center gap-2">
                            <img
                              src={getAvatar(post.authorName, post.authorAvatar)}
                              alt={post.authorName}
                              className="w-6 h-6 rounded-md object-cover"
                            />
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {post.authorName}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            {post.caption || "Shared media on Nexora"}
                          </p>
                          <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                            <span className="inline-flex items-center gap-1">
                              <Heart className="w-3 h-3 text-rose-500" />
                              {post.likeCount ?? 0}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare className="w-3 h-3 text-indigo-500" />
                              {post.commentCount ?? 0}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* RECENT NETWORK ACTIVITY */}
            <section className="rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-500" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Network Activity
                  </h2>
                </div>
                <button
                  onClick={() => navigate("/activity")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  View feed <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {activities.length === 0 ? (
                <p className="p-4 text-center rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 dark:text-slate-400">
                  Follow developers to see their projects, likes, and updates here.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activities.map((a) => (
                    <div key={a.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={getAvatar(a.actor?.name, a.actor?.profileImage)}
                          alt={a.actor?.name}
                          className="w-7 h-7 rounded-lg object-cover shrink-0"
                        />
                        <p className="text-slate-700 dark:text-slate-300 truncate">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {a.actor?.name || "Developer"}
                          </span>{" "}
                          {a.description}
                        </p>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {formatTimeAgo(a.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* RIGHT COLUMN (1/3) */}
          <div className="space-y-6">
            {/* PROFILE COMPLETION */}
            <section className="rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Profile Strength
                </h3>
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {completionPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-500"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <div className="space-y-2 pt-1">
                {checklist.map((item) => (
                  <div key={item.label} className="flex items-center gap-2 text-xs">
                    {item.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                    )}
                    <span
                      className={
                        item.done
                          ? "text-slate-500 dark:text-slate-400 line-through"
                          : "text-slate-700 dark:text-slate-200 font-medium"
                      }
                    >
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
              {completionPct < 100 && (
                <button
                  onClick={() => navigate(`/profile/${profile.id}`)}
                  className="w-full py-2 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 transition"
                >
                  Complete Profile
                </button>
              )}
            </section>

            {/* TOP DEVELOPERS */}
            <section className="rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-500" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Top Developers
                  </h3>
                </div>
                <button
                  onClick={() => navigate("/leaderboard")}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Full board
                </button>
              </div>
              <div className="space-y-2">
                {leaderboard.map((dev, idx) => (
                  <div
                    key={dev.id || idx}
                    onClick={() => dev.id && navigate(`/profile/${dev.id}`)}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 text-xs font-extrabold text-amber-500">
                        #{idx + 1}
                      </span>
                      <img
                        src={getAvatar(dev.name, dev.profileImage)}
                        alt={dev.name}
                        className="w-8 h-8 rounded-lg object-cover shrink-0"
                      />
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {dev.name}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-teal-600 dark:text-teal-400 shrink-0">
                      {dev.devScore ?? 0} pts
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* SUGGESTED DEVELOPERS */}
            <section className="rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-indigo-500" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Suggested Peers
                  </h3>
                </div>
                <button
                  onClick={() => navigate("/suggested")}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  See all
                </button>
              </div>
              <div className="space-y-2.5">
                {suggested.map((u) => {
                  const followed = Boolean(followingIds[u.id]);
                  return (
                    <div key={u.id} className="flex items-center justify-between gap-2">
                      <div
                        onClick={() => navigate(`/profile/${u.id}`)}
                        className="flex items-center gap-2.5 min-w-0 cursor-pointer"
                      >
                        <img
                          src={getAvatar(u.name, u.profileImage)}
                          alt={u.name}
                          className="w-8 h-8 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {u.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {u.devScore ?? 0} pts • {u.badge || "NONE"}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleFollowToggle(u.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 transition ${
                          followed
                            ? "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                            : "bg-indigo-600 hover:bg-indigo-500 text-white"
                        }`}
                      >
                        {followed ? (
                          <>
                            <UserCheck className="w-3 h-3" />
                            Following
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3 h-3" />
                            Follow
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
                {suggested.length === 0 && (
                  <p className="text-xs text-slate-400 text-center py-2">
                    You’re connected with everyone!
                  </p>
                )}
              </div>
            </section>

            {/* DEV ARCADE MINI CARD */}
            <section className="rounded-2xl bg-gradient-to-br from-indigo-600 via-purple-600 to-cyan-600 text-white p-5 shadow-md space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Gamepad2 className="w-5 h-5" />
                  <h3 className="text-sm font-bold">Nexora Dev Arcade</h3>
                </div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/20">
                  {summary?.totalGamesPlayed ?? 0} played
                </span>
              </div>
              <p className="text-xs text-indigo-100">
                Challenge peers in Ludo, Chess, Carrom, UNO or beat your best score ({summary?.topGameScore ?? 0} pts).
              </p>
              <button
                onClick={() => navigate("/games")}
                className="w-full py-2 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 font-bold text-xs transition"
              >
                Open Game Arena →
              </button>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
