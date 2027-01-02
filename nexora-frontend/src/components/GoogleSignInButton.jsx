import { useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import API, { isTransientBackendError } from "../services/api";
import { useToast } from "../context/ToastContext";
import { ThemeContext } from "../context/ThemeContext";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

function GoogleLogoSvg() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function GoogleSignInButton() {
  const containerRef = useRef(null);
  const gsiRef = useRef(null);
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { darkMode } = useContext(ThemeContext);
  const [gsiReady, setGsiReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [scriptFailed, setScriptFailed] = useState(false);

  const submitGoogleToken = async (idToken, attempt = 0) => {
    try {
      const res = await API.post("/auth/google", { idToken });
      const { token, userId } = res.data;
      localStorage.setItem("token", token);
      try {
        const payload = JSON.parse(atob(token.split(".")[1]));
        localStorage.setItem("role", payload.role);
      } catch {
        // ignore
      }
      localStorage.setItem("userId", userId);
      sessionStorage.setItem("userId", userId);
      showToast("Signed in with Google!", "success");
      navigate("/dashboard");
    } catch (err) {
      if (attempt < 1 && isTransientBackendError(err)) {
        showToast("Waking up server, retrying Google sign-in...", "info");
        await new Promise((r) => setTimeout(r, 2000));
        return submitGoogleToken(idToken, attempt + 1);
      }
      showToast(err.response?.data?.message || "Google sign-in failed. Please try again.", "error");
    }
  };

  const handleCredential = async (response) => {
    if (!response?.credential || signingIn) return;
    setSigningIn(true);
    try {
      await submitGoogleToken(response.credential);
    } finally {
      setSigningIn(false);
    }
  };

  const renderGoogleButton = () => {
    if (!window.google?.accounts?.id || !gsiRef.current) return;
    const containerWidth = Math.floor(containerRef.current?.offsetWidth || 340);
    const width = Math.min(400, Math.max(240, containerWidth));
    gsiRef.current.innerHTML = "";
    window.google.accounts.id.renderButton(gsiRef.current, {
      theme: darkMode ? "filled_black" : "outline",
      size: "large",
      width,
      text: "continue_with",
      shape: "rectangular",
      logo_alignment: "center",
    });
    // Scale horizontally if container is wider than Google's 400px cap so full button is clickable
    const scaleX = containerWidth > width ? containerWidth / width : 1;
    gsiRef.current.style.transform = `scale(${scaleX}, 1.15)`;
    gsiRef.current.style.transformOrigin = "center center";
    setGsiReady(true);
    setScriptFailed(false);
  };

  const loadGsiScript = () => {
    if (!GOOGLE_CLIENT_ID || !gsiRef.current) return;

    const initGsi = () => {
      if (!window.google?.accounts?.id || !gsiRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredential,
      });
      renderGoogleButton();
    };

    if (window.google?.accounts?.id) {
      initGsi();
      return;
    }

    const existing = document.getElementById("google-gsi-script");
    if (existing) {
      existing.addEventListener("load", initGsi);
      return () => existing.removeEventListener("load", initGsi);
    }

    const script = document.createElement("script");
    script.id = "google-gsi-script";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGsi;
    script.onerror = () => setScriptFailed(true);
    document.head.appendChild(script);
  };

  useEffect(() => {
    const cleanup = loadGsiScript();
    const ro =
      typeof ResizeObserver !== "undefined" && containerRef.current
        ? new ResizeObserver(() => {
            if (window.google?.accounts?.id && gsiRef.current) {
              renderGoogleButton();
            }
          })
        : null;
    if (ro && containerRef.current) {
      ro.observe(containerRef.current);
    }
    return () => {
      if (typeof cleanup === "function") cleanup();
      ro?.disconnect();
    };
  }, [darkMode]);

  const handleFallbackClick = () => {
    if (!GOOGLE_CLIENT_ID) {
      showToast("Set VITE_GOOGLE_CLIENT_ID in nexora-frontend/.env to enable Google Sign-In", "info");
      return;
    }
    if (scriptFailed) {
      const old = document.getElementById("google-gsi-script");
      if (old) old.remove();
      setScriptFailed(false);
      loadGsiScript();
      showToast("Reloading Google Sign-In...", "info");
      return;
    }
    if (window.google?.accounts?.id) {
      renderGoogleButton();
      window.google.accounts.id.prompt();
      return;
    }
    showToast("Google Sign-In is loading, please tap again in a moment.", "info");
  };

  return (
    <div ref={containerRef} className="relative w-full h-[46px] rounded-xl overflow-hidden group">
      {signingIn ? (
        <div className="w-full h-full px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 text-sm font-semibold flex items-center justify-center gap-2.5 shadow-sm">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
          <span>Signing in with Google...</span>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={handleFallbackClick}
            className="w-full h-full px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/90 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold flex items-center justify-center gap-3 shadow-sm group-hover:shadow transition-all active:scale-[0.99]"
          >
            <GoogleLogoSvg />
            <span>{scriptFailed ? "Retry Google Sign-In" : "Continue with Google"}</span>
          </button>
          {GOOGLE_CLIENT_ID && (
            <div
              ref={gsiRef}
              className={`absolute inset-0 flex items-center justify-center opacity-[0.01] cursor-pointer ${
                gsiReady ? "pointer-events-auto" : "pointer-events-none"
              }`}
            />
          )}
        </>
      )}
    </div>
  );
}

export default GoogleSignInButton;
