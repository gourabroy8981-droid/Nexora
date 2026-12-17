import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Users,
  Rocket,
  Film,
  Heart,
  MessageSquare,
  Shield,
  Megaphone,
  RefreshCw,
  Download,
  CheckCircle2,
  Ban,
  Unlock,
  Trash2,
  AlertTriangle,
  Zap,
  Image as ImageIcon,
  FileText,
  Wrench,
  Gamepad2,
  X,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Search,
  Send,
  CheckSquare,
  Square,
} from "lucide-react";
import {
  getAllUsers,
  getAdminStats,
  getAllProjectsForModeration,
  deleteProjectAsAdmin,
  getAllPostsForModeration,
  deletePostAsAdmin,
  broadcastAnnouncement,
  verifyUserEmail,
  updateUserBadge,
  getAuditLogs,
  blockUser,
  unblockUser,
  deleteUser,
  hardDeleteUser,
} from "../services/adminApi";
import { resolveImageUrl } from "../services/api";
import { useToast } from "../context/ToastContext";
import ConfirmModal from "../components/ConfirmModal";

const BROADCAST_TEMPLATES = [
  {
    label: "New Feature",
    icon: Rocket,
    message: "New features just landed on Nexora! Check out the latest updates.",
    targetUrl: "/dashboard",
  },
  {
    label: "Game Arena",
    icon: Gamepad2,
    message: "Multiplayer Game Arena is live! Challenge developers in Ludo, Chess, Carrom & UNO.",
    targetUrl: "/games",
  },
  {
    label: "Maintenance",
    icon: Wrench,
    message: "Scheduled maintenance tonight at 11:30 PM IST for 15 minutes.",
    targetUrl: "/dashboard",
  },
];

const BADGE_STYLES = {
  GOLD: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
  SILVER: "bg-slate-200 text-slate-700 dark:bg-slate-600/30 dark:text-slate-200",
  BRONZE: "bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300",
  NONE: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
};

const ACTION_BADGE_STYLES = {
  BLOCK_USER: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
  UNBLOCK_USER: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  VERIFY_USER: "bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300",
  UPDATE_BADGE: "bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-300",
  SOFT_DELETE_USER: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
  HARD_DELETE_USER: "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300",
  DELETE_PROJECT: "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300",
  DELETE_POST: "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300",
  BROADCAST: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300",
};

