import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import API, { resolveImageUrl } from "../services/api";
import { useToast } from "../context/ToastContext";
import ConfirmModal from "../components/ConfirmModal";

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

  const token = localStorage.getItem("token");
  const loggedInUserEmail = token ? jwtDecode(token).sub : null;

  const fetchDetail = async () => {
    try {
      const [projRes, commRes] = await Promise.all([
        API.get(`/projects/${projectId}`),
        API.get(`/comments/${projectId}`),
      ]);
      setProject(projRes.data);
      setComments(commRes.data);
    } catch (err) {
      showToast("Failed to load project", "error");
      navigate("/projects");
    }
  };

  useEffect(() => {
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
    } catch (err) {
      showToast(err.response?.data || "Delete failed", "error");
    }
  };

  if (!project) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-[#0B1120] text-gray-600 dark:text-white">
        Loading project...
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 px-4 sm:px-6 transition-colors">
      <div className="max-w-4xl mx-auto space-y-6">
        <button
          onClick={() => navigate("/projects")}
          className="text-sm text-cyan-600 dark:text-cyan-400 hover:underline"
        >
          ← Back to Project Feed
        </button>

        <div className="bg-white dark:bg-[#111827] border border-gray-200 dark:border-slate-800 rounded-2xl p-6 shadow-md">
          {project.image && (
            <div className="w-full bg-slate-100 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden mb-5 flex items-center justify-center">
              <img
                src={resolveImageUrl(project.image)}
                alt={project.title}
                className="w-full max-h-[340px] sm:max-h-[440px] object-contain mx-auto"
              />
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 dark:text-white">
                {project.title}
              </h1>
              <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
                By{" "}
                <span
                  onClick={() => navigate(`/profile/${project.ownerId}`)}
                  className="text-cyan-500 cursor-pointer hover:underline font-medium"
                >
                  {project.ownerName}
                </span>
              </p>
            </div>

            <button
              onClick={handleToggleBookmark}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition ${
                project.bookmarkedByCurrentUser
                  ? "bg-amber-500 text-black border-amber-400"
                  : "border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200"
              }`}
            >
              {project.bookmarkedByCurrentUser ? "🔖 Saved" : "🔖 Save"}
            </button>
          </div>

          <p className="mt-4 text-gray-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
            {project.description}
          </p>

          <div className="flex flex-wrap gap-2 mt-4">
            {project.techStack?.split(",").map((t, i) => (
              <span
                key={i}
                className="bg-gray-200 dark:bg-slate-800 text-gray-800 dark:text-white px-3 py-1 rounded-full text-xs sm:text-sm"
              >
                {t.trim()}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mt-6 pt-4 border-t dark:border-slate-800">
            <div className="flex flex-wrap gap-2">
              {project.githubLink && (
                <a
                  href={project.githubLink}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 bg-slate-800 text-white rounded-lg text-sm"
                >
                  🐙 GitHub
                </a>
              )}
              {project.liveDemoLink && (
                <a
                  href={project.liveDemoLink}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 bg-teal-500 text-white rounded-lg text-sm"
                >
                  🌐 Demo
                </a>
              )}
              <button
                onClick={() => navigate(`/chat/${project.ownerId}`)}
                className="px-4 py-2 bg-cyan-500 text-black rounded-lg text-sm font-medium"
              >
                💬 Message
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {project.ownerEmail === loggedInUserEmail && (
                <>
                  <button
                    onClick={() => navigate(`/edit-project/${project.id}`)}
                    className="px-3 py-2 bg-yellow-500 text-black rounded-lg text-sm"
                  >
                    ✏️ Edit
                  </button>
                  <button
                    onClick={handleDeleteProject}
                    className="px-3 py-2 bg-red-600 text-white rounded-lg text-sm"
                  >
                    🗑 Delete
                  </button>
                </>
              )}
              <button
                onClick={handleToggleLike}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                  project.likedByCurrentUser
                    ? "bg-rose-600 text-white"
                    : "bg-red-500/15 text-red-500 border border-red-500/40"
                }`}
              >
                {project.likedByCurrentUser ? "❤️ Liked" : "🤍 Like"} ({project.likeCount})
              </button>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t dark:border-slate-800">
            <h3 className="text-lg font-semibold text-gray-800 dark:text-white mb-3">
              💬 Comments ({comments.length})
            </h3>
            <div className="flex gap-2 mb-4">
              <input
                type="text"
                placeholder="Write a comment..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                className="flex-1 p-2.5 rounded-lg bg-gray-100 dark:bg-[#1f2937] dark:text-white text-sm"
              />
              <button
                onClick={handleAddComment}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium"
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
                      className="text-sm bg-gray-50 dark:bg-[#1f2937]/60 p-3 rounded-lg"
                    >
                      <div className="flex justify-between gap-2">
                        <span className="dark:text-white">
                          <strong className="text-cyan-600 dark:text-cyan-400">
                            {c.username}:
                          </strong>{" "}
                          {c.content}
                        </span>
                        <div className="flex gap-3 text-xs shrink-0">
                          {c.userEmail === loggedInUserEmail && (
                            <button
                              onClick={() => handleDeleteComment(c.id)}
                              className="text-red-500 hover:underline"
                            >
                              Delete
                            </button>
                          )}
                          <button
                            onClick={() =>
                              setReplyOpen((prev) => ({ ...prev, [c.id]: !prev[c.id] }))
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
                              <span className="dark:text-white">
                                <strong className="text-cyan-600 dark:text-cyan-400">
                                  {r.username}:
                                </strong>{" "}
                                {r.content}
                              </span>
                              {r.userEmail === loggedInUserEmail && (
                                <button
                                  onClick={() => handleDeleteComment(r.id)}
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
                              setReplyText((prev) => ({ ...prev, [c.id]: e.target.value }))
                            }
                            className="flex-1 p-2 text-sm rounded bg-white dark:bg-[#111827] dark:text-white border border-gray-200 dark:border-slate-700"
                          />
                          <button
                            onClick={() => handleReply(c.id)}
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

export default ProjectDetail;
