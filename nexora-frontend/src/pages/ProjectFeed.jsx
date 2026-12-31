import { useEffect, useState } from "react";
import API, { resolveImageUrl } from "../services/api";
import { useNavigate, useSearchParams } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { useToast } from "../context/ToastContext";
import { NexoraIcon } from "../components/NexoraLogo";
import ConfirmModal from "../components/ConfirmModal";
import PullToRefresh from "../components/PullToRefresh";
import { parseUtcDate } from "../utils/dateUtils";
import {
  Bookmark,
  Calendar,
  Check,
  Edit3,
  ExternalLink,
  Heart,
  Loader2,
  MessageCircle,
  MessageSquare,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";

const QUICK_TECH_FILTERS = ["React", "Java", "Spring Boot", "Python", "Node.js", "Docker"];

function GithubIcon({ className = "w-4 h-4" }) {
  return (
    <svg className={`${className} fill-current`} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  );
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = parseUtcDate(dateStr);
  if (!d || Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function ProjectFeed() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTech = searchParams.get("tech") || "";

  const [projects, setProjects] = useState([]);
  const [comments, setComments] = useState({});
  const [commentsOpen, setCommentsOpen] = useState({});
  const [commentsLoading, setCommentsLoading] = useState({});
  const [newComments, setNewComments] = useState({});
  const [replyOpen, setReplyOpen] = useState({});
  const [replyText, setReplyText] = useState({});

  const [tab, setTab] = useState("all"); // "all" | "saved"
  const [search, setSearch] = useState("");
  const [tech, setTech] = useState(initialTech);
  const [sort, setSort] = useState("latest");
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [deleteProjectId, setDeleteProjectId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const navigate = useNavigate();
  const { showToast } = useToast();

  const token = localStorage.getItem("token");
  let loggedInUserEmail = null;
  if (token) {
    try {
      loggedInUserEmail = jwtDecode(token).sub;
    } catch {
      loggedInUserEmail = null;
    }
  }

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      navigate("/");
      return;
    }
    fetchProjects(0, false);
  }, [tab, sort]);

  const fetchProjects = async (targetPage = 0, append = false, overrides = {}) => {
    try {
      setLoading(true);
      const qSearch = overrides.search !== undefined ? overrides.search : search;
      const qTech = overrides.tech !== undefined ? overrides.tech : tech;

      if (tab === "saved") {
        const res = await API.get("/projects/bookmarked");
        setProjects(res.data || []);
        setHasMore(false);
      } else {
        const res = await API.get("/projects/paged", {
          params: {
            search: qSearch || undefined,
            tech: qTech || undefined,
            sort,
            page: targetPage,
            size: 6,
          },
        });
        const items = res.data.content || [];
        setProjects((prev) => (append ? [...prev, ...items] : items));
        setPage(targetPage);
        setHasMore(targetPage + 1 < (res.data.totalPages || 0));
      }
    } catch (error) {
      showToast("Failed to load projects", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchProjects(0, false);
  };

  const applyTechFilter = (value) => {
    const nextTech = tech.toLowerCase() === value.toLowerCase() ? "" : value;
    setTech(nextTech);
    if (nextTech) {
      setSearchParams({ tech: nextTech });
    } else {
      setSearchParams({});
    }
    fetchProjects(0, false, { tech: nextTech });
  };

  const clearFilters = () => {
    setSearch("");
    setTech("");
    setSearchParams({});
    fetchProjects(0, false, { search: "", tech: "" });
  };

  const handleDelete = (projectId) => {
    setDeleteProjectId(projectId);
  };

  const confirmDelete = async () => {
    if (!deleteProjectId) return;
    setDeleting(true);
    try {
      await API.delete(`/projects/${deleteProjectId}`);
      setProjects((prev) => prev.filter((p) => p.id !== deleteProjectId));
      showToast("Project deleted", "success");
    } catch (err) {
      showToast(err.response?.data || "Delete failed", "error");
    } finally {
      setDeleting(false);
      setDeleteProjectId(null);
    }
  };

  const handleLikeToggle = async (project) => {
    try {
      if (project.likedByCurrentUser) {
        await API.delete(`/projects/${project.id}/like`);
        setProjects((prev) =>
          prev.map((p) =>
            p.id === project.id
              ? { ...p, likedByCurrentUser: false, likeCount: Math.max(0, p.likeCount - 1) }
              : p
          )
        );
      } else {
        await API.post(`/projects/${project.id}/like`);
        setProjects((prev) =>
          prev.map((p) =>
            p.id === project.id
              ? { ...p, likedByCurrentUser: true, likeCount: p.likeCount + 1 }
              : p
          )
        );
      }
    } catch (error) {
      showToast(error.response?.data || "Error updating like", "error");
    }
  };

  const handleBookmarkToggle = async (projectId) => {
    try {
      const res = await API.post(`/projects/${projectId}/bookmark`);
      const bookmarked = Boolean(res.data?.bookmarked);
      showToast(res.data?.message || "Bookmark updated", "success");
      if (tab === "saved" && !bookmarked) {
        setProjects((prev) => prev.filter((p) => p.id !== projectId));
      } else {
        setProjects((prev) =>
          prev.map((p) => (p.id === projectId ? { ...p, bookmarkedByCurrentUser: bookmarked } : p))
        );
      }
    } catch (err) {
      showToast(err.response?.data || "Bookmark failed", "error");
    }
  };

  const handleShareProject = async (projectId) => {
    const url = `${window.location.origin}/projects/${projectId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(projectId);
      showToast("Project link copied!", "success");
      setTimeout(() => setCopiedId((cur) => (cur === projectId ? null : cur)), 2000);
    } catch {
      showToast("Could not copy link", "error");
    }
  };

  const fetchComments = async (projectId) => {
    try {
      setCommentsLoading((prev) => ({ ...prev, [projectId]: true }));
      const res = await API.get(`/comments/${projectId}`);
      setComments((prev) => ({ ...prev, [projectId]: res.data || [] }));
    } catch (err) {
      console.error(err);
    } finally {
      setCommentsLoading((prev) => ({ ...prev, [projectId]: false }));
    }
  };

  const toggleComments = (projectId) => {
    const nextOpen = !commentsOpen[projectId];
    setCommentsOpen((prev) => ({ ...prev, [projectId]: nextOpen }));
    if (nextOpen && !comments[projectId]) {
      fetchComments(projectId);
    }
  };

  const handleAddComment = async (projectId) => {
    const text = newComments[projectId];
    if (!text || !text.trim()) return;
    try {
      await API.post(`/comments/${projectId}`, { content: text });
      setNewComments((prev) => ({ ...prev, [projectId]: "" }));
      fetchComments(projectId);
    } catch (err) {
      showToast(err.response?.data || "Failed to post comment", "error");
    }
  };

  const handleDeleteComment = async (commentId, projectId) => {
    try {
      await API.delete(`/comments/${commentId}`);
      fetchComments(projectId);
      showToast("Comment deleted", "success");
    } catch (err) {
      showToast(err.response?.data || "Delete failed", "error");
    }
  };

  const handleReply = async (projectId, parentId) => {
    const text = replyText[parentId];
    if (!text || !text.trim()) return;
    try {
      await API.post(`/comments/${projectId}`, {
        content: text,
        parentId: String(parentId),
      });
      setReplyText((prev) => ({ ...prev, [parentId]: "" }));
      setReplyOpen((prev) => ({ ...prev, [parentId]: false }));
      fetchComments(projectId);
    } catch (err) {
      showToast(err.response?.data || "Failed to reply", "error");
    }
  };

  const hasActiveFilters = Boolean(search.trim() || tech.trim());

  return (
    <PullToRefresh onRefresh={() => fetchProjects(0, false)}>
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-4 sm:py-8 px-3 sm:px-6 transition-colors duration-200 font-sans overflow-x-hidden">
      <div className="max-w-5xl mx-auto">
        {/* HEADER */}
        <div className="flex items-center justify-between gap-2.5 mb-4 sm:mb-6">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <NexoraIcon className="w-8 h-8 sm:w-9 sm:h-9 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                Project Feed
              </h2>
              <p className="text-[11px] sm:text-sm text-slate-500 dark:text-slate-400 truncate">
                Explore builds, save favorites, and collaborate
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/create-project")}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition shrink-0 touch-manipulation"
          >
            <Plus className="w-4 h-4" />
            <span>New Project</span>
          </button>
        </div>

        {/* TABS + SEARCH / FILTER / SORT */}
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 mb-5 sm:mb-6 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setTab("all")}
                className={`px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition whitespace-nowrap touch-manipulation ${
                  tab === "all"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                All Projects
              </button>
              <button
                type="button"
                onClick={() => setTab("saved")}
                className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition whitespace-nowrap touch-manipulation ${
                  tab === "saved"
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                <Bookmark className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Saved
              </button>
            </div>

            {tab === "all" && (
              <div className="inline-flex items-center gap-1.5 shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 hidden sm:block" />
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 outline-none"
                >
                  <option value="latest">Latest</option>
                  <option value="likes">Most Liked</option>
                </select>
              </div>
            )}
          </div>

          {tab === "all" && (
            <>
              <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-6 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search by title, description, or tech..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="input-style py-2 !pl-9 text-sm"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Filter tech (e.g. React, Java)"
                  value={tech}
                  onChange={(e) => setTech(e.target.value)}
                  className="sm:col-span-4 input-style py-2 text-sm"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl py-2 text-sm font-semibold transition"
                >
                  Search
                </button>
              </form>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1 shrink-0">
                  Popular:
                </span>
                {QUICK_TECH_FILTERS.map((chip) => {
                  const active = tech.toLowerCase() === chip.toLowerCase();
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => applyTechFilter(chip)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition shrink-0 touch-manipulation ${
                        active
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:text-indigo-600 dark:hover:text-indigo-400"
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition shrink-0 sm:ml-auto"
                  >
                    <X className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* FEED LIST / SKELETON / EMPTY */}
        {loading && projects.length === 0 ? (
          <ProjectFeedSkeleton />
        ) : projects.length === 0 ? (
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              {tab === "saved" ? "No saved projects yet." : "No projects match your filters."}
            </p>
            {hasActiveFilters && tab === "all" && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-3 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-5 sm:gap-6">
            {projects.map((project) => {
              const isCommentsVisible = Boolean(commentsOpen[project.id]);
              const projectComments = comments[project.id] || [];
              const publishedDate = formatDate(project.createdAt);

              return (
                <div
                  key={project.id}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 transition-all duration-200 hover:shadow-md"
                >
                  {project.image && (
                    <div
                      onClick={() => navigate(`/projects/${project.id}`)}
                      className="w-full bg-slate-100 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden mb-4 flex items-center justify-center cursor-pointer"
                    >
                      <img
                        src={resolveImageUrl(project.image)}
                        alt={project.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full max-h-[300px] sm:max-h-[380px] object-contain mx-auto"
                      />
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-2 sm:gap-3">
                    <h3
                      onClick={() => navigate(`/projects/${project.id}`)}
                      className="flex-1 min-w-0 break-words text-base sm:text-xl md:text-2xl font-bold text-slate-900 dark:text-white cursor-pointer hover:text-indigo-500 transition"
                    >
                      {project.title}
                    </h3>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleShareProject(project.id)}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        title="Share project link"
                      >
                        {copiedId === project.id ? (
                          <Check className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Share2 className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleBookmarkToggle(project.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition ${
                          project.bookmarkedByCurrentUser
                            ? "bg-amber-500 text-slate-950 border-amber-400"
                            : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <Bookmark className={`w-4 h-4 ${project.bookmarkedByCurrentUser ? "fill-current" : ""}`} />
                        {project.bookmarkedByCurrentUser ? "Saved" : "Save"}
                      </button>
                    </div>
                  </div>

                  <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 mt-2 leading-relaxed">
                    {project.description}
                  </p>

                  <div className="flex flex-wrap gap-2 mt-3 sm:mt-4">
                    {project.techStack?.split(",").map((t, i) => {
                      const trimmed = t.trim();
                      if (!trimmed) return null;
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => applyTechFilter(trimmed)}
                          className="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-2.5 py-1 rounded-lg text-xs font-semibold hover:bg-indigo-500/20 transition"
                        >
                          {trimmed}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <div
                      onClick={() => navigate(`/profile/${project.ownerId}`)}
                      className="inline-flex items-center gap-2 text-xs sm:text-sm cursor-pointer group"
                    >
                      {resolveImageUrl(project.ownerProfileImage) ? (
                        <img
                          src={resolveImageUrl(project.ownerProfileImage)}
                          alt={project.ownerName}
                          className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {project.ownerName?.charAt(0)?.toUpperCase()}
                        </div>
                      )}
                      <span className="font-medium text-slate-500 dark:text-slate-400">By</span>
                      <span className="text-indigo-600 dark:text-indigo-400 font-semibold group-hover:underline">
                        {project.ownerName}
                      </span>
                    </div>

                    {publishedDate && (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                        <Calendar className="w-3.5 h-3.5" />
                        {publishedDate}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mt-4 sm:mt-5 pt-3.5 sm:pt-4 border-t border-slate-200/80 dark:border-slate-800 gap-2.5 sm:gap-3">
                    <div className="flex flex-wrap items-center justify-start gap-1.5 sm:gap-2">
                      {project.githubLink && (
                        <a
                          href={project.githubLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-700 rounded-xl text-xs sm:text-sm font-medium transition touch-manipulation"
                        >
                          <GithubIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          GitHub
                        </a>
                      )}
                      {project.liveDemoLink && (
                        <a
                          href={project.liveDemoLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs sm:text-sm font-medium transition touch-manipulation"
                        >
                          <ExternalLink className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          Demo
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => navigate(`/chat/${project.ownerId}`)}
                        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-xl text-xs sm:text-sm font-semibold transition touch-manipulation"
                      >
                        <MessageSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        Message
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/projects/${project.id}`)}
                        className="px-2.5 sm:px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white rounded-xl text-xs sm:text-sm font-medium transition touch-manipulation"
                      >
                        Details
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 sm:gap-2">
                      {project.ownerEmail === loggedInUserEmail && (
                        <>
                          <button
                            type="button"
                            onClick={() => navigate(`/edit-project/${project.id}`)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs sm:text-sm font-semibold transition"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(project.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs sm:text-sm font-semibold transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleComments(project.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition ${
                          isCommentsVisible
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <MessageCircle className="w-4 h-4" />
                        Comments{comments[project.id] ? ` (${comments[project.id].length})` : ""}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleLikeToggle(project)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                          project.likedByCurrentUser
                            ? "bg-rose-600 text-white"
                            : "bg-rose-500/10 text-rose-500 border border-rose-500/30 hover:bg-rose-500/20"
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${project.likedByCurrentUser ? "fill-current" : ""}`} />
                        {project.likeCount}
                      </button>
                    </div>
                  </div>

                  {/* COLLAPSIBLE COMMENTS */}
                  {isCommentsVisible && (
                    <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          placeholder="Write a comment..."
                          value={newComments[project.id] || ""}
                          onChange={(e) =>
                            setNewComments((prev) => ({
                              ...prev,
                              [project.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddComment(project.id);
                            }
                          }}
                          className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddComment(project.id)}
                          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold transition"
                        >
                          Post
                        </button>
                      </div>

                      {commentsLoading[project.id] ? (
                        <div className="flex items-center gap-2 text-xs text-slate-400 py-3">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Loading comments...
                        </div>
                      ) : projectComments.length === 0 ? (
                        <p className="text-xs text-slate-400 py-3">No comments yet. Be the first!</p>
                      ) : (
                        <div className="mt-4 space-y-3">
                          {projectComments
                            .filter((c) => !c.parentId)
                            .map((c) => {
                              const replies = projectComments.filter((r) => r.parentId === c.id);
                              return (
                                <div
                                  key={c.id}
                                  className="text-xs sm:text-sm bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl"
                                >
                                  <div className="flex flex-col sm:flex-row justify-between gap-2">
                                    <span className="text-slate-800 dark:text-white">
                                      <strong className="text-indigo-600 dark:text-cyan-400">
                                        {c.username}:
                                      </strong>{" "}
                                      {c.content}
                                    </span>
                                    <div className="flex gap-3 text-xs shrink-0">
                                      {c.userEmail === loggedInUserEmail && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteComment(c.id, project.id)}
                                          className="text-rose-500 hover:underline"
                                        >
                                          Delete
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReplyOpen((prev) => ({
                                            ...prev,
                                            [c.id]: !prev[c.id],
                                          }))
                                        }
                                        className="text-indigo-500 hover:underline"
                                      >
                                        Reply
                                      </button>
                                    </div>
                                  </div>

                                  {replies.length > 0 && (
                                    <div className="mt-3 pl-4 border-l-2 border-slate-300 dark:border-slate-700 space-y-2">
                                      {replies.map((r) => (
                                        <div
                                          key={r.id}
                                          className="flex justify-between items-start gap-2 bg-white dark:bg-[#111827] p-2 rounded-lg"
                                        >
                                          <span className="dark:text-white text-xs sm:text-sm">
                                            <strong className="text-indigo-600 dark:text-cyan-400">
                                              {r.username}:
                                            </strong>{" "}
                                            {r.content}
                                          </span>
                                          {r.userEmail === loggedInUserEmail && (
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteComment(r.id, project.id)}
                                              className="text-rose-500 hover:underline text-xs shrink-0"
                                            >
                                              Delete
                                            </button>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {replyOpen[c.id] && (
                                    <div className="mt-3 pl-3 border-l-2 border-indigo-500 flex gap-2">
                                      <input
                                        type="text"
                                        placeholder="Write a reply..."
                                        value={replyText[c.id] || ""}
                                        onChange={(e) =>
                                          setReplyText((prev) => ({
                                            ...prev,
                                            [c.id]: e.target.value,
                                          }))
                                        }
                                        onKeyDown={(e) => {
                                          if (e.key === "Enter") {
                                            e.preventDefault();
                                            handleReply(project.id, c.id);
                                          }
                                        }}
                                        className="flex-1 p-2 text-xs sm:text-sm rounded-lg bg-white dark:bg-[#111827] dark:text-white border border-slate-200 dark:border-slate-700"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleReply(project.id, c.id)}
                                        className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold"
                                      >
                                        Send
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {hasMore && (
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={() => fetchProjects(page + 1, true)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition disabled:opacity-50"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? "Loading..." : "Load More Projects"}
            </button>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteProjectId)}
        title="Delete Project?"
        message="Are you sure you want to delete this project? This action cannot be undone."
        confirmText="Delete Project"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => !deleting && setDeleteProjectId(null)}
      />
    </div>
    </PullToRefresh>
  );
}

function ProjectFeedSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div className="h-44 bg-slate-200 dark:bg-slate-800 rounded-xl" />
          <div className="h-6 w-2/3 bg-slate-200 dark:bg-slate-800 rounded-lg" />
          <div className="h-4 w-full bg-slate-100 dark:bg-slate-800/70 rounded-lg" />
          <div className="flex gap-2">
            <div className="h-6 w-16 bg-slate-100 dark:bg-slate-800/70 rounded-lg" />
            <div className="h-6 w-20 bg-slate-100 dark:bg-slate-800/70 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default ProjectFeed;
