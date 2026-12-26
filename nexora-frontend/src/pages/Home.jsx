import { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ThemeContext } from "../context/ThemeContext";
import { motion } from "framer-motion";
import NexoraLogo from "../components/NexoraLogo";
import { InstallAppModal, usePwaInstall } from "../components/InstallAppModal";
import {
  Briefcase,
  Clapperboard,
  Gamepad2,
  Menu,
  MessageSquare,
  Moon,
  Rocket,
  Smartphone,
  Sparkles,
  Sun,
  Trophy,
  X,
} from "lucide-react";

function Home() {
  const navigate = useNavigate();
  const { darkMode, toggleTheme } = useContext(ThemeContext);
  const [menuOpen, setMenuOpen] = useState(false);
  const { isStandalone, showGuide, setShowGuide, triggerInstall } = usePwaInstall();

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden bg-gradient-to-br from-slate-50 via-indigo-50/60 to-cyan-50/70 dark:from-[#020617] dark:via-[#0b1120] dark:to-[#0f172a] text-slate-900 dark:text-white transition-colors duration-500">
      {/* DECORATIVE GLOWS */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-indigo-400/20 dark:bg-indigo-600/25 blur-3xl -z-0" />
      <div className="pointer-events-none absolute top-1/3 -right-24 w-96 h-96 rounded-full bg-cyan-400/20 dark:bg-purple-600/20 blur-3xl -z-0" />

      {/* NAVBAR */}
      <header className="relative z-10 px-4 sm:px-6 md:px-12 py-4 backdrop-blur-xl bg-white/75 dark:bg-slate-950/60 border-b border-slate-200/80 dark:border-white/10">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <NexoraLogo size="md" />

          <div className="flex items-center gap-2 md:hidden">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg bg-slate-200/70 dark:bg-white/10 text-slate-800 dark:text-white"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              className="p-1.5 rounded-lg text-slate-800 dark:text-white"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label="Toggle menu"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

          <div className="hidden md:flex gap-3 items-center">
            <button onClick={() => navigate("/login")} className="nav-btn">
              Login
            </button>
            <button onClick={() => navigate("/register")} className="nav-btn primary">
              Join Free
            </button>
            <button onClick={() => navigate("/admin-login")} className="nav-btn">
              Admin
            </button>
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg bg-slate-200/70 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 transition"
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="flex flex-col gap-2.5 mt-4 pt-3 border-t border-slate-200 dark:border-white/10 md:hidden">
            <button onClick={() => navigate("/login")} className="nav-btn w-full text-center">
              Login
            </button>
            <button onClick={() => navigate("/register")} className="nav-btn primary w-full text-center">
              Join Free
            </button>
            <button onClick={() => navigate("/admin-login")} className="nav-btn w-full text-center">
              Admin
            </button>
          </div>
        )}
      </header>

      {/* MAIN */}
      <main className="relative z-10 flex flex-1 flex-col justify-center py-12 sm:py-16">
        {/* HERO */}
        <div className="text-center px-4 sm:px-6 max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 mb-6">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Built for Modern Developers</span>
          </div>

          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-tight text-slate-900 dark:text-white"
          >
            Developer{" "}
            <span className="bg-gradient-to-r from-indigo-600 via-purple-600 to-cyan-500 dark:from-indigo-400 dark:via-purple-400 dark:to-pink-400 bg-clip-text text-transparent">
              Social Universe
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="mt-4 sm:mt-6 text-base sm:text-lg md:text-xl text-slate-600 dark:text-slate-300 max-w-2xl mx-auto"
          >
            Showcase projects, earn DevScore & badges, endorse skills, and chat in real time — all in one place.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="mt-8 sm:mt-10 flex flex-col sm:flex-row justify-center items-center gap-3 sm:gap-4"
          >
            <button
              onClick={() => navigate("/register")}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold shadow-lg shadow-indigo-500/25 hover:scale-[1.03] transition"
            >
              <span>Get Started</span>
              <Rocket className="w-4 h-4" />
            </button>

            <button
              onClick={() => navigate("/login")}
              className="w-full sm:w-auto px-8 py-3 rounded-xl border border-slate-300 dark:border-white/20 bg-white/80 dark:bg-white/5 text-slate-800 dark:text-gray-200 hover:border-indigo-500 dark:hover:border-indigo-400 hover:bg-white dark:hover:bg-white/10 font-medium transition"
            >
              Sign In
            </button>

            {!isStandalone && (
              <button
                onClick={triggerInstall}
                className="w-full sm:w-auto px-6 py-3 rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 font-semibold transition flex items-center justify-center gap-2"
              >
                <Smartphone className="w-4 h-4" />
                <span>Get Mobile App</span>
              </button>
            )}
          </motion.div>
        </div>

        {/* FEATURES */}
        <div className="mt-14 sm:mt-20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 px-4 sm:px-6 md:px-12 max-w-6xl mx-auto w-full">
          {features.map((f, i) => {
            const Icon = f.icon;
            return (
              <motion.div
                key={i}
                whileHover={{ y: -5, scale: 1.02 }}
                className="p-5 sm:p-6 rounded-2xl text-center bg-white/85 dark:bg-white/5 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 shadow-sm hover:shadow-xl transition"
              >
                <div className={`w-12 h-12 rounded-2xl mx-auto mb-3.5 flex items-center justify-center ${f.badge}`}>
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">{f.title}</h3>
                <p className="text-xs sm:text-sm mt-2 text-slate-600 dark:text-slate-300">{f.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </main>

      {/* FOOTER */}
      <footer className="relative z-10 text-center py-5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 border-t border-slate-200/60 dark:border-white/5">
        © 2027 Nexora • Developed by{" "}
        <a
          href="https://gourabroy.online/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          Gourab Roy
        </a>
      </footer>

      <InstallAppModal open={showGuide} onClose={() => setShowGuide(false)} />
    </div>
  );
}

const features = [
  {
    icon: Briefcase,
    badge: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    title: "Dev Identity",
    desc: "Showcase bio, skills, endorsements & GitHub links",
  },
  {
    icon: Rocket,
    badge: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
    title: "Projects",
    desc: "Share builds, get likes, bookmarks & replies",
  },
  {
    icon: Clapperboard,
    badge: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
    title: "Posts & Reels",
    desc: "Share coding photos, clips & YouTube/MP4 reels",
  },
  {
    icon: Gamepad2,
    badge: "bg-purple-500/15 text-purple-600 dark:text-purple-400",
    title: "Multiplayer Arcade",
    desc: "Play Ludo, UNO, Carrom & Chess with friends or bots",
  },
  {
    icon: MessageSquare,
    badge: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    title: "Live Chat",
    desc: "Real-time messaging with game invites & read receipts",
  },
  {
    icon: Trophy,
    badge: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400",
    title: "Leaderboard",
    desc: "Climb ranks with DevScore & Bronze/Silver/Gold badges",
  },
];

export default Home;
