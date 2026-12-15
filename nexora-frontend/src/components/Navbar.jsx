import { useContext, useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import SockJS from "sockjs-client";
import { Client } from "@stomp/stompjs";
import API, { resolveImageUrl } from "../services/api";
import { ThemeContext } from "../context/ThemeContext";
import NexoraLogo from "./NexoraLogo";
import { InstallAppModal, usePwaInstall } from "./InstallAppModal";

const WS_URL = import.meta.env.VITE_WS_URL || "http://localhost:8080/ws";

function NavIcon({ name }) {
  const cls = "w-5 h-5 shrink-0";
  switch (name) {
    case "dashboard":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      );
    case "projects":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
        </svg>
      );
    case "create":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      );
    case "activity":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
      );
    case "developers":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "leaderboard":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 21h8M12 17v4M7 4h10v6a5 5 0 0 1-10 0V4z" />
          <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" />
        </svg>
      );
    case "chat":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case "notifications":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
    case "games":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="6" width="20" height="12" rx="4" />
          <path d="M6 12h4M8 10v4" />
          <circle cx="15.5" cy="11" r="1" fill="currentColor" stroke="none" />
          <circle cx="17.5" cy="13" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "posts":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <path d="m21 15-5-5L5 21" />
        </svg>
      );
    case "profile":
    default:
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      );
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { isStandalone, showGuide, setShowGuide, triggerInstall } = usePwaInstall();

  const { darkMode, toggleTheme } = useContext(ThemeContext);
  const navigate = useNavigate();
  const location = useLocation();
  const token = localStorage.getItem("token");
  const userId = userProfile?.id || null;

  useEffect(() => {
    loadNavbarData();
  }, [location.pathname, token]);

  const refreshMsgCount = () => {
    if (!localStorage.getItem("token")) return;
    API.get("/chat/summary")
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
      API.get("/notifications/unread-count")
        .then((res) => setUnreadCount(res.data))
        .catch(() => {});
    };
    window.addEventListener("notificationsUpdated", refreshCount);
    window.addEventListener("messagesUpdated", refreshMsgCount);
    const refreshProfile = () => loadNavbarData();
    window.addEventListener("profileUpdated", refreshProfile);
    return () => {
      window.removeEventListener("notificationsUpdated", refreshCount);
      window.removeEventListener("messagesUpdated", refreshMsgCount);
      window.removeEventListener("profileUpdated", refreshProfile);
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    const client = new Client({
      webSocketFactory: () => new SockJS(`${WS_URL}?userId=${userId}`),
      reconnectDelay: 5000,
      onConnect: () => {
        client.subscribe(`/topic/notifications/${userId}`, () => {
          setUnreadCount((prev) => prev + 1);
        });
        client.subscribe(`/topic/private/${userId}`, (frame) => {
          try {
            const msg = JSON.parse(frame.body);
            if (msg.senderId !== userId) {
              setUnreadMsgCount((prev) => prev + 1);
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
            ✕
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label="Toggle sidebar"
          >
            {collapsed ? "»" : "«"}
          </button>
        )}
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
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  ⚡ {userProfile.devScore} • {userProfile.badge}
                </p>
              </div>
            )}
          </div>
        )}

        <button
          onClick={logout}
          title={isMini ? "Logout" : undefined}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold text-red-600 dark:text-red-400 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 transition"
        >
          <span>⎋</span>
          {!isMini && <span>Logout</span>}
        </button>
      </div>
    </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#090D16] transition-colors">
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
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          collapsed ? "lg:pl-20" : "lg:pl-64"
        }`}
      >
        {/* TOP HEADER BAR */}
        <header className="h-16 sticky top-0 z-30 bg-white/85 dark:bg-[#0F1624]/85 backdrop-blur-xl border-b border-slate-200/90 dark:border-slate-800/90 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation"
            >
              ☰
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
                <span>📲</span>
                <span className="hidden sm:inline">Get App</span>
              </button>
            )}

            <button
              onClick={() => navigate("/notifications")}
              className="relative p-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
              title="Notifications"
            >
              🔔
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold px-1.5 rounded-full">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Single Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition text-sm"
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label="Toggle theme"
            >
              {darkMode ? "☀️" : "🌙"}
            </button>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main className="flex-1 min-w-0 min-h-[calc(100dvh-64px)] pb-20 sm:pb-0">{children}</main>

        <InstallAppModal open={showGuide} onClose={() => setShowGuide(false)} />

        {/* MOBILE BOTTOM NAVIGATION BAR */}
        <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0F1624]/95 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800 px-2 py-1.5 flex items-center justify-around">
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
                className={`relative flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-bold transition touch-manipulation ${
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
    </div>
  );
}

export default Navbar;
