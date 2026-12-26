import axios from "axios";
import { jwtDecode } from "jwt-decode";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8080/api";
const API_ORIGIN = API_BASE.replace(/\/api\/?$/, "");

export function resolveImageUrl(image) {
  if (!image) return null;
  if (
    image.startsWith("http://") ||
    image.startsWith("https://") ||
    image.startsWith("data:") ||
    image.startsWith("blob:")
  ) {
    return image;
  }
  if (image.startsWith("/")) {
    return `${API_ORIGIN}${image}`;
  }
  return `${API_ORIGIN}/${image}`;
}

const API = axios.create({
  baseURL: API_BASE,
});

const GET_CACHE = new Map();
const GET_CACHE_TTL_MS = 12000;
const SKIP_CACHE_PREFIXES = ["/chat", "/notifications", "/games/rooms", "/games/party", "/admin", "/auth"];

function isCacheableGet(url, config) {
  if (config?.skipCache) return false;
  if (!url) return false;
  return !SKIP_CACHE_PREFIXES.some((prefix) => url.includes(prefix));
}

const rawGet = API.get.bind(API);
API.get = (url, config) => {
  const key = `${url}|${JSON.stringify(config?.params || {})}`;
  if (isCacheableGet(url, config)) {
    const hit = GET_CACHE.get(key);
    if (hit && Date.now() - hit.ts < GET_CACHE_TTL_MS) {
      return Promise.resolve({ ...hit.res, data: structuredCloneSafe(hit.res.data) });
    }
  }
  return rawGet(url, config).then((res) => {
    if (isCacheableGet(url, config) && res?.status === 200) {
      if (GET_CACHE.size > 40) GET_CACHE.clear();
      GET_CACHE.set(key, { ts: Date.now(), res });
    }
    return res;
  });
};

function structuredCloneSafe(data) {
  try {
    return typeof structuredClone === "function" ? structuredClone(data) : JSON.parse(JSON.stringify(data));
  } catch {
    return data;
  }
}

const PUBLIC_ROUTES = [
  "/auth/login",
  "/auth/register",
  "/auth/verify-email",
  "/auth/resend-verification",
  "/auth/google",
  "/auth/admin-login",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/users/login",
];

API.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    const url = config.url || "";

    if (PUBLIC_ROUTES.some((route) => url.includes(route))) {
      return config;
    }

    if (token) {
      try {
        const decoded = jwtDecode(token);

        if (decoded.exp * 1000 < Date.now()) {
          localStorage.removeItem("token");
          localStorage.removeItem("role");
          localStorage.removeItem("userId");
          sessionStorage.removeItem("userId");

          if (window.location.pathname !== "/login") {
            window.location.href = "/login";
          }

          return Promise.reject(new Error("Token expired"));
        }

        config.headers.Authorization = `Bearer ${token}`;

        if (config.data instanceof FormData) {
          delete config.headers["Content-Type"];
        }
      } catch (error) {
        localStorage.removeItem("token");
        localStorage.removeItem("role");
        localStorage.removeItem("userId");
        sessionStorage.removeItem("userId");
        window.location.href = "/login";
        return Promise.reject(error);
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

API.interceptors.response.use(
  (response) => {
    const method = (response.config?.method || "get").toLowerCase();
    if (method !== "get") {
      GET_CACHE.clear();
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      const url = error.config?.url || "";
      if (!PUBLIC_ROUTES.some((route) => url.includes(route))) {
        localStorage.removeItem("token");
        localStorage.removeItem("role");
        localStorage.removeItem("userId");
        sessionStorage.removeItem("userId");

        if (window.location.pathname !== "/login") {
          window.location.href = "/login";
        }
      }
    }

    return Promise.reject(error);
  }
);

export default API;
