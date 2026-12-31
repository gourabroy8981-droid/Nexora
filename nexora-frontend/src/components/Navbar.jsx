import { useContext, useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import SockJS from "sockjs-client";
import { Client } from "@stomp/stompjs";
import {
  LayoutDashboard,
  FolderKanban,
  PlusCircle,
  Activity,
  Users,
  Trophy,
  MessageSquare,
  Bell,
  Gamepad2,
  Image as ImageIcon,
  User as UserIcon,
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
  ChevronsLeft,
  ChevronsRight,
  Smartphone,
  Zap,
  Search,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  isSoundMuted,
  playMessageSound,
  playNotificationSound,
  requestNotificationPermission,
  setSoundMuted,
  showSystemNotification,
  updateAppBadge,
} from "../utils/soundAndNotify";
import API, { resolveImageUrl } from "../services/api";
import { ThemeContext } from "../context/ThemeContext";
import NexoraLogo from "./NexoraLogo";
import ConfirmModal from "./ConfirmModal";
import CommandPalette from "./CommandPalette";
import { InstallAppModal, usePwaInstall } from "./InstallAppModal";

const WS_URL = import.meta.env.VITE_WS_URL || "http://localhost:8080/ws";

function NavIcon({ name }) {
  const cls = "w-5 h-5 shrink-0";
  switch (name) {
    case "dashboard":
      return <LayoutDashboard className={cls} />;
    case "projects":
      return <FolderKanban className={cls} />;
    case "create":
      return <PlusCircle className={cls} />;
    case "activity":
      return <Activity className={cls} />;
    case "developers":
      return <Users className={cls} />;
    case "leaderboard":
      return <Trophy className={cls} />;
    case "chat":
      return <MessageSquare className={cls} />;
    case "notifications":
      return <Bell className={cls} />;
    case "games":
      return <Gamepad2 className={cls} />;
    case "posts":
      return <ImageIcon className={cls} />;
    case "profile":
    default:
      return <UserIcon className={cls} />;
  }
}

function getPageTitle(pathname) {
  if (pathname === "/dashboard") return "Dashboard";
  if (pathname === "/projects") return "Project Feed";
  if (pathname === "/posts") return "Posts & Reels";
  if (pathname.startsWith("/projects/")) return "Project Details";
  if (pathname === "/create-project") return "Create Project";
  if (pathname.startsWith("/edit-project")) return "Edit Project";
  if (pathname === "/leaderboard") return "Leaderboard";
  if (pathname === "/activity") return "Activity Feed";
  if (pathname === "/suggested") return "Developers";
  if (pathname === "/games" || pathname.startsWith("/games/")) return "Dev Arcade";
  if (pathname.startsWith("/chat")) return "Messages";
  if (pathname === "/notifications") return "Notifications";
  if (pathname.startsWith("/profile")) return "Developer Profile";
  return "Nexora";
}

function Navbar({ children }) {
  const [userProfile, setUserProfile] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadMsgCount, setUnreadMsgCount] = useState(0);
  const [soundMuted, setSoundMutedState] = useState(() => isSoundMuted());
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const { isStandalone, showGuide, setShowGuide, triggerInstall } = usePwaInstall();

  const { darkMode, toggleTheme } = useContext(ThemeContext);
  const navigate = useNavigate();
  const location = useLocation();
  const pathnameRef = useRef(location.pathname);
  useEffect(() => {
    pathnameRef.current = location.pathname;
  }, [location.pathname]);
  const token = localStorage.getItem("token");
  const userId = userProfile?.id || null;

  useEffect(() => {
    loadNavbarData();
  }, [token]);

  const refreshMsgCount = () => {
    if (!localStorage.getItem("token")) return;
    API.get("/chat/summary", { skipCache: true })
      .then((res) => {
        const total = Object.values(res.data || {}).reduce(
          (sum, item) => sum + (item?.unreadCount || 0),
          0
        );
        setUnreadMsgCount(total);
      })
      .catch(() => {});
  };

  useEffect(() => {
    const refreshCount = () => {
      if (!localStorage.getItem("token")) return;
      API.get("/notifications/unread-count", { skipCache: true })
        .then((res) => setUnreadCount(res.data))
        .catch(() => {});
    };
    window.addEventListener("notificationsUpdated", refreshCount);
    window.addEventListener("messagesUpdated", refreshMsgCount);
    const refreshProfile = () => loadNavbarData();
    window.addEventListener("profileUpdated", refreshProfile);
    const onShortcut = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => {
      window.removeEventListener("notificationsUpdated", refreshCount);
      window.removeEventListener("messagesUpdated", refreshMsgCount);
      window.removeEventListener("profileUpdated", refreshProfile);
      window.removeEventListener("keydown", onShortcut);
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    const client = new Client({
      webSocketFactory: () => new SockJS(`${WS_URL}?userId=${userId}`),
      reconnectDelay: 5000,
      onConnect: () => {
        client.subscribe(`/topic/notifications/${userId}`, (frame) => {
          setUnreadCount((prev) => prev + 1);
          playNotificationSound();
          try {
            const payload = JSON.parse(frame.body || "{}");
            showSystemNotification({
              title: "Nexora Notification",
              body: payload?.message || "You have a new notification",
              tag: "nexora-notif",
              url: "/notifications",
            });
          } catch {
            showSystemNotification({
              title: "Nexora Notification",
              body: "You have a new notification",
              tag: "nexora-notif",
              url: "/notifications",
            });
          }
        });
        client.subscribe(`/topic/private/${userId}`, (frame) => {
          try {
            const msg = JSON.parse(frame.body);
            if (msg.seen === true && msg.content === null) return;
            if (msg.eventType === "EDIT" || msg.eventType === "DELETE_EVERYONE") return;
            if (msg.content?.startsWith("__CALL_LOG__|")) {
              refreshMsgCount();
              return;
            }
            if (Number(msg.senderId) !== Number(userId)) {
              const viewingSenderChat =
                pathnameRef.current === `/chat/${msg.senderId}` && !document.hidden;
              if (!viewingSenderChat) {
                setUnreadMsgCount((prev) => prev + 1);
              }
              playMessageSound();
              const preview = msg.content?.startsWith("__")
                ? "Sent a game invite"
                : msg.content || "Sent an attachment";
              showSystemNotification({
                title: msg.senderName || "New Message on Nexora",
                body: preview,
                tag: `nexora-msg-${msg.senderId}`,
                url: `/chat/${msg.senderId}`,
              });
            }
          } catch {
            // ignore
          }
        });
      },
    });
    client.activate();
    return () => client.deactivate();
  }, [userId]);

  useEffect(() => {
    updateAppBadge(unreadCount + unreadMsgCount);
  }, [unreadCount, unreadMsgCount]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "auto";
    return () => {
      document.body.style.overflow = "auto";
    };
  }, [mobileOpen]);

  const loadNavbarData = async () => {
    try {
      const currentToken = localStorage.getItem("token");
      if (!currentToken) {
        setUserProfile(null);
        setUnreadCount(0);
        setUnreadMsgCount(0);
        return;
      }

      const decoded = jwtDecode(currentToken);
      const email = decoded.sub;

      const [res, notif, chatSum] = await Promise.all([
        API.get("/users/email/" + email),
        API.get("/notifications/unread-count"),
        API.get("/chat/summary").catch(() => ({ data: {} })),
      ]);

      setUserProfile(res.data);
      setUnreadCount(notif.data);
      const totalMsgs = Object.values(chatSum.data || {}).reduce(
        (sum, item) => sum + (item?.unreadCount || 0),
        0
      );
      setUnreadMsgCount(totalMsgs);
    } catch (err) {
      console.log("Navbar error:", err);
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("userId");
    sessionStorage.removeItem("userId");
    setUserProfile(null);
    setUnreadCount(0);
    window.location.href = "/";
  };

  const navSections = [
    {
      label: "Workspace",
      items: [
        { label: "Dashboard", path: "/dashboard", icon: "dashboard" },
        { label: "Projects", path: "/projects", icon: "projects" },
        { label: "Posts & Reels", path: "/posts", icon: "posts" },
        { label: "Activity", path: "/activity", icon: "activity" },
      ],
    },
    {
      label: "Community",
      items: [
        { label: "Developers", path: "/suggested", icon: "developers" },
        { label: "Leaderboard", path: "/leaderboard", icon: "leaderboard" },
        { label: "Messages", path: "/chat", icon: "chat", matchPrefix: "/chat", badge: unreadMsgCount },
      ],
    },
    {
      label: "Playground",
      items: [
        { label: "Games", path: "/games", icon: "games", matchPrefix: "/games" },
      ],
    },
    {
      label: "Account",
      items: [
        ...(userId
          ? [{ label: "Profile", path: `/profile/${userId}`, icon: "profile", matchPrefix: "/profile" }]
          : []),
      ],
    },
  ];

  const isActiveItem = (item) => {
    if (item.matchPrefix) return location.pathname.startsWith(item.matchPrefix);
    if (item.path === "/projects") {
      return location.pathname === "/projects" || location.pathname.startsWith("/projects/");
    }
    return location.pathname === item.path;
  };

  const goTo = (path) => {
    navigate(path);
    setMobileOpen(false);
  };

  const renderSidebarBody = (isMobile = false) => {
    const isMini = collapsed && !isMobile;

    return (
    <div className="flex flex-col h-full bg-white dark:bg-[#0F1624] border-r border-slate-200/90 dark:border-slate-800/90 transition-colors">
      {/* Brand Header */}
      <div className={`h-16 flex items-center border-b border-slate-200/80 dark:border-slate-800/80 shrink-0 ${isMini ? "justify-center gap-1.5 px-2" : "justify-between px-4"}`}>
        <button
          onClick={() => goTo("/dashboard")}
          className="flex items-center text-left shrink-0"
          title="Nexora"
        >
          <NexoraLogo iconOnly={isMini} size={isMini ? "sm" : "md"} />
        </button>

        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 dark:text-slate-300"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Sidebar-Only Global Search */}
      <div className="px-3 pt-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            if (isMobile) setMobileOpen(false);
            setCommandOpen(true);
          }}
          title="Search Nexora (Ctrl+K)"
          className={`w-full flex items-center rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 hover:border-indigo-400 dark:hover:border-indigo-500/60 hover:text-slate-800 dark:hover:text-white transition text-xs font-medium ${
            isMini ? "justify-center p-2.5" : "justify-between px-3 py-2"
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Search className="w-4 h-4 shrink-0 text-indigo-500" />
            {!isMini && <span className="truncate">Search...</span>}
          </span>
          {!isMini && (
            <kbd className="px-1.5 py-0.5 text-[10px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-500 dark:text-slate-400 shrink-0">
              Ctrl K
            </kbd>
          )}
        </button>
      </div>

      {/* Navigation Sections (Sidebar-Only Scroll) */}
      <div className="flex-1 sidebar-scroll px-3 py-3 space-y-4">
        {navSections.map((section) => (
          <div key={section.label}>
            {!isMini && (
              <p className="px-3 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-500">
                {section.label}
              </p>
            )}
            <div className="space-y-1">
              {section.items.map((item) => {
                const active = isActiveItem(item);
                return (
                  <button
                    key={item.path}
                    onClick={() => goTo(item.path)}
                    title={isMini ? item.label : undefined}
                    className={`w-full flex items-center py-2.5 rounded-xl text-sm font-medium transition-all ${
                      isMini ? "justify-center px-2" : "justify-between px-3"
                    } ${
                      active
                        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30 font-semibold shadow-sm"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-white border border-transparent"
                    }`}
                  >
                    <span className={`flex items-center min-w-0 ${isMini ? "justify-center" : "gap-3"}`}>
                      <NavIcon name={item.icon} />
                      {!isMini && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </span>

                    {!isMini && item.badge > 0 && (
                      <span className="bg-red-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Bottom User Profile & Logout */}
      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80 shrink-0 space-y-2">
        {userProfile && (
          <div
            onClick={() => goTo(`/profile/${userProfile.id}`)}
            title={isMini ? `${userProfile.name} (Profile)` : undefined}
            className={`flex items-center rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 cursor-pointer hover:border-indigo-400 transition ${
              isMini ? "justify-center p-1.5" : "gap-3 p-2.5"
            }`}
          >
            <img
              src={
                resolveImageUrl(userProfile.profileImage) ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(userProfile.name)}&background=4f46e5&color=fff`
              }
              alt={userProfile.name}
              className="w-9 h-9 rounded-lg object-cover shrink-0"
            />
            {!isMini && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {userProfile.name}
                </p>
                <p className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  <Zap className="w-3 h-3 text-amber-500 shrink-0" />
                  <span>{userProfile.devScore} • {userProfile.badge}</span>
                </p>
              </div>
            )}
          </div>
        )}

        <button
          onClick={() => setLogoutModalOpen(true)}
          title={isMini ? "Logout" : undefined}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold text-red-600 dark:text-red-400 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 transition"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!isMini && <span>Logout</span>}
        </button>
      </div>
    </div>
    );
  };

  const isChatRoute = location.pathname.startsWith("/chat");

  return (
    <div
      className={`${
        isChatRoute ? "h-dvh overflow-hidden" : "min-h-screen"
      } flex bg-[#F8FAFC] dark:bg-[#090D16] transition-colors`}
    >
      {/* DESKTOP SIDEBAR */}
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 z-40 transition-all duration-200 ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* MOBILE / TABLET DRAWER */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}

      {/* MAIN WORKSPACE COLUMN */}
      <div
        className={`flex-1 flex flex-col min-w-0 ${
          isChatRoute ? "h-dvh overflow-hidden" : ""
        } transition-all duration-200 ${
          collapsed ? "lg:pl-20" : "lg:pl-64"
        }`}
      >
        {/* TOP HEADER BAR */}
        <header className="h-16 shrink-0 sticky top-0 z-30 bg-white/95 dark:bg-[#0F1624]/95 sm:backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800/90 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              {getPageTitle(location.pathname)}
            </h2>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {!isStandalone && (
              <button
                onClick={triggerInstall}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition"
                title="Install Nexora Mobile App"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Get App</span>
              </button>
            )}

            <button
              onClick={() => {
                const next = !soundMuted;
                setSoundMuted(next);
                setSoundMutedState(next);
                if (!next) requestNotificationPermission();
              }}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              title={soundMuted ? "Unmute Sounds & Enable System Alerts" : "Mute Sounds"}
              aria-label="Toggle notification sounds"
            >
              {soundMuted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4 text-emerald-500" />}
            </button>

            <button
              onClick={() => {
                requestNotificationPermission();
                navigate("/notifications");
              }}
              className="relative p-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold px-1.5 rounded-full">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Single Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main
          className={`flex-1 min-w-0 ${
            isChatRoute
              ? "min-h-0 pb-[58px] sm:pb-0 overflow-hidden"
              : "min-h-[calc(100dvh-64px)] pb-20 sm:pb-0"
          }`}
        >
          {children}
        </main>

        <InstallAppModal open={showGuide} onClose={() => setShowGuide(false)} />

        {/* MOBILE BOTTOM NAVIGATION BAR */}
        <nav
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          className="fixed bottom-0 left-0 right-0 min-h-[58px] z-30 flex sm:!hidden items-center justify-around bg-white dark:bg-[#0F1624] border-t border-slate-200 dark:border-slate-800 px-2 py-1"
        >
          {[
            { label: "Projects", path: "/projects", icon: "projects" },
            { label: "Posts", path: "/posts", icon: "posts" },
            { label: "Games", path: "/games", icon: "games", matchPrefix: "/games" },
            { label: "Chat", path: "/chat", icon: "chat", matchPrefix: "/chat", badge: unreadMsgCount },
            ...(userId
              ? [{ label: "Profile", path: `/profile/${userId}`, icon: "profile", matchPrefix: "/profile" }]
              : [{ label: "Home", path: "/dashboard", icon: "dashboard" }]),
          ].map((item) => {
            const active = isActiveItem(item);
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={`relative flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold transition touch-manipulation ${
                  active
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <NavIcon name={item.icon} />
                {item.badge > 0 && (
                  <span className="absolute top-0 right-1.5 bg-red-500 text-white text-[9px] font-bold px-1 rounded-full leading-tight">
                    {item.badge}
                  </span>
                )}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        userId={userId}
      />

      <ConfirmModal
        open={logoutModalOpen}
        title="Logout from Nexora?"
        message="Are you sure you want to sign out of your account?"
        confirmText="Logout"
        cancelText="Stay"
        variant="danger"
        icon={<LogOut className="w-5 h-5" />}
        onConfirm={logout}
        onCancel={() => setLogoutModalOpen(false)}
      />
    </div>
  );
}

export default Navbar;
