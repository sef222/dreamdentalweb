"use client";
import { useState, useEffect, useCallback } from "react";

function formatNowHHMMSS() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function createInitialStatus() {
  return {
    state: "idle",
    currentVersion: "1.2.0",
    channel: "stable",
    availableUpdate: null,
    stagedUpdate: null,
    progress: { bytesDownloaded: 0, totalBytes: 0, percentage: 0 },
    error: null,
    errorDetails: null,
    lastChecked: null,
    skippedVersion: null,
    operationId: null,
    stageMessage: "Idle",
    mode: "background",
    logs: [],
    notificationVisible: false,
  };
}

const AVAILABILITY_ONLY_STATES = new Set([
  "idle",
  "no_update",
  "checking",
  "available",
  "skipped",
]);

const TERMINAL_MILESTONE_STATES = new Set([
  "staged",
  "failed",
  "download_failed",
  "completed",
]);

const sharedStore = {
  status: createInitialStatus(),
  isChecking: false,
  isUpdating: false,
  notificationDismissed: false,
  dismissedAtState: null,
  logsExpanded: false,
  pollTimer: null,
  initialCheckTimer: null,
  promptedAvailableVersion: null,
  promptedStagedVersion: null,
  initialized: false,
  listeners: new Set(),
};

function notifyListeners() {
  const snapshot = {
    status: { ...sharedStore.status },
    isChecking: sharedStore.isChecking,
    isUpdating: sharedStore.isUpdating,
    notificationDismissed: sharedStore.notificationDismissed,
    logsExpanded: sharedStore.logsExpanded,
  };
  for (const listener of sharedStore.listeners) {
    try {
      listener(snapshot);
    } catch {
      // Ignore listener errors
    }
  }
}

function appendClientLog(message, level = "info", stageOverride) {
  const now = new Date();
  const entry = {
    timestamp: formatNowHHMMSS(),
    isoTime: now.toISOString(),
    operationId: sharedStore.status.operationId || "ota-client",
    stage: stageOverride || sharedStore.status.state || "idle",
    message,
    level,
  };
  const existingLogs = Array.isArray(sharedStore.status.logs) ? sharedStore.status.logs : [];
  sharedStore.status = {
    ...sharedStore.status,
    logs: [...existingLogs, entry].slice(-200),
  };
}

function mergeServerStatus(serverStatus, preserveVisible = false) {
  if (!serverStatus || typeof serverStatus !== "object") return;
  const serverLogs = Array.isArray(serverStatus.logs) ? serverStatus.logs : [];
  const clientLogs = Array.isArray(sharedStore.status.logs) ? sharedStore.status.logs : [];
  const mergedLogs = serverLogs.length > 0 ? serverLogs : clientLogs;
  const incomingState = serverStatus.state || "idle";

  // Availability/detection states must NEVER show the operation notification
  if (AVAILABILITY_ONLY_STATES.has(incomingState)) {
    sharedStore.status = {
      ...sharedStore.status,
      ...serverStatus,
      logs: mergedLogs,
      notificationVisible: false,
    };
    return;
  }

  // If the user dismissed the notification with X, keep it dismissed unless
  // the operation transitioned into a new terminal milestone state (e.g. downloading -> staged or failed)
  if (sharedStore.notificationDismissed) {
    const reachedNewMilestone =
      incomingState !== sharedStore.dismissedAtState &&
      TERMINAL_MILESTONE_STATES.has(incomingState);

    if (reachedNewMilestone) {
      sharedStore.notificationDismissed = false;
      sharedStore.dismissedAtState = null;
    } else {
      sharedStore.status = {
        ...sharedStore.status,
        ...serverStatus,
        logs: mergedLogs,
        notificationVisible: false,
      };
      return;
    }
  }

  const isOperationState = !AVAILABILITY_ONLY_STATES.has(incomingState);

  sharedStore.status = {
    ...sharedStore.status,
    ...serverStatus,
    logs: mergedLogs,
    notificationVisible:
      preserveVisible ||
      Boolean(serverStatus.notificationVisible) ||
      isOperationState,
  };
}

