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
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
      {/* Hidden audio element ensures voice playback works even without video track */}
      <audio ref={attachRemoteAudio} autoPlay playsInline className="hidden" />

      <div className="w-full max-w-2xl bg-[#111b21] border border-slate-700/80 rounded-3xl overflow-hidden shadow-2xl text-white">
        {callState.status === "ringing_incoming" ? (
          <div className="p-8 sm:p-10 flex flex-col items-center text-center space-y-6">
            <div className="relative">
              <div className="absolute -inset-3 rounded-full bg-emerald-500/25 animate-ping" />
              {peerAvatar ? (
                <img
                  src={peerAvatar}
                  alt={callState.peerName}
                  className="relative w-24 h-24 rounded-full object-cover border-4 border-emerald-500 shadow-lg"
                />
              ) : (
                <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-3xl font-bold border-4 border-emerald-400">
                  {callState.peerName?.charAt(0)?.toUpperCase() || "U"}
                </div>
              )}
            </div>

            <div>
              <p className="text-xs uppercase tracking-widest text-emerald-400 font-bold mb-1">
                {isVideo ? "Incoming Video Call" : "Incoming Voice Call"}
              </p>
              <h3 className="text-2xl font-extrabold">{callState.peerName}</h3>
            </div>

            <div className="flex items-center gap-6 pt-2">
              <button
                type="button"
                onClick={onDecline}
                className="flex flex-col items-center gap-1.5"
              >
                <span className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-500 flex items-center justify-center shadow-lg transition">
                  <PhoneOff className="w-6 h-6" />
                </span>
                <span className="text-xs text-slate-300">Decline</span>
              </button>

              <button
                type="button"
                onClick={onAccept}
                className="flex flex-col items-center gap-1.5"
              >
                <span className="w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center shadow-lg transition">
                  {isVideo ? <Video className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
                </span>
                <span className="text-xs text-slate-300">Accept</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="relative flex flex-col">
            {/* Call Top Bar */}
            <div className="px-5 py-3.5 bg-black/30 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <div>
                  <h3 className="font-bold text-sm sm:text-base">{callState.peerName}</h3>
                  <p className="text-xs text-slate-400">
                    {callState.status === "connected"
                      ? formatCallDuration(durationSeconds)
                      : callState.status === "calling"
                      ? "Calling..."
                      : "Connecting..."}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/10 text-slate-200">
                {isVideo ? "Video Call" : "Voice Call"}
              </span>
            </div>

            {/* Media Stage */}
            {isVideo ? (
              <div className="relative h-[55vh] min-h-[300px] bg-black flex items-center justify-center">
                {remoteHasVideo ? (
                  <>
                    {!remoteReady && (
                      <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400 gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                        <span>Loading video...</span>
                      </div>
                    )}
                    <video
                      ref={attachRemoteVideo}
                      autoPlay
                      playsInline
                      muted
                      onCanPlay={() => setRemoteReady(true)}
                      className={`w-full h-full object-cover transition-opacity duration-300 ${
                        remoteReady ? "opacity-100" : "opacity-0"
                      }`}
                    />
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-3 text-slate-400">
                    {peerAvatar ? (
                      <img
                        src={peerAvatar}
                        alt={callState.peerName}
                        className="w-20 h-20 rounded-full object-cover border-2 border-slate-700"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-full bg-slate-800 flex items-center justify-center text-2xl font-bold text-white">
                        {callState.peerName?.charAt(0)?.toUpperCase() || "U"}
                      </div>
                    )}
                    <p className="text-sm">
                      {callState.status === "calling"
                        ? "Ringing..."
                        : callState.status === "connected"
                        ? "Connected (Audio only)"
                        : "Waiting for video..."}
                    </p>
                  </div>
                )}

                {/* Local PiP Preview */}
                {(localStream || mediaLoading) && (
                  <div className="absolute bottom-4 right-4 w-28 sm:w-36 h-20 sm:h-24 rounded-2xl overflow-hidden border-2 border-white/25 bg-slate-900 shadow-xl">
                    {mediaLoading ? (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-[10px] text-slate-300">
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
              </div>
            ) : (
              <div className="py-14 px-6 flex flex-col items-center justify-center text-center space-y-4 bg-gradient-to-b from-[#111b21] to-[#0b141a]">
                {peerAvatar ? (
                  <img
                    src={peerAvatar}
                    alt={callState.peerName}
                    className="w-28 h-28 rounded-full object-cover border-4 border-emerald-500/50 shadow-xl"
                  />
                ) : (
                  <div className="w-28 h-28 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-4xl font-bold shadow-xl">
                    {callState.peerName?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                )}
                <p className="text-sm text-emerald-400 font-semibold">
                  {callState.status === "connected"
                    ? `Connected • ${formatCallDuration(durationSeconds)}`
                    : "Ringing..."}
                </p>
              </div>
            )}

            {/* Controls Bar */}
            <div className="px-6 py-4 bg-[#0b141a] border-t border-white/10 flex items-center justify-center gap-5">
              <button
                type="button"
                onClick={onToggleMute}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition ${
                  muted
                    ? "bg-amber-500 text-slate-950"
                    : "bg-white/10 hover:bg-white/20 text-white"
                }`}
                title={muted ? "Unmute Mic" : "Mute Mic"}
              >
                {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {isVideo && localHasVideo && (
                <button
                  type="button"
                  onClick={onToggleCamera}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition ${
                    cameraOff
                      ? "bg-amber-500 text-slate-950"
                      : "bg-white/10 hover:bg-white/20 text-white"
                  }`}
                  title={cameraOff ? "Turn Camera On" : "Turn Camera Off"}
                >
                  {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>
              )}

              <button
                type="button"
                onClick={onHangup}
                className="w-14 h-12 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg transition"
                title="End Call"
              >
                <PhoneOff className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
