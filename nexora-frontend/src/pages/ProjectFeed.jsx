import { useEffect, useState } from "react";
import API, { resolveImageUrl } from "../services/api";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { useToast } from "../context/ToastContext";
import { NexoraIcon } from "../components/NexoraLogo";
import ConfirmModal from "../components/ConfirmModal";

function ProjectFeed() {
  const [projects, setProjects] = useState([]);
  const [comments, setComments] = useState({});
  const [newComments, setNewComments] = useState({});
  const [replyOpen, setReplyOpen] = useState({});
  const [replyText, setReplyText] = useState({});

  const [tab, setTab] = useState("all"); // "all" | "saved"
  const [search, setSearch] = useState("");
  const [tech, setTech] = useState("");
  const [sort, setSort] = useState("latest");
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deleteProjectId, setDeleteProjectId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const navigate = useNavigate();
  const { showToast } = useToast();

  const token = localStorage.getItem("token");
  let loggedInUserEmail = null;

  if (token) {
    const decoded = jwtDecode(token);
    loggedInUserEmail = decoded.sub;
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
        setProjects(res.data);
        setHasMore(false);
        res.data.forEach((p) => fetchComments(p.id));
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
        items.forEach((p) => fetchComments(p.id));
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

  const fetchComments = async (projectId) => {
    try {
      const res = await API.get(`/comments/${projectId}`);
      setComments((prev) => ({ ...prev, [projectId]: res.data }));
    } catch (err) {
      console.error(err);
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

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 sm:py-8 px-4 sm:px-6 transition-colors duration-200 font-sans">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <NexoraIcon className="w-9 h-9" />
            <div>
              <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight">
                Project Feed
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Explore builds, save favorites, and collaborate with developers
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate("/create-project")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold shadow-sm transition shrink-0"
          >
            <span>+</span> New Project
          </button>
        </div>

        {/* TABS + SEARCH / FILTER / SORT */}
        <div className="bg-white dark:bg-[#111827] border border-gray-200 dark:border-slate-800 rounded-xl p-4 mb-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                onClick={() => setTab("all")}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${
                  tab === "all"
                    ? "bg-cyan-500 text-black"
                    : "bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-gray-300"
                }`}
              >
                All Projects
              </button>
              <button
                onClick={() => setTab("saved")}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${
                  tab === "saved"
                    ? "bg-amber-500 text-black"
                    : "bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-gray-300"
                }`}
              >
                🔖 Saved
              </button>
            </div>

            {tab === "all" && (
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="px-3 py-1.5 rounded-lg text-sm bg-gray-100 dark:bg-slate-800 text-gray-800 dark:text-white border border-gray-200 dark:border-slate-700"
              >
                <option value="latest">Sort: Latest</option>
                <option value="likes">Sort: Most Liked</option>
              </select>
            )}
          </div>

          {tab === "all" && (
            <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                placeholder="Search by title, description, or tech..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="sm:col-span-6 input-style py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Filter tech (e.g. React, Java)"
                value={tech}
                onChange={(e) => setTech(e.target.value)}
                className="sm:col-span-4 input-style py-2 text-sm"
              />
              <button
                type="submit"
                className="sm:col-span-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg py-2 text-sm font-medium transition"
              >
                Search
              </button>
            </form>
          )}
        </div>

        {projects.length === 0 && !loading ? (
          <p className="text-center text-sm sm:text-base text-gray-500 dark:text-slate-400">
            {tab === "saved" ? "No saved projects yet." : "No projects available."}
          </p>
        ) : (
          <div className="grid gap-5 sm:gap-6 md:gap-8">
            {projects.map((project) => (
              <div
                key={project.id}
                className="bg-white dark:bg-[#111827] border border-gray-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 md:p-6 transition-all duration-300 hover:shadow-lg"
              >
                {project.image && (
                  <div
                    onClick={() => navigate(`/projects/${project.id}`)}
                    className="w-full bg-slate-100 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden mb-4 flex items-center justify-center cursor-pointer"
                  >
                    <img
                      src={resolveImageUrl(project.image)}
                      alt={project.title}
                      className="w-full max-h-[300px] sm:max-h-[380px] md:max-h-[420px] object-contain mx-auto"
                    />
                  </div>
                )}

                <div className="flex items-start justify-between gap-3">
                  <h3
                    onClick={() => navigate(`/projects/${project.id}`)}
                    className="text-lg sm:text-xl md:text-2xl font-semibold text-gray-800 dark:text-white cursor-pointer hover:text-cyan-500 transition"
                  >
                    {project.title}
                  </h3>

                  <button
                    onClick={() => handleBookmarkToggle(project.id)}
                    className={`px-3 py-1 rounded-lg text-xs sm:text-sm font-medium border shrink-0 transition ${
                      project.bookmarkedByCurrentUser
                        ? "bg-amber-500 text-black border-amber-400"
                        : "border-gray-300 dark:border-slate-700 text-gray-600 dark:text-gray-300"
                    }`}
                  >
                    {project.bookmarkedByCurrentUser ? "🔖 Saved" : "🔖 Save"}
                  </button>
                </div>

                <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 mt-2">
                  {project.description}
                </p>

                <div className="flex flex-wrap gap-2 mt-3 sm:mt-4">
                  {project.techStack?.split(",").map((t, i) => (
                    <span
                      key={i}
                      onClick={() => {
                        setTech(t.trim());
                        fetchProjects(0, false, { tech: t.trim() });
                      }}
                      className="bg-gray-200 dark:bg-slate-800 text-gray-700 dark:text-white px-2.5 sm:px-3 py-1 rounded-full text-xs sm:text-sm cursor-pointer hover:opacity-80"
                    >
                      {t.trim()}
                    </span>
                  ))}
                </div>

                <div
                  onClick={() => navigate(`/profile/${project.ownerId}`)}
                  className="mt-3 sm:mt-4 inline-flex items-center gap-2 text-xs sm:text-sm cursor-pointer group"
                >
                  {resolveImageUrl(project.ownerProfileImage) ? (
                    <img
                      src={resolveImageUrl(project.ownerProfileImage)}
                      alt={project.ownerName}
                      className="w-6 h-6 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      {project.ownerName?.charAt(0)?.toUpperCase()}
                    </div>
                  )}
                  <span className="font-semibold text-gray-700 dark:text-slate-300">By</span>
                  <span className="text-cyan-600 dark:text-cyan-400 font-semibold group-hover:underline">
                    {project.ownerName}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row justify-between items-center mt-4 sm:mt-6 pt-4 sm:pt-6 border-t dark:border-slate-800 gap-3">
                  <div className="flex flex-wrap justify-center sm:justify-start gap-2 sm:gap-3">
                    {project.githubLink && (
                      <a
                        href={project.githubLink}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 sm:px-4 py-2 bg-slate-800 text-white rounded-lg text-xs sm:text-sm"
                      >
                        🐙 GitHub
                      </a>
                    )}
                    {project.liveDemoLink && (
                      <a
                        href={project.liveDemoLink}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 sm:px-4 py-2 bg-teal-500 text-white rounded-lg text-xs sm:text-sm"
                      >
                        🌐 Demo
                      </a>
                    )}
                    <button
                      onClick={() => navigate(`/chat/${project.ownerId}`)}
                      className="px-3 sm:px-4 py-2 bg-cyan-500 text-black rounded-lg text-xs sm:text-sm"
                    >
                      💬 Message
                    </button>
                    <button
                      onClick={() => navigate(`/projects/${project.id}`)}
                      className="px-3 sm:px-4 py-2 bg-gray-200 dark:bg-slate-800 text-gray-800 dark:text-white rounded-lg text-xs sm:text-sm"
                    >
                      Details
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2">
                    {project.ownerEmail === loggedInUserEmail && (
                      <>
                        <button
                          onClick={() => navigate(`/edit-project/${project.id}`)}
                          className="px-3 py-2 bg-yellow-500 text-black rounded-lg text-xs sm:text-sm"
                        >
                          ✏️ Edit
                        </button>
                        <button
                          onClick={() => handleDelete(project.id)}
                          className="px-3 py-2 bg-red-600 text-white rounded-lg text-xs sm:text-sm"
                        >
                          🗑 Delete
                        </button>
                      </>
                    )}

                    <button
                      onClick={() => handleLikeToggle(project)}
                      className={`px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition ${
                        project.likedByCurrentUser
                          ? "bg-rose-600 text-white"
                          : "bg-red-500 text-white"
                      }`}
                    >
                      {project.likedByCurrentUser ? "❤️ Liked" : "🤍 Like"} ({project.likeCount})
                    </button>
                  </div>
                </div>

                {/* COMMENTS */}
                <div className="mt-6 sm:mt-8 pt-4 sm:pt-6 border-t dark:border-slate-800">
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
                      className="flex-1 p-2 rounded-lg bg-gray-100 dark:bg-[#1f2937] dark:text-white text-sm"
                    />
                    <button
                      onClick={() => handleAddComment(project.id)}
                      className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm"
                    >
                      Post
                    </button>
                  </div>

                  <div className="mt-4 space-y-3">
                    {(comments[project.id] || [])
                      .filter((c) => !c.parentId)
                      .map((c) => {
                        const replies = (comments[project.id] || []).filter(
                          (r) => r.parentId === c.id
                        );
                        return (
                          <div
                            key={c.id}
                            className="text-xs sm:text-sm bg-gray-50 dark:bg-[#1f2937]/50 p-3 rounded-lg"
                          >
                            <div className="flex flex-col sm:flex-row justify-between gap-2">
                              <span className="text-slate-800 dark:text-white">
                                <strong className="text-indigo-600 dark:text-cyan-400">
                                  {c.username}:
                                </strong>{" "}
                                {c.content}
                              </span>
                              <div className="flex gap-3 text-xs">
                                {c.userEmail === loggedInUserEmail && (
                                  <button
                                    onClick={() => handleDeleteComment(c.id, project.id)}
                                    className="text-red-500 hover:underline"
                                  >
                                    Delete
                                  </button>
                                )}
                                <button
                                  onClick={() =>
                                    setReplyOpen((prev) => ({
                                      ...prev,
                                      [c.id]: !prev[c.id],
                                    }))
                                  }
                                  className="text-blue-500 hover:underline"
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
                                    className="flex justify-between items-start gap-2 bg-white/70 dark:bg-[#111827]/70 p-2 rounded-md"
                                  >
                                    <span className="dark:text-white text-xs sm:text-sm">
                                      <strong className="text-cyan-600 dark:text-cyan-400">
                                        {r.username}:
                                      </strong>{" "}
                                      {r.content}
                                    </span>
                                    {r.userEmail === loggedInUserEmail && (
                                      <button
                                        onClick={() => handleDeleteComment(r.id, project.id)}
                                        className="text-red-500 hover:underline text-xs shrink-0"
                                      >
                                        Delete
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {replyOpen[c.id] && (
                              <div className="mt-3 pl-3 border-l-2 border-cyan-500 flex gap-2">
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
                                  className="flex-1 p-2 text-xs sm:text-sm rounded bg-white dark:bg-[#111827] dark:text-white border border-gray-200 dark:border-slate-700"
                                />
                                <button
                                  onClick={() => handleReply(project.id, c.id)}
                                  className="px-3 py-1.5 bg-purple-600 text-white rounded text-xs font-bold"
                                >
                                  SEND
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {hasMore && (
          <div className="mt-8 text-center">
            <button
              onClick={() => fetchProjects(page + 1, true)}
              disabled={loading}
              className="px-6 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-black font-semibold rounded-xl transition disabled:opacity-50"
            >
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
  );
}

export default ProjectFeed;
