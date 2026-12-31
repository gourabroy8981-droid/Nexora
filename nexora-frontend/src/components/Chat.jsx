import { Suspense, lazy, useState, useEffect, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import API, { resolveImageUrl } from "../services/api";
import SockJS from "sockjs-client";
import { Client } from "@stomp/stompjs";
import { useToast } from "../context/ToastContext";
import { useCall } from "../context/CallContext";
import { parseUtcDate } from "../utils/dateUtils";

const EmojiPickerPopover = lazy(() => import("./EmojiPickerPopover"));
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  Download,
  FileText,
  Forward,
  Image as ImageIcon,
  Loader2,
  MoreVertical,
  Paperclip,
  Pencil,
  Phone,
  PhoneCall,
  PhoneMissed,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  Video,
  VideoOff,
  X,
} from "lucide-react";

const WS_URL = import.meta.env.VITE_WS_URL || "http://localhost:8080/ws";
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

function Avatar({ name, profileImage, size = "w-11 h-11", online = false }) {
  const url = resolveImageUrl(profileImage);
  return (
    <div className="relative shrink-0">
      {url ? (
        <img
          src={url}
          alt={name || "User"}
          className={`${size} rounded-full object-cover border border-slate-200 dark:border-slate-700`}
        />
      ) : (
        <div
          className={`${size} rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center font-bold text-sm`}
        >
          {name?.charAt(0)?.toUpperCase() || "U"}
        </div>
      )}
      {online && (
        <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white dark:border-[#111b21]" />
      )}
    </div>
  );
}

function formatMessageTime(ts) {
  if (!ts) return "";
  const date = parseUtcDate(ts);
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatSidebarTime(ts) {
  if (!ts) return "";
  const date = parseUtcDate(ts);
  if (!date || Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((today - msgDay) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return formatMessageTime(ts);
  if (diffDays === 1) return "Yesterday";
  return date.toLocaleDateString([], { day: "2-digit", month: "short" });
}

function getDateLabel(ts) {
  if (!ts) return null;
  const date = parseUtcDate(ts);
  if (!date || Number.isNaN(date.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((today - msgDay) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return date.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

function formatFileSize(bytes) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDurationShort(seconds) {
  const m = String(Math.floor(seconds / 60)).padStart(2, "0");
  const s = String(seconds % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function ChatPage() {
  const [senderId, setSenderId] = useState(() => {
    const stored = sessionStorage.getItem("userId") || localStorage.getItem("userId");
    return stored ? Number(stored) : null;
  });
  const { userId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { startCall: startGlobalCall } = useCall();

  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [stompClient, setStompClient] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [followingIds, setFollowingIds] = useState([]);
  const [chatSummary, setChatSummary] = useState({});
  const [typingUsers, setTypingUsers] = useState({});
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);

  // Attachment preview modal
  const [attachmentDraft, setAttachmentDraft] = useState(null); // { file, previewUrl, kind, caption }
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [lightbox, setLightbox] = useState({ open: false, src: "", alt: "" });

  // WhatsApp-style multi-select, reply, edit & delete state
  const [selectedMsgIds, setSelectedMsgIds] = useState([]);
  const [editingMsg, setEditingMsg] = useState(null);
  const [replyToMsg, setReplyToMsg] = useState(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingMsgs, setDeletingMsgs] = useState(false);
  const [activeMsgMenuId, setActiveMsgMenuId] = useState(null);
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatQuery, setInChatQuery] = useState("");
  const [clearChatModalOpen, setClearChatModalOpen] = useState(false);
  const [forwardModalOpen, setForwardModalOpen] = useState(false);
  const [forwardSending, setForwardSending] = useState(false);
  const [swipeState, setSwipeState] = useState({ msgId: null, offsetX: 0 });
  const touchSwipeRef = useRef(null);
  const longPressTimerRef = useRef(null);

  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const initialScrollPendingRef = useRef(false);
  const selectedUserRef = useRef(null);
  const lastTypingSentRef = useRef(0);
  const typingTimeoutsRef = useRef({});
  const mediaInputRef = useRef(null);
  const docInputRef = useRef(null);

  useEffect(() => {
    selectedUserRef.current = selectedUser;
  }, [selectedUser]);

  const inviteGames = [
    { slug: "multi-ttt", title: "Tic-Tac-Toe 1v1", icon: "❌" },
    { slug: "connect-4", title: "Connect 4", icon: "🔴" },
    { slug: "typer-battle", title: "Dev Typer Battle", icon: "⚡" },
    { slug: "rps-duel", title: "Rock Paper Scissors", icon: "✂️" },
    { slug: "chess", title: "Chess 1v1", icon: "♟️" },
    { slug: "ludo", title: "Ludo Party", icon: "🎲" },
    { slug: "uno", title: "UNO Cards", icon: "🃏" },
    { slug: "carrom", title: "Carrom Board", icon: "🎯" },
  ];

  const parseCallLog = (content) => {
    if (!content) return null;
    if (content.startsWith("__CALL_LOG__|")) {
      const [, kind, status] = content.split("|");
      const isVideo = kind === "video";
      const isMissed = status === "missed";
      const text = isMissed
        ? `Missed ${isVideo ? "video" : "voice"} call`
        : `${isVideo ? "Video" : "Voice"} call • ${status}`;
      return { isVideo, isMissed, text };
    }
    if (content.startsWith("📞 ") || content.startsWith("📹 ")) {
      const isVideo = content.startsWith("📹 ");
      const text = content.slice(2).trim();
      const isMissed = text.toLowerCase().includes("missed");
      return { isVideo, isMissed, text };
    }
    return null;
  };

  const formatPreviewText = (content, mediaType, fileName) => {
    if (content) {
      if (content.startsWith("__GAME_INVITE__|")) {
        const parts = content.split("|");
        return `🎮 Game Invite: ${parts[3] || "Multiplayer"}`;
      }
      if (content.startsWith("__PARTY_INVITE__|")) {
        const parts = content.split("|");
        return `🎉 Party Invite: ${parts[3] || "Group Game"}`;
      }
      const callLog = parseCallLog(content);
      if (callLog) return callLog.text;
      return content;
    }
    if (mediaType === "IMAGE") return "📷 Photo";
    if (mediaType === "VIDEO") return "🎬 Video";
    if (mediaType === "FILE") return `📄 ${fileName || "Document"}`;
    return "";
  };

  useEffect(() => {
    if (senderId) return;
    const token = localStorage.getItem("token");
    if (!token) return;
    try {
      const decoded = jwtDecode(token);
      if (decoded?.sub) {
        API.get(`/users/email/${decoded.sub}`)
          .then((res) => {
            if (res.data?.id) {
              localStorage.setItem("userId", res.data.id);
              sessionStorage.setItem("userId", res.data.id);
              setSenderId(Number(res.data.id));
            }
          })
          .catch(console.error);
      }
    } catch (e) {
      console.error(e);
    }
  }, [senderId]);

  const loadSummary = () => {
    if (!senderId) return;
    API.get("/chat/summary")
      .then((res) => setChatSummary(res.data || {}))
      .catch(console.error);
  };

  useEffect(() => {
    API.get("/users/all")
      .then((res) => setUsers(res.data || []))
      .catch(console.error);

    API.get("/chat/online-users")
      .then((res) => setOnlineUsers((res.data || []).map(Number)))
      .catch(console.error);
  }, []);

  useEffect(() => {
    loadSummary();
    if (!senderId) return;
    API.get(`/users/${senderId}/following`)
      .then((res) => setFollowingIds((res.data || []).map((u) => Number(u.id))))
      .catch(console.error);
  }, [senderId]);

  useEffect(() => {
    if (userId && users.length > 0) {
      const user = users.find((u) => u.id === Number(userId));
      if (user) {
        setSelectedUser(user);
        setShowSidebar(false);
      }
    }
  }, [userId, users]);

  useEffect(() => {
    return () => {
      if (attachmentDraft?.previewUrl) {
        URL.revokeObjectURL(attachmentDraft.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (!senderId) return;

    const client = new Client({
      webSocketFactory: () => new SockJS(`${WS_URL}?userId=${senderId}`),
      reconnectDelay: 3000,
      onConnect: () => {
        client.subscribe(`/topic/private/${senderId}`, (msg) => {
          const data = JSON.parse(msg.body);

          if (data.seen === true && data.content === null) {
            setMessages((prev) =>
              prev.map((m) =>
                Number(m.senderId) === Number(data.senderId) &&
                Number(m.receiverId) === Number(data.receiverId)
                  ? { ...m, seen: true }
                  : m
              )
            );
            return;
          }

          if (data.eventType === "EDIT" || data.eventType === "DELETE_EVERYONE") {
            setMessages((prev) =>
              prev.map((m) =>
                Number(m.id) === Number(data.id)
                  ? {
                      ...m,
                      content: data.content,
                      edited: Boolean(data.edited),
                      deletedForEveryone: Boolean(data.deletedForEveryone),
                      mediaUrl: data.deletedForEveryone ? null : m.mediaUrl,
                      mediaType: data.deletedForEveryone ? "TEXT" : m.mediaType,
                    }
                  : m
              )
            );
            loadSummary();
            return;
          }

          setMessages((prev) => {
            if (prev.some((m) => m.id === data.id)) return prev;
            return [...prev, data];
          });

          const peerId =
            Number(data.senderId) === Number(senderId)
              ? Number(data.receiverId)
              : Number(data.senderId);

          setChatSummary((prev) => {
            const existing = prev[peerId] || { unreadCount: 0 };
            const isOpenPeer = Number(selectedUserRef.current?.id) === Number(data.senderId);
            const isIncomingUnread = Number(data.senderId) !== Number(senderId) && !isOpenPeer;
            return {
              ...prev,
              [peerId]: {
                ...existing,
                lastMessage: formatPreviewText(data.content, data.mediaType, data.fileName),
                lastTimestamp: data.timestamp || new Date().toISOString(),
                unreadCount: isIncomingUnread
                  ? (existing.unreadCount || 0) + 1
                  : isOpenPeer
                  ? 0
                  : existing.unreadCount || 0,
              },
            };
          });

          if (Number(data.senderId) !== Number(senderId)) {
            setTypingUsers((prev) => ({ ...prev, [Number(data.senderId)]: false }));
          }
        });

        client.subscribe("/topic/online-users", (msg) => {
          const ids = JSON.parse(msg.body).map(Number);
          setOnlineUsers(ids);
        });

        client.subscribe(`/topic/typing/${senderId}`, (msg) => {
          const data = JSON.parse(msg.body);
          const fromId = Number(data.senderId);
          setTypingUsers((prev) => ({ ...prev, [fromId]: Boolean(data.typing) }));

          if (typingTimeoutsRef.current[fromId]) {
            clearTimeout(typingTimeoutsRef.current[fromId]);
          }
          if (data.typing) {
            typingTimeoutsRef.current[fromId] = setTimeout(() => {
              setTypingUsers((prev) => ({ ...prev, [fromId]: false }));
            }, 2500);
          }
        });
      },
    });

    client.activate();
    setStompClient(client);

    return () => client.deactivate();
  }, [senderId]);

  useEffect(() => {
    if (!selectedUser || !senderId) return;
    setSelectedMsgIds([]);
    setEditingMsg(null);
    setReplyToMsg(null);
    setActiveMsgMenuId(null);
    setInChatSearchOpen(false);
    setInChatQuery("");
    initialScrollPendingRef.current = true;

    API.get(`/chat/messages/${senderId}/${selectedUser.id}`)
      .then((res) => {
        const normalized = (res.data || []).map((msg) => ({
          ...msg,
          senderId: Number(msg.senderId),
          receiverId: Number(msg.receiverId),
        }));
        setMessages(normalized);
      })
      .catch(console.error);
  }, [selectedUser, senderId]);

  const toggleSelectMsg = (id) => {
    if (!id) return;
    setSelectedMsgIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const canEditMsg = (msg) =>
    Boolean(
      msg?.id &&
        Number(msg.senderId) === Number(senderId) &&
        !msg.deletedForEveryone &&
        (!msg.mediaType || msg.mediaType === "TEXT") &&
        !msg.content?.startsWith("__")
    );

  const startEditMsg = (msg) => {
    if (!canEditMsg(msg)) return;
    setReplyToMsg(null);
    setEditingMsg({ id: msg.id, content: msg.content });
    setText(msg.content || "");
    setSelectedMsgIds([]);
    setActiveMsgMenuId(null);
  };

  const startReplyMsg = (msg) => {
    if (!msg || msg.deletedForEveryone) return;
    const senderName =
      Number(msg.senderId) === Number(senderId)
        ? "You"
        : selectedUser?.name || "Developer";
    const preview = msg.content
      ? msg.content.slice(0, 140)
      : msg.mediaType === "IMAGE"
      ? "📷 Photo"
      : msg.mediaType === "VIDEO"
      ? "🎬 Video"
      : `📄 ${msg.fileName || "Document"}`;
    setEditingMsg(null);
    setReplyToMsg({
      id: msg.id,
      senderName,
      content: preview,
      mediaType: msg.mediaType || "TEXT",
    });
    setSelectedMsgIds([]);
    setActiveMsgMenuId(null);
  };

  const scrollToMessage = (msgId) => {
    if (!msgId) return;
    const el = document.getElementById(`chat-msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMsgId(msgId);
      setTimeout(() => setHighlightedMsgId(null), 1600);
    }
  };

  const copySelectedMessages = async () => {
    const selectedObjs = messages.filter((m) => selectedMsgIds.includes(m.id));
    const joined = selectedObjs
      .map((m) => m.content)
      .filter((c) => Boolean(c && !c.startsWith("__")))
      .join("\n");
    if (!joined) {
      showToast("No text selected to copy", "info");
      return;
    }
    try {
      await navigator.clipboard.writeText(joined);
      showToast("Copied to clipboard", "success");
    } catch {
      showToast("Could not copy text", "error");
    }
    setSelectedMsgIds([]);
  };

  const handleForwardToUser = async (targetUser) => {
    if (!targetUser || selectedMsgIds.length === 0 || forwardSending) return;
    setForwardSending(true);
    try {
      const selectedObjs = messages.filter((m) => selectedMsgIds.includes(m.id));
      for (const m of selectedObjs) {
        if (!m.content || m.deletedForEveryone || m.content.startsWith("__")) continue;
        await API.post("/chat/send", {
          receiverId: targetUser.id,
          content: m.content,
        });
      }
      showToast(`Forwarded to ${targetUser.name}`, "success");
      setForwardModalOpen(false);
      setSelectedMsgIds([]);
      loadSummary();
    } catch {
      showToast("Could not forward messages", "error");
    } finally {
      setForwardSending(false);
    }
  };

  const handleClearChat = async () => {
    if (!selectedUser) return;
    try {
      await API.post(`/chat/clear/${selectedUser.id}`);
      setMessages([]);
      setClearChatModalOpen(false);
      loadSummary();
      showToast("Chat cleared for you", "success");
    } catch {
      showToast("Could not clear chat", "error");
    }
  };

  const handleDeleteMessages = async (mode) => {
    if (selectedMsgIds.length === 0 || deletingMsgs) return;
    setDeletingMsgs(true);
    try {
      await API.post("/chat/messages/delete", {
        messageIds: selectedMsgIds,
        mode,
      });
      if (mode === "EVERYONE") {
        setMessages((prev) =>
          prev.map((m) =>
            selectedMsgIds.includes(m.id)
              ? {
                  ...m,
                  deletedForEveryone: true,
                  edited: false,
                  content: "This message was deleted",
                  mediaUrl: null,
                  mediaType: "TEXT",
                }
              : m
          )
        );
      } else {
        setMessages((prev) => prev.filter((m) => !selectedMsgIds.includes(m.id)));
      }
      setSelectedMsgIds([]);
      setDeleteModalOpen(false);
      loadSummary();
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not delete selected messages", "error");
    } finally {
      setDeletingMsgs(false);
    }
  };

  const sendMessage = async () => {
    if (!text.trim() || !selectedUser) return;

    if (editingMsg) {
      try {
        const res = await API.put(`/chat/messages/${editingMsg.id}`, {
          content: text.trim(),
        });
        const updated = res.data;
        setMessages((prev) =>
          prev.map((m) =>
            Number(m.id) === Number(editingMsg.id)
              ? { ...m, content: updated.content, edited: true }
              : m
          )
        );
        setEditingMsg(null);
        setText("");
      } catch (err) {
        showToast(err?.response?.data?.message || "Could not edit message", "error");
      }
      return;
    }

    const trimmed = text.trim();
    if (!trimmed) return;

    const replyPayload = replyToMsg
      ? {
          replyToId: replyToMsg.id,
          replyToSenderName: replyToMsg.senderName,
          replyToContent: replyToMsg.content,
          replyToMediaType: replyToMsg.mediaType,
        }
      : {};

    if (stompClient?.connected) {
      try {
        const msg = {
          senderId,
          receiverId: selectedUser.id,
          content: trimmed,
          seen: false,
          ...replyPayload,
        };

        stompClient.publish({
          destination: "/app/private-message",
          body: JSON.stringify(msg),
        });

        stompClient.publish({
          destination: "/app/typing",
          body: JSON.stringify({
            senderId,
            receiverId: selectedUser.id,
            typing: false,
          }),
        });

        setText("");
        setReplyToMsg(null);
        setShowEmojiPicker(false);
        return;
      } catch {
        // Fallback to REST below
      }
    }

    try {
      const res = await API.post("/chat/send", {
        receiverId: selectedUser.id,
        content: trimmed,
        ...replyPayload,
      });
      const saved = res.data;
      if (saved) {
        setMessages((prev) =>
          prev.some((m) => Number(m.id) === Number(saved.id)) ? prev : [...prev, saved]
        );
      }
      setText("");
      setReplyToMsg(null);
      setShowEmojiPicker(false);
      loadSummary();
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not send message", "error");
    }
  };

  const handleTypingChange = (val) => {
    setText(val);
    if (!selectedUser || !stompClient?.active) return;

    const now = Date.now();
    if (val.trim() && now - lastTypingSentRef.current > 1200) {
      lastTypingSentRef.current = now;
      stompClient.publish({
        destination: "/app/typing",
        body: JSON.stringify({
          senderId,
          receiverId: selectedUser.id,
          typing: true,
        }),
      });
    }
  };

  const addEmoji = (emoji) => {
    setText((prev) => prev + emoji);
  };

  const handlePickAttachment = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setShowAttachMenu(false);
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      showToast("Attachment must be 20MB or smaller", "error");
      return;
    }
    const kind = file.type.startsWith("image/")
      ? "IMAGE"
      : file.type.startsWith("video/")
      ? "VIDEO"
      : "FILE";
    const previewUrl = kind === "FILE" ? null : URL.createObjectURL(file);
    setAttachmentDraft({ file, previewUrl, kind, caption: "" });
  };

  const cancelAttachmentDraft = () => {
    if (attachmentDraft?.previewUrl) {
      URL.revokeObjectURL(attachmentDraft.previewUrl);
    }
    setAttachmentDraft(null);
  };

  const sendAttachment = async () => {
    if (!attachmentDraft || !selectedUser || uploadingAttachment) return;
    setUploadingAttachment(true);
    try {
      const fd = new FormData();
      fd.append("receiverId", String(selectedUser.id));
      fd.append("caption", attachmentDraft.caption.trim());
      fd.append("file", attachmentDraft.file);

      await API.post("/chat/attachment", fd);
      cancelAttachmentDraft();
      showToast("Attachment sent!", "success");
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to send attachment", "error");
    } finally {
      setUploadingAttachment(false);
    }
  };

  useEffect(() => {
    if (!selectedUser || !stompClient?.active) return;

    const hasUnseen = messages.some(
      (m) =>
        Number(m.senderId) === Number(selectedUser.id) &&
        Number(m.receiverId) === Number(senderId) &&
        !m.seen
    );

    if (!hasUnseen) return;

    stompClient.publish({
      destination: "/app/seen",
      body: JSON.stringify({
        senderId: selectedUser.id,
        receiverId: senderId,
      }),
    });

    setChatSummary((prev) => ({
      ...prev,
      [Number(selectedUser.id)]: {
        ...(prev[Number(selectedUser.id)] || {}),
        unreadCount: 0,
      },
    }));
    window.dispatchEvent(new Event("messagesUpdated"));
  }, [messages, selectedUser, senderId, stompClient]);

  const scrollToBottom = (instant = false) => {
    const el = messagesContainerRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: instant ? "auto" : "smooth",
      });
    });
  };

  useEffect(() => {
    if (messages.length === 0) return;
    const isInitial = initialScrollPendingRef.current;
    initialScrollPendingRef.current = false;
    scrollToBottom(isInitial);
    if (isInitial) {
      const t1 = setTimeout(() => scrollToBottom(true), 120);
      const t2 = setTimeout(() => scrollToBottom(true), 350);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [messages, selectedUser?.id]);

  const currentUser = users.find((u) => Number(u.id) === Number(senderId));

  const filteredUsers = users
    .filter((u) => Number(u.id) !== Number(senderId))
    .filter((u) => {
      const uid = Number(u.id);
      const isFollowed = followingIds.includes(uid);
      const hasChatHistory = Boolean(chatSummary[uid] || chatSummary[String(uid)]);
      const isSelectedOrParam =
        Number(selectedUser?.id) === uid || (userId && Number(userId) === uid);
      return isFollowed || hasChatHistory || isSelectedOrParam;
    })
    .filter((u) =>
      `${u.name || ""} ${u.email || ""}`
        .toLowerCase()
        .includes(searchTerm.trim().toLowerCase())
    )
    .sort((a, b) => {
      const sumA = chatSummary[a.id] || chatSummary[String(a.id)];
      const sumB = chatSummary[b.id] || chatSummary[String(b.id)];
      const timeA = sumA?.lastTimestamp ? new Date(sumA.lastTimestamp).getTime() : 0;
      const timeB = sumB?.lastTimestamp ? new Date(sumB.lastTimestamp).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      const onlineA = onlineUsers.includes(Number(a.id)) ? 1 : 0;
      const onlineB = onlineUsers.includes(Number(b.id)) ? 1 : 0;
      if (onlineB !== onlineA) return onlineB - onlineA;
      return (a.name || "").localeCompare(b.name || "");
    });

  const filteredMessages = messages.filter((msg) => {
    if (!selectedUser) return false;
    const belongs =
      (Number(msg.senderId) === Number(senderId) &&
        Number(msg.receiverId) === Number(selectedUser.id)) ||
      (Number(msg.senderId) === Number(selectedUser.id) &&
        Number(msg.receiverId) === Number(senderId));
    if (!belongs) return false;
    if (inChatSearchOpen && inChatQuery.trim()) {
      return (msg.content || "").toLowerCase().includes(inChatQuery.trim().toLowerCase());
    }
    return true;
  });

  const renderTicks = (msg) => {
    if (Number(msg.senderId) !== Number(senderId)) return null;
    if (msg.seen) {
      return <span className="text-[#53bdeb] font-bold tracking-tighter">✓✓</span>;
    }
    const isReceiverOnline = onlineUsers.includes(Number(msg.receiverId));
    return (
      <span className="text-slate-500 dark:text-slate-300/80 font-bold tracking-tighter">
        {isReceiverOnline ? "✓✓" : "✓"}
      </span>
    );
  };

  return (
    <div className="flex h-full bg-[#F8FAFC] dark:bg-[#090D16] font-sans transition-colors duration-200 overflow-hidden">
      {/* CONTACTS SIDEBAR */}
      <div
        className={`${
          showSidebar ? "flex" : "hidden"
        } md:flex w-full md:w-[34%] lg:w-[30%] min-w-0 min-h-0 md:min-w-[290px] border-r border-slate-200 dark:border-slate-800 flex-col bg-white dark:bg-[#111b21]`}
      >
        {/* Header */}
        <div className="h-[62px] bg-[#f0f2f5] dark:bg-[#202c33] flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-700/70 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar
              name={currentUser?.name || "You"}
              profileImage={currentUser?.profileImage}
              size="w-10 h-10"
              online={true}
            />
            <div className="min-w-0">
              <h2 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                {currentUser?.name || "Chats"}
              </h2>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                {onlineUsers.length} online
              </p>
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="p-2.5 border-b border-slate-100 dark:border-slate-800/80">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search or start new chat..."
              className="w-full bg-[#f0f2f5] dark:bg-[#202c33] text-slate-800 dark:text-white text-sm py-2 pl-9 pr-8 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Users List */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-slate-100 dark:divide-slate-800/50">
          {filteredUsers.map((user) => {
            const summary = chatSummary[user.id] || chatSummary[String(user.id)];
            const unreadCount = summary?.unreadCount || 0;
            const isTyping = typingUsers[Number(user.id)];
            const isOnline = onlineUsers.includes(Number(user.id));

            return (
              <div
                key={user.id}
                onClick={() => {
                  setSelectedUser(user);
                  setShowSidebar(false);
                  setChatSummary((prev) => ({
                    ...prev,
                    [user.id]: { ...(prev[user.id] || {}), unreadCount: 0 },
                  }));
                }}
                className={`flex items-center justify-between px-4 py-3 cursor-pointer transition ${
                  selectedUser?.id === user.id
                    ? "bg-[#f0f2f5] dark:bg-[#2a3942]"
                    : "hover:bg-slate-50 dark:hover:bg-[#202c33]/70"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <Avatar
                    name={user.name}
                    profileImage={user.profileImage}
                    size="w-12 h-12"
                    online={isOnline}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {user.name}
                      </h4>
                      {summary?.lastTimestamp && (
                        <span
                          className={`text-[11px] shrink-0 ${
                            unreadCount > 0
                              ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                              : "text-slate-400"
                          }`}
                        >
                          {formatSidebarTime(summary.lastTimestamp)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p
                        className={`text-xs truncate ${
                          isTyping
                            ? "text-emerald-500 font-medium"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {isTyping
                          ? "typing..."
                          : summary?.lastMessage
                          ? formatPreviewText(summary.lastMessage)
                          : isOnline
                          ? "online"
                          : "Tap to chat"}
                      </p>

                      {unreadCount > 0 && selectedUser?.id !== user.id && (
                        <span className="bg-emerald-500 text-white text-[11px] font-bold min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center shrink-0">
                          {unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* CHAT AREA */}
      <div className={`flex-1 min-w-0 min-h-0 flex flex-col relative ${showSidebar ? "hidden md:flex" : "flex"}`}>
        {selectedUser ? (
          <>
            {/* Chat Header (switches to WhatsApp Selection Bar when messages are selected) */}
            {selectedMsgIds.length > 0 ? (() => {
              const selectedObjs = messages.filter((m) => selectedMsgIds.includes(m.id));
              const singleEditable = selectedObjs.length === 1 && canEditMsg(selectedObjs[0]) ? selectedObjs[0] : null;
              return (
                <div className="h-[62px] bg-emerald-700 dark:bg-[#005c4b] text-white flex items-center justify-between px-3 sm:px-4 shrink-0 gap-2">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedMsgIds([])}
                      className="p-1.5 rounded-full hover:bg-white/15 transition"
                      aria-label="Cancel selection"
                    >
                      <X className="w-5 h-5" />
                    </button>
                    <span className="font-bold text-sm sm:text-base">
                      {selectedMsgIds.length} selected
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {selectedObjs.length === 1 && !selectedObjs[0]?.deletedForEveryone && (
                      <button
                        type="button"
                        onClick={() => startReplyMsg(selectedObjs[0])}
                        className="p-2 rounded-xl hover:bg-white/15 transition"
                        title="Reply"
                      >
                        <Reply className="w-4 h-4" />
                      </button>
                    )}
                    {singleEditable && (
                      <button
                        type="button"
                        onClick={() => startEditMsg(singleEditable)}
                        className="p-2 rounded-xl hover:bg-white/15 transition"
                        title="Edit message"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={copySelectedMessages}
                      className="p-2 rounded-xl hover:bg-white/15 transition"
                      title="Copy text"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setForwardModalOpen(true)}
                      className="p-2 rounded-xl hover:bg-white/15 transition"
                      title="Forward"
                    >
                      <Forward className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteModalOpen(true)}
                      className="p-2 rounded-xl hover:bg-white/15 transition"
                      title="Delete selected"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })() : (
            <div className="h-[62px] bg-[#f0f2f5] dark:bg-[#202c33] flex items-center justify-between px-3 sm:px-4 border-b border-slate-200 dark:border-slate-700/70 shrink-0 gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowSidebar(true)}
                  className="md:hidden p-1 text-slate-700 dark:text-slate-200"
                  aria-label="Back to contacts"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                <div
                  onClick={() => navigate(`/profile/${selectedUser.id}`)}
                  className="flex items-center gap-3 cursor-pointer min-w-0"
                >
                  <Avatar
                    name={selectedUser.name}
                    profileImage={selectedUser.profileImage}
                    size="w-10 h-10"
                    online={onlineUsers.includes(Number(selectedUser.id))}
                  />
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white truncate hover:underline">
                      {selectedUser.name}
                    </h3>
                    {onlineUsers.includes(Number(selectedUser.id)) ? (
                      <p className="text-xs text-emerald-500">online</p>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">offline</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setInChatSearchOpen((v) => !v)}
                  className={`p-2 rounded-xl transition ${
                    inChatSearchOpen
                      ? "bg-emerald-500 text-white"
                      : "bg-white/80 dark:bg-slate-700/70 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600"
                  }`}
                  title="Search in chat"
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => startGlobalCall(selectedUser, "audio")}
                  className="p-2 rounded-xl bg-white/80 dark:bg-slate-700/70 text-slate-700 dark:text-slate-200 hover:bg-emerald-500 hover:text-white transition"
                  title="Voice Call"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => startGlobalCall(selectedUser, "video")}
                  className="p-2 rounded-xl bg-white/80 dark:bg-slate-700/70 text-slate-700 dark:text-slate-200 hover:bg-indigo-600 hover:text-white transition"
                  title="Video Call"
                >
                  <Video className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setClearChatModalOpen(true)}
                  className="p-2 rounded-xl bg-white/80 dark:bg-slate-700/70 text-slate-700 dark:text-slate-200 hover:bg-rose-500 hover:text-white transition"
                  title="Clear chat"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            )}

            {/* In-Chat Search Bar */}
            {inChatSearchOpen && (
              <div className="px-3 py-2 bg-white dark:bg-[#182229] border-b border-slate-200 dark:border-slate-700/70 flex items-center gap-2 shrink-0">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  value={inChatQuery}
                  onChange={(e) => setInChatQuery(e.target.value)}
                  placeholder="Search messages in this chat..."
                  autoFocus
                  className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setInChatQuery("");
                    setInChatSearchOpen(false);
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Messages Area */}
            <div
              ref={messagesContainerRef}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5 space-y-2 bg-[#efeae2] dark:bg-[#0b141a]"
            >
              {(() => {
                const firstUnreadIdx = filteredMessages.findIndex(
                  (m) => Number(m.senderId) !== Number(senderId) && !m.seen
                );
                return filteredMessages.map((msg, i) => {
                  const isMine = Number(msg.senderId) === Number(senderId);
                  const currentLabel = getDateLabel(msg.timestamp);
                  const prevLabel = i > 0 ? getDateLabel(filteredMessages[i - 1].timestamp) : null;
                  const showDatePill = currentLabel && currentLabel !== prevLabel;
                  const showUnreadPill = i === firstUnreadIdx;
                  const mediaSrc = msg.mediaUrl ? resolveImageUrl(msg.mediaUrl) : null;

                  return (
                    <div key={msg.id || i} id={msg.id ? `chat-msg-${msg.id}` : undefined}>
                      {showDatePill && (
                        <div className="flex justify-center my-3">
                          <span className="px-3 py-1 rounded-lg text-[11px] font-semibold bg-white/90 dark:bg-[#182229] text-slate-600 dark:text-slate-300 shadow-sm">
                            {currentLabel}
                          </span>
                        </div>
                      )}
                      {showUnreadPill && (
                        <div className="flex justify-center my-2">
                          <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            Unread Messages
                          </span>
                        </div>
                      )}

                    <div
                      onTouchStart={(e) => {
                        if (selectedMsgIds.length > 0 || !msg.id) return;
                        const t = e.touches[0];
                        touchSwipeRef.current = { x: t.clientX, y: t.clientY, msgId: msg.id };
                        if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
                        longPressTimerRef.current = setTimeout(() => {
                          if (navigator.vibrate) navigator.vibrate(15);
                          setSelectedMsgIds([msg.id]);
                          setActiveMsgMenuId(null);
                          touchSwipeRef.current = null;
                        }, 450);
                      }}
                      onTouchMove={(e) => {
                        const start = touchSwipeRef.current;
                        if (!start || start.msgId !== msg.id) return;
                        const t = e.touches[0];
                        const dx = t.clientX - start.x;
                        const dy = Math.abs(t.clientY - start.y);
                        if (Math.abs(dx) > 8 || dy > 8) {
                          if (longPressTimerRef.current) {
                            clearTimeout(longPressTimerRef.current);
                            longPressTimerRef.current = null;
                          }
                        }
                        if (!msg.deletedForEveryone && dx > 12 && dx > dy * 1.4) {
                          setSwipeState({ msgId: msg.id, offsetX: Math.min(68, dx) });
                        }
                      }}
                      onTouchEnd={() => {
                        if (longPressTimerRef.current) {
                          clearTimeout(longPressTimerRef.current);
                          longPressTimerRef.current = null;
                        }
                        if (swipeState.msgId === msg.id && swipeState.offsetX >= 48) {
                          if (navigator.vibrate) navigator.vibrate(12);
                          startReplyMsg(msg);
                        }
                        touchSwipeRef.current = null;
                        if (swipeState.msgId === msg.id) {
                          setSwipeState({ msgId: null, offsetX: 0 });
                        }
                      }}
                      onTouchCancel={() => {
                        if (longPressTimerRef.current) {
                          clearTimeout(longPressTimerRef.current);
                          longPressTimerRef.current = null;
                        }
                        touchSwipeRef.current = null;
                        setSwipeState({ msgId: null, offsetX: 0 });
                      }}
                      onClick={() => {
                        if (selectedMsgIds.length > 0 && msg.id) {
                          toggleSelectMsg(msg.id);
                        } else if (activeMsgMenuId) {
                          setActiveMsgMenuId(null);
                        }
                      }}
                      style={{
                        transform:
                          swipeState.msgId === msg.id && swipeState.offsetX > 0
                            ? `translateX(${swipeState.offsetX}px)`
                            : undefined,
                      }}
                      className={`group relative flex items-center gap-2 rounded-xl px-1 py-0.5 transition-transform duration-150 ${
                        isMine ? "justify-end" : "justify-start"
                      } ${
                        msg.id && selectedMsgIds.includes(msg.id)
                          ? "bg-emerald-500/20"
                          : ""
                      }`}
                    >
                      {swipeState.msgId === msg.id && swipeState.offsetX > 18 && (
                        <span
                          style={{ left: `-${Math.min(34, swipeState.offsetX - 8)}px` }}
                          className="absolute top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </span>
                      )}
                      {selectedMsgIds.length > 0 && msg.id && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectMsg(msg.id);
                          }}
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            selectedMsgIds.includes(msg.id)
                              ? "bg-emerald-600 border-emerald-600 text-white"
                              : "border-slate-400 dark:border-slate-500 bg-white/70 dark:bg-slate-800/70"
                          }`}
                        >
                          {selectedMsgIds.includes(msg.id) && <Check className="w-3.5 h-3.5" />}
                        </button>
                      )}

                      <div
                        className={`relative px-3 py-2 max-w-[85%] sm:max-w-[70%] text-sm rounded-xl shadow-sm transition-all ${
                          highlightedMsgId && Number(highlightedMsgId) === Number(msg.id)
                            ? "ring-2 ring-amber-400 scale-[1.02]"
                            : ""
                        } ${
                          isMine
                            ? "bg-[#d9fdd3] text-slate-900 dark:bg-[#005c4b] dark:text-white rounded-tr-sm"
                            : "bg-white dark:bg-[#202c33] text-slate-900 dark:text-slate-100 rounded-tl-sm"
                        }`}
                      >
                        {msg.id && selectedMsgIds.length === 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMsgMenuId((cur) => (cur === msg.id ? null : msg.id));
                            }}
                            className={`hidden sm:inline-flex absolute top-1 ${
                              isMine ? "left-1" : "right-1"
                            } opacity-0 sm:group-hover:opacity-100 p-0.5 rounded bg-black/10 dark:bg-white/10 hover:bg-black/20 transition z-10`}
                            aria-label="Message options"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {activeMsgMenuId === msg.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute top-6 ${
                              isMine ? "right-0" : "left-0"
                            } z-30 w-36 rounded-xl bg-white dark:bg-[#233138] border border-slate-200 dark:border-slate-700 shadow-xl py-1 text-xs font-semibold text-slate-800 dark:text-slate-100`}
                          >
                            {!msg.deletedForEveryone && (
                              <button
                                type="button"
                                onClick={() => startReplyMsg(msg)}
                                className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700/70 text-left"
                              >
                                <Reply className="w-3.5 h-3.5 text-emerald-500" />
                                <span>Reply</span>
                              </button>
                            )}
                            {canEditMsg(msg) && (
                              <button
                                type="button"
                                onClick={() => startEditMsg(msg)}
                                className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700/70 text-left"
                              >
                                <Pencil className="w-3.5 h-3.5 text-indigo-500" />
                                <span>Edit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMsgIds([msg.id]);
                                setActiveMsgMenuId(null);
                              }}
                              className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700/70 text-left"
                            >
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                              <span>Select</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMsgIds([msg.id]);
                                setActiveMsgMenuId(null);
                                setDeleteModalOpen(true);
                              }}
                              className="w-full flex items-center gap-2 px-3 py-2 hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-left"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                        {msg.content?.startsWith("__GAME_INVITE__|") ||
                        msg.content?.startsWith("__PARTY_INVITE__|") ? (() => {
                          const isParty = msg.content.startsWith("__PARTY_INVITE__|");
                          const [, roomId, gameSlug, gameTitle, maxPlayers] = msg.content.split("|");
                          const gameIcon =
                            inviteGames.find((g) => g.slug === gameSlug)?.icon || (isParty ? "🎉" : "🎮");
                          return (
                            <div className="min-w-0 sm:min-w-[215px] space-y-2 py-0.5">
                              <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-lg bg-indigo-600/15 dark:bg-white/15 flex items-center justify-center text-lg shrink-0">
                                  {gameIcon}
                                </div>
                                <div>
                                  <p className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                                    {isParty ? `Party Invite (${maxPlayers || 4}P)` : "Game Challenge"}
                                  </p>
                                  <p className="font-bold text-sm">{gameTitle || "Multiplayer Game"}</p>
                                </div>
                              </div>
                              <button
                                onClick={() =>
                                  navigate(isParty ? `/games/party/${roomId}` : `/games/multi/${roomId}`)
                                }
                                className={`w-full py-1.5 px-3 rounded-lg text-white text-xs font-bold transition ${
                                  isParty
                                    ? "bg-amber-600 hover:bg-amber-500"
                                    : "bg-indigo-600 hover:bg-indigo-500"
                                }`}
                              >
                                {isParty ? "Join Party →" : "Join & Play →"}
                              </button>
                              <div className="flex justify-end items-center gap-1 text-[10px] opacity-75">
                                <span>{formatMessageTime(msg.timestamp)}</span>
                                {renderTicks(msg)}
                              </div>
                            </div>
                          );
                        })() : (
                          <div className="space-y-1.5">
                            {!msg.deletedForEveryone && (msg.replyToId || msg.replyToContent) && (
                              <div
                                onClick={(e) => {
                                  e.stopPropagation();
                                  scrollToMessage(msg.replyToId);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-black/25 border-l-4 border-emerald-500 cursor-pointer hover:bg-black/10 transition text-xs"
                              >
                                <p className="font-bold text-[11px] text-emerald-600 dark:text-emerald-400 truncate">
                                  {msg.replyToSenderName || "Message"}
                                </p>
                                <p className="opacity-80 truncate">
                                  {msg.replyToContent || "Attachment"}
                                </p>
                              </div>
                            )}

                            {mediaSrc && msg.mediaType === "IMAGE" && (
                              <img
                                src={mediaSrc}
                                alt={msg.fileName || "Photo"}
                                onLoad={() => scrollToBottom(true)}
                                onClick={() =>
                                  setLightbox({ open: true, src: mediaSrc, alt: msg.fileName || "Photo" })
                                }
                                className="max-h-72 w-auto rounded-lg object-contain cursor-pointer bg-black/10"
                              />
                            )}

                            {mediaSrc && msg.mediaType === "VIDEO" && (
                              <video
                                src={mediaSrc}
                                controls
                                playsInline
                                preload="metadata"
                                className="max-h-72 w-full rounded-lg bg-black"
                              />
                            )}

                            {mediaSrc && msg.mediaType === "FILE" && (
                              <a
                                href={mediaSrc}
                                download={msg.fileName || "document"}
                                className="flex items-center gap-3 p-2.5 rounded-xl bg-black/5 dark:bg-black/25 hover:bg-black/10 dark:hover:bg-black/35 transition"
                              >
                                <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                                  <FileText className="w-5 h-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold truncate">
                                    {msg.fileName || "Document"}
                                  </p>
                                  {msg.fileSize && (
                                    <p className="text-[11px] opacity-70">
                                      {formatFileSize(msg.fileSize)}
                                    </p>
                                  )}
                                </div>
                                <Download className="w-4 h-4 shrink-0 opacity-80" />
                              </a>
                            )}

                            {msg.deletedForEveryone ? (
                              <div className="inline-flex items-center gap-1.5 italic text-slate-500 dark:text-slate-300/75 text-xs sm:text-sm">
                                <Ban className="w-3.5 h-3.5 shrink-0" />
                                <span>This message was deleted</span>
                                <span className="ml-2 text-[10px] opacity-75">
                                  {formatMessageTime(msg.timestamp)}
                                </span>
                              </div>
                            ) : (() => {
                              const callLog = parseCallLog(msg.content);
                              if (callLog) {
                                const CallIcon = callLog.isMissed
                                  ? callLog.isVideo
                                    ? VideoOff
                                    : PhoneMissed
                                  : callLog.isVideo
                                  ? Video
                                  : PhoneCall;
                                return (
                                  <div className="inline-flex items-center gap-2 whitespace-pre-wrap break-words leading-relaxed">
                                    <CallIcon
                                      className={`w-4 h-4 shrink-0 ${
                                        callLog.isMissed ? "text-rose-400" : "text-emerald-400"
                                      }`}
                                    />
                                    <span>{callLog.text}</span>
                                    <span className="inline-flex items-center gap-1 ml-2 text-[10px] text-slate-500 dark:text-slate-300/80 select-none">
                                      <span>{formatMessageTime(msg.timestamp)}</span>
                                      {renderTicks(msg)}
                                    </span>
                                  </div>
                                );
                              }
                              return (
                                <div className="whitespace-pre-wrap break-words leading-relaxed">
                                  {msg.content}
                                  <span className="inline-flex items-center gap-1 ml-2 float-right translate-y-1 text-[10px] text-slate-500 dark:text-slate-300/80 select-none">
                                    {msg.edited && <span className="italic opacity-80 mr-0.5">Edited</span>}
                                    <span>{formatMessageTime(msg.timestamp)}</span>
                                    {renderTicks(msg)}
                                  </span>
                                </div>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
                });
              })()}

              {typingUsers[Number(selectedUser.id)] && (
                <div className="flex justify-start">
                  <div
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl rounded-tl-sm bg-white dark:bg-[#202c33] border border-slate-200/80 dark:border-slate-700/70 shadow-sm"
                    aria-label={`${selectedUser.name} is typing`}
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-bounce" />
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Emoji Picker Popover */}
            {showEmojiPicker && (
              <Suspense fallback={null}>
                <EmojiPickerPopover
                  onSelect={addEmoji}
                  onClose={() => setShowEmojiPicker(false)}
                />
              </Suspense>
            )}

            {/* Attachment Menu Popover */}
            {showAttachMenu && (
              <div className="absolute bottom-16 left-14 z-30 w-48 bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-1.5 space-y-1">
                <button
                  type="button"
                  onClick={() => mediaInputRef.current?.click()}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2a3942] transition"
                >
                  <ImageIcon className="w-4 h-4 text-indigo-500" />
                  Photo or Video
                </button>
                <button
                  type="button"
                  onClick={() => docInputRef.current?.click()}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2a3942] transition"
                >
                  <FileText className="w-4 h-4 text-emerald-500" />
                  Document
                </button>
              </div>
            )}

            {/* Hidden File Inputs */}
            <input
              ref={mediaInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={handlePickAttachment}
              className="hidden"
            />
            <input
              ref={docInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.txt,.zip,.rar,.csv,.json,.md"
              onChange={handlePickAttachment}
              className="hidden"
            />

            {/* Reply Preview Banner */}
            {replyToMsg && (
              <div className="px-3 py-2 bg-white dark:bg-[#182229] border-t border-slate-200 dark:border-slate-700/70 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0 border-l-4 border-indigo-500 pl-2.5">
                  <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                    Replying to {replyToMsg.senderName}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    {replyToMsg.content}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyToMsg(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  aria-label="Cancel reply"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Editing Message Banner */}
            {editingMsg && (
              <div className="px-3 py-2 bg-white dark:bg-[#182229] border-t border-slate-200 dark:border-slate-700/70 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0 border-l-4 border-emerald-500 pl-2.5">
                  <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    Editing message
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    {editingMsg.content}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingMsg(null);
                    setText("");
                  }}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  aria-label="Cancel edit"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Input Bar (WhatsApp-style curved pill) */}
            <div className="px-2.5 py-2 sm:px-3.5 sm:py-2.5 flex gap-2 items-center bg-[#efeae2] dark:bg-[#0b141a] shrink-0">
              <div className="flex-1 min-w-0 flex items-center gap-1 bg-white dark:bg-[#202c33] rounded-[26px] px-2 py-1 shadow-sm border border-slate-200/80 dark:border-slate-700/60">
                <button
                  type="button"
                  onClick={() => {
                    setShowEmojiPicker((v) => !v);
                    setShowAttachMenu(false);
                  }}
                  className={`p-1.5 rounded-full transition shrink-0 ${
                    showEmojiPicker
                      ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                      : "text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/70"
                  }`}
                  aria-label="Toggle emoji picker"
                >
                  <Smile className="w-5 h-5" />
                </button>

                <input
                  value={text}
                  onChange={(e) => handleTypingChange(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
                  className="flex-1 min-w-0 bg-transparent px-1.5 py-1.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                  placeholder="Message..."
                />

                <button
                  type="button"
                  onClick={() => {
                    setShowAttachMenu((v) => !v);
                    setShowEmojiPicker(false);
                  }}
                  className={`p-1.5 rounded-full transition shrink-0 ${
                    showAttachMenu
                      ? "bg-indigo-500/20 text-indigo-600 dark:text-indigo-400"
                      : "text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/70"
                  }`}
                  aria-label="Attach file"
                >
                  <Paperclip className="w-5 h-5" />
                </button>
              </div>

              <button
                type="button"
                onClick={sendMessage}
                disabled={!text.trim()}
                className="w-10 h-10 sm:w-11 sm:h-11 inline-flex items-center justify-center bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white rounded-full shadow-sm transition shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4 translate-x-[1px]" />
              </button>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-[#efeae2] dark:bg-[#0b141a]">
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-3xl mb-3">
              💬
            </div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-white">Nexora Messages</h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-xs mt-1">
              Select a developer from the left sidebar to chat, share media, or start a voice/video call.
            </p>
          </div>
        )}
      </div>

      {/* ATTACHMENT PREVIEW MODAL */}
      {attachmentDraft && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#111b21] border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                Send Attachment
              </h3>
              <button
                type="button"
                onClick={cancelAttachmentDraft}
                disabled={uploadingAttachment}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-slate-100 dark:bg-slate-900 rounded-xl overflow-hidden flex items-center justify-center max-h-72">
                {attachmentDraft.kind === "IMAGE" ? (
                  <img
                    src={attachmentDraft.previewUrl}
                    alt="Attachment preview"
                    className="max-h-72 w-auto object-contain"
                  />
                ) : attachmentDraft.kind === "VIDEO" ? (
                  <video
                    src={attachmentDraft.previewUrl}
                    controls
                    className="max-h-72 w-full"
                  />
                ) : (
                  <div className="p-8 flex flex-col items-center gap-2 text-center">
                    <FileText className="w-10 h-10 text-indigo-500" />
                    <p className="text-sm font-bold text-slate-800 dark:text-white break-all">
                      {attachmentDraft.file.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatFileSize(attachmentDraft.file.size)}
                    </p>
                  </div>
                )}
              </div>

              <input
                type="text"
                value={attachmentDraft.caption}
                onChange={(e) =>
                  setAttachmentDraft((prev) => ({ ...prev, caption: e.target.value }))
                }
                onKeyDown={(e) => e.key === "Enter" && sendAttachment()}
                placeholder="Add a caption (optional)..."
                className="w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#202c33] text-sm text-slate-900 dark:text-white outline-none"
              />

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={cancelAttachmentDraft}
                  disabled={uploadingAttachment}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={sendAttachment}
                  disabled={uploadingAttachment}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition"
                >
                  {uploadingAttachment ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  {uploadingAttachment ? "Sending..." : "Send"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* IMAGE LIGHTBOX */}
      {lightbox.open && (
        <div
          onClick={() => setLightbox({ open: false, src: "", alt: "" })}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightbox({ open: false, src: "", alt: "" })}
            className="absolute top-4 right-4 p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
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

      {/* WHATSAPP-STYLE DELETE MESSAGES MODAL */}
      {deleteModalOpen && (() => {
        const selectedObjs = messages.filter((m) => selectedMsgIds.includes(m.id));
        const allMineAndNotDeleted =
          selectedObjs.length > 0 &&
          selectedObjs.every(
            (m) => Number(m.senderId) === Number(senderId) && !m.deletedForEveryone
          );
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-2xl space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Delete {selectedMsgIds.length === 1 ? "message?" : `${selectedMsgIds.length} messages?`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Choose whether to remove {selectedMsgIds.length === 1 ? "this message" : "these messages"} only for you or for everyone.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                {allMineAndNotDeleted && (
                  <button
                    type="button"
                    disabled={deletingMsgs}
                    onClick={() => handleDeleteMessages("EVERYONE")}
                    className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition"
                  >
                    {deletingMsgs ? "Deleting..." : "Delete for Everyone"}
                  </button>
                )}
                <button
                  type="button"
                  disabled={deletingMsgs}
                  onClick={() => handleDeleteMessages("ME")}
                  className="w-full py-2.5 px-4 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-60 text-xs sm:text-sm font-bold transition"
                >
                  Delete for Me
                </button>
                <button
                  type="button"
                  disabled={deletingMsgs}
                  onClick={() => setDeleteModalOpen(false)}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* FORWARD MESSAGES MODAL */}
      {forwardModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Forward {selectedMsgIds.length} message(s) to...
              </h3>
              <button
                type="button"
                onClick={() => setForwardModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/60">
              {users
                .filter((u) => Number(u.id) !== Number(senderId))
                .map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    disabled={forwardSending}
                    onClick={() => handleForwardToUser(u)}
                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-[#2a3942] text-left transition"
                  >
                    <Avatar name={u.name} profileImage={u.profileImage} size="w-9 h-9" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {u.name}
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* CLEAR CHAT MODAL */}
      {clearChatModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-2xl space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Clear this chat?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Messages will be removed from your view only. {selectedUser?.name} will still see them.
              </p>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setClearChatModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearChat}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
              >
                Clear Chat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ChatPage;
