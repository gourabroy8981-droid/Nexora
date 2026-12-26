import { useContext, useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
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
  Sparkles,
  Sun,
  Trophy,
  User,
} from "lucide-react";
import API from "../services/api";
import { useToast } from "../context/ToastContext";
import { ThemeContext } from "../context/ThemeContext";
import NexoraLogo from "../components/NexoraLogo";
import GoogleSignInButton from "../components/GoogleSignInButton";

function getPasswordStrength(pw) {
  if (!pw) return { score: 0, label: "", color: "bg-slate-200 dark:bg-slate-700" };
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 8 && /[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return { score: 1, label: "Weak", color: "bg-red-500" };
  if (score === 2) return { score: 2, label: "Medium", color: "bg-amber-500" };
  return { score: 3, label: "Strong", color: "bg-emerald-500" };
}

function Register() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [verifyStep, setVerifyStep] = useState(false);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const navigate = useNavigate();
  const { showToast } = useToast();
  const { darkMode, toggleTheme } = useContext(ThemeContext);

  const strength = useMemo(() => getPasswordStrength(formData.password), [formData.password]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (formData.password.length < 6) {
      showToast("Password must be at least 6 characters", "error");
      return;
    }
    setLoading(true);
    try {
      await API.post("/auth/register", formData);
      showToast("OTP sent to your email! Enter it below to verify.", "success");
      setVerifyStep(true);
      setResendCooldown(30);
    } catch (error) {
      showToast(
        error.response?.data?.message || error.response?.data || "Registration failed. Try again.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await API.post("/auth/verify-email", { email: formData.email, otp });
      try {
        const loginRes = await API.post("/auth/login", {
          email: formData.email,
          password: formData.password,
        });
        const token = loginRes.data.token;
        localStorage.setItem("token", token);
        const payload = JSON.parse(atob(token.split(".")[1]));
        if (payload?.role) {
          localStorage.setItem("role", payload.role);
        }
        const profileRes = await API.get("/users/me");
        localStorage.setItem("userId", profileRes.data.id);
        showToast("Email verified! Welcome to Nexora.", "success");
        navigate("/dashboard");
      } catch {
        showToast("Email verified! You can now sign in.", "success");
        navigate("/login");
      }
    } catch (error) {
      showToast(error.response?.data?.message || "Invalid or expired OTP", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    try {
      await API.post("/auth/resend-verification", { email: formData.email });
      setResendCooldown(30);
      showToast("New verification OTP sent!", "success");
    } catch {
      showToast("Could not resend OTP", "error");
    }
  };

  return (
    <div className="min-h-screen relative flex flex-col lg:flex-row bg-gradient-to-br from-indigo-50 via-purple-50 to-cyan-50 dark:from-slate-950 dark:via-[#0b1120] dark:to-black transition-colors duration-300">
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
            <Sparkles className="w-3.5 h-3.5" />
            Join Nexora Community
          </span>
          <h1 className="text-4xl xl:text-5xl font-extrabold leading-tight">
            Start building your dev identity
          </h1>
          <p className="text-indigo-100 text-base xl:text-lg">
            Create your account in seconds, verify with email OTP or Google, and showcase your work.
          </p>

          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/10 backdrop-blur-sm">
              <Rocket className="w-5 h-5 text-cyan-200 shrink-0" />
              <span className="text-sm font-medium">Share Projects, Code & Tech Reels</span>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/10 backdrop-blur-sm">
              <Trophy className="w-5 h-5 text-amber-200 shrink-0" />
              <span className="text-sm font-medium">Climb the Developer Leaderboard</span>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/10 backdrop-blur-sm">
              <MessageSquare className="w-5 h-5 text-indigo-200 shrink-0" />
              <span className="text-sm font-medium">Connect, Chat & Play Multiplayer Games</span>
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

          <div className="p-6 sm:p-8 rounded-2xl shadow-xl bg-white/90 dark:bg-slate-900/85 backdrop-blur-xl border border-slate-200 dark:border-slate-800">
            <h3 className="text-xl font-bold mb-1 text-slate-900 dark:text-white">
              {verifyStep ? "Verify your email" : "Create account"}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-6">
              {verifyStep
                ? "Complete verification to activate your account"
                : "Join developers building on Nexora"}
            </p>

            {!verifyStep ? (
              <>
                <form onSubmit={handleRegister} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        name="name"
                        placeholder="e.g. Gourab Roy"
                        value={formData.name}
                        onChange={handleChange}
                        required
                        className="input-style !pl-10 text-sm sm:text-base"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        name="email"
                        placeholder="you@example.com"
                        value={formData.email}
                        onChange={handleChange}
                        required
                        className="input-style !pl-10 text-sm sm:text-base"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPassword ? "text" : "password"}
                        name="password"
                        placeholder="Min 6 characters"
                        value={formData.password}
                        onChange={handleChange}
                        required
                        minLength={6}
                        className="input-style !pl-10 !pr-11 text-sm sm:text-base"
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

                    {formData.password && (
                      <div className="mt-2 space-y-1">
                        <div className="grid grid-cols-3 gap-1.5 h-1.5">
                          {[1, 2, 3].map((step) => (
                            <div
                              key={step}
                              className={`rounded-full transition-colors ${
                                strength.score >= step
                                  ? strength.color
                                  : "bg-slate-200 dark:bg-slate-700"
                              }`}
                            />
                          ))}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Strength: <span className="font-semibold">{strength.label}</span> (min 6 chars)
                        </p>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-white text-sm sm:text-base bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 active:scale-[0.99] transition-all shadow-lg shadow-indigo-500/20 disabled:opacity-60"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    {loading ? "Sending OTP..." : "Create Account"}
                  </button>
                </form>

                <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                  <span>OR</span>
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                </div>

                <GoogleSignInButton />
              </>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 text-xs text-indigo-700 dark:text-indigo-300">
                  Enter the 6-digit verification OTP sent to <strong>{formData.email}</strong>
                </div>

                <input
                  type="text"
                  maxLength={6}
                  placeholder="6-digit OTP"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  required
                  className="input-style text-center tracking-[0.35em] font-bold text-lg"
                />

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-white text-sm bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 transition disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {loading ? "Verifying..." : "Verify & Continue"}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    disabled={resendCooldown > 0}
                    onClick={handleResend}
                    className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium disabled:opacity-50"
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVerifyStep(false)}
                    className="text-slate-500 hover:underline"
                  >
                    Change email
                  </button>
                </div>
              </form>
            )}

            <p className="mt-6 text-center text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Already have an account?{" "}
              <Link
                to="/login"
                className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Register;
