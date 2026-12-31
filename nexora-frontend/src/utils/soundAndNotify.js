const SOUND_MUTE_KEY = "nexora_sound_muted";

let audioCtx = null;
let ringInterval = null;
let unlockBound = false;

function getAudioContext() {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (!unlockBound) {
    unlockBound = true;
    const unlock = () => {
      if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundMuted() {
  try {
    return localStorage.getItem(SOUND_MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setSoundMuted(muted) {
  try {
    localStorage.setItem(SOUND_MUTE_KEY, muted ? "true" : "false");
    window.dispatchEvent(new CustomEvent("nexoraSoundChanged", { detail: { muted } }));
  } catch {
    // ignore storage errors
  }
  if (muted) stopRingtone();
}

function playTone(freq, duration = 0.12, type = "sine", volume = 0.08, delay = 0) {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  } catch {
    // ignore autoplay restriction before first user gesture
  }
}

export function playMessageSound() {
  if (isSoundMuted() || ringInterval) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const start = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(420, start);
    osc.frequency.exponentialRampToValueAtTime(680, start + 0.065);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.08, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.09);
  } catch {
    // ignore autoplay restriction
  }
}

export function playNotificationSound() {
  if (ringInterval) return;
  playTone(880, 0.09, "triangle", 0.06, 0);
  playTone(1174.66, 0.14, "triangle", 0.07, 0.085);
}

export function playCallEndSound() {
  playTone(480, 0.09, "sine", 0.07, 0);
  playTone(310, 0.16, "sine", 0.07, 0.09);
}

export function playGameSound(kind = "move") {
  if (kind === "dice") {
    playTone(320, 0.05, "triangle", 0.06, 0);
    playTone(480, 0.06, "triangle", 0.06, 0.06);
  } else if (kind === "card") {
    playTone(520, 0.06, "sine", 0.05, 0);
  } else if (kind === "win") {
    playTone(523.25, 0.1, "triangle", 0.08, 0);
    playTone(659.25, 0.1, "triangle", 0.08, 0.1);
    playTone(783.99, 0.18, "triangle", 0.09, 0.2);
  } else {
    playTone(440, 0.05, "sine", 0.05, 0);
  }
}

export function startRingtone(mode = "incoming") {
  stopRingtone();
  if (isSoundMuted()) return;

  const playBurst = () => {
    if (isSoundMuted()) return;
    if (mode === "incoming") {
      // Pleasant WhatsApp-like dual-tone ring burst
      playTone(659.25, 0.16, "sine", 0.1, 0);
      playTone(783.99, 0.16, "sine", 0.1, 0.18);
      playTone(659.25, 0.16, "sine", 0.1, 0.42);
      playTone(783.99, 0.2, "sine", 0.1, 0.6);
    } else {
      // Subtle outgoing ringback pulse
      playTone(440, 0.35, "sine", 0.04, 0);
    }
  };

  playBurst();
  ringInterval = setInterval(playBurst, mode === "incoming" ? 2200 : 2800);
}

export function stopRingtone() {
  if (ringInterval) {
    clearInterval(ringInterval);
    ringInterval = null;
  }
}

export async function requestNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "granted" || Notification.permission === "denied") {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showSystemNotification({ title, body, tag, url = "/", force = false }) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  if (!force && !document.hidden) return;

  const options = {
    body: body || "",
    icon: "/logo192.png",
    badge: "/logo192.png",
    tag: tag || "nexora-notif",
    renotify: true,
    data: { url },
  };

  try {
    if (navigator.serviceWorker) {
      const reg = await navigator.serviceWorker.ready;
      if (reg?.showNotification) {
        await reg.showNotification(title || "Nexora", options);
        return;
      }
    }
  } catch {
    // fallback to window Notification
  }

  try {
    const n = new Notification(title || "Nexora", options);
    n.onclick = () => {
      window.focus();
      if (url) window.location.assign(url);
      n.close();
    };
  } catch {
    // ignore if blocked by OS/browser
  }
}

export function updateAppBadge(count = 0) {
  if (typeof navigator === "undefined") return;
  try {
    if (count > 0 && typeof navigator.setAppBadge === "function") {
      navigator.setAppBadge(count).catch(() => {});
    } else if (count <= 0 && typeof navigator.clearAppBadge === "function") {
      navigator.clearAppBadge().catch(() => {});
    }
  } catch {
    // ignore unsupported browsers
  }
}
