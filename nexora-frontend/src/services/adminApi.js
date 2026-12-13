import axios from "axios";

const AdminAPI = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:8080/api",
});

AdminAPI.interceptors.request.use((req) => {
  const token = localStorage.getItem("token");
  if (token) {
    req.headers.Authorization = `Bearer ${token}`;
  }
  return req;
});

AdminAPI.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("role");
      localStorage.removeItem("userId");
      sessionStorage.removeItem("userId");
      window.location.href = "/admin-login";
    } else if (err.response?.status === 403) {
      alert("Access Denied ❌");
      window.location.href = "/";
    }
    return Promise.reject(err);
  }
);

export const getAllUsers = () => AdminAPI.get("/admin/users");
export const getAdminStats = () => AdminAPI.get("/admin/stats");
export const getAllProjectsForModeration = () => AdminAPI.get("/admin/projects");
export const deleteProjectAsAdmin = (id) => AdminAPI.delete(`/admin/projects/${id}`);
export const blockUser = (id) => AdminAPI.put(`/admin/block/${id}`);
export const unblockUser = (id) => AdminAPI.put(`/admin/unblock/${id}`);
export const deleteUser = (id) => AdminAPI.delete(`/admin/user/${id}`);
export const hardDeleteUser = (id) => AdminAPI.delete(`/admin/user/hard/${id}`);
