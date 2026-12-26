import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import API, { resolveImageUrl } from "../services/api";
import {
  GAMES_CATALOG,
  MULTIPLAYER_GAMES_CATALOG,
  PARTY_GAMES_CATALOG,
} from "../pages/games/gamesCatalog";
import {
  Activity,
  Bell,
  FolderKanban,
  Gamepad2,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  MessageSquare,
  PlusCircle,
  Search,
  Trophy,
  User as UserIcon,
  Users,
  X,
} from "lucide-react";

export default function CommandPalette({ open, onClose, userId }) {
  const navigate = useNavigate();
  const inputRef = useRef(null);

  const [query, setQuery] = useState("");
  const [projects, setProjects] = useState([]);
  const [developers, setDevelopers] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);

  const quickPages = useMemo(
    () => [
      { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
      { label: "Project Feed", path: "/projects", icon: FolderKanban },
      { label: "Create Project", path: "/create-project", icon: PlusCircle },
      { label: "Posts & Reels", path: "/posts", icon: ImageIcon },
      { label: "Activity Feed", path: "/activity", icon: Activity },
      { label: "Developers", path: "/suggested", icon: Users },
      { label: "Leaderboard", path: "/leaderboard", icon: Trophy },
      { label: "Messages", path: "/chat", icon: MessageSquare },
      { label: "Dev Arcade (Games)", path: "/games", icon: Gamepad2 },
      { label: "Notifications", path: "/notifications", icon: Bell },
      ...(userId ? [{ label: "My Profile", path: `/profile/${userId}`, icon: UserIcon }] : []),
    ],
    [userId]
  );

  const allGames = useMemo(
    () => [
      ...GAMES_CATALOG.map((g) => ({ ...g, path: `/games/${g.slug}` })),
      ...MULTIPLAYER_GAMES_CATALOG.map((g) => ({ ...g, path: `/games/lobby/${g.slug}` })),
      ...PARTY_GAMES_CATALOG.map((g) => ({ ...g, path: `/games/party-lobby/${g.slug}` })),
    ],
    []
  );

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    setTimeout(() => inputRef.current?.focus(), 30);

    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setProjects([]);
      setDevelopers([]);
      setPosts([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const [projRes, usersRes, postsRes] = await Promise.all([
          API.get("/projects/paged", {
            params: { search: trimmed, page: 0, size: 5 },
          }).catch(() => ({ data: { content: [] } })),
          API.get("/users/all").catch(() => ({ data: [] })),
          API.get("/posts?type=ALL").catch(() => ({ data: [] })),
        ]);
        if (cancelled) return;
        setProjects(projRes.data?.content || []);
        const qLower = trimmed.toLowerCase();
        setDevelopers(
          (usersRes.data || [])
            .filter((u) => (u.name || "").toLowerCase().includes(qLower))
            .slice(0, 5)
        );
        setPosts(
          (postsRes.data || [])
            .filter(
              (p) =>
                (p.caption || "").toLowerCase().includes(qLower) ||
                (p.authorName || "").toLowerCase().includes(qLower)
            )
            .slice(0, 4)
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  const qLower = query.trim().toLowerCase();
  const filteredPages = qLower
    ? quickPages.filter((p) => p.label.toLowerCase().includes(qLower))
    : quickPages;

  const filteredGames = qLower
    ? allGames.filter(
        (g) =>
          (g.title || "").toLowerCase().includes(qLower) ||
          (g.category || "").toLowerCase().includes(qLower)
      )
    : [];

  const go = (path) => {
    navigate(path);
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-5 h-5 text-indigo-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, projects, developers, posts, or games..."
            className="flex-1 bg-transparent text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
          />
          {loading && <Loader2 className="w-4 h-4 animate-spin text-indigo-500 shrink-0" />}
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[62vh] overflow-y-auto p-3 space-y-4">
          {/* Quick Pages */}
          {filteredPages.length > 0 && (
            <div>
              <p className="px-2 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Pages
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {filteredPages.map((page) => {
                  const Icon = page.icon;
                  return (
                    <button
                      key={page.path}
                      type="button"
                      onClick={() => go(page.path)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 dark:hover:text-indigo-400 transition text-left"
                    >
                      <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="truncate">{page.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Developers */}
          {developers.length > 0 && (
            <div>
              <p className="px-2 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Developers
              </p>
              <div className="space-y-1">
                {developers.map((dev) => {
                  const avatar = resolveImageUrl(dev.profileImage);
                  return (
                    <button
                      key={dev.id}
                      type="button"
                      onClick={() => go(`/profile/${dev.id}`)}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {avatar ? (
                          <img
                            src={avatar}
                            alt={dev.name}
                            className="w-7 h-7 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {dev.name?.charAt(0)?.toUpperCase()}
                          </div>
                        )}
                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                          {dev.name}
                        </span>
                      </div>
                      <span className="text-xs text-indigo-500 font-semibold shrink-0">
                        Profile →
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Projects */}
          {projects.length > 0 && (
            <div>
              <p className="px-2 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Projects
              </p>
              <div className="space-y-1">
                {projects.map((project) => (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => go(`/projects/${project.id}`)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FolderKanban className="w-4 h-4 text-indigo-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {project.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {project.techStack}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-400 shrink-0">by {project.ownerName}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Posts */}
          {posts.length > 0 && (
            <div>
              <p className="px-2 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Posts & Reels
              </p>
              <div className="space-y-1">
                {posts.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => go(`/posts#post-${post.id}`)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ImageIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span className="font-medium text-slate-900 dark:text-white truncate">
                        {post.caption || `${post.authorName}'s ${post.mediaType}`}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400 shrink-0">by {post.authorName}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Games */}
          {filteredGames.length > 0 && (
            <div>
              <p className="px-2 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Games
              </p>
              <div className="space-y-1">
                {filteredGames.map((game) => (
                  <button
                    key={game.slug}
                    type="button"
                    onClick={() => go(game.path)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Gamepad2 className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {game.title}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400 shrink-0">{game.category}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {qLower.length >= 2 &&
            !loading &&
            filteredPages.length === 0 &&
            projects.length === 0 &&
            developers.length === 0 &&
            posts.length === 0 &&
            filteredGames.length === 0 && (
              <p className="text-center text-xs sm:text-sm text-slate-400 py-6">
                No matching pages, projects, developers, posts, or games found.
              </p>
            )}
        </div>

        {/* Footer Hint */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/70 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
          <span>Type 2+ characters to search developers, projects, posts & games</span>
          <span>ESC to close</span>
        </div>
      </div>
    </div>
  );
}
