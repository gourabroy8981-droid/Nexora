import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import API, { resolveImageUrl } from "../services/api";
import { useToast } from "../context/ToastContext";
import ConfirmModal from "../components/ConfirmModal";

function formatTimeAgo(iso) {
  if (!iso) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function getEmbedUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtube.com")) {
      if (u.pathname.startsWith("/shorts/")) {
        const id = u.pathname.split("/shorts/")[1]?.split("/")[0];
        return id ? `https://www.youtube.com/embed/${id}` : null;
      }
      const v = u.searchParams.get("v");
      return v ? `https://www.youtube.com/embed/${v}` : null;
    }
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.replace("/", "").split("/")[0];
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (u.hostname.includes("vimeo.com")) {
      const id = u.pathname.replace("/", "").split("/")[0];
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

function ReelVideoPlayer({ src, onDoubleTapLike }) {
  const videoRef = useRef(null);
  const [muted, setMuted] = useState(true);
  const [heartPop, setHeartPop] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.play().catch(() => {});
        } else {
          el.pause();
        }
      },
      { threshold: 0.65 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleDoubleClick = () => {
    setHeartPop(true);
    setTimeout(() => setHeartPop(false), 650);
    onDoubleTapLike?.();
  };

  return (
    <div
      onDoubleClick={handleDoubleClick}
      className="relative w-full bg-black rounded-2xl overflow-hidden flex items-center justify-center select-none"
    >
      <video
        ref={videoRef}
        src={src}
        loop
        muted={muted}
        playsInline
        controls
        preload="metadata"
        className="w-full max-h-[68dvh] object-contain"
      />
      <button
        type="button"
        onClick={() => setMuted((m) => !m)}
        className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/65 text-white text-xs font-bold backdrop-blur-sm"
      >
        {muted ? "🔇 Muted" : "🔊 Sound"}
      </button>
      {heartPop && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="text-6xl animate-ping">❤️</span>
        </div>
      )}
    </div>
  );
}

