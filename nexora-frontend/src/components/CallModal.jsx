import { useCallback, useState } from "react";
import { resolveImageUrl } from "../services/api";
import {
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
} from "lucide-react";

function formatCallDuration(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export default function CallModal({
  callState,
  localStream,
  remoteStream,
  mediaLoading,
  muted,
  cameraOff,
  durationSeconds,
  onAccept,
  onDecline,
  onHangup,
  onToggleMute,
  onToggleCamera,
}) {
  const [localReady, setLocalReady] = useState(false);
  const [remoteReady, setRemoteReady] = useState(false);
  const attachLocalVideo = useCallback(
    (el) => {
      if (!el || !localStream) return;
      if (el.srcObject !== localStream) {
        el.srcObject = localStream;
      }
      el.play().catch(() => {});
    },
    [localStream]
  );

  const attachRemoteVideo = useCallback(
    (el) => {
      if (!el || !remoteStream) return;
      if (el.srcObject !== remoteStream) {
        el.srcObject = remoteStream;
      }
      el.play().catch(() => {});
    },
    [remoteStream]
  );

  const attachRemoteAudio = useCallback(
    (el) => {
      if (!el || !remoteStream) return;
      if (el.srcObject !== remoteStream) {
        el.srcObject = remoteStream;
      }
      el.play().catch(() => {});
    },
    [remoteStream]
  );

  if (!callState) return null;

  const isVideo = callState.callType === "video";
  const peerAvatar = resolveImageUrl(callState.peerAvatar);
  const localHasVideo = Boolean(localStream?.getVideoTracks()?.length);
  const remoteHasVideo = Boolean(remoteStream?.getVideoTracks()?.length);

  return (
    <div className="fixed inset-0 z-[60] w-screen h-[100dvh] bg-[#0b141a] text-white flex flex-col overflow-hidden">
      {/* Hidden audio element ensures voice playback works even without video track */}
      <audio ref={attachRemoteAudio} autoPlay playsInline className="hidden" />

      {callState.status === "ringing_incoming" ? (
        <div className="flex-1 flex flex-col items-center justify-between py-14 px-6 text-center bg-gradient-to-b from-[#122429] via-[#0b141a] to-[#081016]">
          <div className="space-y-2 mt-4">
            <p className="text-xs uppercase tracking-widest text-emerald-400 font-bold">
              {isVideo ? "Incoming Video Call" : "Incoming Voice Call"}
            </p>
            <h3 className="text-2xl sm:text-3xl font-extrabold">{callState.peerName}</h3>
            <p className="text-xs text-slate-400">Nexora Encrypted Call</p>
          </div>

          <div className="relative my-auto">
            <div className="absolute -inset-4 rounded-full bg-emerald-500/20 animate-ping" />
            {peerAvatar ? (
              <img
                src={peerAvatar}
                alt={callState.peerName}
                className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-full object-cover border-4 border-emerald-500 shadow-2xl"
              />
            ) : (
              <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-4xl font-bold border-4 border-emerald-400 shadow-2xl">
                {callState.peerName?.charAt(0)?.toUpperCase() || "U"}
              </div>
            )}
          </div>

          <div className="flex items-center gap-12 pb-4">
            <button
              type="button"
              onClick={onDecline}
              className="flex flex-col items-center gap-2"
            >
              <span className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 flex items-center justify-center shadow-xl transition active:scale-95">
                <PhoneOff className="w-7 h-7" />
              </span>
              <span className="text-xs font-medium text-slate-300">Decline</span>
            </button>

            <button
              type="button"
              onClick={onAccept}
              className="flex flex-col items-center gap-2"
            >
              <span className="w-16 h-16 rounded-full bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center shadow-xl transition active:scale-95">
                {isVideo ? <Video className="w-7 h-7" /> : <Phone className="w-7 h-7" />}
              </span>
              <span className="text-xs font-medium text-slate-300">Accept</span>
            </button>
          </div>
        </div>
      ) : isVideo ? (
        <div className="relative flex-1 w-full h-full bg-black overflow-hidden">
          {/* Full-screen Remote Video */}
          {remoteHasVideo ? (
            <>
              {!remoteReady && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400 gap-2 z-10">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
                  <span>Loading video...</span>
                </div>
              )}
              <video
                ref={attachRemoteVideo}
                autoPlay
                playsInline
                muted
                onCanPlay={() => setRemoteReady(true)}
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                  remoteReady ? "opacity-100" : "opacity-0"
                }`}
              />
            </>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-300 bg-gradient-to-b from-[#122429] via-[#0b141a] to-[#081016]">
              {peerAvatar ? (
                <img
                  src={peerAvatar}
                  alt={callState.peerName}
                  className="w-28 h-28 sm:w-32 sm:h-32 rounded-full object-cover border-4 border-emerald-500/40 shadow-2xl"
                />
              ) : (
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-4xl font-bold text-white shadow-2xl">
                  {callState.peerName?.charAt(0)?.toUpperCase() || "U"}
                </div>
              )}
              <p className="text-sm text-slate-300">
                {callState.status === "calling"
                  ? "Ringing..."
                  : callState.status === "connected"
                  ? "Connected (Audio only)"
                  : "Waiting for video..."}
              </p>
            </div>
          )}

          {/* Floating Top Bar */}
          <div className="absolute top-0 inset-x-0 z-20 px-4 sm:px-6 pt-5 pb-10 bg-gradient-to-b from-black/75 via-black/35 to-transparent flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <div>
                <h3 className="font-bold text-base sm:text-lg drop-shadow">{callState.peerName}</h3>
                <p className="text-xs text-slate-200/90 drop-shadow">
                  {callState.status === "connected"
                    ? formatCallDuration(durationSeconds)
                    : callState.status === "calling"
                    ? "Calling..."
                    : "Connecting..."}
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-black/40 backdrop-blur-md border border-white/15 text-slate-100">
              Video Call
            </span>
          </div>

          {/* Local PiP Preview (WhatsApp portrait corner card) */}
          {(localStream || mediaLoading) && (
            <div className="absolute bottom-28 right-4 sm:bottom-32 sm:right-6 z-20 w-24 h-36 sm:w-36 sm:h-48 rounded-2xl overflow-hidden border-2 border-white/30 bg-slate-900 shadow-2xl">
              {mediaLoading ? (
                <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[10px] text-slate-300 px-2 text-center">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                  <span>Starting cam...</span>
                </div>
              ) : localHasVideo && !cameraOff ? (
                <video
                  ref={attachLocalVideo}
                  autoPlay
                  muted
                  playsInline
                  onCanPlay={() => setLocalReady(true)}
                  className={`w-full h-full object-cover -scale-x-100 transition-opacity duration-300 ${
                    localReady ? "opacity-100" : "opacity-0"
                  }`}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-400 px-2 text-center">
                  {localHasVideo ? "Camera Off" : "No Camera"}
                </div>
              )}
            </div>
          )}

          {/* Floating Bottom Controls */}
          <div className="absolute bottom-0 inset-x-0 z-20 pb-7 pt-10 px-6 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-center gap-6">
            <button
              type="button"
              onClick={onToggleMute}
              className={`w-14 h-14 rounded-full flex items-center justify-center backdrop-blur-md transition active:scale-95 ${
                muted
                  ? "bg-amber-500 text-slate-950"
                  : "bg-white/15 hover:bg-white/25 text-white border border-white/15"
              }`}
              title={muted ? "Unmute Mic" : "Mute Mic"}
            >
              {muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </button>

            {localHasVideo && (
              <button
                type="button"
                onClick={onToggleCamera}
                className={`w-14 h-14 rounded-full flex items-center justify-center backdrop-blur-md transition active:scale-95 ${
                  cameraOff
                    ? "bg-amber-500 text-slate-950"
                    : "bg-white/15 hover:bg-white/25 text-white border border-white/15"
                }`}
                title={cameraOff ? "Turn Camera On" : "Turn Camera Off"}
              >
                {cameraOff ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
              </button>
            )}

            <button
              type="button"
              onClick={onHangup}
              className="w-16 h-14 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-xl transition active:scale-95"
              title="End Call"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-between py-12 px-6 text-center bg-gradient-to-b from-[#122429] via-[#0b141a] to-[#081016]">
          <div className="space-y-1.5 mt-4">
            <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-white/10 text-emerald-300 mb-2">
              Voice Call
            </span>
            <h3 className="text-2xl sm:text-3xl font-extrabold">{callState.peerName}</h3>
            <p className="text-sm text-emerald-400 font-semibold">
              {callState.status === "connected"
                ? formatCallDuration(durationSeconds)
                : callState.status === "calling"
                ? "Ringing..."
                : "Connecting..."}
            </p>
          </div>

          <div className="relative my-auto">
            {callState.status !== "connected" && (
              <div className="absolute -inset-4 rounded-full bg-emerald-500/15 animate-ping" />
            )}
            {peerAvatar ? (
              <img
                src={peerAvatar}
                alt={callState.peerName}
                className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-full object-cover border-4 border-emerald-500/50 shadow-2xl"
              />
            ) : (
              <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-4xl font-bold shadow-2xl">
                {callState.peerName?.charAt(0)?.toUpperCase() || "U"}
              </div>
            )}
          </div>

          <div className="px-7 py-3.5 rounded-full bg-white/10 backdrop-blur-md border border-white/10 flex items-center justify-center gap-6 mb-2">
            <button
              type="button"
              onClick={onToggleMute}
              className={`w-14 h-14 rounded-full flex items-center justify-center transition active:scale-95 ${
                muted
                  ? "bg-amber-500 text-slate-950"
                  : "bg-white/15 hover:bg-white/25 text-white"
              }`}
              title={muted ? "Unmute Mic" : "Mute Mic"}
            >
              {muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </button>

            <button
              type="button"
              onClick={onHangup}
              className="w-16 h-14 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-xl transition active:scale-95"
              title="End Call"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
