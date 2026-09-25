import { clearCache } from "@/utils/cache";

const TOKEN_KEY = "dental_token";
const USER_KEY = "dental_user";

export function getToken() {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(TOKEN_KEY);
}

export function getUser() {
  if (typeof window === "undefined") return null;
  try {
    const u = sessionStorage.getItem(USER_KEY);
    return u ? JSON.parse(u) : null;
  } catch {
    return null;
  }
}

export function setAuth(token, user) {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
  clearCache();
}

export function hasPermission(user, permission) {
  if (!user) return false;
  if (user.role_name === "Administrator") return true;
  if (!permission) return true;
  const allowedList = Array.isArray(permission) ? permission : [permission];
  const userPerms = user.permissions || [];
  return allowedList.some((p) => userPerms.includes(p));
}

