import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import api, { resolveImageUrl } from "../services/api";
import { useToast } from "../context/ToastContext";
import { parseUtcDate } from "../utils/dateUtils";
import {
  Activity,
  Award,
  Flame,
  Heart,
  Rocket,
  Users,
  Zap,
} from "lucide-react";

const ACTIVITY_FILTERS = [
  { id: "ALL", label: "All Activity" },
  { id: "PROJECTS", label: "Projects" },
  { id: "LIKES", label: "Likes" },
  { id: "FOLLOWS", label: "Follows" },
  { id: "MILESTONES", label: "Badges & Score" },
];

function getActivityCategory(type) {
  switch (type) {
    case "PROJECT_CREATED":
    case "CREATED_PROJECT":
      return "PROJECTS";
    case "PROJECT_LIKED":
    case "LIKED_PROJECT":
      return "LIKES";
    case "USER_FOLLOWED":
    case "FOLLOWED_USER":
      return "FOLLOWS";
    case "BADGE_EARNED":
    case "DEVSCORE_MILESTONE":
      return "MILESTONES";
    default:
      return "PROJECTS";
  }
}

function getActivityMeta(type) {
  switch (type) {
    case "USER_FOLLOWED":
    case "FOLLOWED_USER":
      return { Icon: Users, classes: "bg-indigo-500/15 text-indigo-500" };
    case "PROJECT_LIKED":
    case "LIKED_PROJECT":
      return { Icon: Heart, classes: "bg-rose-500/15 text-rose-500" };
    case "PROJECT_CREATED":
    case "CREATED_PROJECT":
      return { Icon: Rocket, classes: "bg-cyan-500/15 text-cyan-500" };
    case "BADGE_EARNED":
      return { Icon: Award, classes: "bg-amber-500/15 text-amber-500" };
    case "DEVSCORE_MILESTONE":
      return { Icon: Zap, classes: "bg-emerald-500/15 text-emerald-500" };
    default:
      return { Icon: Flame, classes: "bg-orange-500/15 text-orange-500" };
  }
}

export default function ActivityFeed() {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("ALL");

  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    fetchFeed();
  }, []);

  const fetchFeed = async () => {
    setLoading(true);
    try {
      const res = await api.get("/activity");
      setActivities(res.data || []);
    } catch (err) {
      showToast("Failed to load activity feed", "error");
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return "Just now";
    const d = parseUtcDate(timestamp);
    if (!d || Number.isNaN(d.getTime())) return "Just now";
    return formatDistanceToNow(d, { addSuffix: true });
  };

  const handleActivityClick = (activity) => {
    switch (activity.type) {
      case "PROJECT_LIKED":
      case "LIKED_PROJECT":
      case "PROJECT_CREATED":
      case "CREATED_PROJECT":
        if (activity.referenceId) {
          navigate(`/projects/${activity.referenceId}`);
        } else {
          navigate("/projects");
        }
        break;
      case "USER_FOLLOWED":
      case "FOLLOWED_USER":
        if (activity.referenceId) navigate(`/profile/${activity.referenceId}`);
        break;
      default:
        if (activity.actor?.id) navigate(`/profile/${activity.actor.id}`);
        break;
    }
  };

  const filteredActivities = useMemo(() => {
    if (filter === "ALL") return activities;
    return activities.filter((a) => getActivityCategory(a.type) === filter);
  }, [activities, filter]);

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-4 sm:px-6 py-6 md:py-8 transition-colors duration-200">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white">
              Activity Feed
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Recent updates from you and developers you follow
            </p>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap gap-2">
          {ACTIVITY_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                filter === item.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading ? (
          <ActivitySkeleton />
        ) : filteredActivities.length === 0 ? (
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-10 text-center">
            <Activity className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-slate-700 dark:text-slate-300 text-sm sm:text-base font-medium">
              {filter === "ALL" ? "No activities yet" : "No matching activities found"}
            </p>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5">
              Follow developers to see their project launches, likes, and milestones
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredActivities.map((activity) => {
              const avatarUrl = resolveImageUrl(activity.actor?.profileImage);
              const { Icon, classes } = getActivityMeta(activity.type);
              return (
                <div
                  key={activity.id}
                  onClick={() => handleActivityClick(activity)}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-4 sm:p-5 hover:border-indigo-400 dark:hover:border-indigo-500/60 hover:shadow-md transition-all duration-200 cursor-pointer"
                >
                  <div className="flex items-start gap-3.5">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={activity.actor?.name || "Developer"}
                        className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500 flex items-center justify-center text-white font-bold shadow-sm text-sm shrink-0">
                        {activity.actor?.name?.charAt(0)?.toUpperCase() || "D"}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <p className="text-sm sm:text-base text-slate-800 dark:text-white leading-relaxed">
                        <span className="font-bold">
                          {activity.actor?.name || "Developer"}
                        </span>{" "}
                        {activity.actor?.name && activity.description?.startsWith(activity.actor.name)
                          ? activity.description.slice(activity.actor.name.length).trimStart()
                          : activity.description}
                      </p>

                      <div className="flex items-center justify-between mt-2.5 gap-2">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {formatTime(activity.createdAt)}
                        </p>

                        <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg ${classes}`}>
                          <Icon className="w-4 h-4" />
                        </span>
                      </div>
                    </div>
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

function ActivitySkeleton() {
  return (
    <div className="space-y-3 animate-pulse">
      {[1, 2, 3, 4].map((item) => (
        <div
          key={item}
          className="h-24 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl"
        />
      ))}
    </div>
  );
}
