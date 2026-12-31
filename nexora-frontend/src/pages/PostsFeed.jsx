import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import API, { resolveImageUrl } from "../services/api";
import { useToast } from "../context/ToastContext";
import ConfirmModal from "../components/ConfirmModal";
import PullToRefresh from "../components/PullToRefresh";
import { parseUtcDate } from "../utils/dateUtils";
import {
  Bookmark,
  Film,
  Heart,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  MessageCircle,
  Plus,
  Search,
  Share2,
  Trash2,
  UploadCloud,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

function formatTimeAgo(iso) {
  if (!iso) return "";
  const d = parseUtcDate(iso);
  if (!d || Number.isNaN(d.getTime())) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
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
        className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 text-white text-xs font-bold sm:backdrop-blur-sm"
      >
        {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        {muted ? "Muted" : "Sound"}
      </button>
      {heartPop && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Heart className="w-16 h-16 text-rose-500 fill-current animate-ping" />
        </div>
      )}
    </div>
  );
}

function ImagePostViewer({ src, alt, onDoubleTapLike, onExpand }) {
  const [heartPop, setHeartPop] = useState(false);

  const handleDoubleClick = () => {
    setHeartPop(true);
    setTimeout(() => setHeartPop(false), 650);
    onDoubleTapLike?.();
  };

  return (
    <div
      onDoubleClick={handleDoubleClick}
      className="relative w-full rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex items-center justify-center select-none group"
    >
      <img src={src} alt={alt} className="w-full max-h-[460px] object-contain" />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onExpand?.(src, alt);
        }}
        className="absolute top-2.5 right-2.5 p-2 rounded-xl bg-slate-900/70 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition backdrop-blur-sm hover:bg-slate-900"
        title="View full image"
      >
        <Maximize2 className="w-4 h-4" />
      </button>
      {heartPop && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Heart className="w-16 h-16 text-rose-500 fill-current animate-ping" />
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
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);

  // Composer state
  const [showComposer, setShowComposer] = useState(false);
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewKind, setPreviewKind] = useState(null);
  const [externalUrl, setExternalUrl] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [posting, setPosting] = useState(false);

  // Comments & modal state
  const [openComments, setOpenComments] = useState({});
  const [commentsByPost, setCommentsByPost] = useState({});
  const [commentsLoading, setCommentsLoading] = useState({});
  const [commentInput, setCommentInput] = useState({});
  const [replyToComment, setReplyToComment] = useState({});
  const [deletePostId, setDeletePostId] = useState(null);
  const [deletingPost, setDeletingPost] = useState(false);
  const [lightbox, setLightbox] = useState({ open: false, src: "", alt: "" });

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

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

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

  // Smooth scroll to shared post hash once posts load
  useEffect(() => {
    if (loading || posts.length === 0) return;
    const hash = window.location.hash;
    if (hash && hash.startsWith("#post-")) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [loading, posts]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter(
      (p) =>
        (p.caption || "").toLowerCase().includes(q) ||
        (p.authorName || "").toLowerCase().includes(q)
    );
  }, [posts, searchQuery]);

  const handleSelectedFile = (selected) => {
    if (!selected) return;
    if (!selected.type.startsWith("image/") && !selected.type.startsWith("video/")) {
      showToast("Only image or video files are supported", "error");
      return;
    }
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
      const isSaved = Boolean(res.data?.saved);
      if (filterType === "SAVED" && !isSaved) {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
      } else {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, savedByCurrentUser: isSaved } : p))
        );
      }
      showToast(isSaved ? "Post saved!" : "Removed from saved", "success");
    } catch {
      showToast("Could not save post", "error");
    }
  };

  const handleShare = async (post) => {
    const url = `${window.location.origin}/posts#post-${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${post.authorName} on Nexora`,
          text: post.caption || "Check out this post on Nexora!",
          url,
        });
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
      setCommentsLoading((prev) => ({ ...prev, [postId]: true }));
      try {
        const res = await API.get(`/posts/${postId}/comments`);
        setCommentsByPost((prev) => ({ ...prev, [postId]: res.data || [] }));
      } catch {
        showToast("Failed to load comments", "error");
      } finally {
        setCommentsLoading((prev) => ({ ...prev, [postId]: false }));
      }
    }
  };

  const handleAddComment = async (e, postId) => {
    e.preventDefault();
    const text = (commentInput[postId] || "").trim();
    if (!text) return;
    const replyTarget = replyToComment[postId];
    try {
      const res = await API.post(`/posts/${postId}/comments`, {
        text,
        ...(replyTarget
          ? { parentCommentId: replyTarget.parentId || replyTarget.id, replyToName: replyTarget.userName }
          : {}),
      });
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] || []), res.data],
      }));
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, commentCount: (p.commentCount || 0) + 1 } : p))
      );
      setCommentInput((prev) => ({ ...prev, [postId]: "" }));
      setReplyToComment((prev) => ({ ...prev, [postId]: null }));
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
    <PullToRefresh onRefresh={() => fetchPosts(filterType)}>
    <div className="min-h-[calc(100dvh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] py-4 sm:py-8 px-3 sm:px-6 transition-colors overflow-x-hidden">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white truncate">
              Posts & Reels
            </h1>
            <p className="text-[11px] sm:text-sm text-slate-500 dark:text-slate-400 truncate">
              Photos, coding clips & YouTube/MP4 reels
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowComposer((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition shrink-0 touch-manipulation"
          >
            {showComposer ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showComposer ? "Close" : "New Post"}</span>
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
                  className="inline-flex items-center gap-1 absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-black/75 text-white text-xs font-bold"
                >
                  <X className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleSelectedFile(e.dataTransfer.files?.[0]);
              }}
              className={`rounded-xl border-2 border-dashed p-3.5 transition ${
                dragActive
                  ? "border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30"
                  : "border-slate-200 dark:border-slate-700"
              }`}
            >
              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition shrink-0">
                  <UploadCloud className="w-4 h-4 text-indigo-500" />
                  Upload Photo or Reel (≤20MB)
                  <input
                    type="file"
                    accept="image/*,video/*"
                    onChange={(e) => handleSelectedFile(e.target.files?.[0])}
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
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={posting}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition"
              >
                {posting && <Loader2 className="w-4 h-4 animate-spin" />}
                {posting ? "Publishing..." : "Publish Post"}
              </button>
            </div>
          </form>
        )}

        {/* Filter Tabs + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap">
            {[
              { id: "ALL", label: "All Posts", icon: null },
              { id: "IMAGE", label: "Photos", icon: ImageIcon },
              { id: "VIDEO", label: "Reels", icon: Film },
              { id: "SAVED", label: "Saved", icon: Bookmark },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterType(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition shrink-0 whitespace-nowrap touch-manipulation ${
                    filterType === t.id
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5" />}
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search posts or authors..."
              className="w-full pl-9 pr-8 py-1.5 rounded-xl text-xs sm:text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Feed List (Snap-scroll in Reels mode) */}
        {loading ? (
          <PostsFeedSkeleton />
        ) : filteredPosts.length === 0 ? (
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-3">
              {searchQuery
                ? "No posts match your search."
                : filterType === "SAVED"
                ? "No saved posts yet."
                : "No posts yet in this feed. Be the first to share!"}
            </p>
            {filterType !== "SAVED" && !searchQuery && (
              <button
                type="button"
                onClick={() => setShowComposer(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs sm:text-sm font-semibold"
              >
                <Plus className="w-4 h-4" />
                Create First Post
              </button>
            )}
          </div>
        ) : (
          <div className={isReelsMode ? "space-y-6 snap-y snap-mandatory" : "space-y-5"}>
            {filteredPosts.map((post) => {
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
                          type="button"
                          onClick={() => handleFollowToggle(post.authorId, post.followingAuthor)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                            post.followingAuthor
                              ? "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                              : "bg-indigo-600 hover:bg-indigo-500 text-white"
                          }`}
                        >
                          {post.followingAuthor ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5" />
                              Following
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5" />
                              Follow
                            </>
                          )}
                        </button>
                      )}
                      {isMine && (
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-bold transition"
                          title="Delete post"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Caption */}
                  {post.caption && (
                    <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {post.caption}
                    </p>
                  )}

                  {/* Media */}
                  {mediaSrc && post.mediaType === "IMAGE" && (
                    <ImagePostViewer
                      src={mediaSrc}
                      alt={post.caption || "Post"}
                      onDoubleTapLike={() => handleLike(post.id, true)}
                      onExpand={(src, alt) => setLightbox({ open: true, src, alt })}
                    />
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
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        onClick={() => handleLike(post.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition touch-manipulation ${
                          post.likedByCurrentUser
                            ? "bg-rose-500/15 text-rose-500"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${post.likedByCurrentUser ? "fill-current" : ""}`} />
                        <span>{post.likeCount || 0}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleComments(post.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition touch-manipulation ${
                          openComments[post.id]
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>{post.commentCount || 0}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveToggle(post.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition touch-manipulation ${
                          post.savedByCurrentUser
                            ? "bg-amber-500/20 text-amber-500"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        <Bookmark className={`w-3.5 h-3.5 ${post.savedByCurrentUser ? "fill-current" : ""}`} />
                        <span>{post.savedByCurrentUser ? "Saved" : "Save"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShare(post)}
                        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition touch-manipulation"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </button>
                    </div>
                  </div>

                  {/* Comments Drawer */}
                  {openComments[post.id] && (
                    <div className="pt-2 space-y-3 border-t border-slate-100 dark:border-slate-800/80">
                      {replyToComment[post.id] && (
                        <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-[11px] font-semibold">
                          <span>Replying to {replyToComment[post.id].userName}</span>
                          <button
                            type="button"
                            onClick={() => setReplyToComment((prev) => ({ ...prev, [post.id]: null }))}
                            className="p-0.5 hover:text-rose-500"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      <form onSubmit={(e) => handleAddComment(e, post.id)} className="flex gap-2">
                        <input
                          type="text"
                          value={commentInput[post.id] || ""}
                          onChange={(e) =>
                            setCommentInput((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          placeholder={
                            replyToComment[post.id]
                              ? `Reply to ${replyToComment[post.id].userName}...`
                              : "Write a comment..."
                          }
                          className="flex-1 px-3 py-2 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                        >
                          {replyToComment[post.id] ? "Reply" : "Post"}
                        </button>
                      </form>

                      {commentsLoading[post.id] ? (
                        <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Loading comments...
                        </div>
                      ) : comments.length > 0 ? (
                        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                          {comments
                            .filter((c) => !c.parentCommentId)
                            .map((c) => {
                              const replies = comments.filter(
                                (r) => Number(r.parentCommentId) === Number(c.id)
                              );
                              const canDeleteComment = myId === c.userId || isMine;
                              const isCommentAuthor = c.isAuthor || c.userId === post.authorId;
                              return (
                                <div key={c.id} className="space-y-1.5">
                                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                                    <div className="flex items-center justify-between gap-2 mb-0.5">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span
                                          onClick={() => navigate(`/profile/${c.userId}`)}
                                          className="font-bold text-slate-900 dark:text-white cursor-pointer hover:text-indigo-500 truncate"
                                        >
                                          {c.userName}
                                        </span>
                                        {isCommentAuthor && (
                                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[9px] font-bold">
                                            Author
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <span className="text-[10px] text-slate-400">
                                          {formatTimeAgo(c.createdAt)}
                                        </span>
                                        {canDeleteComment && (
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteComment(post.id, c.id)}
                                            className="text-rose-500 hover:text-rose-400 p-0.5"
                                            title="Delete comment"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                    <p className="text-slate-700 dark:text-slate-300">{c.text}</p>
                                    <div className="mt-1.5 flex items-center gap-3">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReplyToComment((prev) => ({
                                            ...prev,
                                            [post.id]: { id: c.id, parentId: c.id, userName: c.userName },
                                          }))
                                        }
                                        className="text-[11px] font-bold text-slate-500 hover:text-indigo-500 transition"
                                      >
                                        Reply
                                      </button>
                                    </div>
                                  </div>

                                  {replies.length > 0 && (
                                    <div className="ml-5 pl-3 border-l-2 border-slate-200 dark:border-slate-700 space-y-1.5">
                                      {replies.map((r) => {
                                        const canDelReply = myId === r.userId || isMine;
                                        const isReplyAuthor = r.isAuthor || r.userId === post.authorId;
                                        return (
                                          <div
                                            key={r.id}
                                            className="p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 text-xs"
                                          >
                                            <div className="flex items-center justify-between gap-2 mb-0.5">
                                              <div className="flex items-center gap-1.5 min-w-0">
                                                <span
                                                  onClick={() => navigate(`/profile/${r.userId}`)}
                                                  className="font-bold text-slate-900 dark:text-white cursor-pointer hover:text-indigo-500 truncate"
                                                >
                                                  {r.userName}
                                                </span>
                                                {isReplyAuthor && (
                                                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[9px] font-bold">
                                                    Author
                                                  </span>
                                                )}
                                              </div>
                                              <div className="flex items-center gap-2 shrink-0">
                                                <span className="text-[10px] text-slate-400">
                                                  {formatTimeAgo(r.createdAt)}
                                                </span>
                                                {canDelReply && (
                                                  <button
                                                    type="button"
                                                    onClick={() => handleDeleteComment(post.id, r.id)}
                                                    className="text-rose-500 hover:text-rose-400 p-0.5"
                                                  >
                                                    <X className="w-3 h-3" />
                                                  </button>
                                                )}
                                              </div>
                                            </div>
                                            <p className="text-slate-700 dark:text-slate-300">
                                              {r.replyToName && (
                                                <span className="text-indigo-500 font-semibold mr-1">
                                                  @{r.replyToName}
                                                </span>
                                              )}
                                              {r.text}
                                            </p>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setReplyToComment((prev) => ({
                                                  ...prev,
                                                  [post.id]: { id: r.id, parentId: c.id, userName: r.userName },
                                                }))
                                              }
                                              className="mt-1 text-[10px] font-bold text-slate-500 hover:text-indigo-500 transition"
                                            >
                                              Reply
                                            </button>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">No comments yet.</p>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* LIGHTBOX MODAL */}
      {lightbox.open && (
        <div
          onClick={() => setLightbox({ open: false, src: "", alt: "" })}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightbox({ open: false, src: "", alt: "" })}
            className="absolute top-4 right-4 p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightbox.src}
            alt={lightbox.alt}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] object-contain rounded-xl shadow-2xl"
          />
        </div>
      )}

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
    </PullToRefresh>
  );
}

function PostsFeedSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-1.5">
              <div className="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-3 w-20 bg-slate-100 dark:bg-slate-800/70 rounded" />
            </div>
          </div>
          <div className="h-4 w-3/4 bg-slate-100 dark:bg-slate-800/70 rounded" />
          <div className="h-56 bg-slate-200 dark:bg-slate-800 rounded-xl" />
        </div>
      ))}
    </div>
  );
}

export default PostsFeed;
