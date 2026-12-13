import { useContext, useState } from "react";
import API from "../services/api";
import { useNavigate } from "react-router-dom";
import { useToast } from "../context/ToastContext";
import { ThemeContext } from "../context/ThemeContext";
import NexoraLogo from "../components/NexoraLogo";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const navigate = useNavigate();
  const { showToast } = useToast();
  const { darkMode, toggleTheme } = useContext(ThemeContext);

  const handleLogin = async (e) => {
    e.preventDefault();

    try {
      const response = await API.post("/users/login", {
        email,
        password,
      });

      const { token, userId } = response.data;
      localStorage.setItem("token", token);

      try {
        const payload = JSON.parse(atob(token.split(".")[1]));
        localStorage.setItem("role", payload.role);
      } catch (e) {}

      localStorage.setItem("userId", userId);
      sessionStorage.setItem("userId", userId);

      navigate("/dashboard");
    } catch (error) {
      const msg = error.response?.data;
      if (error.response?.status === 401 || error.response?.status === 403) {
        showToast(msg || "Invalid email or password ❌", "error");
      } else {
        showToast("Login failed ❌", "error");
      }
    }
  };

  return (
    <div className="min-h-screen relative flex flex-col lg:flex-row bg-gradient-to-br from-slate-100 via-indigo-50 to-slate-200 dark:from-slate-950 dark:via-[#0b1120] dark:to-black transition-colors duration-300">
      <button
        onClick={toggleTheme}
        className="absolute top-4 right-4 z-20 p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm text-sm"
        title="Toggle theme"
      >
        {darkMode ? "☀️" : "🌙"}
      </button>

      {/* LEFT SIDE */}
      <div className="hidden lg:flex w-1/2 flex-col justify-center px-12 xl:px-20 bg-gradient-to-br from-indigo-600 via-purple-600 to-cyan-600 text-white relative overflow-hidden">
        <div className="absolute w-72 h-72 bg-white/10 rounded-full blur-3xl top-10 left-10" />
        <div className="absolute w-64 h-64 bg-cyan-300/20 rounded-full blur-3xl bottom-10 right-10" />

        <h1 className="text-4xl xl:text-5xl font-extrabold leading-tight z-10">
          Welcome back to Nexora
        </h1>
        <p className="mt-5 text-indigo-100 text-base xl:text-lg max-w-md z-10">
          Build your developer identity, showcase projects, endorse skills, and collaborate in real time.
        </p>
      </div>

      {/* RIGHT SIDE */}
      <div className="flex flex-1 w-full lg:w-1/2 items-center justify-center px-4 sm:px-6 py-10">
        <div className="w-full max-w-sm sm:max-w-md">
          <div className="flex items-center justify-between mb-6">
            <button onClick={() => navigate("/")} className="text-left">
              <NexoraLogo size="lg" />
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
              <input
                type="email"
                placeholder="Email address"
                className="input-style text-sm sm:text-base"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  className="input-style pr-14 text-sm sm:text-base"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs sm:text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  {showPassword ? "Hide" : "Show"}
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
                className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 active:scale-[0.99] transition-all text-white py-3 rounded-xl font-semibold shadow-md text-sm sm:text-base"
              >
                Sign in
              </button>
            </form>

            <div className="mt-6 text-xs sm:text-sm text-center text-slate-500 dark:text-slate-400">
              Don’t have an account?{" "}
              <button
                onClick={() => navigate("/register")}
                className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
              >
                Create one
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Login;
