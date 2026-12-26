import { Suspense, lazy, useState, useEffect, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import API, { resolveImageUrl } from "../services/api";
import SockJS from "sockjs-client";
import { Client } from "@stomp/stompjs";
import { useToast } from "../context/ToastContext";
import { parseUtcDate } from "../utils/dateUtils";

const EmojiPickerPopover = lazy(() => import("./EmojiPickerPopover"));
const CallModal = lazy(() => import("./CallModal"));

function getIceServers() {
  const servers = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
  const turnUrl = import.meta.env.VITE_TURN_URL;
  const turnUser = import.meta.env.VITE_TURN_USERNAME;
  const turnPass = import.meta.env.VITE_TURN_CREDENTIAL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      ...(turnUser ? { username: turnUser } : {}),
      ...(turnPass ? { credential: turnPass } : {}),
    });
  }
  return servers;
}
import {
  ArrowLeft,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Phone,
  PhoneCall,
  PhoneMissed,
  Search,
  Send,
  Smile,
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

  // WebRTC call state
  const [callState, setCallState] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [callMuted, setCallMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  const messagesEndRef = useRef(null);
  const lastTypingSentRef = useRef(0);
  const typingTimeoutsRef = useRef({});
  const mediaInputRef = useRef(null);
  const docInputRef = useRef(null);

  const stompRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingIceRef = useRef([]);
  const callStateRef = useRef(null);
  const callDurationRef = useRef(0);
  const callTimerRef = useRef(null);
  const senderIdRef = useRef(senderId);

  useEffect(() => {
    stompRef.current = stompClient;
  }, [stompClient]);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    callDurationRef.current = callDuration;
  }, [callDuration]);

  useEffect(() => {
    senderIdRef.current = senderId;
  }, [senderId]);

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

  // Call helpers
  const stopCallTimer = () => {
    if (callTimerRef.current) {
      clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
  };

  const startCallTimer = () => {
    stopCallTimer();
    setCallDuration(0);
    callTimerRef.current = setInterval(() => {
      setCallDuration((d) => d + 1);
    }, 1000);
  };

  const cleanupCall = () => {
    stopCallTimer();
    if (peerRef.current) {
      try {
        peerRef.current.close();
      } catch {
        // ignore
      }
      peerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    pendingIceRef.current = [];
    setLocalStream(null);
    setRemoteStream(null);
    setMediaLoading(false);
    setCallMuted(false);
    setCameraOff(false);
    setCallDuration(0);
    setCallState(null);
  };

  const sendCallSignal = (payload) => {
    if (!stompRef.current?.active) return;
    stompRef.current.publish({
      destination: "/app/call-signal",
      body: JSON.stringify(payload),
    });
  };

  const logCallInChat = (peerId, callType, durationSec, missed = false) => {
    if (!stompRef.current?.active || !senderIdRef.current || !peerId) return;
    const status = missed ? "missed" : formatDurationShort(durationSec);
    const content = `__CALL_LOG__|${callType}|${status}`;
    stompRef.current.publish({
      destination: "/app/private-message",
      body: JSON.stringify({
        senderId: senderIdRef.current,
        receiverId: peerId,
        content,
        seen: false,
      }),
    });
  };

  const getMediaStreamWithFallback = async (callType) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera/microphone not supported in this browser");
    }
    if (callType !== "video") {
      return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: {
          facingMode: "user",
          width: { ideal: 640, max: 1280 },
          height: { ideal: 480, max: 720 },
          frameRate: { ideal: 24, max: 30 },
        },
      });
    } catch (err) {
      if (["NotReadableError", "NotFoundError", "OverconstrainedError"].includes(err?.name)) {
        showToast(
          err.name === "NotReadableError"
            ? "Camera is in use by another tab/app — continuing with audio only"
            : "No camera found — continuing with audio only",
          "info"
        );
        return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }
      throw err;
    }
  };

  const createPeerConnection = (peerId) => {
    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    remoteStreamRef.current = new MediaStream();

    pc.onicecandidate = (event) => {
      if (event.candidate && senderIdRef.current) {
        sendCallSignal({
          type: "ice",
          fromUserId: senderIdRef.current,
          toUserId: peerId,
          candidate: event.candidate,
        });
      }
    };
    pc.ontrack = (event) => {
      const target = remoteStreamRef.current || new MediaStream();
      remoteStreamRef.current = target;
      const incomingTracks = event.streams?.[0]
        ? event.streams[0].getTracks()
        : event.track
        ? [event.track]
        : [];
      incomingTracks.forEach((track) => {
        if (!target.getTracks().some((t) => t.id === track.id)) {
          target.addTrack(track);
        }
      });
      setRemoteStream(new MediaStream(target.getTracks()));
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        setCallState((prev) => (prev ? { ...prev, status: "connected" } : prev));
        if (!callTimerRef.current) startCallTimer();
      } else if (["failed", "disconnected", "closed"].includes(pc.connectionState)) {
        if (callStateRef.current) {
          cleanupCall();
        }
      }
    };
    peerRef.current = pc;
    return pc;
  };

  const startCall = async (callType) => {
    if (!selectedUser || !senderId || !stompRef.current?.active) {
      showToast("Chat connection not ready yet", "error");
      return;
    }
    if (callStateRef.current) return;

    const me = users.find((u) => Number(u.id) === Number(senderId));
    setCallState({
      status: "calling",
      callType,
      peerId: selectedUser.id,
      peerName: selectedUser.name,
      peerAvatar: selectedUser.profileImage,
    });
    setMediaLoading(true);

    try {
      const stream = await getMediaStreamWithFallback(callType);
      setMediaLoading(false);
      if (!callStateRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(selectedUser.id);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      sendCallSignal({
        type: "offer",
        callType,
        fromUserId: senderId,
        fromUserName: me?.name || "Developer",
        fromUserAvatar: me?.profileImage || null,
        toUserId: selectedUser.id,
        sdp: offer,
      });
    } catch (err) {
      cleanupCall();
      const msg =
        err?.name === "NotAllowedError"
          ? "Microphone/camera permission denied in browser"
          : err?.message || "Could not access microphone/camera";
      showToast(msg, "error");
    }
  };

  const acceptIncomingCall = async () => {
    const current = callStateRef.current;
    if (!current || current.status !== "ringing_incoming") return;
    setCallState((prev) => (prev ? { ...prev, status: "connecting" } : prev));
    setMediaLoading(true);
    try {
      const stream = await getMediaStreamWithFallback(current.callType);
      setMediaLoading(false);
      if (!callStateRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(current.peerId);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(new RTCSessionDescription(current.offerSdp));
      for (const cand of pendingIceRef.current) {
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      pendingIceRef.current = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      setCallState((prev) => (prev ? { ...prev, status: "connected" } : prev));
      startCallTimer();

      sendCallSignal({
        type: "answer",
        fromUserId: senderId,
        toUserId: current.peerId,
        sdp: answer,
      });
    } catch (err) {
      declineIncomingCall();
      const msg =
        err?.name === "NotAllowedError"
          ? "Microphone/camera permission denied in browser"
          : err?.message || "Could not access microphone/camera";
      showToast(msg, "error");
    }
  };

  const declineIncomingCall = () => {
    const current = callStateRef.current;
    if (current) {
      sendCallSignal({
        type: "reject",
        fromUserId: senderId,
        toUserId: current.peerId,
      });
    }
    cleanupCall();
  };

  const hangupCall = () => {
    const current = callStateRef.current;
    if (!current) return;
    const wasConnected = current.status === "connected";
    const dur = callDurationRef.current;
    sendCallSignal({
      type: "hangup",
      fromUserId: senderId,
      toUserId: current.peerId,
    });
    if (wasConnected) {
      logCallInChat(current.peerId, current.callType, dur, false);
    } else if (current.status === "calling") {
      logCallInChat(current.peerId, current.callType, 0, true);
    }
    cleanupCall();
  };

  const toggleMute = () => {
    if (!localStreamRef.current) return;
    const nextMuted = !callMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setCallMuted(nextMuted);
  };

  const toggleCamera = () => {
    if (!localStreamRef.current) return;
    const nextOff = !cameraOff;
    localStreamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setCameraOff(nextOff);
  };

  useEffect(() => {
    return () => {
      cleanupCall();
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
            const isIncomingUnread = Number(data.senderId) !== Number(senderId);
            return {
              ...prev,
              [peerId]: {
                ...existing,
                lastMessage: formatPreviewText(data.content, data.mediaType, data.fileName),
                lastTimestamp: data.timestamp || new Date().toISOString(),
                unreadCount: isIncomingUnread
                  ? (existing.unreadCount || 0) + 1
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

        client.subscribe(`/topic/call/${senderId}`, async (msg) => {
          const data = JSON.parse(msg.body);
          const fromId = Number(data.fromUserId);

          if (data.type === "offer") {
            if (callStateRef.current) {
              client.publish({
                destination: "/app/call-signal",
                body: JSON.stringify({
                  type: "busy",
                  fromUserId: senderId,
                  toUserId: fromId,
                }),
              });
              return;
            }
            pendingIceRef.current = [];
            setCallState({
              status: "ringing_incoming",
              callType: data.callType || "audio",
              peerId: fromId,
              peerName: data.fromUserName || "Developer",
              peerAvatar: data.fromUserAvatar || null,
              offerSdp: data.sdp,
            });
          } else if (data.type === "answer") {
            if (peerRef.current && data.sdp) {
              await peerRef.current.setRemoteDescription(new RTCSessionDescription(data.sdp));
              for (const cand of pendingIceRef.current) {
                await peerRef.current.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
              pendingIceRef.current = [];
              setCallState((prev) => (prev ? { ...prev, status: "connected" } : prev));
              startCallTimer();
            }
          } else if (data.type === "ice") {
            if (data.candidate) {
              if (peerRef.current && peerRef.current.remoteDescription) {
                await peerRef.current.addIceCandidate(new RTCIceCandidate(data.candidate)).catch(() => {});
              } else {
                pendingIceRef.current.push(data.candidate);
              }
            }
          } else if (data.type === "reject" || data.type === "busy") {
            showToast(data.type === "busy" ? "User is on another call" : "Call declined", "info");
            cleanupCall();
          } else if (data.type === "hangup") {
            showToast("Call ended", "info");
            cleanupCall();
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

  const sendMessage = () => {
    if (!text.trim() || !selectedUser || !stompClient?.active) return;

    const msg = {
      senderId,
      receiverId: selectedUser.id,
      content: text.trim(),
      seen: false,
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
    setShowEmojiPicker(false);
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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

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
    return (
      (Number(msg.senderId) === Number(senderId) &&
        Number(msg.receiverId) === Number(selectedUser.id)) ||
      (Number(msg.senderId) === Number(selectedUser.id) &&
        Number(msg.receiverId) === Number(senderId))
    );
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
            {/* Chat Header */}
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
                    {typingUsers[Number(selectedUser.id)] ? (
                      <p className="text-xs text-emerald-500 font-medium">typing...</p>
                    ) : onlineUsers.includes(Number(selectedUser.id)) ? (
                      <p className="text-xs text-emerald-500">online</p>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">offline</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => startCall("audio")}
                  className="p-2 rounded-xl bg-white/80 dark:bg-slate-700/70 text-slate-700 dark:text-slate-200 hover:bg-emerald-500 hover:text-white transition"
                  title="Voice Call"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => startCall("video")}
                  className="p-2 rounded-xl bg-white/80 dark:bg-slate-700/70 text-slate-700 dark:text-slate-200 hover:bg-indigo-600 hover:text-white transition"
                  title="Video Call"
                >
                  <Video className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5 space-y-2 bg-[#efeae2] dark:bg-[#0b141a]">
              {filteredMessages.map((msg, i) => {
                const isMine = Number(msg.senderId) === Number(senderId);
                const currentLabel = getDateLabel(msg.timestamp);
                const prevLabel = i > 0 ? getDateLabel(filteredMessages[i - 1].timestamp) : null;
                const showDatePill = currentLabel && currentLabel !== prevLabel;
                const mediaSrc = msg.mediaUrl ? resolveImageUrl(msg.mediaUrl) : null;

                return (
                  <div key={msg.id || i}>
                    {showDatePill && (
                      <div className="flex justify-center my-3">
                        <span className="px-3 py-1 rounded-lg text-[11px] font-semibold bg-white/90 dark:bg-[#182229] text-slate-600 dark:text-slate-300 shadow-sm">
                          {currentLabel}
                        </span>
                      </div>
                    )}

                    <div className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`px-3 py-2 max-w-[85%] sm:max-w-[70%] text-sm rounded-xl shadow-sm ${
                          isMine
                            ? "bg-[#d9fdd3] text-slate-900 dark:bg-[#005c4b] dark:text-white rounded-tr-sm"
                            : "bg-white dark:bg-[#202c33] text-slate-900 dark:text-slate-100 rounded-tl-sm"
                        }`}
                      >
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
                            {mediaSrc && msg.mediaType === "IMAGE" && (
                              <img
                                src={mediaSrc}
                                alt={msg.fileName || "Photo"}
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

                            {(() => {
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
              })}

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

      {/* VOICE / VIDEO CALL MODAL */}
      {callState && (
        <Suspense fallback={null}>
          <CallModal
            callState={callState}
            localStream={localStream}
            remoteStream={remoteStream}
            mediaLoading={mediaLoading}
            muted={callMuted}
            cameraOff={cameraOff}
            durationSeconds={callDuration}
            onAccept={acceptIncomingCall}
            onDecline={declineIncomingCall}
            onHangup={hangupCall}
            onToggleMute={toggleMute}
            onToggleCamera={toggleCamera}
          />
        </Suspense>
      )}
    </div>
  );
}

export default ChatPage;
