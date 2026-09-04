import { toast } from "sonner";
import { invalidateCache } from "./cache.js";

const STORAGE_KEY = "dental_offline_actions_v1";

const syncBroadcast =
  typeof window !== "undefined" && "BroadcastChannel" in window
    ? new BroadcastChannel("dental_offline_sync_channel")
    : null;

let isSyncing = false;
const listeners = new Set();

/**
 * Get all queued offline actions from local storage.
 */
export function getOfflineQueue() {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.warn("[OfflineQueue] Error reading queue:", err);
    return [];
  }
}

/**
 * Save queue array to local storage and notify listeners.
 */
function saveQueue(queue) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
    notifyListeners(queue);
    syncBroadcast?.postMessage({ type: "queue_updated", count: queue.length });
  } catch (err) {
    console.warn("[OfflineQueue] Error saving queue:", err);
  }
}

function notifyListeners(queue) {
  listeners.forEach((listener) => {
    try {
      listener(queue);
    } catch {}
  });
}

/**
 * Subscribe to offline queue changes.
 */
export function subscribeToOfflineQueue(listener) {
  listeners.add(listener);
  listener(getOfflineQueue());
  return () => {
    listeners.delete(listener);
  };
}

if (syncBroadcast) {
  syncBroadcast.onmessage = (event) => {
    if (event.data && event.data.type === "queue_updated") {
      notifyListeners(getOfflineQueue());
    } else if (event.data && event.data.type === "trigger_sync") {
      syncOfflineQueue();
    }
  };
}

/**
 * Enqueue a new mutation action to be executed when back online.
 */
export function enqueueOfflineAction({
  url,
  method = "POST",
  body = null,
  headers = {},
  description = "Saved Action",
}) {
  const queue = getOfflineQueue();
  const action = {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    url,
    method: method.toUpperCase(),
    body: typeof body === "string" ? body : body ? JSON.stringify(body) : null,
    headers: { ...headers },
    description,
    createdAt: Date.now(),
    retries: 0,
  };

  queue.push(action);
  saveQueue(queue);

  console.log(`[OfflineQueue] Enqueued action: ${action.method} ${action.url} ("${action.description}")`);
  return action;
}

/**
 * Remove an action from the queue by ID.
 */
export function removeOfflineAction(id) {
  const queue = getOfflineQueue().filter((item) => item.id !== id);
  saveQueue(queue);
}

/**
 * Clear all queued offline actions.
 */
export function clearOfflineQueue() {
  saveQueue([]);
}

/**
 * Synchronize and replay all queued actions sequentially with the backend.
 */
export async function syncOfflineQueue() {
  if (isSyncing) return { syncing: true };
  if (typeof window === "undefined" || !window.navigator.onLine) {
    return { skipped: true, reason: "Offline" };
  }

  const queue = getOfflineQueue();
  if (queue.length === 0) return { count: 0 };

  isSyncing = true;
  console.log(`[OfflineQueue] Starting sync for ${queue.length} action(s)...`);

  let syncedCount = 0;
  let failedCount = 0;
  const remaining = [...queue];

  try {
    const token = sessionStorage.getItem("dental_token") || "";

    for (const action of queue) {
      try {
        const reqHeaders = {
          "Content-Type": "application/json",
          ...(action.headers || {}),
        };
        if (token) {
          reqHeaders["Authorization"] = `Bearer ${token}`;
        }

        const fetchOptions = {
          method: action.method,
          headers: reqHeaders,
        };
        if (action.body && action.method !== "GET" && action.method !== "HEAD") {
          fetchOptions.body = action.body;
        }

        const res = await fetch(action.url, fetchOptions);

        if (res.ok || (res.status >= 200 && res.status < 300)) {
          syncedCount++;
          // Remove processed action from queue
          const idx = remaining.findIndex((a) => a.id === action.id);
          if (idx !== -1) remaining.splice(idx, 1);
          saveQueue(remaining);

          // Invalidate relevant React Query caches to update UI
          invalidateCache();
        } else if (res.status >= 400 && res.status < 500) {
          // Client error (e.g. validation / duplicate / not found) — remove to prevent infinite loop
          console.warn(`[OfflineQueue] Action ${action.id} rejected with client error ${res.status}:`, await res.text());
          failedCount++;
          const idx = remaining.findIndex((a) => a.id === action.id);
          if (idx !== -1) remaining.splice(idx, 1);
          saveQueue(remaining);
        } else {
          // 5xx Server error — stop sync and retry later
          console.warn(`[OfflineQueue] Server error on action ${action.id}, will retry later.`);
          break;
        }
      } catch (err) {
        console.warn(`[OfflineQueue] Network error during action sync ${action.id}:`, err.message);
        break; // Network dropped again, pause sync
      }
    }

    if (syncedCount > 0) {
      toast.success(`${syncedCount} offline action(s) synchronized successfully!`);
    }
  } finally {
    isSyncing = false;
  }

  return { syncedCount, failedCount, remaining: remaining.length };
}

/**
 * Dispatch instant network status change across components
 */
export function dispatchNetworkStatus(isOnline) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("dental:network-status", { detail: { isOnline } })
  );
}

// Auto-trigger sync and dispatch network status on window events
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    dispatchNetworkStatus(true);
    console.log("[OfflineQueue] Network restored — triggering sync");
    setTimeout(() => {
      syncOfflineQueue();
    }, 1000);
  });

  window.addEventListener("offline", () => {
    dispatchNetworkStatus(false);
  });
}
