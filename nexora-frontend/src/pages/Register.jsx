import { useContext, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import API from "../services/api";
import { useToast } from "../context/ToastContext";
import { ThemeContext } from "../context/ThemeContext";
import NexoraLogo from "../components/NexoraLogo";

function Register() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);

  const navigate = useNavigate();
  const { showToast } = useToast();
  const { darkMode, toggleTheme } = useContext(ThemeContext);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    try {
      await API.post("/auth/register", formData);
      showToast("Registration successful! Please login.", "success");
      navigate("/login");
    } catch (error) {
      showToast(error.response?.data || "Registration failed. Try again.", "error");
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center px-4 py-8 bg-gradient-to-br from-indigo-50 via-purple-50 to-cyan-50 dark:from-slate-950 dark:via-[#0b1120] dark:to-black transition-colors duration-300">
      <button
        onClick={toggleTheme}
        className="absolute top-4 right-4 p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm text-sm"
        title="Toggle theme"
      >
        {darkMode ? "☀️" : "🌙"}
      </button>

      <div className="w-full max-w-sm sm:max-w-md p-6 sm:p-8 rounded-2xl shadow-xl bg-white/90 dark:bg-slate-900/85 backdrop-blur-xl border border-slate-200 dark:border-slate-800">
        <div className="flex flex-col items-center text-center mb-6">
          <NexoraLogo size="lg" />
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2">
            Create your developer account
          </p>
        </div>

        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Full Name
            </label>
            <input
              type="text"
              name="name"
              placeholder="e.g. Gourab Roy"
              value={formData.name}
              onChange={handleChange}
              required
              className="input-style text-sm sm:text-base"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Email Address
            </label>
            <input
              type="email"
              name="email"
              placeholder="you@example.com"
              value={formData.email}
              onChange={handleChange}
              required
              className="input-style text-sm sm:text-base"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="Create a strong password"
                value={formData.password}
                onChange={handleChange}
                required
                className="input-style pr-12 text-sm sm:text-base"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 text-sm"
              >
                {showPassword ? "🙈" : "👁️"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl font-semibold text-white text-sm sm:text-base bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 active:scale-[0.99] transition-all shadow-lg shadow-indigo-500/20"
          >
            Create Account
          </button>
        </form>

        <p className="text-center text-xs sm:text-sm mt-6 text-slate-600 dark:text-slate-400">
          Already have an account?{" "}
          <Link
            to="/login"
            className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
          >
            Login
          </Link>
        </p>
      </div>
    </div>
  );
}

export default Register;
