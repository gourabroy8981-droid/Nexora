import { useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../services/api";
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

  const handleCredential = async (response) => {
    try {
      const res = await API.post("/auth/google", { idToken: response.credential });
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
      showToast(err.response?.data?.message || "Google sign-in failed", "error");
    }
  };

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !gsiRef.current) return;

    const initGsi = () => {
      if (!window.google?.accounts?.id || !gsiRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredential,
      });
      const width = Math.min(400, Math.max(220, containerRef.current?.offsetWidth || 340));
      gsiRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(gsiRef.current, {
        theme: darkMode ? "filled_black" : "outline",
        size: "large",
        width,
        text: "continue_with",
        shape: "rectangular",
        logo_alignment: "center",
      });
      setGsiReady(true);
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
    document.head.appendChild(script);
  }, [darkMode]);

  const handleFallbackClick = () => {
    if (!GOOGLE_CLIENT_ID) {
      showToast("Set VITE_GOOGLE_CLIENT_ID in nexora-frontend/.env to enable Google Sign-In", "info");
    } else if (!gsiReady) {
      showToast("Google Sign-In is loading, please try again in a moment.", "info");
    }
  };

  return (
    <div ref={containerRef} className="relative w-full h-[46px]">
      <button
        type="button"
        onClick={handleFallbackClick}
        className="w-full h-full px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold flex items-center justify-center gap-3 shadow-sm hover:shadow transition-all active:scale-[0.99]"
      >
        <GoogleLogoSvg />
        <span>Continue with Google</span>
      </button>

      {GOOGLE_CLIENT_ID && (
        <div
          ref={gsiRef}
          className="absolute inset-0 flex items-center justify-center opacity-0 overflow-hidden cursor-pointer"
        />
      )}
    </div>
  );
}

export default GoogleSignInButton;
