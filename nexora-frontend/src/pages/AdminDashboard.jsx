import { useEffect, useState } from "react";
import {
  getAllUsers,
  getAdminStats,
  getAllProjectsForModeration,
  deleteProjectAsAdmin,
  blockUser,
  unblockUser,
  deleteUser,
  hardDeleteUser,
} from "../services/adminApi";
import { useToast } from "../context/ToastContext";

function AdminDashboard() {
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [stats, setStats] = useState(null);
  const [activeTab, setActiveTab] = useState("users"); // "users" | "projects"
  const [searchTerm, setSearchTerm] = useState("");

  const { showToast } = useToast();
  const currentUserId = sessionStorage.getItem("userId") || localStorage.getItem("userId");

  const fetchAllData = async () => {
    try {
      const [usersRes, statsRes, projectsRes] = await Promise.all([
        getAllUsers(),
        getAdminStats(),
        getAllProjectsForModeration(),
      ]);
      setUsers(usersRes.data);
      setStats(statsRes.data);
      setProjects(projectsRes.data);
    } catch (err) {
      console.error(err);
      showToast("Failed to load admin data", "error");
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  const handleBlock = async (id) => {
    if (!window.confirm("Block this user?")) return;
    try {
      await blockUser(id);
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, locked: true } : u)));
      showToast("User blocked", "success");
      getAdminStats().then((r) => setStats(r.data)).catch(() => {});
    } catch (err) {
      showToast("Failed to block user", "error");
    }
  };

  const handleUnblock = async (id) => {
    if (!window.confirm("Unblock this user?")) return;
    try {
      await unblockUser(id);
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, locked: false } : u)));
      showToast("User unblocked", "success");
      getAdminStats().then((r) => setStats(r.data)).catch(() => {});
    } catch (err) {
      showToast("Failed to unblock user", "error");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Soft-delete this user?")) return;
    try {
      await deleteUser(id);
      setUsers((prev) =>
        prev.map((u) => (u.id === id ? { ...u, deleted: true, locked: true, active: false } : u))
      );
      showToast("User soft-deleted", "success");
      getAdminStats().then((r) => setStats(r.data)).catch(() => {});
    } catch (err) {
      showToast(err.response?.data || "Failed to delete user", "error");
    }
  };

  const handleHardDelete = async (id) => {
    if (!window.confirm("Permanently delete this user from database?")) return;
    try {
      await hardDeleteUser(id);
      setUsers((prev) => prev.filter((u) => u.id !== id));
      showToast("User permanently deleted", "success");
      getAdminStats().then((r) => setStats(r.data)).catch(() => {});
    } catch (err) {
      showToast(err.response?.data || "Failed to permanently delete user", "error");
    }
  };

  const handleDeleteProject = async (projectId) => {
    if (!window.confirm("Remove this project as admin?")) return;
    try {
      await deleteProjectAsAdmin(projectId);
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      showToast("Project removed by admin", "success");
      getAdminStats().then((r) => setStats(r.data)).catch(() => {});
    } catch (err) {
      showToast(err.response?.data || "Failed to remove project", "error");
    }
  };

  const filteredUsers = users.filter((u) =>
    (u.name + u.email).toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredProjects = projects.filter((p) =>
    `${p.title || ""} ${p.ownerName || ""} ${p.techStack || ""}`
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
  );

  return (
    <div className="px-4 sm:px-6 py-6 min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] transition-colors">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-3 mb-6">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          👨‍💼 Admin Dashboard
        </h2>

        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 w-full md:w-auto">
          <input
            type="text"
            placeholder={activeTab === "users" ? "Search users..." : "Search projects..."}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-style py-1.5 text-sm sm:w-64"
          />
        </div>
      </div>

      {/* ANALYTICS STATS */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-6">
          <StatCard label="Total Users" value={stats.totalUsers} />
          <StatCard label="Active" value={stats.activeUsers} color="text-green-500" />
          <StatCard label="Blocked" value={stats.lockedUsers} color="text-red-500" />
          <StatCard label="Projects" value={stats.totalProjects} color="text-cyan-500" />
          <StatCard label="Likes" value={stats.totalLikes} color="text-rose-500" />
          <StatCard label="Comments" value={stats.totalComments} color="text-purple-500" />
          <StatCard label="Messages" value={stats.totalMessages} color="text-indigo-500" />
        </div>
      )}

      {/* TABS */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setActiveTab("users")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
            activeTab === "users"
              ? "bg-blue-600 text-white"
              : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300"
          }`}
        >
          Users ({users.length})
        </button>
        <button
          onClick={() => setActiveTab("projects")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
            activeTab === "projects"
              ? "bg-blue-600 text-white"
              : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300"
          }`}
        >
          Projects Moderation ({projects.length})
        </button>
      </div>

      {activeTab === "users" ? (
        <div className="bg-white dark:bg-gray-800 shadow-md rounded-xl overflow-hidden transition">
          <div className="overflow-x-auto">
            <table className="min-w-[700px] w-full text-sm">
              <thead className="bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                <tr>
                  <th className="p-3 text-left">Name</th>
                  <th className="p-3 text-left">Email</th>
                  <th className="p-3 text-left">Role</th>
                  <th className="p-3 text-left">Score</th>
                  <th className="p-3 text-left">Status</th>
                  <th className="p-3 text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr
                    key={u.id}
                    className={`border-t border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 transition ${
                      u.deleted ? "text-gray-400 dark:text-gray-500" : "dark:text-gray-100"
                    }`}
                  >
                    <td className="p-3 font-medium">{u.name}</td>
                    <td className="p-3">{u.email}</td>
                    <td className="p-3">{u.role}</td>
                    <td className="p-3">{u.devScore}</td>
                    <td className="p-3">
                      {u.deleted ? (
                        <span className="text-gray-400 font-semibold">Deleted</span>
                      ) : u.locked ? (
                        <span className="text-red-500 font-semibold">Blocked</span>
                      ) : (
                        <span className="text-green-500 font-semibold">Active</span>
                      )}
                    </td>
                    <td className="p-3 flex flex-wrap gap-2">
                      {u.deleted ? (
                        <button
                          onClick={() => handleHardDelete(u.id)}
                          className="bg-red-800 hover:bg-red-900 text-white px-3 py-1 rounded-lg text-xs"
                        >
                          Hard Delete
                        </button>
                      ) : u.role === "ADMIN" || String(u.id) === String(currentUserId) ? (
                        <span className="text-gray-400 text-xs">Protected</span>
                      ) : (
                        <>
                          {u.locked ? (
                            <button
                              onClick={() => handleUnblock(u.id)}
                              className="bg-green-500 hover:bg-green-600 text-white px-3 py-1 rounded-lg text-xs"
                            >
                              Unblock
                            </button>
                          ) : (
                            <button
                              onClick={() => handleBlock(u.id)}
                              className="bg-yellow-500 hover:bg-yellow-600 text-white px-3 py-1 rounded-lg text-xs"
                            >
                              Block
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(u.id)}
                            className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded-lg text-xs"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 shadow-md rounded-xl overflow-hidden transition">
          <div className="overflow-x-auto">
            <table className="min-w-[700px] w-full text-sm">
              <thead className="bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                <tr>
                  <th className="p-3 text-left">Title</th>
                  <th className="p-3 text-left">Owner</th>
                  <th className="p-3 text-left">Tech Stack</th>
                  <th className="p-3 text-left">Likes</th>
                  <th className="p-3 text-left">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredProjects.map((p) => (
                  <tr
                    key={p.id}
                    className="border-t border-gray-200 dark:border-gray-700 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700"
                  >
                    <td className="p-3 font-medium">{p.title}</td>
                    <td className="p-3">{p.ownerName}</td>
                    <td className="p-3">{p.techStack}</td>
                    <td className="p-3">❤️ {p.likeCount}</td>
                    <td className="p-3">
                      <button
                        onClick={() => handleDeleteProject(p.id)}
                        className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded-lg text-xs"
                      >
                        Remove Project
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, color = "text-gray-800 dark:text-white" }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl p-3 shadow-sm border border-gray-200 dark:border-gray-700">
      <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
      <p className={`text-xl font-bold mt-1 ${color}`}>{value ?? 0}</p>
    </div>
  );
}

export default AdminDashboard;
