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

import { enqueueOfflineAction, dispatchNetworkStatus } from "../utils/offlineQueue.js";
import { toast } from "sonner";

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const method = (options.method || "GET").toUpperCase();
  const isMutation = ["POST", "PUT", "DELETE", "PATCH"].includes(method);
  const allowOfflineQueue = options.allowOfflineQueue !== false;

  // If already known to be offline and it's a mutation, enqueue immediately
  if (typeof window !== "undefined" && !window.navigator.onLine && isMutation && allowOfflineQueue) {
    enqueueOfflineAction({
      url: path,
      method,
      body: options.body,
      headers: options.headers,
      description: options.description || `${method} ${path}`,
    });
    dispatchNetworkStatus(false);
    toast.info("Offline: Action saved locally and queued for auto-sync.");
    return new Response(
      JSON.stringify({ offlineQueued: true, message: "Action queued for sync" }),
      { status: 202, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const res = await fetch(path, { ...options, headers });
    dispatchNetworkStatus(true);
    if (res.status === 401) {
      clearAuth();
      if (typeof window !== "undefined") {
        window.location.href = "/login";
      }
      throw new Error("Unauthorized");
    }
    return res;
  } catch (err) {
    dispatchNetworkStatus(false);
    // If fetch failed due to network drop during a mutation, safely enqueue it
    if (isMutation && allowOfflineQueue && (err.name === "TypeError" || !window.navigator.onLine)) {
      enqueueOfflineAction({
        url: path,
        method,
        body: options.body,
        headers: options.headers,
        description: options.description || `${method} ${path}`,
      });
      toast.info("Network dropped: Action saved locally and will sync once reconnected.");
      return new Response(
        JSON.stringify({ offlineQueued: true, message: "Action saved locally and queued for auto-sync" }),
        { status: 202, headers: { "Content-Type": "application/json" } }
      );
    }
    throw err;
  }
}
