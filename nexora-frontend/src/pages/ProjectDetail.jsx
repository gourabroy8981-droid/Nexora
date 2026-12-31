import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import API, { resolveImageUrl } from "../services/api";
import { useToast } from "../context/ToastContext";
import ConfirmModal from "../components/ConfirmModal";
import { parseUtcDate } from "../utils/dateUtils";
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  Check,
  Edit3,
  ExternalLink,
  Heart,
  MessageCircle,
  MessageSquare,
  Share2,
  Trash2,
} from "lucide-react";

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

function ProjectDetail() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [project, setProject] = useState(null);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [replyOpen, setReplyOpen] = useState({});
  const [replyText, setReplyText] = useState({});
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);

  const token = localStorage.getItem("token");
  let loggedInUserEmail = null;
  if (token) {
    try {
      loggedInUserEmail = jwtDecode(token).sub;
    } catch {
      loggedInUserEmail = null;
    }
  }

  const fetchDetail = async () => {
    try {
      const [projRes, commRes] = await Promise.all([
        API.get(`/projects/${projectId}`),
        API.get(`/comments/${projectId}`),
      ]);
      setProject(projRes.data);
      setComments(commRes.data || []);
    } catch (err) {
      showToast("Failed to load project", "error");
      navigate("/projects");
    }
  };

  useEffect(() => {
    setProject(null);
    fetchDetail();
  }, [projectId]);

  const handleToggleLike = async () => {
    if (!project) return;
    try {
      if (project.likedByCurrentUser) {
        await API.delete(`/projects/${project.id}/like`);
      } else {
        await API.post(`/projects/${project.id}/like`);
      }
      fetchDetail();
    } catch (err) {
      showToast(err.response?.data || "Could not update like", "error");
    }
  };

  const handleToggleBookmark = async () => {
    if (!project) return;
    try {
      const res = await API.post(`/projects/${project.id}/bookmark`);
      showToast(res.data?.message || "Bookmark updated", "success");
      fetchDetail();
    } catch (err) {
      showToast(err.response?.data || "Failed to bookmark", "error");
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      showToast("Project link copied!", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Could not copy link", "error");
    }
  };

  const handleDeleteProject = () => {
    setDeleteModalOpen(true);
  };

  const confirmDeleteProject = async () => {
    setDeleting(true);
    try {
      await API.delete(`/projects/${project.id}`);
      showToast("Project deleted", "success");
      navigate("/projects");
    } catch (err) {
      showToast(err.response?.data || "Delete failed", "error");
    } finally {
      setDeleting(false);
      setDeleteModalOpen(false);
    }
  };

  const handleAddComment = async () => {
    if (!newComment.trim()) return;
    try {
      await API.post(`/comments/${projectId}`, { content: newComment });
      setNewComment("");
      fetchDetail();
    } catch (err) {
      showToast(err.response?.data || "Failed to post comment", "error");
    }
  };

  const handleReply = async (parentId) => {
    const text = replyText[parentId];
    if (!text || !text.trim()) return;
    try {
      await API.post(`/comments/${projectId}`, {
        content: text,
        parentId: String(parentId),
      });
      setReplyText((prev) => ({ ...prev, [parentId]: "" }));
      setReplyOpen((prev) => ({ ...prev, [parentId]: false }));
      fetchDetail();
    } catch (err) {
      showToast(err.response?.data || "Failed to post reply", "error");
    }
  };

  const handleDeleteComment = async (commentId) => {
    try {
      await API.delete(`/comments/${commentId}`);
      fetchDetail();
      showToast("Comment deleted", "success");
    } catch (err) {
      showToast(err.response?.data || "Delete failed", "error");
    }
  };

  if (!project) {
    return <ProjectDetailSkeleton />;
  }

  const publishedDate = formatDate(project.createdAt);
  const ownerAvatar = resolveImageUrl(project.ownerProfileImage);

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 px-4 sm:px-6 transition-colors">
      <div className="max-w-4xl mx-auto space-y-6">
        <button
          type="button"
          onClick={() => navigate("/projects")}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Project Feed
        </button>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7 shadow-sm">
          {project.image && (
            <div className="w-full bg-slate-100 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden mb-6 flex items-center justify-center">
              <img
                src={resolveImageUrl(project.image)}
                alt={project.title}
                className="w-full max-h-[340px] sm:max-h-[440px] object-contain mx-auto"
              />
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                {project.title}
              </h1>

              <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                <div
                  onClick={() => navigate(`/profile/${project.ownerId}`)}
                  className="inline-flex items-center gap-2 cursor-pointer group"
                >
                  {ownerAvatar ? (
                    <img
                      src={ownerAvatar}
                      alt={project.ownerName}
                      className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
                      {project.ownerName?.charAt(0)?.toUpperCase()}
                    </div>
                  )}
                  <span className="text-indigo-600 dark:text-indigo-400 font-semibold group-hover:underline">
                    {project.ownerName}
                  </span>
                </div>

                {publishedDate && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700">•</span>
                    <span className="inline-flex items-center gap-1 text-xs sm:text-sm">
                      <Calendar className="w-3.5 h-3.5" />
                      {publishedDate}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    Share
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleToggleBookmark}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-semibold border transition ${
                  project.bookmarkedByCurrentUser
                    ? "bg-amber-500 text-slate-950 border-amber-400"
                    : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Bookmark className={`w-4 h-4 ${project.bookmarkedByCurrentUser ? "fill-current" : ""}`} />
                {project.bookmarkedByCurrentUser ? "Saved" : "Save"}
              </button>
            </div>
          </div>

          <p className="mt-5 text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
            {project.description}
          </p>

          <div className="flex flex-wrap gap-2 mt-5">
            {project.techStack?.split(",").map((t, i) => {
              const trimmed = t.trim();
              if (!trimmed) return null;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => navigate(`/projects?tech=${encodeURIComponent(trimmed)}`)}
                  className="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 px-3 py-1 rounded-lg text-xs sm:text-sm font-semibold transition"
                >
                  {trimmed}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mt-6 pt-5 border-t border-slate-200/80 dark:border-slate-800">
            <div className="flex flex-wrap gap-2">
              {project.githubLink && (
                <a
                  href={project.githubLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-sm font-medium transition"
                >
                  <GithubIcon className="w-4 h-4" />
                  GitHub
                </a>
              )}
              {project.liveDemoLink && (
                <a
                  href={project.liveDemoLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-medium transition"
                >
                  <ExternalLink className="w-4 h-4" />
                  Live Demo
                </a>
              )}
              <button
                type="button"
                onClick={() => navigate(`/chat/${project.ownerId}`)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-xl text-sm font-semibold transition"
              >
                <MessageSquare className="w-4 h-4" />
                Message
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {project.ownerEmail === loggedInUserEmail && (
                <>
                  <button
                    type="button"
                    onClick={() => navigate(`/edit-project/${project.id}`)}
                    className="inline-flex items-center gap-1 px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-sm font-semibold transition"
                  >
                    <Edit3 className="w-4 h-4" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteProject}
                    className="inline-flex items-center gap-1 px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-sm font-semibold transition"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleToggleLike}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition ${
                  project.likedByCurrentUser
                    ? "bg-rose-600 text-white"
                    : "bg-rose-500/10 text-rose-500 border border-rose-500/30 hover:bg-rose-500/20"
                }`}
              >
                <Heart className={`w-4 h-4 ${project.likedByCurrentUser ? "fill-current" : ""}`} />
                {project.likedByCurrentUser ? "Liked" : "Like"} ({project.likeCount})
              </button>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200/80 dark:border-slate-800">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-3 inline-flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-indigo-500" />
              Comments ({comments.length})
            </h3>
            <div className="flex gap-2 mb-4">
              <input
                type="text"
                placeholder="Write a comment..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddComment();
                  }
                }}
                className="flex-1 p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white text-sm outline-none"
              />
              <button
                type="button"
                onClick={handleAddComment}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold transition"
              >
                Post
              </button>
            </div>

            <div className="space-y-3">
              {comments
                .filter((c) => !c.parentId)
                .map((c) => {
                  const replies = comments.filter((r) => r.parentId === c.id);
                  return (
                    <div
                      key={c.id}
                      className="text-sm bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl"
                    >
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-800 dark:text-white">
                          <strong className="text-indigo-600 dark:text-cyan-400">
                            {c.username}
                          </strong>
                          {(c.userEmail && c.userEmail === project?.ownerEmail) && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[10px] font-bold">
                              Author
                            </span>
                          )}
                          {": "}
                          {c.content}
                        </span>
                        <div className="flex gap-3 text-xs shrink-0">
                          {c.userEmail === loggedInUserEmail && (
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(c.id)}
                              className="text-rose-500 hover:underline"
                            >
                              Delete
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setReplyOpen((prev) => ({ ...prev, [c.id]: !prev[c.id] }))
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
                              className="flex justify-between items-start gap-2 bg-white dark:bg-[#111827] p-2.5 rounded-lg"
                            >
                              <span className="dark:text-white">
                                <strong className="text-indigo-600 dark:text-cyan-400">
                                  {r.username}
                                </strong>
                                {(r.userEmail && r.userEmail === project?.ownerEmail) && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[10px] font-bold">
                                    Author
                                  </span>
                                )}
                                {": "}
                                {r.content}
                              </span>
                              {r.userEmail === loggedInUserEmail && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(r.id)}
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
                              setReplyText((prev) => ({ ...prev, [c.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleReply(c.id);
                              }
                            }}
                            className="flex-1 p-2 text-sm rounded-lg bg-white dark:bg-[#111827] dark:text-white border border-slate-200 dark:border-slate-700"
                          />
                          <button
                            type="button"
                            onClick={() => handleReply(c.id)}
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
          </div>
        </div>
      </div>

      <ConfirmModal
        open={deleteModalOpen}
        title="Delete Project?"
        message="Are you sure you want to delete this project? This action cannot be undone."
        confirmText="Delete Project"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDeleteProject}
        onCancel={() => !deleting && setDeleteModalOpen(false)}
      />
    </div>
  );
}

function ProjectDetailSkeleton() {
  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6 animate-pulse">
        <div className="h-5 w-40 bg-slate-200 dark:bg-slate-800 rounded-lg" />
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-xl" />
          <div className="h-8 w-2/3 bg-slate-200 dark:bg-slate-800 rounded-lg" />
          <div className="h-4 w-full bg-slate-100 dark:bg-slate-800/70 rounded-lg" />
          <div className="h-4 w-5/6 bg-slate-100 dark:bg-slate-800/70 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export default ProjectDetail;
