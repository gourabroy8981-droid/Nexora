import { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Moon,
  Rocket,
  ShieldCheck,
  Sun,
  Trophy,
} from "lucide-react";
import API, { isTransientBackendError, warmUpBackend } from "../services/api";
import { useToast } from "../context/ToastContext";
import { ThemeContext } from "../context/ThemeContext";
import NexoraLogo from "../components/NexoraLogo";
import GoogleSignInButton from "../components/GoogleSignInButton";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [needsVerify, setNeedsVerify] = useState(false);
  const [otp, setOtp] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  const navigate = useNavigate();
  const { showToast } = useToast();
  const { darkMode, toggleTheme } = useContext(ThemeContext);

  useEffect(() => {
    warmUpBackend();
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const attemptLogin = async (attempt = 0) => {
    try {
      const response = await API.post("/users/login", { email, password });
      const { token, userId } = response.data;
      localStorage.setItem("token", token);

      try {
        const payload = JSON.parse(atob(token.split(".")[1]));
        localStorage.setItem("role", payload.role);
      } catch {
        // ignore
      }

      localStorage.setItem("userId", userId);
      sessionStorage.setItem("userId", userId);
      navigate("/dashboard");
    } catch (error) {
      if (attempt < 1 && isTransientBackendError(error)) {
        showToast("Waking up server, retrying sign-in...", "info");
        await new Promise((r) => setTimeout(r, 2000));
        return attemptLogin(attempt + 1);
      }
      const msg = error.response?.data?.message || error.response?.data || "";
      if (typeof msg === "string" && msg.toLowerCase().includes("verify your email")) {
        setNeedsVerify(true);
        showToast(msg, "info");
      } else if (error.response?.status === 401 || error.response?.status === 403) {
        showToast(msg || "Invalid email or password", "error");
      } else {
        showToast("Login failed. Please try again.", "error");
      }
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await attemptLogin(0);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyInline = async (e) => {
    e.preventDefault();
    try {
      await API.post("/auth/verify-email", { email, otp });
      showToast("Email verified! Now click Sign in.", "success");
      setNeedsVerify(false);
      setOtp("");
    } catch (err) {
      showToast(err.response?.data?.message || "Invalid or expired OTP", "error");
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    try {
      await API.post("/auth/resend-verification", { email });
      setResendCooldown(30);
      showToast("New verification OTP sent!", "success");
    } catch {
      showToast("Could not resend OTP", "error");
    }
  };

  return (
    <div className="min-h-screen relative flex flex-col lg:flex-row bg-gradient-to-br from-slate-100 via-indigo-50 to-slate-200 dark:from-slate-950 dark:via-[#0b1120] dark:to-black transition-colors duration-300">
      <button
        onClick={toggleTheme}
        className="absolute top-4 right-4 z-20 p-2.5 rounded-xl bg-white/85 dark:bg-slate-800/85 border border-slate-200 dark:border-slate-700 shadow-sm text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition"
        title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
        aria-label="Toggle theme"
      >
        {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
      </button>

      {/* LEFT BRAND PANEL */}
      <div className="hidden lg:flex w-1/2 flex-col justify-center px-12 xl:px-20 bg-gradient-to-br from-indigo-600 via-purple-600 to-cyan-600 text-white relative overflow-hidden">
        <div className="absolute w-72 h-72 bg-white/10 rounded-full blur-3xl top-10 left-10" />
        <div className="absolute w-64 h-64 bg-cyan-300/20 rounded-full blur-3xl bottom-10 right-10" />

        <div className="relative z-10 max-w-lg space-y-6">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Developer Workspace
          </span>
          <h1 className="text-4xl xl:text-5xl font-extrabold leading-tight">
            Welcome back to Nexora
          </h1>
          <p className="text-indigo-100 text-base xl:text-lg">
            Build your developer identity, showcase projects & reels, and collaborate in real time.
          </p>

          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/10 backdrop-blur-sm">
              <Rocket className="w-5 h-5 text-cyan-200 shrink-0" />
              <span className="text-sm font-medium">Publish Projects, Photos & Tech Reels</span>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/10 backdrop-blur-sm">
              <Trophy className="w-5 h-5 text-amber-200 shrink-0" />
              <span className="text-sm font-medium">Earn DevScore, Badges & Global Rank</span>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/10 backdrop-blur-sm">
              <MessageSquare className="w-5 h-5 text-indigo-200 shrink-0" />
              <span className="text-sm font-medium">Real-Time Chat & Multiplayer Game Arena</span>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT FORM PANEL */}
      <div className="flex flex-1 w-full lg:w-1/2 items-center justify-center px-4 sm:px-6 py-10">
        <div className="w-full max-w-sm sm:max-w-md space-y-5">
          <div className="flex items-center justify-between">
            <button onClick={() => navigate("/")} className="text-left">
              <NexoraLogo size="lg" />
            </button>
            <button
              onClick={() => navigate("/")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition pr-10 lg:pr-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Home
            </button>
          </div>

          <div className="bg-white/90 dark:bg-slate-900/85 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
            <h3 className="text-xl font-bold mb-1 text-slate-900 dark:text-white">
              Sign in
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-6">
              Access your developer workspace
            </p>

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  placeholder="Email address"
                  className="input-style !pl-10 text-sm sm:text-base"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  className="input-style !pl-10 !pr-11 text-sm sm:text-base"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="text-right">
                <button
                  type="button"
                  onClick={() => navigate("/forgot-password")}
                  className="text-xs sm:text-sm text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 active:scale-[0.99] transition-all text-white py-3 rounded-xl font-semibold shadow-md text-sm sm:text-base disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading ? "Signing in..." : "Sign in"}
              </button>
            </form>

            {needsVerify && (
              <form
                onSubmit={handleVerifyInline}
                className="mt-4 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 space-y-2.5"
              >
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                  Email not verified yet. Enter your 6-digit OTP:
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="OTP"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    required
                    className="input-style text-center font-bold tracking-widest text-sm py-2"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold shrink-0"
                  >
                    Verify
                  </button>
                </div>
                <button
                  type="button"
                  disabled={resendCooldown > 0}
                  onClick={handleResend}
                  className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-50"
                >
                  {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : "Resend verification OTP"}
                </button>
              </form>
            )}

            <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              <span>OR</span>
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            </div>

            <GoogleSignInButton />

            <p className="text-xs sm:text-sm text-center mt-6 text-slate-600 dark:text-slate-400">
              Don’t have an account?{" "}
              <span
                onClick={() => navigate("/register")}
                className="text-indigo-600 dark:text-indigo-400 cursor-pointer font-semibold hover:underline"
              >
                Register
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Login;
