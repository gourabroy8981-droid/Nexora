import { Suspense, lazy } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useParams, useLocation } from "react-router-dom";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Leaderboard from "./pages/Leaderboard";
import ProjectFeed from "./pages/ProjectFeed";
import ProjectDetail from "./pages/ProjectDetail";
import CreateProject from "./pages/CreateProject";
import Profile from "./pages/Profile";
import SuggestedDevelopers from "./pages/SuggestedDevelopers";
import Notifications from "./pages/Notifications";
import ActivityFeed from "./pages/ActivityFeed";
import AdminDashboard from "./pages/AdminDashboard";
import AdminLogin from "./pages/AdminLogin";
import ForgotPassword from "./pages/ForgotPassword";
import EditProject from "./pages/EditProject";
import Chat from "./components/Chat";
import Navbar from "./components/Navbar";
import AdminNavbar from "./components/AdminNavbar"; // ✅ ADDED

const Games = lazy(() => import("./pages/Games"));
const PostsFeed = lazy(() => import("./pages/PostsFeed"));
const GamePlay = lazy(() => import("./pages/GamePlay"));
const MultiplayerRoom = lazy(() => import("./pages/games/MultiplayerRoom"));
const LocalMultiplayerGame = lazy(() => import("./pages/games/LocalMultiplayerGame"));
const MultiplayerGameLobby = lazy(() => import("./pages/games/MultiplayerGameLobby"));
const PartyGameLobby = lazy(() => import("./pages/games/PartyGameLobby"));
const PartyLocalGame = lazy(() => import("./pages/games/PartyLocalGame"));
const PartyRoom = lazy(() => import("./pages/games/PartyRoom"));

// =========================
// 🔐 USER ROUTE
// =========================
function UserRoute({ children }) {
  const token = localStorage.getItem("token");
  const role = localStorage.getItem("role");

  if (!token) return <Navigate to="/login" />;
  if (role !== "USER") return <Navigate to="/admin" />;

  return children;
}

// =========================
// 🔥 ADMIN ROUTE
// =========================
function AdminRoute({ children }) {
  const token = localStorage.getItem("token");
  const role = localStorage.getItem("role");

  if (!token) return <Navigate to="/login" />;
  if (role !== "ADMIN") return <Navigate to="/" />;

  return children;
}

// =========================
// 🔁 CHAT WRAPPER
// =========================
function ChatWrapper() {
  const { userId } = useParams();
  return <Chat selectedUserId={userId} />;
}

