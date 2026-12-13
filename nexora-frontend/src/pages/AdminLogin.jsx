import { useContext, useState } from "react";
import API from "../services/api";
import { useNavigate } from "react-router-dom";
import { useToast } from "../context/ToastContext";
import { ThemeContext } from "../context/ThemeContext";

function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const navigate = useNavigate();
  const { showToast } = useToast();
  const { darkMode, toggleTheme } = useContext(ThemeContext);

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const response = await API.post("/auth/admin-login", {
        email,
        password,
      });

      const { token, userId } = response.data;
      localStorage.setItem("token", token);

      try {
        const payload = JSON.parse(atob(token.split(".")[1]));
        const role = payload.role === "ROLE_ADMIN" ? "ADMIN" : payload.role;
        localStorage.setItem("role", role);
      } catch (err) {
        console.log("Role extraction failed", err);
      }

      localStorage.setItem("userId", userId);
      sessionStorage.setItem("userId", userId);
      window.location.href = "/admin";
    } catch (error) {
      if (error.response?.status === 403) {
        showToast("Access denied: Admin only ❌", "error");
      } else if (error.response?.status === 401) {
        showToast("Invalid email or password ❌", "error");
      } else {
        showToast("Admin login failed ❌", "error");
      }
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center bg-gradient-to-br from-slate-100 via-rose-50 to-slate-200 dark:from-slate-950 dark:via-gray-900 dark:to-black px-4 py-6 transition-colors">
      <button
        onClick={toggleTheme}
        className="absolute top-4 right-4 p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm text-sm"
        title="Toggle theme"
      >
        {darkMode ? "☀️" : "🌙"}
      </button>

      <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 rounded-2xl shadow-xl w-full max-w-sm sm:max-w-md">
        <h2 className="text-xl sm:text-2xl font-bold text-center mb-2 text-slate-900 dark:text-white">
          👨‍💼 Admin Portal
        </h2>
        <p className="text-xs sm:text-sm text-center text-slate-500 dark:text-slate-400 mb-6">
          Sign in with administrator credentials
        </p>

        <form onSubmit={handleLogin} className="space-y-4">
          <input
            type="email"
            placeholder="Admin Email"
            className="input-style text-sm sm:text-base"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <input
            type="password"
            placeholder="Password"
            className="input-style text-sm sm:text-base"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button
            type="submit"
            className="w-full bg-gradient-to-r from-red-600 to-rose-600 hover:opacity-95 text-white p-3 rounded-xl font-bold text-sm sm:text-base shadow-md transition"
          >
            Login as Admin 🚀
          </button>
        </form>

        <div className="mt-6 text-center">
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Not an admin?</p>
          <button
            onClick={() => navigate("/login")}
            className="mt-1 text-indigo-600 dark:text-indigo-400 hover:underline font-semibold text-sm sm:text-base"
          >
            Go to User Login
          </button>
        </div>
      </div>
    </div>
  );
}

export default AdminLogin;
