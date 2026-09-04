"use client";
import React, { useState, useEffect, useRef } from "react";
import { RefreshCw } from "lucide-react";
import {
  subscribeToOfflineQueue,
  syncOfflineQueue,
} from "../utils/offlineQueue.js";

export default function OfflineSyncIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof window !== "undefined" ? window.navigator.onLine : true
  );
  const [queue, setQueue] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [justSynced, setJustSynced] = useState(false);
  const isCheckingRef = useRef(false);
  const previousOnlineRef = useRef(isOnline);

  const checkConnection = async () => {
    if (typeof window === "undefined") return;

    // 1. Instant check of browser hardware status
    if (window.navigator && window.navigator.onLine === false) {
      if (previousOnlineRef.current !== false) {
        previousOnlineRef.current = false;
        setIsOnline(false);
      }
      return;
    }

    if (isCheckingRef.current) return;
    isCheckingRef.current = true;

    try {
      // 2. Dual check: local backend probe to public DNS + browser 204 ping
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);

      const serverProbe = fetch(`/api/system/internet-status?t=${Date.now()}`, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      })
        .then((r) => r.json())
        .catch(() => ({ online: false }));

      const clientProbe = fetch(`https://www.google.com/generate_204?t=${Date.now()}`, {
        mode: "no-cors",
        cache: "no-store",
        signal: controller.signal,
      })
        .then(() => ({ online: true }))
        .catch(() => ({ online: false }));

      const [serverResult, clientResult] = await Promise.all([serverProbe, clientProbe]);
      clearTimeout(timeoutId);

      const online = Boolean(serverResult.online || clientResult.online);

      if (previousOnlineRef.current !== online) {
        previousOnlineRef.current = online;
        setIsOnline(online);

        if (online) {
          // Reconnected: trigger auto sync
          setTimeout(() => handleManualSync(), 200);
        }
      }
    } catch {
      if (previousOnlineRef.current !== false) {
        previousOnlineRef.current = false;
        setIsOnline(false);
      }
    } finally {
      isCheckingRef.current = false;
    }
  };

  useEffect(() => {
    // 1. Subscribe to offline queue changes
    const unsubscribe = subscribeToOfflineQueue((updatedQueue) => {
      setQueue(updatedQueue);
    });

    // 2. Instant event listeners
    const handleOnlineEvent = () => {
      checkConnection();
    };

    const handleOfflineEvent = () => {
      previousOnlineRef.current = false;
      setIsOnline(false);
    };

    const handleCustomStatus = (e) => {
      if (typeof e.detail?.isOnline === "boolean") {
        previousOnlineRef.current = e.detail.isOnline;
        setIsOnline(e.detail.isOnline);
      }
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        checkConnection();
      }
    };

    window.addEventListener("online", handleOnlineEvent);
    window.addEventListener("offline", handleOfflineEvent);
    window.addEventListener("dental:network-status", handleCustomStatus);
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    // Initial check
    checkConnection();

    // 3. Fast 2.5s polling loop to detect network drops within seconds
    const interval = setInterval(checkConnection, 2500);

    return () => {
      unsubscribe();
      clearInterval(interval);
      window.removeEventListener("online", handleOnlineEvent);
      window.removeEventListener("offline", handleOfflineEvent);
      window.removeEventListener("dental:network-status", handleCustomStatus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, []);

  const handleManualSync = async () => {
    if (isSyncing || typeof window === "undefined" || !previousOnlineRef.current) return;
    setIsSyncing(true);
    try {
      const res = await syncOfflineQueue();
      if (res.syncedCount && res.syncedCount > 0) {
        setJustSynced(true);
        setTimeout(() => setJustSynced(false), 3500);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const hasQueued = queue.length > 0;

  // Determine badge styling based on real-time state
  let bg = "rgba(16, 185, 129, 0.08)";
  let border = "rgba(16, 185, 129, 0.25)";
  let text = "#10b981";
  let dotColor = "#10b981";

  if (!isOnline) {
    bg = "rgba(245, 158, 11, 0.12)";
    border = "rgba(245, 158, 11, 0.35)";
    text = "#d97706";
    dotColor = "#f59e0b";
  } else if (isSyncing) {
    bg = "var(--primary-bg)";
    border = "rgba(47, 111, 106, 0.35)";
    text = "var(--primary)";
    dotColor = "var(--primary)";
  } else if (hasQueued) {
    bg = "var(--primary-bg)";
    border = "rgba(47, 111, 106, 0.3)";
    text = "var(--primary)";
    dotColor = "var(--primary)";
  }

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 10px",
        borderRadius: 20,
        fontSize: 12,
        fontWeight: 600,
        backgroundColor: bg,
        border: `1px solid ${border}`,
        color: text,
        transition: "all 0.15s ease-in-out",
        cursor: isOnline && hasQueued ? "pointer" : "default",
        userSelect: "none",
        flexShrink: 0,
      }}
      title={
        !isOnline
          ? "Offline Mode — Actions are saved locally and will auto-sync once connection is restored."
          : isSyncing
          ? `Syncing ${queue.length} action(s)...`
          : hasQueued
          ? `${queue.length} action(s) waiting to sync. Click to sync now.`
          : "Connected & Synced"
      }
      onClick={isOnline && hasQueued ? handleManualSync : undefined}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          backgroundColor: dotColor,
          display: "inline-block",
          boxShadow: `0 0 6px ${dotColor}`,
          animation: isSyncing || !isOnline ? "pulse 1.5s infinite" : "none",
        }}
      />

      <span style={{ lineHeight: 1 }}>
        {!isOnline
          ? hasQueued
            ? `Offline (${queue.length})`
            : "Offline"
          : justSynced
          ? "Synced!"
          : isSyncing
          ? `Syncing (${queue.length})...`
          : hasQueued
          ? `${queue.length} queued`
          : "Online"}
      </span>

      {isOnline && hasQueued && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleManualSync();
          }}
          disabled={isSyncing}
          style={{
            background: "none",
            border: "none",
            cursor: isSyncing ? "default" : "pointer",
            padding: 0,
            display: "flex",
            alignItems: "center",
            color: "inherit",
            marginInlineStart: 2,
          }}
          title="Sync now"
        >
          <RefreshCw
            size={11}
            style={{
              animation: isSyncing ? "spin 1s linear infinite" : "none",
            }}
          />
        </button>
      )}
    </div>
  );
}