function setClientFailure(reason, failedStage) {
  const currentVer = sharedStore.status.currentVersion || "1.2.0";
  const safeRunningMessage = `DreamDental ${currentVer} is still running. The current installation was not modified.`;
  const stage = failedStage || sharedStore.status.state || "failed";
  appendClientLog(`ERROR: ${reason}`, "error", "failed");
  appendClientLog(safeRunningMessage, "info", "failed");

  sharedStore.notificationDismissed = false;
  sharedStore.dismissedAtState = null;
  sharedStore.status = {
    ...sharedStore.status,
    state: "failed",
    error: reason,
    errorDetails: sharedStore.status.errorDetails || {
      reason,
      safeRunningMessage,
      failedStage: stage,
    },
    stageMessage: `Update failed: ${reason}`,
    notificationVisible: true,
  };
  sharedStore.isUpdating = false;
  sharedStore.isChecking = false;
  notifyListeners();
}

export function resetUpdateStoreForTests() {
  if (sharedStore.pollTimer) {
    clearInterval(sharedStore.pollTimer);
    sharedStore.pollTimer = null;
  }
  if (sharedStore.initialCheckTimer) {
    clearTimeout(sharedStore.initialCheckTimer);
    sharedStore.initialCheckTimer = null;
  }
  sharedStore.status = createInitialStatus();
  sharedStore.isChecking = false;
  sharedStore.isUpdating = false;
  sharedStore.notificationDismissed = false;
  sharedStore.dismissedAtState = null;
  sharedStore.logsExpanded = false;
  sharedStore.promptedAvailableVersion = null;
  sharedStore.promptedStagedVersion = null;
  sharedStore.initialized = false;
  notifyListeners();
}

