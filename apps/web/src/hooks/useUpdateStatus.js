"use client";
import { useState, useEffect, useCallback, useRef } from "react";

export function useUpdateStatus() {
  const [status, setStatus] = useState({
    state: "idle",
    currentVersion: "",
    channel: "stable",
    availableUpdate: null,
    stagedUpdate: null,
    progress: { bytesDownloaded: 0, totalBytes: 0, percentage: 0 },
    error: null,
    lastChecked: null,
    skippedVersion: null,
  });
  const [isChecking, setIsChecking] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const pollTimerRef = useRef(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/updates/status");
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
        return data;
      }
    } catch {
      // Offline or network error
    }
    return null;
  }, []);

  const startPolling = useCallback(() => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(async () => {
      const latest = await fetchStatus();
      if (
        !latest ||
        latest.state === "staged" ||
        latest.state === "waiting_for_install" ||
        latest.state === "completed" ||
        latest.state === "failed" ||
        latest.state === "download_failed" ||
        latest.state === "download_paused" ||
        latest.state === "idle"
      ) {
        if (pollTimerRef.current && latest?.state !== "download_paused") {
          clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
          setIsUpdating(false);
        }
      }
    }, 1000);
  }, [fetchStatus]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const checkForUpdates = useCallback(async (force = false) => {
    setIsChecking(true);
    try {
      const res = await fetch("/api/updates/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
      });
      const data = await res.json();
      if (data?.status) {
        setStatus(data.status);
      }
      return data;
    } catch (err) {
      console.error("[useUpdateStatus] Check failed:", err);
    } finally {
      setIsChecking(false);
    }
  }, []);

  const setChannel = useCallback(async (channel) => {
    try {
      const res = await fetch("/api/updates/channel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      const data = await res.json();
      if (data?.status) {
        setStatus(data.status);
      }
    } catch (err) {
      console.error("[useUpdateStatus] Channel update failed:", err);
    }
  }, []);

  const skipVersion = useCallback(async (version) => {
    try {
      const res = await fetch("/api/updates/skip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version }),
      });
      const data = await res.json();
      if (data?.status) {
        setStatus(data.status);
      }
    } catch (err) {
      console.error("[useUpdateStatus] Skip failed:", err);
    }
  }, []);

  const startDownload = useCallback(async () => {
    setIsUpdating(true);
    try {
      // Trigger background download and verification
      const res = await fetch("/api/updates/download", { method: "POST" });
      const data = await res.json();
      if (data?.status) {
        setStatus(data.status);
      }
      startPolling();
    } catch (err) {
      console.error("[useUpdateStatus] Download failed:", err);
      setIsUpdating(false);
    }
  }, [startPolling]);

  const pauseDownload = useCallback(async () => {
    try {
      stopPolling();
      const res = await fetch("/api/updates/download", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pause" }),
      });
      const data = await res.json();
      if (data?.status) {
        setStatus(data.status);
      }
    } catch (err) {
      console.error("[useUpdateStatus] Pause failed:", err);
    }
  }, [stopPolling]);

  const resumeDownload = useCallback(async () => {
    try {
      const res = await fetch("/api/updates/download", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resume" }),
      });
      const data = await res.json();
      if (data?.status) {
        setStatus(data.status);
      }
      startPolling();
    } catch (err) {
      console.error("[useUpdateStatus] Resume failed:", err);
    }
  }, [startPolling]);

  const deferUpdate = useCallback(async (installOnRestart = true) => {
    try {
      const res = await fetch("/api/updates/defer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ installOnRestart }),
      });
      const data = await res.json();
      if (data?.status) {
        setStatus(data.status);
      }
      return data;
    } catch (err) {
      console.error("[useUpdateStatus] Defer update failed:", err);
    }
  }, []);

  const applyUpdate = useCallback(async () => {
    setIsUpdating(true);
    try {
      const res = await fetch("/api/updates/install", { method: "POST" });
      const data = await res.json();
      if (data?.status) {
        setStatus(data.status);
      }
      return data;
    } catch (err) {
      console.error("[useUpdateStatus] Apply update failed:", err);
    }
  }, []);

  const cancelDownload = useCallback(async () => {
    try {
      stopPolling();
      await fetch("/api/updates/download", { method: "DELETE" });
      setIsUpdating(false);
      await fetchStatus();
    } catch (err) {
      console.error("[useUpdateStatus] Cancel failed:", err);
    }
  }, [stopPolling, fetchStatus]);

  useEffect(() => {
    fetchStatus().then((s) => {
      if (s?.state === "downloading" || s?.state === "verifying") {
        setIsUpdating(true);
        startPolling();
      }
    });

    // Check on initial load if not checked recently
    const initialTimer = setTimeout(() => {
      checkForUpdates(false);
    }, 2500);

    return () => {
      clearTimeout(initialTimer);
      stopPolling();
    };
  }, [fetchStatus, checkForUpdates, startPolling, stopPolling]);

  return {
    status,
    isChecking,
    isUpdating,
    checkForUpdates,
    setChannel,
    skipVersion,
    startDownload,
    pauseDownload,
    resumeDownload,
    deferUpdate,
    applyUpdate,
    cancelDownload,
    refreshStatus: fetchStatus,
  };
}