function getAvatarUrl(user) {
  return (
    resolveImageUrl(user?.profileImage) ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.name || "U")}&background=4f46e5&color=fff`
  );
}

function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function AdminDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "overview";

  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [posts, setPosts] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSynced, setLastSynced] = useState(null);

  // Users filters, sort & pagination
  const [userFilter, setUserFilter] = useState("all");
  const [userSort, setUserSort] = useState("newest");
  const [userPage, setUserPage] = useState(1);
  const USERS_PER_PAGE = 10;
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Moderation & Audit filters
  const [projectSort, setProjectSort] = useState("latest");
  const [postFilter, setPostFilter] = useState("all");
  const [postSort, setPostSort] = useState("latest");
  const [auditFilter, setAuditFilter] = useState("all");

  const [searchTerm, setSearchTerm] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [announcementUrl, setAnnouncementUrl] = useState("/dashboard");
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [broadcastModalOpen, setBroadcastModalOpen] = useState(false);
  const [broadcastMode, setBroadcastMode] = useState("all"); // "all" | "selective"
  const [selectedBroadcastIds, setSelectedBroadcastIds] = useState([]);
  const [broadcastUserSearch, setBroadcastUserSearch] = useState("");

  // Modals & Drawers
  const [confirmState, setConfirmState] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [previewMedia, setPreviewMedia] = useState(null);
  const [updatingBadge, setUpdatingBadge] = useState(false);

  const { showToast } = useToast();
  const currentUserId = sessionStorage.getItem("userId") || localStorage.getItem("userId");

  const setActiveTab = (tab) => {
    setSearchParams({ tab });
  };

  const fetchAllData = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [usersRes, statsRes, projectsRes, postsRes, logsRes] = await Promise.all([
        getAllUsers(),
        getAdminStats(),
        getAllProjectsForModeration(),
        getAllPostsForModeration(),
        getAuditLogs().catch(() => ({ data: [] })),
      ]);
      setUsers(usersRes.data || []);
      setStats(statsRes.data);
      setProjects(projectsRes.data || []);
      setPosts(postsRes.data || []);
      setAuditLogs(logsRes.data || []);
      setLastSynced(new Date());
      if (isManual) showToast("Admin data refreshed", "success");
    } catch {
      showToast("Failed to load admin data", "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAllData(false);
  }, []);

  useEffect(() => {
    setUserPage(1);
  }, [userFilter, userSort, searchTerm]);

  const refreshStatsAndLogs = () => {
    getAdminStats().then((r) => setStats(r.data)).catch(() => {});
    getAuditLogs().then((r) => setAuditLogs(r.data || [])).catch(() => {});
  };

  const handleVerifyUser = async (id) => {
    try {
      await verifyUserEmail(id);
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, emailVerified: true } : u)));
      setSelectedUser((prev) => (prev?.id === id ? { ...prev, emailVerified: true } : prev));
      showToast("User email verified", "success");
      refreshStatsAndLogs();
    } catch {
      showToast("Failed to verify user", "error");
    }
  };

  const handleBadgeChange = async (id, badge) => {
    setUpdatingBadge(true);
    try {
      await updateUserBadge(id, badge);
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, badge } : u)));
      setSelectedUser((prev) => (prev?.id === id ? { ...prev, badge } : prev));
      showToast(`Badge updated to ${badge}`, "success");
      refreshStatsAndLogs();
    } catch {
      showToast("Failed to update badge", "error");
    } finally {
      setUpdatingBadge(false);
    }
  };

  const handleBlock = (id) => {
    setConfirmState({
      title: "Block User?",
      message: "This user will be locked out of Nexora until unblocked.",
      confirmText: "Block User",
      variant: "warning",
      icon: <Ban className="w-5 h-5" />,
      action: async () => {
        try {
          await blockUser(id);
          setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, locked: true } : u)));
          setSelectedUser((prev) => (prev?.id === id ? { ...prev, locked: true } : prev));
          showToast("User blocked", "success");
          refreshStatsAndLogs();
        } catch {
          showToast("Failed to block user", "error");
        }
      },
    });
  };

  const handleUnblock = (id) => {
    setConfirmState({
      title: "Unblock User?",
      message: "Restore access for this user account?",
      confirmText: "Unblock User",
      variant: "primary",
      icon: <Unlock className="w-5 h-5" />,
      action: async () => {
        try {
          await unblockUser(id);
          setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, locked: false } : u)));
          setSelectedUser((prev) => (prev?.id === id ? { ...prev, locked: false } : prev));
          showToast("User unblocked", "success");
          refreshStatsAndLogs();
        } catch {
          showToast("Failed to unblock user", "error");
        }
      },
    });
  };

  const handleDelete = (id) => {
    setConfirmState({
      title: "Soft-Delete User?",
      message: "This user will be marked as deleted and locked out, but their records stay in the database.",
      confirmText: "Soft Delete",
      variant: "danger",
      icon: <Trash2 className="w-5 h-5" />,
      action: async () => {
        try {
          await deleteUser(id);
          setUsers((prev) =>
            prev.map((u) => (u.id === id ? { ...u, deleted: true, locked: true, active: false } : u))
          );
          setSelectedUser((prev) =>
            prev?.id === id ? { ...prev, deleted: true, locked: true, active: false } : prev
          );
          showToast("User soft-deleted", "success");
          refreshStatsAndLogs();
        } catch (err) {
          showToast(err.response?.data || "Failed to delete user", "error");
        }
      },
    });
  };

  const handleHardDelete = (id) => {
    setConfirmState({
      title: "Permanently Delete User?",
      message:
        "This will permanently erase this user and all their projects, posts, messages, and activity from the database. This cannot be undone.",
      confirmText: "Delete Permanently",
      variant: "danger",
      icon: <AlertTriangle className="w-5 h-5" />,
      action: async () => {
        try {
          await hardDeleteUser(id);
          setUsers((prev) => prev.filter((u) => u.id !== id));
          setSelectedUser((prev) => (prev?.id === id ? null : prev));
          showToast("User permanently deleted", "success");
          refreshStatsAndLogs();
        } catch (err) {
          showToast(err.response?.data || "Failed to permanently delete user", "error");
        }
      },
    });
  };

  const handleDeleteProject = (projectId) => {
    setConfirmState({
      title: "Remove Project?",
      message: "Remove this project as admin? This action cannot be undone.",
      confirmText: "Remove Project",
      variant: "danger",
      icon: <Trash2 className="w-5 h-5" />,
      action: async () => {
        try {
          await deleteProjectAsAdmin(projectId);
          setProjects((prev) => prev.filter((p) => p.id !== projectId));
          showToast("Project removed by admin", "success");
          refreshStatsAndLogs();
        } catch (err) {
          showToast(err.response?.data || "Failed to remove project", "error");
        }
      },
    });
  };

  const handleDeletePost = (postId) => {
    setConfirmState({
      title: "Remove Post / Reel?",
      message: "Remove this post/reel as admin? This action cannot be undone.",
      confirmText: "Remove Post",
      variant: "danger",
      icon: <Trash2 className="w-5 h-5" />,
      action: async () => {
        try {
          await deletePostAsAdmin(postId);
          setPosts((prev) => prev.filter((p) => p.id !== postId));
          showToast("Post removed by admin", "success");
          refreshStatsAndLogs();
        } catch (err) {
          showToast(err.response?.data || "Failed to remove post", "error");
        }
      },
    });
  };

  const eligibleBroadcastUsers = useMemo(
    () => users.filter((u) => !u.deleted && !u.locked && u.active && u.role !== "ADMIN"),
    [users]
  );

  const filteredBroadcastUsers = useMemo(
    () =>
      eligibleBroadcastUsers.filter((u) =>
        `${u.name || ""} ${u.email || ""}`
          .toLowerCase()
          .includes(broadcastUserSearch.toLowerCase())
      ),
    [eligibleBroadcastUsers, broadcastUserSearch]
  );

  const handleBroadcast = (e) => {
    e.preventDefault();
    if (!announcement.trim()) return;
    setBroadcastMode("all");
    setSelectedBroadcastIds(eligibleBroadcastUsers.map((u) => u.id));
    setBroadcastUserSearch("");
    setBroadcastModalOpen(true);
  };

  const toggleBroadcastUser = (id) => {
    setSelectedBroadcastIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const confirmSendBroadcast = async () => {
    if (!announcement.trim()) return;
    if (broadcastMode === "selective" && selectedBroadcastIds.length === 0) {
      showToast("Please select at least one user", "error");
      return;
    }
    setSendingBroadcast(true);
    try {
      const payload = {
        message: announcement.trim(),
        targetUrl: announcementUrl.trim() || "/dashboard",
      };
      if (broadcastMode === "selective") {
        payload.userIds = selectedBroadcastIds;
      }
      const res = await broadcastAnnouncement(payload);
      showToast(`Announcement sent to ${res.data?.sentCount ?? 0} user(s)!`, "success");
      setAnnouncement("");
      setBroadcastModalOpen(false);
      refreshStatsAndLogs();
    } catch {
      showToast("Failed to send broadcast", "error");
    } finally {
      setSendingBroadcast(false);
    }
  };

  const exportUsersCsv = (sourceUsers = filteredUsers) => {
    const headers = ["ID", "Name", "Email", "Role", "DevScore", "Badge", "EmailVerified", "Status"];
    const rows = sourceUsers.map((u) => {
      const status = u.deleted ? "Deleted" : u.locked ? "Blocked" : u.active ? "Active" : "Inactive";
      return [
        u.id,
        `"${(u.name || "").replace(/"/g, '""')}"`,
        `"${(u.email || "").replace(/"/g, '""')}"`,
        u.role || "USER",
        u.devScore ?? 0,
        u.badge || "NONE",
        u.emailVerified ? "Verified" : "Pending",
        status,
      ].join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nexora-users-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${sourceUsers.length} users to CSV`, "success");
  };

  const handleBulkVerify = () => {
    if (selectedUserIds.length === 0) return;
    setConfirmState({
      title: `Verify ${selectedUserIds.length} User(s)?`,
      message: `Mark ${selectedUserIds.length} selected user account(s) as email-verified?`,
      confirmText: "Verify All",
      variant: "primary",
      icon: <CheckCircle2 className="w-5 h-5" />,
      action: async () => {
        setBulkBusy(true);
        try {
          const results = await Promise.allSettled(selectedUserIds.map((id) => verifyUserEmail(id)));
          const okCount = results.filter((r) => r.status === "fulfilled").length;
          setUsers((prev) =>
            prev.map((u) => (selectedUserIds.includes(u.id) ? { ...u, emailVerified: true } : u))
          );
          setSelectedUserIds([]);
          showToast(`Verified ${okCount} user(s)`, "success");
          refreshStatsAndLogs();
        } finally {
          setBulkBusy(false);
        }
      },
    });
  };

  const handleBulkBlock = () => {
    if (selectedUserIds.length === 0) return;
    setConfirmState({
      title: `Block ${selectedUserIds.length} User(s)?`,
      message: `Lock ${selectedUserIds.length} selected user account(s) out of Nexora?`,
      confirmText: "Block All",
      variant: "warning",
      icon: <Ban className="w-5 h-5" />,
      action: async () => {
        setBulkBusy(true);
        try {
          const results = await Promise.allSettled(selectedUserIds.map((id) => blockUser(id)));
          const okCount = results.filter((r) => r.status === "fulfilled").length;
          setUsers((prev) =>
            prev.map((u) => (selectedUserIds.includes(u.id) ? { ...u, locked: true } : u))
          );
          setSelectedUserIds([]);
          showToast(`Blocked ${okCount} user(s)`, "success");
          refreshStatsAndLogs();
        } finally {
          setBulkBusy(false);
        }
      },
    });
  };

  const userCounts = useMemo(() => {
    return {
      all: users.length,
      active: users.filter((u) => !u.deleted && !u.locked && u.active).length,
      blocked: users.filter((u) => !u.deleted && u.locked).length,
      unverified: users.filter((u) => !u.deleted && u.emailVerified === false).length,
      deleted: users.filter((u) => u.deleted).length,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const list = users.filter((u) => {
      const matchesSearch = `${u.name || ""} ${u.email || ""}`
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
      if (!matchesSearch) return false;
      if (userFilter === "active") return !u.deleted && !u.locked && u.active;
      if (userFilter === "blocked") return !u.deleted && u.locked;
      if (userFilter === "unverified") return !u.deleted && u.emailVerified === false;
      if (userFilter === "deleted") return u.deleted;
      return true;
    });

    return [...list].sort((a, b) => {
      if (userSort === "score") return (b.devScore ?? 0) - (a.devScore ?? 0);
      if (userSort === "name") return (a.name || "").localeCompare(b.name || "");
      return (b.id ?? 0) - (a.id ?? 0);
    });
  }, [users, searchTerm, userFilter, userSort]);

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
  const pagedUsers = filteredUsers.slice(
    (userPage - 1) * USERS_PER_PAGE,
    userPage * USERS_PER_PAGE
  );

  const filteredProjects = useMemo(() => {
    const list = projects.filter((p) =>
      `${p.title || ""} ${p.ownerName || ""} ${p.techStack || ""}`
        .toLowerCase()
        .includes(searchTerm.toLowerCase())
    );
    return [...list].sort((a, b) => {
      if (projectSort === "likes") return (b.likeCount ?? 0) - (a.likeCount ?? 0);
      if (projectSort === "comments") return (b.commentCount ?? 0) - (a.commentCount ?? 0);
      return (b.id ?? 0) - (a.id ?? 0);
    });
  }, [projects, searchTerm, projectSort]);

  const postCounts = useMemo(
    () => ({
      all: posts.length,
      IMAGE: posts.filter((p) => p.mediaType === "IMAGE").length,
      VIDEO: posts.filter((p) => p.mediaType === "VIDEO").length,
      TEXT: posts.filter((p) => !p.mediaUrl).length,
    }),
    [posts]
  );

  const filteredPosts = useMemo(() => {
    const list = posts.filter((p) => {
      const matchesSearch = `${p.caption || ""} ${p.authorName || ""} ${p.mediaType || ""}`
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
      if (!matchesSearch) return false;
      if (postFilter === "IMAGE") return p.mediaType === "IMAGE";
      if (postFilter === "VIDEO") return p.mediaType === "VIDEO";
      if (postFilter === "TEXT") return !p.mediaUrl;
      return true;
    });
    return [...list].sort((a, b) => {
      if (postSort === "likes") return (b.likeCount ?? 0) - (a.likeCount ?? 0);
      if (postSort === "comments") return (b.commentCount ?? 0) - (a.commentCount ?? 0);
      return (b.id ?? 0) - (a.id ?? 0);
    });
  }, [posts, searchTerm, postFilter, postSort]);

  const filteredAuditLogs = useMemo(() => {
    if (auditFilter === "users") {
      return auditLogs.filter((l) =>
        ["BLOCK_USER", "UNBLOCK_USER", "VERIFY_USER", "UPDATE_BADGE", "SOFT_DELETE_USER", "HARD_DELETE_USER"].includes(l.action)
      );
    }
    if (auditFilter === "moderation") {
      return auditLogs.filter((l) => ["DELETE_PROJECT", "DELETE_POST"].includes(l.action));
    }
    if (auditFilter === "broadcast") {
      return auditLogs.filter((l) => l.action === "BROADCAST");
    }
    return auditLogs;
  }, [auditLogs, auditFilter]);

  const recentSignups = useMemo(
    () => [...users].filter((u) => !u.deleted).sort((a, b) => (b.id ?? 0) - (a.id ?? 0)).slice(0, 5),
    [users]
  );

  const topDevelopers = useMemo(
    () =>
      [...users]
        .filter((u) => !u.deleted && u.role !== "ADMIN")
        .sort((a, b) => (b.devScore ?? 0) - (a.devScore ?? 0))
        .slice(0, 5),
    [users]
  );

  const broadcastHistory = useMemo(
    () => auditLogs.filter((l) => l.action === "BROADCAST").slice(0, 8),
    [auditLogs]
  );

  const totalU = Math.max(1, stats?.totalUsers || users.length || 1);
  const activePct = Math.round(((stats?.activeUsers ?? userCounts.active) / totalU) * 100);
  const unverifiedPct = Math.round(((stats?.unverifiedUsers ?? userCounts.unverified) / totalU) * 100);
  const blockedPct = Math.round(((stats?.lockedUsers ?? userCounts.blocked) / totalU) * 100);
  const deletedPct = Math.max(0, 100 - activePct - unverifiedPct - blockedPct);

  const engagementBars = [
    { label: "Projects", value: stats?.totalProjects ?? projects.length, color: "bg-cyan-500" },
    { label: "Images", value: stats?.totalImages ?? 0, color: "bg-amber-500" },
    { label: "Reels", value: stats?.totalVideos ?? 0, color: "bg-pink-500" },
    {
      label: "Likes",
      value: (stats?.totalLikes ?? 0) + (stats?.totalPostLikes ?? 0),
      color: "bg-rose-500",
    },
    {
      label: "Comments",
      value: (stats?.totalComments ?? 0) + (stats?.totalPostComments ?? 0),
      color: "bg-purple-500",
    },
    { label: "Messages", value: stats?.totalMessages ?? 0, color: "bg-indigo-500" },
  ];
  const maxBarVal = Math.max(1, ...engagementBars.map((b) => b.value));

  return (
    <div className="px-4 sm:px-6 py-5 min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] transition-colors">
      <div className="space-y-6">
      {/* TOP BAR */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Nexora Platform Administration
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lastSynced ? `Last synced at ${lastSynced.toLocaleTimeString()}` : "Syncing live metrics..."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {(activeTab === "users" || activeTab === "projects" || activeTab === "posts") && (
            <div className="relative sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder={
                  activeTab === "users"
                    ? "Search name or email..."
                    : activeTab === "projects"
                    ? "Search projects or tech..."
                    : "Search posts or authors..."
                }
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="input-style py-1.5 !pl-9 !pr-8 text-sm w-full"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <button
            onClick={() => fetchAllData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* OVERVIEW TAB */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-28 rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200/80 dark:border-slate-800 p-4 animate-pulse space-y-3"
                >
                  <div className="h-3 w-20 bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="h-7 w-14 bg-slate-200 dark:bg-slate-800 rounded" />
                  <div className="h-2.5 w-28 bg-slate-100 dark:bg-slate-800/60 rounded" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
            <KpiCard
              icon={Users}
              iconColor="text-indigo-500"
              label="Total Users"
              value={stats?.totalUsers ?? users.length}
              sub={`${stats?.activeUsers ?? userCounts.active} active • ${stats?.unverifiedUsers ?? userCounts.unverified} pending`}
              accent="from-indigo-500/15 to-blue-500/5 border-indigo-200/70 dark:border-indigo-500/25"
              onClick={() => setActiveTab("users")}
            />
            <KpiCard
              icon={Rocket}
              iconColor="text-cyan-500"
              label="Projects"
              value={stats?.totalProjects ?? projects.length}
              sub={`${stats?.totalLikes ?? 0} project likes`}
              accent="from-cyan-500/15 to-teal-500/5 border-cyan-200/70 dark:border-cyan-500/25"
              onClick={() => setActiveTab("projects")}
            />
            <KpiCard
              icon={Film}
              iconColor="text-amber-500"
              label="Posts & Reels"
              value={stats?.totalPosts ?? posts.length}
              sub={`${stats?.totalImages ?? 0} photos • ${stats?.totalVideos ?? 0} reels`}
              accent="from-amber-500/15 to-orange-500/5 border-amber-200/70 dark:border-amber-500/25"
              onClick={() => setActiveTab("posts")}
            />
            <KpiCard
              icon={Heart}
              iconColor="text-rose-500"
              label="Engagement"
              value={
                (stats?.totalLikes ?? 0) +
                (stats?.totalPostLikes ?? 0) +
                (stats?.totalComments ?? 0) +
                (stats?.totalPostComments ?? 0)
              }
              sub="Likes + comments total"
              accent="from-rose-500/15 to-pink-500/5 border-rose-200/70 dark:border-rose-500/25"
            />
            <KpiCard
              icon={MessageSquare}
              iconColor="text-purple-500"
              label="Messages"
              value={stats?.totalMessages ?? 0}
              sub="Real-time developer chats"
              accent="from-purple-500/15 to-violet-500/5 border-purple-200/70 dark:border-purple-500/25"
            />
            <KpiCard
              icon={Shield}
              iconColor="text-red-500"
              label="Moderation"
              value={(stats?.lockedUsers ?? userCounts.blocked) + (stats?.deletedUsers ?? userCounts.deleted)}
              sub={`${stats?.lockedUsers ?? userCounts.blocked} blocked • ${stats?.deletedUsers ?? userCounts.deleted} deleted`}
              accent="from-red-500/15 to-rose-500/5 border-red-200/70 dark:border-red-500/25"
              onClick={() => {
                setUserFilter("blocked");
                setActiveTab("users");
              }}
            />
            </div>
          )}

          {/* CHARTS ROW */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    User Health Breakdown
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Active vs pending verification vs restricted accounts
                  </p>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  {activePct}% Healthy
                </span>
              </div>

              <div className="h-4 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex">
                <div style={{ width: `${activePct}%` }} className="bg-emerald-500 transition-all" title={`Active: ${activePct}%`} />
                <div style={{ width: `${unverifiedPct}%` }} className="bg-amber-400 transition-all" title={`Unverified: ${unverifiedPct}%`} />
                <div style={{ width: `${blockedPct}%` }} className="bg-red-500 transition-all" title={`Blocked: ${blockedPct}%`} />
                <div style={{ width: `${deletedPct}%` }} className="bg-slate-400 transition-all" title={`Deleted: ${deletedPct}%`} />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <LegendPill color="bg-emerald-500" label="Active" count={stats?.activeUsers ?? userCounts.active} pct={activePct} />
                <LegendPill color="bg-amber-400" label="Pending" count={stats?.unverifiedUsers ?? userCounts.unverified} pct={unverifiedPct} />
                <LegendPill color="bg-red-500" label="Blocked" count={stats?.lockedUsers ?? userCounts.blocked} pct={blockedPct} />
                <LegendPill color="bg-slate-400" label="Deleted" count={stats?.deletedUsers ?? userCounts.deleted} pct={deletedPct} />
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Platform Content & Engagement
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Distribution across content types and interactions
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab("broadcast")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>Send Broadcast</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {engagementBars.map((bar) => (
                  <div key={bar.label} className="flex items-center gap-3 text-xs">
                    <span className="w-20 font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                      {bar.label}
                    </span>
                    <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${bar.color} transition-all duration-500`}
                        style={{ width: `${Math.max(4, Math.round((bar.value / maxBarVal) * 100))}%` }}
                      />
                    </div>
                    <span className="w-10 text-right font-bold text-slate-800 dark:text-slate-100">
                      {bar.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* WIDGETS ROW */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent Signups</h3>
                <button
                  onClick={() => setActiveTab("users")}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  View all
                </button>
              </div>
              <div className="space-y-2.5">
                {recentSignups.map((u) => (
                  <div
                    key={u.id}
                    onClick={() => setSelectedUser(u)}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img src={getAvatarUrl(u)} alt={u.name} className="w-8 h-8 rounded-lg object-cover shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{u.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{u.email}</p>
                      </div>
                    </div>
                    {!u.emailVerified ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleVerifyUser(u.id);
                        }}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold bg-emerald-500 text-white hover:bg-emerald-600 shrink-0"
                      >
                        Verify
                      </button>
                    ) : (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 shrink-0">
                        Verified
                      </span>
                    )}
                  </div>
                ))}
                {recentSignups.length === 0 && (
                  <p className="text-xs text-slate-400 py-4 text-center">No users yet.</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Top Developers</h3>
                <span className="text-[11px] font-semibold text-slate-400">By DevScore</span>
              </div>
              <div className="space-y-2.5">
                {topDevelopers.map((u, idx) => (
                  <div
                    key={u.id}
                    onClick={() => setSelectedUser(u)}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 text-xs font-bold text-amber-500">#{idx + 1}</span>
                      <img src={getAvatarUrl(u)} alt={u.name} className="w-8 h-8 rounded-lg object-cover shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{u.name}</p>
                        <span className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded ${BADGE_STYLES[u.badge] || BADGE_STYLES.NONE}`}>
                          {u.badge || "NONE"}
                        </span>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                      <Zap className="w-3.5 h-3.5" />
                      {u.devScore ?? 0}
                    </span>
                  </div>
                ))}
                {topDevelopers.length === 0 && (
                  <p className="text-xs text-slate-400 py-4 text-center">No developers yet.</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent Admin Actions</h3>
                <button
                  onClick={() => setActiveTab("audit")}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Full log
                </button>
              </div>
              <div className="space-y-2.5">
                {auditLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${ACTION_BADGE_STYLES[log.action] || "bg-slate-200 text-slate-700"}`}>
                        {log.action}
                      </span>
                      <span className="text-[10px] text-slate-400">{formatDateTime(log.createdAt)}</span>
                    </div>
                    <p className="mt-1 font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {log.target}
                    </p>
                  </div>
                ))}
                {auditLogs.length === 0 && (
                  <p className="text-xs text-slate-400 py-4 text-center">No admin actions recorded yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* USERS TAB */}
      {activeTab === "users" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: "all", label: `All (${userCounts.all})` },
                { id: "active", label: `Active (${userCounts.active})` },
                { id: "blocked", label: `Blocked (${userCounts.blocked})` },
                { id: "unverified", label: `Unverified (${userCounts.unverified})` },
                { id: "deleted", label: `Deleted (${userCounts.deleted})` },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setUserFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    userFilter === f.id
                      ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950 shadow-sm"
                      : "bg-white dark:bg-[#0F1624] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={userSort}
                onChange={(e) => setUserSort(e.target.value)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                <option value="newest">Sort: Newest</option>
                <option value="score">Sort: Highest DevScore</option>
                <option value="name">Sort: Name A–Z</option>
              </select>

              <button
                onClick={() => exportUsersCsv(filteredUsers)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* FLOATING / STICKY BULK ACTION BAR */}
          {selectedUserIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-800 dark:text-indigo-200">
                <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>{selectedUserIds.length} user(s) selected</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  disabled={bulkBusy}
                  onClick={handleBulkVerify}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-600 text-white transition disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verify Selected
                </button>
                <button
                  disabled={bulkBusy}
                  onClick={handleBulkBlock}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition disabled:opacity-50"
                >
                  <Ban className="w-3.5 h-3.5" />
                  Block Selected
                </button>
                <button
                  disabled={bulkBusy}
                  onClick={() => exportUsersCsv(users.filter((u) => selectedUserIds.includes(u.id)))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Selected
                </button>
                <button
                  disabled={bulkBusy}
                  onClick={() => setSelectedUserIds([])}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-slate-800 shadow-sm rounded-2xl overflow-hidden">
            {/* MOBILE CARD LIST (< md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {loading && pagedUsers.length === 0 ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="p-4 animate-pulse space-y-2.5">
                    <div className="h-10 bg-slate-100 dark:bg-slate-800/70 rounded-xl" />
                    <div className="h-6 bg-slate-100 dark:bg-slate-800/50 rounded-lg w-2/3" />
                  </div>
                ))
              ) : pagedUsers.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No matching users found.
                </div>
              ) : (
                pagedUsers.map((u) => {
                  const isSelf = currentUserId && String(u.id) === String(currentUserId);
                  const isAdminUser = u.role === "ADMIN";
                  const canBulkSelect = !u.deleted && !isSelf && !isAdminUser;
                  const isChecked = selectedUserIds.includes(u.id);
                  return (
                    <div
                      key={u.id}
                      onClick={() => setSelectedUser(u)}
                      className={`p-4 space-y-3 transition ${
                        isChecked ? "bg-indigo-50/50 dark:bg-indigo-500/10" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {canBulkSelect && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedUserIds((prev) =>
                                  prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                                );
                              }}
                              className="text-slate-400 shrink-0"
                              aria-label={`Select ${u.name}`}
                            >
                              {isChecked ? (
                                <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          <img
                            src={getAvatarUrl(u)}
                            alt={u.name}
                            className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{u.name}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{u.email}</p>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0">
                          <Zap className="w-3.5 h-3.5 text-amber-500" />
                          {u.devScore ?? 0}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded-md font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                          {u.role}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md font-bold ${BADGE_STYLES[u.badge] || BADGE_STYLES.NONE}`}>
                          {u.badge || "NONE"}
                        </span>
                        {u.emailVerified ? (
                          <span className="px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            Verified
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                            Pending
                          </span>
                        )}
                        {u.deleted ? (
                          <span className="text-rose-500 font-semibold">• Deleted</span>
                        ) : u.locked ? (
                          <span className="text-red-500 font-semibold">• Blocked</span>
                        ) : (
                          <span className="text-emerald-500 font-semibold">• Active</span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => setSelectedUser(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Inspect
                        </button>
                        {!u.deleted && !u.emailVerified && (
                          <button
                            onClick={() => handleVerifyUser(u.id)}
                            className="px-2.5 py-1 bg-emerald-500 text-white rounded-lg text-xs font-semibold"
                          >
                            Verify
                          </button>
                        )}
                        {!u.deleted && !isSelf && !isAdminUser && (
                          <>
                            {u.locked ? (
                              <button
                                onClick={() => handleUnblock(u.id)}
                                className="px-2.5 py-1 bg-blue-500 text-white rounded-lg text-xs font-semibold"
                              >
                                Unblock
                              </button>
                            ) : (
                              <button
                                onClick={() => handleBlock(u.id)}
                                className="px-2.5 py-1 bg-amber-500 text-white rounded-lg text-xs font-semibold"
                              >
                                Block
                              </button>
                            )}
                            <button
                              onClick={() => handleDelete(u.id)}
                              className="px-2.5 py-1 bg-rose-500 text-white rounded-lg text-xs font-semibold"
                            >
                              Delete
                            </button>
                          </>
                        )}
                        {!isSelf && !isAdminUser && (
                          <button
                            onClick={() => handleHardDelete(u.id)}
                            className="px-2.5 py-1 bg-red-700 text-white rounded-lg text-xs font-semibold"
                          >
                            Permanent
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* DESKTOP TABLE (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-[920px] w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 text-xs uppercase">
                  <tr>
                    <th className="p-3.5 text-left w-10">
                      {(() => {
                        const eligiblePageIds = pagedUsers
                          .filter((u) => !u.deleted && u.role !== "ADMIN" && String(u.id) !== String(currentUserId))
                          .map((u) => u.id);
                        const allPageSelected =
                          eligiblePageIds.length > 0 &&
                          eligiblePageIds.every((id) => selectedUserIds.includes(id));
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              if (allPageSelected) {
                                setSelectedUserIds((prev) => prev.filter((id) => !eligiblePageIds.includes(id)));
                              } else {
                                setSelectedUserIds((prev) => Array.from(new Set([...prev, ...eligiblePageIds])));
                              }
                            }}
                            className="text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400"
                            title="Select all eligible users on this page"
                          >
                            {allPageSelected ? (
                              <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        );
                      })()}
                    </th>
                    <th className="p-3.5 text-left">User</th>
                    <th className="p-3.5 text-left">Role & Badge</th>
                    <th className="p-3.5 text-left">DevScore</th>
                    <th className="p-3.5 text-left">Email Status</th>
                    <th className="p-3.5 text-left">Account</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pagedUsers.map((u) => {
                    const isSelf = currentUserId && String(u.id) === String(currentUserId);
                    const isAdminUser = u.role === "ADMIN";
                    const canBulkSelect = !u.deleted && !isSelf && !isAdminUser;
                    const isChecked = selectedUserIds.includes(u.id);
                    return (
                      <tr
                        key={u.id}
                        onClick={() => setSelectedUser(u)}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition cursor-pointer ${
                          isChecked ? "bg-indigo-50/50 dark:bg-indigo-500/10" : ""
                        }`}
                      >
                        <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                          {canBulkSelect ? (
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedUserIds((prev) =>
                                  prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                                )
                              }
                              className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                              aria-label={`Select ${u.name}`}
                            >
                              {isChecked ? (
                                <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          ) : (
                            <span className="inline-block w-4 h-4" />
                          )}
                        </td>
                        <td className="p-3.5">
                          <div className="flex items-center gap-3">
                            <img
                              src={getAvatarUrl(u)}
                              alt={u.name}
                              className="w-9 h-9 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 dark:text-white truncate">{u.name}</p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-3.5">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                              {u.role}
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${BADGE_STYLES[u.badge] || BADGE_STYLES.NONE}`}>
                              {u.badge || "NONE"}
                            </span>
                          </div>
                        </td>
                        <td className="p-3.5 font-bold text-slate-800 dark:text-slate-200">
                          <span className="inline-flex items-center gap-1">
                            <Zap className="w-3.5 h-3.5 text-amber-500" />
                            {u.devScore ?? 0}
                          </span>
                        </td>
                        <td className="p-3.5">
                          {u.emailVerified ? (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                              Verified
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                              Pending
                            </span>
                          )}
                        </td>
                        <td className="p-3.5">
                          {u.deleted ? (
                            <span className="text-rose-500 font-semibold text-xs">Deleted</span>
                          ) : u.locked ? (
                            <span className="text-red-500 font-semibold text-xs">Blocked</span>
                          ) : (
                            <span className="text-emerald-500 font-semibold text-xs">Active</span>
                          )}
                        </td>
                        <td className="p-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              onClick={() => setSelectedUser(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Inspect
                            </button>
                            {!u.deleted && !u.emailVerified && (
                              <button
                                onClick={() => handleVerifyUser(u.id)}
                                className="px-2.5 py-1 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-semibold"
                              >
                                Verify
                              </button>
                            )}
                            {!u.deleted && !isSelf && !isAdminUser && (
                              <>
                                {u.locked ? (
                                  <button
                                    onClick={() => handleUnblock(u.id)}
                                    className="px-2.5 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-xs font-semibold"
                                  >
                                    Unblock
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleBlock(u.id)}
                                    className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold"
                                  >
                                    Block
                                  </button>
                                )}
                                <button
                                  onClick={() => handleDelete(u.id)}
                                  className="px-2.5 py-1 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-xs font-semibold"
                                >
                                  Delete
                                </button>
                              </>
                            )}
                            {!isSelf && !isAdminUser && (
                              <button
                                onClick={() => handleHardDelete(u.id)}
                                className="px-2.5 py-1 bg-red-700 hover:bg-red-800 text-white rounded-lg text-xs font-semibold"
                              >
                                Permanent
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {loading && pagedUsers.length === 0 ? (
                    Array.from({ length: 5 }).map((_, idx) => (
                      <tr key={idx} className="animate-pulse">
                        <td colSpan={7} className="p-4">
                          <div className="h-8 bg-slate-100 dark:bg-slate-800/70 rounded-xl" />
                        </td>
                      </tr>
                    ))
                  ) : pagedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-slate-400">
                        No matching users found.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            {totalUserPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Page {userPage} of {totalUserPages} ({filteredUsers.length} users)
                </span>
                <div className="flex gap-2">
                  <button
                    disabled={userPage <= 1}
                    onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <button
                    disabled={userPage >= totalUserPages}
                    onClick={() => setUserPage((p) => Math.min(totalUserPages, p + 1))}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PROJECTS TAB */}
      {activeTab === "projects" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Showing <span className="text-slate-900 dark:text-white font-bold">{filteredProjects.length}</span> project(s)
            </p>
            <select
              value={projectSort}
              onChange={(e) => setProjectSort(e.target.value)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              <option value="latest">Sort: Latest</option>
              <option value="likes">Sort: Most Liked</option>
              <option value="comments">Sort: Most Commented</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProjects.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-slate-900 dark:text-white text-base line-clamp-1">
                    {p.title}
                  </h3>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300 shrink-0">
                    #{p.id}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  by <span className="font-semibold text-slate-700 dark:text-slate-200">{p.ownerName || "Unknown"}</span>
                </p>
                {p.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {p.description}
                  </p>
                )}
                {p.techStack && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {p.techStack
                      .split(",")
                      .slice(0, 4)
                      .map((t, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                        >
                          {t.trim()}
                        </span>
                      ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <span className="inline-flex items-center gap-3 text-slate-500 dark:text-slate-400 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Heart className="w-3.5 h-3.5 text-rose-500" />
                    {p.likeCount ?? 0}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
                    {p.commentCount ?? 0}
                  </span>
                </span>
                <button
                  onClick={() => handleDeleteProject(p.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ))}
          {filteredProjects.length === 0 && (
            <div className="col-span-full p-10 text-center rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-sm">
              No matching projects found.
            </div>
          )}
          </div>
        </div>
      )}

      {/* POSTS & REELS TAB */}
      {activeTab === "posts" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: "all", label: `All (${postCounts.all})` },
                { id: "IMAGE", label: `Photos (${postCounts.IMAGE})` },
                { id: "VIDEO", label: `Reels (${postCounts.VIDEO})` },
                { id: "TEXT", label: `Text Only (${postCounts.TEXT})` },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setPostFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    postFilter === f.id
                      ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950 shadow-sm"
                      : "bg-white dark:bg-[#0F1624] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <select
              value={postSort}
              onChange={(e) => setPostSort(e.target.value)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              <option value="latest">Sort: Latest</option>
              <option value="likes">Sort: Most Liked</option>
              <option value="comments">Sort: Most Commented</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredPosts.map((p) => {
            const mediaSrc = p.mediaUrl ? resolveImageUrl(p.mediaUrl) : null;
            const isVideo = p.mediaType === "VIDEO";
            return (
              <div
                key={p.id}
                className="rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-sm flex flex-col justify-between"
              >
                {mediaSrc ? (
                  <div
                    onClick={() => setPreviewMedia({ ...p, resolvedUrl: mediaSrc })}
                    className="relative h-44 bg-slate-900 cursor-pointer group overflow-hidden"
                  >
                    {isVideo ? (
                      <video
                        src={mediaSrc}
                        className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition"
                        muted
                      />
                    ) : (
                      <img
                        src={mediaSrc}
                        alt={p.caption || "Post media"}
                        className="w-full h-full object-cover group-hover:scale-105 transition"
                      />
                    )}
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-black/70 text-white">
                      {isVideo ? <Film className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                      {isVideo ? "REEL" : "PHOTO"}
                    </span>
                    <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-black/70 text-white opacity-0 group-hover:opacity-100 transition">
                      Click to preview
                    </span>
                  </div>
                ) : (
                  <div className="h-24 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500">
                    <FileText className="w-4 h-4" />
                    Text Post
                  </div>
                )}

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-bold text-slate-900 dark:text-white">{p.authorName}</span>
                      <span className="text-slate-400">{formatDateTime(p.createdAt)}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {p.caption || "No caption"}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <span className="inline-flex items-center gap-3 text-slate-500 dark:text-slate-400 font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5 text-rose-500" />
                        {p.likeCount ?? 0}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
                        {p.commentCount ?? 0}
                      </span>
                    </span>
                    <button
                      onClick={() => handleDeletePost(p.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {filteredPosts.length === 0 && (
            <div className="col-span-full p-10 text-center rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-sm">
              No matching posts or reels found.
            </div>
          )}
          </div>
        </div>
      )}

      {/* BROADCAST TAB */}
      {activeTab === "broadcast" && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          <form
            onSubmit={handleBroadcast}
            className="lg:col-span-3 bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4"
          >
            <div>
              <h3 className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Megaphone className="w-4 h-4 text-indigo-500" />
                Send Platform Announcement
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Broadcasts an instant notification to all {stats?.activeUsers ?? userCounts.active} active users.
              </p>
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Quick Templates
              </p>
              <div className="flex flex-wrap gap-2">
                {BROADCAST_TEMPLATES.map((tpl) => {
                  const TplIcon = tpl.icon;
                  return (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => {
                        setAnnouncement(tpl.message);
                        setAnnouncementUrl(tpl.targetUrl);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 hover:text-indigo-600 dark:hover:text-indigo-300 transition"
                    >
                      <TplIcon className="w-3.5 h-3.5" />
                      {tpl.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Announcement Message
              </label>
              <textarea
                rows={4}
                required
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
                placeholder="Write a clear announcement for all Nexora developers..."
                className="input-style text-sm resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Click Redirect Route
              </label>
              <input
                type="text"
                value={announcementUrl}
                onChange={(e) => setAnnouncementUrl(e.target.value)}
                placeholder="/dashboard"
                className="input-style text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={sendingBroadcast}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {sendingBroadcast ? "Sending..." : "Send Announcement"}
            </button>
          </form>

          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Live Notification Preview
              </h4>
              <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/30">
                <p className="inline-flex items-start gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Megaphone className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                  <span>{announcement.trim() || "Your announcement message will appear here..."}</span>
                </p>
                <p className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-1.5">
                  Redirects to: {announcementUrl || "/dashboard"}
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Recent Broadcasts
              </h4>
              <div className="space-y-2">
                {broadcastHistory.map((b) => (
                  <div key={b.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                      <span className="font-bold text-indigo-500">{b.target}</span>
                      <span>{formatDateTime(b.createdAt)}</span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200">{b.details}</p>
                  </div>
                ))}
                {broadcastHistory.length === 0 && (
                  <p className="text-xs text-slate-400 py-3 text-center">No broadcasts sent yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AUDIT LOG TAB */}
      {activeTab === "audit" && (
        <div className="bg-white dark:bg-[#0F1624] border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Admin Audit Log</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest 50 administrative actions persisted in database
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "all", label: "All" },
                { id: "users", label: "Users" },
                { id: "moderation", label: "Moderation" },
                { id: "broadcast", label: "Broadcasts" },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setAuditFilter(f.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    auditFilter === f.id
                      ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          {/* MOBILE AUDIT CARDS (< md) */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredAuditLogs.map((log) => (
              <div key={log.id} className="p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      ACTION_BADGE_STYLES[log.action] || "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {log.action}
                  </span>
                  <span className="text-[11px] text-slate-400">{formatDateTime(log.createdAt)}</span>
                </div>
                <p className="font-bold text-slate-900 dark:text-white">{log.target}</p>
                <p className="text-slate-600 dark:text-slate-300">{log.details}</p>
              </div>
            ))}
            {filteredAuditLogs.length === 0 && (
              <p className="p-8 text-center text-slate-400 text-sm">No audit logs recorded yet.</p>
            )}
          </div>

          {/* DESKTOP AUDIT TABLE (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="min-w-[680px] w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 text-xs uppercase">
                <tr>
                  <th className="p-3.5 text-left">Action</th>
                  <th className="p-3.5 text-left">Target</th>
                  <th className="p-3.5 text-left">Details</th>
                  <th className="p-3.5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAuditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          ACTION_BADGE_STYLES[log.action] || "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="p-3.5 font-semibold text-slate-900 dark:text-white text-xs">
                      {log.target}
                    </td>
                    <td className="p-3.5 text-slate-600 dark:text-slate-300 text-xs">
                      {log.details}
                    </td>
                    <td className="p-3.5 text-right text-slate-400 text-xs">
                      {formatDateTime(log.createdAt)}
                    </td>
                  </tr>
                ))}
                {filteredAuditLogs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-slate-400 text-sm">
                      No audit logs recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      </div>

      {/* USER INSPECTOR DRAWER (full-screen backdrop blur including top bar) */}
      {selectedUser && (
        <div
          className="fixed inset-0 !mt-0 z-[70] bg-slate-950/60 backdrop-blur-sm flex justify-end"
          onClick={() => setSelectedUser(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#0F1624] h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 p-6 overflow-y-auto space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">User Inspector</h3>
              <button
                onClick={() => setSelectedUser(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-4">
              <img
                src={getAvatarUrl(selectedUser)}
                alt={selectedUser.name}
                className="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700"
              />
              <div className="min-w-0">
                <h4 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                  {selectedUser.name}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {selectedUser.email}
                </p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    {selectedUser.role}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    <Zap className="w-3 h-3 text-amber-500" />
                    {selectedUser.devScore ?? 0} pts
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-2 text-xs">
              <p className="text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">Bio:</span>{" "}
                {selectedUser.bio || "No bio added"}
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">Joined:</span>{" "}
                {formatDateTime(selectedUser.createdAt)}
              </p>
              {selectedUser.githubLink && (
                <a
                  href={selectedUser.githubLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline truncate max-w-full"
                >
                  <ExternalLink className="w-3 h-3 shrink-0" />
                  <span className="truncate">GitHub: {selectedUser.githubLink}</span>
                </a>
              )}
              {selectedUser.portfolioLink && (
                <a
                  href={selectedUser.portfolioLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline truncate max-w-full"
                >
                  <ExternalLink className="w-3 h-3 shrink-0" />
                  <span className="truncate">Portfolio: {selectedUser.portfolioLink}</span>
                </a>
              )}
            </div>

            {selectedUser.role !== "ADMIN" && (
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                  Developer Badge
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {["NONE", "BRONZE", "SILVER", "GOLD"].map((b) => (
                    <button
                      key={b}
                      disabled={updatingBadge}
                      onClick={() => handleBadgeChange(selectedUser.id, b)}
                      className={`py-2 rounded-xl text-xs font-bold border transition ${
                        selectedUser.badge === b
                          ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedUser.role !== "ADMIN" && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Account Actions
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {!selectedUser.emailVerified && !selectedUser.deleted && (
                    <button
                      onClick={() => handleVerifyUser(selectedUser.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verify Email
                    </button>
                  )}
                  {!selectedUser.deleted && (
                    selectedUser.locked ? (
                      <button
                        onClick={() => handleUnblock(selectedUser.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-500 hover:bg-blue-600 text-white text-xs font-semibold"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        Unblock
                      </button>
                    ) : (
                      <button
                        onClick={() => handleBlock(selectedUser.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Block
                      </button>
                    )
                  )}
                  {!selectedUser.deleted && (
                    <button
                      onClick={() => handleDelete(selectedUser.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Soft Delete
                    </button>
                  )}
                  <button
                    onClick={() => handleHardDelete(selectedUser.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Permanent Delete
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MEDIA PREVIEW MODAL */}
      {previewMedia && (
        <div
          className="fixed inset-0 !mt-0 z-[70] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewMedia(null)}
        >
          <div
            className="max-w-2xl w-full bg-white dark:bg-[#0F1624] rounded-2xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {previewMedia.authorName} • {previewMedia.mediaType}
              </span>
              <button
                onClick={() => setPreviewMedia(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[65vh]">
              {previewMedia.mediaType === "VIDEO" ? (
                <video src={previewMedia.resolvedUrl} controls autoPlay className="max-h-[65vh] w-full" />
              ) : (
                <img src={previewMedia.resolvedUrl} alt="Preview" className="max-h-[65vh] object-contain" />
              )}
            </div>
            {previewMedia.caption && (
              <p className="p-4 text-xs text-slate-700 dark:text-slate-300">{previewMedia.caption}</p>
            )}
          </div>
        </div>
      )}

      {/* BROADCAST AUDIENCE MODAL */}
      {broadcastModalOpen && (
        <div
          className="fixed inset-0 !mt-0 z-[70] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !sendingBroadcast && setBroadcastModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Megaphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Choose Broadcast Recipients
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Send to all active users or pick specific developers
                  </p>
                </div>
              </div>
              <button
                onClick={() => !sendingBroadcast && setBroadcastModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setBroadcastMode("all")}
                  className={`p-3 rounded-xl border text-left transition ${
                    broadcastMode === "all"
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                      : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white">All Active Users</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {eligibleBroadcastUsers.length} users will receive this
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setBroadcastMode("selective")}
                  className={`p-3 rounded-xl border text-left transition ${
                    broadcastMode === "selective"
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                      : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Selective Users</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {selectedBroadcastIds.length} selected manually
                  </p>
                </button>
              </div>

              {broadcastMode === "selective" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={broadcastUserSearch}
                        onChange={(e) => setBroadcastUserSearch(e.target.value)}
                        placeholder="Filter users by name or email..."
                        className="input-style py-1.5 !pl-9 text-xs w-full"
                      />
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedBroadcastIds(eligibleBroadcastUsers.map((u) => u.id))}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedBroadcastIds([])}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                    {filteredBroadcastUsers.map((u) => {
                      const checked = selectedBroadcastIds.includes(u.id);
                      return (
                        <div
                          key={u.id}
                          onClick={() => toggleBroadcastUser(u.id)}
                          className="flex items-center justify-between gap-3 p-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <img
                              src={getAvatarUrl(u)}
                              alt={u.name}
                              className="w-7 h-7 rounded-lg object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {u.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {u.email}
                              </p>
                            </div>
                          </div>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${BADGE_STYLES[u.badge] || BADGE_STYLES.NONE}`}>
                            {u.badge || "NONE"}
                          </span>
                        </div>
                      );
                    })}
                    {filteredBroadcastUsers.length === 0 && (
                      <p className="p-4 text-center text-xs text-slate-400">No active users found.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/40">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Sending to{" "}
                <span className="text-indigo-600 dark:text-indigo-400 font-bold">
                  {broadcastMode === "all" ? eligibleBroadcastUsers.length : selectedBroadcastIds.length}
                </span>{" "}
                user(s)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={sendingBroadcast}
                  onClick={() => setBroadcastModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    sendingBroadcast ||
                    (broadcastMode === "selective" && selectedBroadcastIds.length === 0)
                  }
                  onClick={confirmSendBroadcast}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sendingBroadcast ? "Sending..." : "Confirm & Send"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmText={confirmState?.confirmText}
        variant={confirmState?.variant}
        icon={confirmState?.icon}
        loading={confirmLoading}
        onCancel={() => !confirmLoading && setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState?.action) return;
          setConfirmLoading(true);
          try {
            await confirmState.action();
          } finally {
            setConfirmLoading(false);
            setConfirmState(null);
          }
        }}
      />
    </div>
  );
}

function KpiCard({ icon: Icon, iconColor, label, value, sub, accent, onClick }) {
  return (
    <div
      onClick={onClick}
      className={`rounded-2xl p-4 bg-gradient-to-br ${accent} bg-white dark:bg-[#0F1624] border shadow-sm transition ${
        onClick ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-md" : ""
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</span>
        <div className="w-8 h-8 rounded-xl bg-white/80 dark:bg-slate-800/80 flex items-center justify-center">
          <Icon className={`w-4 h-4 ${iconColor}`} />
        </div>
      </div>
      <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">{value ?? 0}</p>
      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">{sub}</p>
    </div>
  );
}

function LegendPill({ color, label, count, pct }) {
  return (
    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
        <span className={`w-2 h-2 rounded-full ${color}`} />
        <span>{label}</span>
      </div>
      <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">
        {count} <span className="text-[11px] font-normal text-slate-400">({pct}%)</span>
      </p>
    </div>
  );
}

export default AdminDashboard;
