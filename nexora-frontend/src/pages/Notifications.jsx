import { useEffect, useMemo, useState } from "react";
import API from "../services/api";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { useToast } from "../context/ToastContext";
import { parseUtcDate } from "../utils/dateUtils";
import {
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  Gamepad2,
  Heart,
  Loader2,
  MessageSquare,
  Rocket,
  UserPlus,
} from "lucide-react";

const FILTER_TABS = [
  { id: "ALL", label: "All" },
  { id: "UNREAD", label: "Unread" },
  { id: "SOCIAL", label: "Social" },
  { id: "GAMES_CHAT", label: "Games & Chat" },
];

function getNotificationCategory(message = "") {
  const m = message.toLowerCase();
  if (m.includes("party") || m.includes("invited you to play") || m.includes("challenged you") || m.includes("message")) {
    return "GAMES_CHAT";
  }
  return "SOCIAL";
}

function getNotificationIcon(message = "") {
  const m = message.toLowerCase();
  if (m.includes("party") || m.includes("invited you to play") || m.includes("challenged you")) {
    return { Icon: Gamepad2, color: "bg-emerald-500/15 text-emerald-500" };
  }
  if (m.includes("message")) {
    return { Icon: MessageSquare, color: "bg-cyan-500/15 text-cyan-500" };
  }
  if (m.includes("followed")) {
    return { Icon: UserPlus, color: "bg-indigo-500/15 text-indigo-500" };
  }
  if (m.includes("liked")) {
    return { Icon: Heart, color: "bg-rose-500/15 text-rose-500" };
  }
  if (m.includes("project") || m.includes("post")) {
    return { Icon: Rocket, color: "bg-amber-500/15 text-amber-500" };
  }
  return { Icon: Bell, color: "bg-indigo-500/15 text-indigo-500" };
}

function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [tab, setTab] = useState("ALL");

  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    fetchNotifications();
  }, []);

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const response = await API.get("/notifications");
      setNotifications(response.data || []);
    } catch (error) {
      showToast("Failed to load notifications", "error");
      if (error.response?.status === 401 || error.response?.status === 403) {
        navigate("/");
      }
    } finally {
      setLoading(false);
    }
  };

  const inferRoute = (message = "") => {
    const m = message.toLowerCase();
    if (m.includes("party")) return "/games?tab=party";
    if (m.includes("invited you to play") || m.includes("challenged you")) return "/chat";
    if (m.includes("post")) return "/posts";
    if (m.includes("project")) return "/projects";
    if (m.includes("followed")) return "/suggested";
    if (m.includes("message")) return "/chat";
    return "/dashboard";
  };

  const handleNotificationClick = async (notification) => {
    if (!notification.read) {
      try {
        await API.put(`/notifications/${notification.id}/read`);
        setNotifications((prev) =>
          prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n))
        );
        window.dispatchEvent(new Event("notificationsUpdated"));
      } catch {
        // ignore
      }
    }
    const target = notification.targetUrl || inferRoute(notification.message);
    navigate(target);
  };

  const markAsRead = async (e, id) => {
    e.stopPropagation();
    try {
      await API.put(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      window.dispatchEvent(new Event("notificationsUpdated"));
      showToast("Marked as read", "success");
    } catch {
      showToast("Could not mark as read", "error");
    }
  };

  const markAllAsRead = async () => {
    if (markingAll) return;
    setMarkingAll(true);
    try {
      await API.put("/notifications/read-all");
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      window.dispatchEvent(new Event("notificationsUpdated"));
      showToast("All notifications marked as read", "success");
    } catch {
      showToast("Failed to mark all as read", "error");
    } finally {
      setMarkingAll(false);
    }
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (tab === "UNREAD") return !n.read;
      if (tab === "SOCIAL") return getNotificationCategory(n.message) === "SOCIAL";
      if (tab === "GAMES_CHAT") return getNotificationCategory(n.message) === "GAMES_CHAT";
      return true;
    });
  }, [notifications, tab]);

  const formatTime = (dateStr) => {
    if (!dateStr) return "Just now";
    const d = parseUtcDate(dateStr);
    if (!d || Number.isNaN(d.getTime())) return "Just now";
    return formatDistanceToNow(d, { addSuffix: true });
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-4 sm:px-6 py-6 md:py-8 transition-colors">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                Notifications
                {unreadCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-600 text-white">
                    {unreadCount} new
                  </span>
                )}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Stay updated on likes, followers, messages, and game invites
              </p>
            </div>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              disabled={markingAll}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold px-4 py-2 rounded-xl w-fit transition shadow-sm"
            >
              {markingAll ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCheck className="w-4 h-4" />
              )}
              Mark all as read
            </button>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {FILTER_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                tab === item.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              {item.label}
              {item.id === "UNREAD" && unreadCount > 0 ? ` (${unreadCount})` : ""}
            </button>
          ))}
        </div>

        {/* Content */}
        {loading ? (
          <NotificationsSkeleton />
        ) : filteredNotifications.length === 0 ? (
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
            <Bell className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              {tab === "UNREAD" ? "You're all caught up!" : "No notifications yet."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredNotifications.map((notification) => {
              const { Icon, color } = getNotificationIcon(notification.message);
              return (
                <div
                  key={notification.id}
                  onClick={() => handleNotificationClick(notification)}
                  className={`p-4 sm:p-5 rounded-2xl border shadow-sm transition cursor-pointer hover:border-indigo-400 dark:hover:border-indigo-500/60 flex items-start gap-3.5 ${
                    notification.read
                      ? "bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800"
                      : "bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/70"
                  }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
                    <Icon className="w-5 h-5" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm sm:text-base text-slate-900 dark:text-slate-100 font-medium leading-relaxed">
                      {notification.message}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        {formatTime(notification.createdAt)}
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold">
                          Open
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </span>

                      {!notification.read && (
                        <button
                          type="button"
                          onClick={(e) => markAsRead(e, notification.id)}
                          className="inline-flex items-center gap-1 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-3 py-1 rounded-lg transition"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Mark as read
                        </button>
                      )}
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

function NotificationsSkeleton() {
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

export default Notifications;
