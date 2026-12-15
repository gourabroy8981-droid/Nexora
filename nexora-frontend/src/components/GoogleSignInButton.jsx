import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import API from "../services/api";
import { useToast } from "../context/ToastContext";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

function GoogleSignInButton() {
  const btnRef = useRef(null);
  const navigate = useNavigate();
  const { showToast } = useToast();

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
    if (!GOOGLE_CLIENT_ID || !btnRef.current) return;

    const initGsi = () => {
      if (!window.google?.accounts?.id || !btnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredential,
      });
      btnRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(btnRef.current, {
        theme: "outline",
        size: "large",
        width: btnRef.current.offsetWidth || 320,
        text: "continue_with",
        shape: "pill",
      });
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
  }, []);

  if (!GOOGLE_CLIENT_ID) {
    return (
      <button
        type="button"
        onClick={() =>
          showToast("Set VITE_GOOGLE_CLIENT_ID in nexora-frontend/.env to enable Google Sign-In", "info")
        }
        className="w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition"
      >
        <span className="font-black text-base">G</span>
        <span>Continue with Google</span>
      </button>
    );
  }

  return <div ref={btnRef} className="w-full flex justify-center min-h-[42px]" />;
}

export default GoogleSignInButton;
