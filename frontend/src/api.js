const configuredApiUrl = import.meta.env.VITE_API_URL;
const API_URL = (configuredApiUrl || (import.meta.env.DEV ? "http://localhost:3000/api" : "")).replace(/\/+$/, "");
const TOKEN_KEY = "margin-auth-token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, { method = "GET", body } = {}) {
  if (!API_URL) {
    throw new Error("The blog API URL is not configured for this deployment.");
  }
  const token = getToken();
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      if (response.ok) throw new Error("The API returned a non-JSON response. Check VITE_API_URL.");
    }
  }

  if (!response.ok) {
    throw new Error(payload?.message || payload?.error || `Request failed (${response.status})`);
  }

  return payload && typeof payload === "object" && "data" in payload ? payload.data : payload;
}

export const api = {
  listPosts: () => request("/posts?published=true"),
  getPost: id => request(`/posts/${encodeURIComponent(id)}`),
  login: credentials => request("/auth/login", { method: "POST", body: credentials }),
  register: details => request("/auth/register", { method: "POST", body: details }),
  createPost: details => request("/posts", { method: "POST", body: details }),
  updatePost: (id, details) => request(`/posts/${encodeURIComponent(id)}`, { method: "PUT", body: details }),
  deletePost: id => request(`/posts/${encodeURIComponent(id)}`, { method: "DELETE" }),
  createComment: (postId, content) =>
    request(`/posts/${encodeURIComponent(postId)}/comments`, {
      method: "POST",
      body: { content },
    }),
  deleteComment: id => request(`/comments/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