export function useUpdateStatus() {
  const [snapshot, setSnapshot] = useState(() => ({
    status: { ...sharedStore.status },
    isChecking: sharedStore.isChecking,
    isUpdating: sharedStore.isUpdating,
    notificationDismissed: sharedStore.notificationDismissed,
    logsExpanded: sharedStore.logsExpanded,
  }));

  useEffect(() => {
    const listener = (nextSnapshot) => {
      setSnapshot(nextSnapshot);
    };
    sharedStore.listeners.add(listener);
    return () => {
      sharedStore.listeners.delete(listener);
    };
  }, []);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/updates/status");
      if (res.ok) {
        const data = await res.json();
        mergeServerStatus(data);
        notifyListeners();
        return data;
      }
    } catch {
      // Offline or network error during background poll
    }
    return null;
  }, []);

  const stopPolling = useCallback(() => {
    if (sharedStore.pollTimer) {
      clearInterval(sharedStore.pollTimer);
      sharedStore.pollTimer = null;
    }
  }, []);

  const startPolling = useCallback(() => {
    if (sharedStore.pollTimer) clearInterval(sharedStore.pollTimer);
    sharedStore.pollTimer = setInterval(async () => {
      const latest = await fetchStatus();
      if (
        !latest ||
        latest.state === "staged" ||
        latest.state === "completed" ||
        latest.state === "failed" ||
        latest.state === "download_failed" ||
        latest.state === "download_paused" ||
        latest.state === "idle"
      ) {
        if (sharedStore.pollTimer && latest?.state !== "download_paused") {
          clearInterval(sharedStore.pollTimer);
          sharedStore.pollTimer = null;
          sharedStore.isUpdating = false;
          notifyListeners();
        }
      }
    }, 750);
  }, [fetchStatus]);

  const checkForUpdates = useCallback(async (force = false) => {
    sharedStore.isChecking = true;
    if (force) {
      sharedStore.status = {
        ...sharedStore.status,
        state: "checking",
        error: null,
        errorDetails: null,
        stageMessage: "Checking for update...",
        notificationVisible: false,
      };
      appendClientLog("Checking for update...", "info", "checking");
    }
    notifyListeners();

    try {
      const res = await fetch("/api/updates/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
      });
      const data = await res.json();
      if (data?.status) {
        mergeServerStatus(data.status, false);
      }
      return data;
    } catch (err) {
      console.error("[useUpdateStatus] Check failed:", err);
    } finally {
      sharedStore.isChecking = false;
      notifyListeners();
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
        mergeServerStatus(data.status);
        notifyListeners();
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
        mergeServerStatus(data.status);
        notifyListeners();
      }
    } catch (err) {
      console.error("[useUpdateStatus] Skip failed:", err);
    }
  }, []);

  const startDownload = useCallback(
    async (options = {}) => {
      const autoInstall = Boolean(options?.autoInstall);
      const mode = options?.mode || (autoInstall ? "immediate" : "background");
      const targetVer =
        sharedStore.status.availableUpdate?.version ||
        sharedStore.status.stagedUpdate?.version ||
        "";

      // Immediate synchronous UI transition before async request resolves
      sharedStore.notificationDismissed = false;
      sharedStore.dismissedAtState = null;
      sharedStore.isUpdating = true;
      sharedStore.status = {
        ...sharedStore.status,
        state:
          sharedStore.status.state === "staged" && autoInstall
            ? "installing"
            : "downloading",
        mode,
        error: null,
        errorDetails: null,
        stageMessage: "Starting update...",
        notificationVisible: true,
      };
      appendClientLog(
        autoInstall ? "Update now requested by user" : "Download in background requested by user",
        "info",
        sharedStore.status.state
      );
      if (targetVer) {
        appendClientLog(`Target version: ${targetVer}`, "info", sharedStore.status.state);
      }
      appendClientLog("Preparing download...", "info", sharedStore.status.state);
      notifyListeners();

      try {
        const res = await fetch("/api/updates/download", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ autoInstall, mode }),
        });
        let data = null;
        try {
          data = await res.json();
        } catch {
          data = null;
        }

        if (data?.status) {
          mergeServerStatus(data.status, true);
        }

        if (!res.ok || data?.error) {
          setClientFailure(
            data?.error || `Failed to start update download (HTTP ${res.status})`,
            "downloading"
          );
          return data;
        }

        notifyListeners();
        startPolling();
        return data;
      } catch (err) {
        setClientFailure(err?.message || "Failed to connect to update service", "downloading");
        return null;
      }
    },
    [startPolling]
  );

  const startBackgroundDownload = useCallback(async () => {
    return startDownload({ autoInstall: false, mode: "background" });
  }, [startDownload]);

  const startUpdateNow = useCallback(async () => {
    sharedStore.promptedStagedVersion = null;
    if (sharedStore.status.state === "staged") {
      // Package is already downloaded and verified — skip download and prompt confirmation
      sharedStore.notificationDismissed = false;
      sharedStore.dismissedAtState = null;
      sharedStore.status = {
        ...sharedStore.status,
        state: "staged",
        mode: "immediate",
        error: null,
        errorDetails: null,
        stageMessage: "Waiting for confirmation...",
        notificationVisible: true,
      };
      appendClientLog(
        "Update now requested by user (using verified staged package without re-downloading)",
        "info",
        "staged"
      );
      appendClientLog("Waiting for confirmation...", "info", "staged");
      notifyListeners();
      return { status: sharedStore.status, alreadyStaged: true };
    }

    return startDownload({ autoInstall: true, mode: "immediate" });
  }, [startDownload]);

  const updateNow = startUpdateNow;

  const pauseDownload = useCallback(async () => {
    try {
      stopPolling();
      appendClientLog("Pausing download...", "info", "download_paused");
      notifyListeners();
      const res = await fetch("/api/updates/download", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pause" }),
      });
      const data = await res.json();
      if (data?.status) {
        mergeServerStatus(data.status, true);
        notifyListeners();
      }
    } catch (err) {
      setClientFailure(err?.message || "Failed to pause download", "downloading");
    }
  }, [stopPolling]);

  const resumeDownload = useCallback(async () => {
    try {
      sharedStore.notificationDismissed = false;
      sharedStore.dismissedAtState = null;
      sharedStore.isUpdating = true;
      sharedStore.status = {
        ...sharedStore.status,
        state: "downloading",
        stageMessage: "Resuming download...",
        notificationVisible: true,
      };
      appendClientLog("Resuming download...", "info", "downloading");
      notifyListeners();

      const res = await fetch("/api/updates/download", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resume" }),
      });
      const data = await res.json();
      if (data?.status) {
        mergeServerStatus(data.status, true);
        notifyListeners();
      }
      startPolling();
    } catch (err) {
      setClientFailure(err?.message || "Failed to resume download", "downloading");
    }
  }, [startPolling]);

  const applyUpdate = useCallback(async () => {
    sharedStore.notificationDismissed = false;
    sharedStore.dismissedAtState = null;
    sharedStore.isUpdating = true;
    sharedStore.status = {
      ...sharedStore.status,
      state: "installing",
      error: null,
      errorDetails: null,
      stageMessage: "Launching DreamDentalUpdater...",
      notificationVisible: true,
    };
    appendClientLog("Install update requested by user", "info", "installing");
    appendClientLog("Launching DreamDentalUpdater.exe and closing DreamDental...", "info", "installing");
    notifyListeners();

    try {
      const res = await fetch("/api/updates/install", { method: "POST" });
      const data = await res.json();
      if (data?.status) {
        mergeServerStatus(data.status, true);
      }
      if (!res.ok || data?.error) {
        sharedStore.isUpdating = false;
        setClientFailure(
          data?.error || `Failed to apply update (HTTP ${res.status})`,
          "installing"
        );
        return data;
      }
      notifyListeners();
      startPolling();
      return data;
    } catch (err) {
      sharedStore.isUpdating = false;
      setClientFailure(err?.message || "Failed to apply update", "installing");
      return null;
    }
  }, [startPolling]);

  const retryUpdate = useCallback(async () => {
    const failedStage = sharedStore.status.errorDetails?.failedStage;
    appendClientLog("Retrying update operation...", "info", "downloading");
    if (
      (failedStage === "installing" ||
        failedStage === "health_check" ||
        failedStage === "restarting" ||
        failedStage === "rolled_back") &&
      sharedStore.status.stagedUpdate?.packagePath
    ) {
      return applyUpdate();
    }
    return startDownload({
      autoInstall: false,
      mode: "background",
    });
  }, [applyUpdate, startDownload]);

  const cancelDownload = useCallback(async () => {
    try {
      stopPolling();
      await fetch("/api/updates/download", { method: "DELETE" });
      sharedStore.isUpdating = false;
      appendClientLog("Download cancelled by user.", "info", "idle");
      await fetchStatus();
      notifyListeners();
    } catch (err) {
      console.error("[useUpdateStatus] Cancel failed:", err);
    }
  }, [stopPolling, fetchStatus]);

  const dismissNotification = useCallback(() => {
    sharedStore.notificationDismissed = true;
    sharedStore.dismissedAtState = sharedStore.status.state;
    sharedStore.status = {
      ...sharedStore.status,
      notificationVisible: false,
    };
    notifyListeners();

    // Sync UI dismissal to backend status without stopping or cancelling any OTA operation
    fetch("/api/updates/status", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationVisible: false }),
    }).catch(() => {});
  }, []);

  const showNotification = useCallback(() => {
    sharedStore.notificationDismissed = false;
    sharedStore.dismissedAtState = null;
    sharedStore.status = {
      ...sharedStore.status,
      notificationVisible: true,
    };
    notifyListeners();
  }, []);

  const toggleLogsExpanded = useCallback(() => {
    sharedStore.logsExpanded = !sharedStore.logsExpanded;
    notifyListeners();
  }, []);

  const hasPromptedAvailable = useCallback((version) => {
    return Boolean(version && sharedStore.promptedAvailableVersion === version);
  }, []);

  const markAvailablePrompted = useCallback((version) => {
    if (version) {
      sharedStore.promptedAvailableVersion = version;
    }
  }, []);

  const hasPromptedStaged = useCallback((version) => {
    return Boolean(version && sharedStore.promptedStagedVersion === version);
  }, []);

  const markStagedPrompted = useCallback((version) => {
    if (version) {
      sharedStore.promptedStagedVersion = version;
    }
  }, []);

  useEffect(() => {
    if (sharedStore.initialized) return;
    sharedStore.initialized = true;

    fetchStatus().then((s) => {
      if (s?.state === "downloading" || s?.state === "verifying") {
        sharedStore.isUpdating = true;
        notifyListeners();
        startPolling();
      }
    });

    if (sharedStore.initialCheckTimer) {
      clearTimeout(sharedStore.initialCheckTimer);
    }
    sharedStore.initialCheckTimer = setTimeout(() => {
      sharedStore.initialCheckTimer = null;
      checkForUpdates(false);
    }, 2500);
  }, [fetchStatus, checkForUpdates, startPolling]);

  return {
    status: snapshot.status,
    isChecking: snapshot.isChecking,
    isUpdating: snapshot.isUpdating,
    notificationDismissed: snapshot.notificationDismissed,
    logsExpanded: snapshot.logsExpanded,
    checkForUpdates,
    setChannel,
    skipVersion,
    startDownload,
    startBackgroundDownload,
    startUpdateNow,
    updateNow,
    pauseDownload,
    resumeDownload,
    applyUpdate,
    retryUpdate,
    cancelDownload,
    dismissNotification,
    showNotification,
    toggleLogsExpanded,
    hasPromptedAvailable,
    markAvailablePrompted,
    hasPromptedStaged,
    markStagedPrompted,
    refreshStatus: fetchStatus,
  };
}