// =========================
// ✅ FIXED LAYOUT
// =========================
function Layout() {

  const location = useLocation();
  const token = localStorage.getItem("token");
  const role = localStorage.getItem("role");

  const isAuthShellDisabled =
    !token ||
    ["/", "/login", "/register", "/forgot-password", "/admin-login"].includes(location.pathname);

  const routesTree = (
      <Routes>

        {/* ========================= */}
        {/* 🏠 PUBLIC ROUTES */}
        {/* ========================= */}

        <Route
          path="/"
          element={
            token
              ? role === "ADMIN"
                ? <Navigate to="/admin" />
                : <Navigate to="/dashboard" />
              : <Home />
          }
        />

        <Route
          path="/login"
          element={
            token
              ? role === "ADMIN"
                ? <Navigate to="/admin" />
                : <Navigate to="/dashboard" />
              : <Login />
          }
        />

        <Route
          path="/register"
          element={token ? <Navigate to="/dashboard" /> : <Register />}
        />

        <Route path="/admin-login" element={<AdminLogin />} />

        <Route path="/forgot-password" element={<ForgotPassword />} />

        {/* ========================= */}
        {/* 👤 USER ROUTES */}
        {/* ========================= */}

        <Route
          path="/dashboard"
          element={
            <UserRoute>
              <Dashboard />
            </UserRoute>
          }
        />

        <Route
          path="/leaderboard"
          element={
            <UserRoute>
              <Leaderboard />
            </UserRoute>
          }
        />

        <Route
          path="/projects"
          element={
            <UserRoute>
              <ProjectFeed />
            </UserRoute>
          }
        />

        <Route
          path="/posts"
          element={
            <UserRoute>
              <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">Loading Posts...</div>}>
                <PostsFeed />
              </Suspense>
            </UserRoute>
          }
        />

        <Route
          path="/projects/:projectId"
          element={
            <UserRoute>
              <ProjectDetail />
            </UserRoute>
          }
        />

        <Route
          path="/create-project"
          element={
            <UserRoute>
              <CreateProject />
            </UserRoute>
          }
        />

          <Route
              path="/edit-project/:projectId"
              element={
                  <UserRoute>
                      <EditProject />
                  </UserRoute>
              }
          />

        <Route
          path="/profile/:userId"
          element={
            <UserRoute>
              <Profile />
            </UserRoute>
          }
        />

        <Route
          path="/suggested"
          element={
            <UserRoute>
              <SuggestedDevelopers />
            </UserRoute>
          }
        />

        <Route
          path="/notifications"
          element={
            <UserRoute>
              <Notifications />
            </UserRoute>
          }
        />

        <Route
          path="/activity"
          element={
            <UserRoute>
              <ActivityFeed />
            </UserRoute>
          }
        />

        <Route
          path="/games"
          element={
            <UserRoute>
              <Suspense fallback={<div className="p-8 text-sm text-slate-400">Loading Dev Arcade...</div>}>
                <Games />
              </Suspense>
            </UserRoute>
          }
        />

        <Route
          path="/games/party-lobby/:slug"
          element={
            <UserRoute>
              <Suspense fallback={<div className="p-8 text-sm text-slate-400">Loading party lobby...</div>}>
                <PartyGameLobby />
              </Suspense>
            </UserRoute>
          }
        />

        <Route
          path="/games/party-local/:slug"
          element={
            <UserRoute>
              <Suspense fallback={<div className="p-8 text-sm text-slate-400">Loading party game...</div>}>
                <PartyLocalGame />
              </Suspense>
            </UserRoute>
          }
        />

        <Route
          path="/games/party/:roomId"
          element={
            <UserRoute>
              <Suspense fallback={<div className="p-8 text-sm text-slate-400">Joining party room...</div>}>
                <PartyRoom />
              </Suspense>
            </UserRoute>
          }
        />

        <Route
          path="/games/lobby/:slug"
          element={
            <UserRoute>
              <Suspense fallback={<div className="p-8 text-sm text-slate-400">Loading lobby...</div>}>
                <MultiplayerGameLobby />
              </Suspense>
            </UserRoute>
          }
        />

        <Route
          path="/games/local/:slug"
          element={
            <UserRoute>
              <Suspense fallback={<div className="p-8 text-sm text-slate-400">Loading game...</div>}>
                <LocalMultiplayerGame />
              </Suspense>
            </UserRoute>
          }
        />

        <Route
          path="/games/multi/:roomId"
          element={
            <UserRoute>
              <Suspense fallback={<div className="p-8 text-sm text-slate-400">Joining multiplayer room...</div>}>
                <MultiplayerRoom />
              </Suspense>
            </UserRoute>
          }
        />

        <Route
          path="/games/:slug"
          element={
            <UserRoute>
              <Suspense fallback={<div className="p-8 text-sm text-slate-400">Loading game...</div>}>
                <GamePlay />
              </Suspense>
            </UserRoute>
          }
        />

        {/* ========================= */}
        {/* 👨‍💼 ADMIN ROUTE */}
        {/* ========================= */}

        <Route
          path="/admin"
          element={
            <AdminRoute>
              <AdminDashboard />
            </AdminRoute>
          }
        />

        {/* ========================= */}
        {/* 💬 CHAT */}
        {/* ========================= */}

        <Route
          path="/chat"
          element={
            <UserRoute>
              <Chat />
            </UserRoute>
          }
        />

        <Route
          path="/chat/:userId"
          element={
            <UserRoute>
              <ChatWrapper />
            </UserRoute>
          }
        />

        {/* ========================= */}
        {/* ❌ FALLBACK */}
        {/* ========================= */}
        <Route path="*" element={<Navigate to="/" />} />

      </Routes>
  );

  if (isAuthShellDisabled) {
    return routesTree;
  }

  return role === "ADMIN" ? (
    <AdminNavbar>{routesTree}</AdminNavbar>
  ) : (
    <Navbar>{routesTree}</Navbar>
  );
}

// =========================
// 🚀 APP ROOT
// =========================
function App() {
  return (
    <Router>
      <Layout />
    </Router>
  );
}

export default App;