function PostsFeed() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [myId, setMyId] = useState(null);
  const [posts, setPosts] = useState([]);
  const [filterType, setFilterType] = useState("ALL"); // ALL | IMAGE | VIDEO | SAVED
  const [loading, setLoading] = useState(true);

  // Composer state
  const [showComposer, setShowComposer] = useState(false);
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewKind, setPreviewKind] = useState(null);
  const [externalUrl, setExternalUrl] = useState("");
  const [posting, setPosting] = useState(false);

  // Comments state
  const [openComments, setOpenComments] = useState({});
  const [commentsByPost, setCommentsByPost] = useState({});
  const [commentInput, setCommentInput] = useState({});
  const [deletePostId, setDeletePostId] = useState(null);
  const [deletingPost, setDeletingPost] = useState(false);

  useEffect(() => {
    const loadMe = async () => {
      try {
        const token = localStorage.getItem("token");
        const email = token ? jwtDecode(token)?.sub : null;
        if (email) {
          const res = await API.get(`/users/email/${email}`);
          setMyId(res.data.id);
        }
      } catch {
        // ignore
      }
    };
    loadMe();
  }, []);

  const fetchPosts = async (type = filterType) => {
    setLoading(true);
    try {
      const res = await API.get(`/posts?type=${type}`);
      setPosts(res.data || []);
    } catch {
      showToast("Failed to load posts", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPosts(filterType);
  }, [filterType]);

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (selected.size > 20 * 1024 * 1024) {
      showToast("File must be under 20MB", "error");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
    setPreviewKind(selected.type.startsWith("video/") ? "VIDEO" : "IMAGE");
  };

  const clearMedia = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setPreviewKind(null);
    setExternalUrl("");
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!caption.trim() && !file && !externalUrl.trim()) {
      showToast("Write something or attach a photo/reel!", "error");
      return;
    }
    setPosting(true);
    try {
      const fd = new FormData();
      if (caption.trim()) fd.append("caption", caption.trim());
      if (file) fd.append("file", file);
      if (externalUrl.trim()) fd.append("externalMediaUrl", externalUrl.trim());
      await API.post("/posts", fd);
      showToast("Post published!", "success");
      setCaption("");
      clearMedia();
      setShowComposer(false);
      fetchPosts(filterType);
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to publish post", "error");
    } finally {
      setPosting(false);
    }
  };

  const handleLike = async (postId, onlyIfNotLiked = false) => {
    const target = posts.find((p) => p.id === postId);
    if (onlyIfNotLiked && target?.likedByCurrentUser) return;
    try {
      const res = await API.post(`/posts/${postId}/like`);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, likedByCurrentUser: res.data.liked, likeCount: res.data.likeCount }
            : p
        )
      );
    } catch {
      showToast("Could not update like", "error");
    }
  };

  const handleSaveToggle = async (postId) => {
    try {
      const res = await API.post(`/posts/${postId}/save`);
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, savedByCurrentUser: res.data.saved } : p))
      );
      showToast(res.data.saved ? "Post saved!" : "Removed from saved", "success");
    } catch {
      showToast("Could not save post", "error");
    }
  };

  const handleShare = async (post) => {
    const url = `${window.location.origin}/posts#post-${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${post.authorName} on Nexora`, text: post.caption || "Check out this post on Nexora!", url });
      } else {
        await navigator.clipboard.writeText(url);
        showToast("Post link copied!", "success");
      }
    } catch {
      // ignore cancel
    }
  };

  const handleFollowToggle = async (authorId, currentlyFollowing) => {
    if (!myId || authorId === myId) return;
    try {
      if (currentlyFollowing) {
        await API.delete(`/users/${myId}/unfollow/${authorId}`);
      } else {
        await API.post(`/users/${myId}/follow/${authorId}`);
      }
      setPosts((prev) =>
        prev.map((p) =>
          p.authorId === authorId ? { ...p, followingAuthor: !currentlyFollowing } : p
        )
      );
      showToast(currentlyFollowing ? "Unfollowed developer" : "Following developer!", "success");
    } catch {
      showToast("Follow action failed", "error");
    }
  };

  const toggleComments = async (postId) => {
    const nextOpen = !openComments[postId];
    setOpenComments((prev) => ({ ...prev, [postId]: nextOpen }));
    if (nextOpen && !commentsByPost[postId]) {
      try {
        const res = await API.get(`/posts/${postId}/comments`);
        setCommentsByPost((prev) => ({ ...prev, [postId]: res.data || [] }));
      } catch {
        // ignore
      }
    }
  };

  const handleAddComment = async (e, postId) => {
    e.preventDefault();
    const text = (commentInput[postId] || "").trim();
    if (!text) return;
    try {
      const res = await API.post(`/posts/${postId}/comments`, { text });
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] || []), res.data],
      }));
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, commentCount: (p.commentCount || 0) + 1 } : p))
      );
      setCommentInput((prev) => ({ ...prev, [postId]: "" }));
    } catch {
      showToast("Failed to post comment", "error");
    }
  };

  const handleDeleteComment = async (postId, commentId) => {
    try {
      await API.delete(`/posts/${postId}/comments/${commentId}`);
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: (prev[postId] || []).filter((c) => c.id !== commentId),
      }));
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, commentCount: Math.max(0, (p.commentCount || 1) - 1) } : p
        )
      );
      showToast("Comment deleted", "success");
    } catch {
      showToast("Could not delete comment", "error");
    }
  };

  const handleDeletePost = (postId) => {
    setDeletePostId(postId);
  };

  const confirmDeletePost = async () => {
    if (!deletePostId) return;
    setDeletingPost(true);
    try {
      await API.delete(`/posts/${deletePostId}`);
      setPosts((prev) => prev.filter((p) => p.id !== deletePostId));
      showToast("Post deleted", "success");
    } catch {
      showToast("Could not delete post", "error");
    } finally {
      setDeletingPost(false);
      setDeletePostId(null);
    }
  };

  const isReelsMode = filterType === "VIDEO";

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-6 sm:py-8 px-4 sm:px-6 transition-colors">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white">
              Posts & Reels
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Share photos, coding clips & YouTube/MP4 reels with all Nexora developers
            </p>
          </div>
          <button
            onClick={() => setShowComposer((s) => !s)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold shadow-sm transition"
          >
            <span>{showComposer ? "✕" : "+"}</span> {showComposer ? "Close" : "New Post"}
          </button>
        </div>

        {/* Create Post Composer */}
        {showComposer && (
          <form
            onSubmit={handlePublish}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm"
          >
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Share a coding update, setup photo, or short reel..."
              className="w-full rounded-xl p-3 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />

            {previewUrl && (
              <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
                {previewKind === "VIDEO" ? (
                  <video src={previewUrl} controls className="w-full max-h-[380px] mx-auto" />
                ) : (
                  <img src={previewUrl} alt="Preview" className="w-full max-h-[360px] object-contain mx-auto" />
                )}
                <button
                  type="button"
                  onClick={clearMedia}
                  className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-black/70 text-white text-xs font-bold"
                >
                  Remove
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition">
                <span>📷 / 🎬 Upload Photo or Reel (≤20MB)</span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {!file && (
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="Or paste YouTube / Vimeo / image / mp4 URL..."
                  className="flex-1 rounded-xl px-3 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none"
                />
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={posting}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition"
              >
                {posting ? "Publishing..." : "Publish Post"}
              </button>
            </div>
          </form>
        )}

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: "ALL", label: "All Posts" },
            { id: "IMAGE", label: "📷 Photos" },
            { id: "VIDEO", label: "🎬 Reels & Videos" },
            { id: "SAVED", label: "🔖 Saved" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setFilterType(t.id)}
              className={`px-4 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition touch-manipulation ${
                filterType === t.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Feed List (Snap-scroll in Reels mode) */}
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">Loading posts...</div>
        ) : posts.length === 0 ? (
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-3">
              {filterType === "SAVED"
                ? "No saved posts yet."
                : "No posts yet in this feed. Be the first to share!"}
            </p>
            {filterType !== "SAVED" && (
              <button
                onClick={() => setShowComposer(true)}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs sm:text-sm font-semibold"
              >
                + Create First Post
              </button>
            )}
          </div>
        ) : (
          <div className={isReelsMode ? "space-y-6 snap-y snap-mandatory" : "space-y-5"}>
            {posts.map((post) => {
              const avatar = resolveImageUrl(post.authorAvatar);
              const rawMediaUrl = post.mediaUrl || "";
              const embedUrl = post.mediaType === "VIDEO" ? getEmbedUrl(rawMediaUrl) : null;
              const mediaSrc = embedUrl ? embedUrl : resolveImageUrl(rawMediaUrl);
              const isMine = myId === post.authorId;
              const comments = commentsByPost[post.id] || [];

              return (
                <article
                  id={`post-${post.id}`}
                  key={post.id}
                  className={`bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-sm ${
                    isReelsMode ? "snap-start" : ""
                  }`}
                >
                  {/* Author Header */}
                  <div className="flex items-center justify-between gap-3">
                    <div
                      onClick={() => navigate(`/profile/${post.authorId}`)}
                      className="flex items-center gap-3 cursor-pointer min-w-0"
                    >
                      {avatar ? (
                        <img
                          src={avatar}
                          alt={post.authorName}
                          className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-indigo-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                          {post.authorName?.charAt(0)?.toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate hover:text-indigo-500">
                          {post.authorName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formatTimeAgo(post.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!isMine && myId && (
                        <button
                          onClick={() => handleFollowToggle(post.authorId, post.followingAuthor)}
                          className={`px-3 py-1 rounded-xl text-xs font-bold transition ${
                            post.followingAuthor
                              ? "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                              : "bg-indigo-600 hover:bg-indigo-500 text-white"
                          }`}
                        >
                          {post.followingAuthor ? "Following" : "+ Follow"}
                        </button>
                      )}
                      {isMine && (
                        <button
                          onClick={() => handleDeletePost(post.id)}
                          className="px-2.5 py-1 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-bold transition"
                          title="Delete post"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Caption */}
                  {post.caption && (
                    <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                      {post.caption}
                    </p>
                  )}

                  {/* Media */}
                  {mediaSrc && post.mediaType === "IMAGE" && (
                    <div className="w-full rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                      <img
                        src={mediaSrc}
                        alt={post.caption || "Post"}
                        className="w-full max-h-[460px] object-contain"
                      />
                    </div>
                  )}

                  {mediaSrc && post.mediaType === "VIDEO" && embedUrl && (
                    <div className="w-full aspect-video rounded-xl overflow-hidden bg-black border border-slate-800">
                      <iframe
                        src={embedUrl}
                        title={post.caption || "Video"}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full"
                      />
                    </div>
                  )}

                  {mediaSrc && post.mediaType === "VIDEO" && !embedUrl && (
                    isReelsMode ? (
                      <ReelVideoPlayer
                        src={mediaSrc}
                        onDoubleTapLike={() => handleLike(post.id, true)}
                      />
                    ) : (
                      <div className="w-full rounded-xl overflow-hidden bg-black border border-slate-800 flex items-center justify-center">
                        <video
                          src={mediaSrc}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full max-h-[540px]"
                        />
                      </div>
                    )
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleLike(post.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition touch-manipulation ${
                          post.likedByCurrentUser
                            ? "bg-rose-500/15 text-rose-500"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        <span>{post.likedByCurrentUser ? "❤️" : "🤍"}</span>
                        <span>{post.likeCount || 0}</span>
                      </button>

                      <button
                        onClick={() => toggleComments(post.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition touch-manipulation"
                      >
                        <span>💬</span>
                        <span>{post.commentCount || 0}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleSaveToggle(post.id)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition touch-manipulation ${
                          post.savedByCurrentUser
                            ? "bg-amber-500/20 text-amber-500"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        <span>🔖</span>
                        <span>{post.savedByCurrentUser ? "Saved" : "Save"}</span>
                      </button>
                      <button
                        onClick={() => handleShare(post)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition touch-manipulation"
                      >
                        <span>🔗</span>
                        <span>Share</span>
                      </button>
                    </div>
                  </div>

                  {/* Comments Drawer */}
                  {openComments[post.id] && (
                    <div className="pt-2 space-y-3 border-t border-slate-100 dark:border-slate-800/80">
                      <form onSubmit={(e) => handleAddComment(e, post.id)} className="flex gap-2">
                        <input
                          type="text"
                          value={commentInput[post.id] || ""}
                          onChange={(e) =>
                            setCommentInput((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          placeholder="Write a comment..."
                          className="flex-1 px-3 py-2 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
                        >
                          Reply
                        </button>
                      </form>

                      {comments.length > 0 && (
                        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                          {comments.map((c) => {
                            const canDeleteComment = myId === c.userId || isMine;
                            return (
                              <div
                                key={c.id}
                                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2 mb-0.5">
                                  <span
                                    onClick={() => navigate(`/profile/${c.userId}`)}
                                    className="font-bold text-slate-900 dark:text-white cursor-pointer hover:text-indigo-500"
                                  >
                                    {c.userName}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <span className="text-[10px] text-slate-400">
                                      {formatTimeAgo(c.createdAt)}
                                    </span>
                                    {canDeleteComment && (
                                      <button
                                        onClick={() => handleDeleteComment(post.id, c.id)}
                                        className="text-rose-500 hover:text-rose-400 font-bold text-[11px]"
                                        title="Delete comment"
                                      >
                                        ✕
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <p className="text-slate-700 dark:text-slate-300">{c.text}</p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deletePostId)}
        title="Delete Post?"
        message="Are you sure you want to delete this post? This action cannot be undone."
        confirmText="Delete Post"
        variant="danger"
        loading={deletingPost}
        onConfirm={confirmDeletePost}
        onCancel={() => !deletingPost && setDeletePostId(null)}
      />
    </div>
  );
}

export default PostsFeed;
