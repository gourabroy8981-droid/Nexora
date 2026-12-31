import { Suspense, createContext, lazy, useContext, useEffect, useRef, useState } from "react";
import SockJS from "sockjs-client";
import { Client } from "@stomp/stompjs";
import API from "../services/api";
import { useToast } from "./ToastContext";
import {
  playCallEndSound,
  showSystemNotification,
  startRingtone,
  stopRingtone,
} from "../utils/soundAndNotify";

const CallModal = lazy(() => import("../components/CallModal"));

const WS_URL =
  import.meta.env.VITE_WS_URL ||
  (import.meta.env.VITE_API_URL
    ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, "/ws")
    : "http://localhost:8080/ws");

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

function formatDurationShort(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

const CallContext = createContext(null);

export function CallProvider({ children }) {
  const { showToast } = useToast();

  const [userId, setUserId] = useState(() => Number(localStorage.getItem("userId")) || null);
  const [callState, setCallState] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [facingMode, setFacingMode] = useState("user");
  const [iceStatus, setIceStatus] = useState("new");
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [minimized, setMinimized] = useState(false);

  const stompRef = useRef(null);
  const peerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingIceRef = useRef([]);
  const callStateRef = useRef(null);
  const durationRef = useRef(0);
  const timerRef = useRef(null);
  const userIdRef = useRef(userId);
  const meRef = useRef(null);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    durationRef.current = durationSeconds;
  }, [durationSeconds]);

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  // Sync userId when user logs in/out
  useEffect(() => {
    const syncAuth = () => {
      const token = localStorage.getItem("token");
      const uid = Number(localStorage.getItem("userId")) || null;
      setUserId(token ? uid : null);
    };
    const interval = setInterval(syncAuth, 1500);
    window.addEventListener("storage", syncAuth);
    return () => {
      clearInterval(interval);
      window.removeEventListener("storage", syncAuth);
    };
  }, []);

  useEffect(() => {
    if (!userId) {
      meRef.current = null;
      return;
    }
    API.get("/users/me")
      .then((res) => {
        meRef.current = res.data;
      })
      .catch(() => {});
  }, [userId]);

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startTimer = () => {
    stopTimer();
    setDurationSeconds(0);
    timerRef.current = setInterval(() => {
      setDurationSeconds((d) => d + 1);
    }, 1000);
  };

  const cleanupCall = (playEnd = false) => {
    stopRingtone();
    stopTimer();
    if (playEnd) playCallEndSound();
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
    setMuted(false);
    setCameraOff(false);
    setFacingMode("user");
    setIceStatus("new");
    setDurationSeconds(0);
    setMinimized(false);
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
    if (!stompRef.current?.active || !userIdRef.current || !peerId) return;
    const status = missed ? "missed" : formatDurationShort(durationSec);
    const content = `__CALL_LOG__|${callType}|${status}`;
    stompRef.current.publish({
      destination: "/app/private-message",
      body: JSON.stringify({
        senderId: userIdRef.current,
        receiverId: peerId,
        content,
        seen: false,
      }),
    });
  };

  const getMediaStreamWithFallback = async (callType, camFacing = "user") => {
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
          facingMode: camFacing,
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
      if (event.candidate && userIdRef.current) {
        sendCallSignal({
          type: "ice",
          fromUserId: userIdRef.current,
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

    pc.oniceconnectionstatechange = () => {
      setIceStatus(pc.iceConnectionState || "new");
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        stopRingtone();
        setIceStatus("connected");
        setCallState((prev) => (prev ? { ...prev, status: "connected" } : prev));
        if (!timerRef.current) startTimer();
      } else if (["failed", "closed"].includes(pc.connectionState)) {
        if (callStateRef.current) cleanupCall(true);
      }
    };

    peerRef.current = pc;
    return pc;
  };

  // Global STOMP subscription for incoming & active call signaling
  useEffect(() => {
    if (!userId) return;

    const client = new Client({
      webSocketFactory: () => new SockJS(`${WS_URL}?userId=${userId}`),
      reconnectDelay: 3000,
      onConnect: () => {
        stompRef.current = client;

        client.subscribe(`/topic/call/${userId}`, async (msg) => {
          const data = JSON.parse(msg.body);
          const fromId = Number(data.fromUserId);

          if (data.type === "offer") {
            const active = callStateRef.current;
            // Mid-call renegotiation (e.g., audio -> video upgrade)
            if (active && Number(active.peerId) === fromId && peerRef.current) {
              try {
                await peerRef.current.setRemoteDescription(new RTCSessionDescription(data.sdp));
                const answer = await peerRef.current.createAnswer();
                await peerRef.current.setLocalDescription(answer);
                setCallState((prev) =>
                  prev ? { ...prev, callType: data.callType || prev.callType } : prev
                );
                sendCallSignal({
                  type: "answer",
                  fromUserId: userId,
                  toUserId: fromId,
                  sdp: answer,
                });
              } catch {
                // ignore renegotiation error
              }
              return;
            }

            if (active) {
              client.publish({
                destination: "/app/call-signal",
                body: JSON.stringify({
                  type: "busy",
                  fromUserId: userId,
                  toUserId: fromId,
                }),
              });
              return;
            }

            pendingIceRef.current = [];
            setMinimized(false);
            setCallState({
              status: "ringing_incoming",
              callType: data.callType || "audio",
              peerId: fromId,
              peerName: data.fromUserName || "Developer",
              peerAvatar: data.fromUserAvatar || null,
              offerSdp: data.sdp,
            });
            startRingtone("incoming");
            showSystemNotification({
              title: `${data.callType === "video" ? "Incoming Video Call" : "Incoming Voice Call"}`,
              body: `${data.fromUserName || "Developer"} is calling you on Nexora`,
              tag: `nexora-call-${fromId}`,
              url: `/chat/${fromId}`,
              force: document.hidden,
            });
          } else if (data.type === "answer") {
            if (peerRef.current && data.sdp) {
              stopRingtone();
              await peerRef.current.setRemoteDescription(new RTCSessionDescription(data.sdp));
              for (const cand of pendingIceRef.current) {
                await peerRef.current.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
              pendingIceRef.current = [];
              setCallState((prev) => (prev ? { ...prev, status: "connected" } : prev));
              if (!timerRef.current) startTimer();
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
            cleanupCall(true);
          } else if (data.type === "hangup") {
            showToast("Call ended", "info");
            cleanupCall(true);
          }
        });
      },
    });

    client.activate();
    stompRef.current = client;

    return () => {
      stompRef.current = null;
      client.deactivate();
    };
  }, [userId]);

  const startCall = async (peerUser, callType = "audio") => {
    if (!peerUser || !userId || !stompRef.current?.active) {
      showToast("Call connection not ready yet", "error");
      return;
    }
    if (callStateRef.current) {
      setMinimized(false);
      showToast("You are already in a call", "info");
      return;
    }

    setMinimized(false);
    setCallState({
      status: "calling",
      callType,
      peerId: peerUser.id,
      peerName: peerUser.name,
      peerAvatar: peerUser.profileImage,
    });
    setMediaLoading(true);
    startRingtone("ringback");

    try {
      const stream = await getMediaStreamWithFallback(callType, "user");
      setMediaLoading(false);
      if (!callStateRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(peerUser.id);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      sendCallSignal({
        type: "offer",
        callType,
        fromUserId: userId,
        fromUserName: meRef.current?.name || "Developer",
        fromUserAvatar: meRef.current?.profileImage || null,
        toUserId: peerUser.id,
        sdp: offer,
      });
    } catch (err) {
      cleanupCall(false);
      const msg =
        err?.name === "NotAllowedError"
          ? "Microphone/camera permission denied in browser"
          : err?.message || "Could not access microphone/camera";
      showToast(msg, "error");
    }
  };

  const acceptCall = async () => {
    const current = callStateRef.current;
    if (!current || current.status !== "ringing_incoming") return;
    stopRingtone();
    setCallState((prev) => (prev ? { ...prev, status: "connecting" } : prev));
    setMediaLoading(true);
    try {
      const stream = await getMediaStreamWithFallback(current.callType, "user");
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
      startTimer();

      sendCallSignal({
        type: "answer",
        fromUserId: userId,
        toUserId: current.peerId,
        sdp: answer,
      });
    } catch (err) {
      declineCall();
      const msg =
        err?.name === "NotAllowedError"
          ? "Microphone/camera permission denied in browser"
          : err?.message || "Could not access microphone/camera";
      showToast(msg, "error");
    }
  };

  const declineCall = () => {
    const current = callStateRef.current;
    if (current) {
      sendCallSignal({
        type: "reject",
        fromUserId: userId,
        toUserId: current.peerId,
      });
    }
    cleanupCall(false);
  };

  const hangupCall = () => {
    const current = callStateRef.current;
    if (!current) return;
    const wasConnected = current.status === "connected";
    const dur = durationRef.current;
    sendCallSignal({
      type: "hangup",
      fromUserId: userId,
      toUserId: current.peerId,
    });
    if (wasConnected) {
      logCallInChat(current.peerId, current.callType, dur, false);
    } else if (current.status === "calling") {
      logCallInChat(current.peerId, current.callType, 0, true);
    }
    cleanupCall(true);
  };

  const toggleMute = () => {
    if (!localStreamRef.current) return;
    const nextMuted = !muted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMuted(nextMuted);
  };

  const toggleCamera = () => {
    if (!localStreamRef.current) return;
    const nextOff = !cameraOff;
    localStreamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setCameraOff(nextOff);
  };

  const flipCamera = async () => {
    if (!localStreamRef.current || !peerRef.current) return;
    const nextFacing = facingMode === "user" ? "environment" : "user";
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      const newVideoTrack = camStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      const oldTracks = localStreamRef.current.getVideoTracks();
      oldTracks.forEach((t) => {
        localStreamRef.current.removeTrack(t);
        t.stop();
      });
      localStreamRef.current.addTrack(newVideoTrack);

      const videoSender = peerRef.current.getSenders().find((s) => s.track?.kind === "video");
      if (videoSender) {
        await videoSender.replaceTrack(newVideoTrack);
      }
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      setFacingMode(nextFacing);
      setCameraOff(false);
    } catch {
      showToast("Could not switch camera on this device", "info");
    }
  };

  const upgradeToVideo = async () => {
    const current = callStateRef.current;
    if (!current || current.callType === "video" || !peerRef.current || !localStreamRef.current) return;
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      const videoTrack = camStream.getVideoTracks()[0];
      if (!videoTrack) return;

      localStreamRef.current.addTrack(videoTrack);
      peerRef.current.addTrack(videoTrack, localStreamRef.current);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      setCallState((prev) => (prev ? { ...prev, callType: "video" } : prev));

      const offer = await peerRef.current.createOffer();
      await peerRef.current.setLocalDescription(offer);
      sendCallSignal({
        type: "offer",
        callType: "video",
        fromUserId: userId,
        fromUserName: meRef.current?.name || "Developer",
        fromUserAvatar: meRef.current?.profileImage || null,
        toUserId: current.peerId,
        sdp: offer,
      });
    } catch {
      showToast("Camera unavailable to upgrade call", "info");
    }
  };

  return (
    <CallContext.Provider
      value={{
        callState,
        minimized,
        startCall,
        hangupCall,
        toggleMinimize: () => setMinimized((m) => !m),
      }}
    >
      {children}
      {callState && (
        <Suspense fallback={null}>
          <CallModal
            callState={callState}
            localStream={localStream}
            remoteStream={remoteStream}
            mediaLoading={mediaLoading}
            muted={muted}
            cameraOff={cameraOff}
            facingMode={facingMode}
            iceStatus={iceStatus}
            minimized={minimized}
            durationSeconds={durationSeconds}
            onAccept={acceptCall}
            onDecline={declineCall}
            onHangup={hangupCall}
            onToggleMute={toggleMute}
            onToggleCamera={toggleCamera}
            onFlipCamera={flipCamera}
            onUpgradeToVideo={upgradeToVideo}
            onToggleMinimize={() => setMinimized((m) => !m)}
          />
        </Suspense>
      )}
    </CallContext.Provider>
  );
}

export function useCall() {
  return useContext(CallContext);
}
