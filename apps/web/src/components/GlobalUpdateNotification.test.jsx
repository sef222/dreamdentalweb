import React, { useState, useEffect } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import GlobalUpdateNotification from "./GlobalUpdateNotification";
import UpdateModal from "./UpdateModal";
import BackgroundUpdateIndicator from "./BackgroundUpdateIndicator";
import { useUpdateStatus, resetUpdateStoreForTests } from "@/hooks/useUpdateStatus";
import { UpdateManager } from "@/updater/updateManager";

function FullFlowHarness({ initialModalOpen = false }) {
  const {
    status,
    startUpdateNow,
    startBackgroundDownload,
    applyUpdate,
    skipVersion,
    cancelDownload,
    pauseDownload,
    resumeDownload,
    retryUpdate,
    refreshStatus,
  } = useUpdateStatus();

  const [isModalOpen, setIsModalOpen] = useState(initialModalOpen);

  // Mirror AppLayout behavior: when an immediate-mode update finishes staging, open confirmation modal
  useEffect(() => {
    if (status?.state === "staged" && status?.mode === "immediate") {
      setIsModalOpen(true);
    }
  }, [status?.state, status?.mode]);

  return (
    <div>
      <button
        type="button"
        data-testid="harness-open-modal"
        onClick={() => setIsModalOpen(true)}
      >
        Open Modal
      </button>
      <button
        type="button"
        data-testid="harness-refresh-status"
        onClick={() => refreshStatus()}
      >
        Refresh Status
      </button>

      <BackgroundUpdateIndicator
        status={status}
        onOpenModal={() => setIsModalOpen(true)}
        onPause={pauseDownload}
        onResume={resumeDownload}
      />

      <GlobalUpdateNotification />

      <UpdateModal
        status={status}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onUpdate={() => {
          const isAlreadyStaged = status?.state === "staged";
          startUpdateNow();
          if (!isAlreadyStaged) {
            setIsModalOpen(false);
          }
        }}
        onDownloadBackground={() => {
          startBackgroundDownload();
          setIsModalOpen(false);
        }}
        onApply={() => {
          applyUpdate();
          setIsModalOpen(false);
        }}
        onRetry={() => {
          retryUpdate();
          setIsModalOpen(false);
        }}
        onSkip={(ver) => {
          skipVersion(ver);
          setIsModalOpen(false);
        }}
        onCancel={cancelDownload}
        onPause={pauseDownload}
        onResume={resumeDownload}
      />
    </div>
  );
}

describe("OTA Update Modal Actions & GlobalUpdateNotification", () => {
  beforeEach(() => {
    resetUpdateStoreForTests();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    resetUpdateStoreForTests();
  });

  it("Test 1 — Skip this version: closes modal, persists skipped version, starts NO download, and shows NO notification", async () => {
    let skipPayload = null;
    let downloadCalled = false;

    global.fetch = vi.fn(async (url, opts) => {
      if (String(url).includes("/api/updates/skip")) {
        skipPayload = JSON.parse(opts.body);
        return {
          ok: true,
          json: async () => ({
            status: {
              state: "skipped",
              currentVersion: "1.2.0",
              skippedVersion: "1.4.0",
              availableUpdate: {
                version: "1.4.0",
                size: 60817408,
                releaseDate: "2026-09-24",
                mandatory: false,
              },
              notificationVisible: false,
            },
          }),
        };
      }
      if (String(url).includes("/api/updates/download")) {
        downloadCalled = true;
      }
      return {
        ok: true,
        json: async () => ({
          state: "available",
          currentVersion: "1.2.0",
          availableUpdate: {
            version: "1.4.0",
            size: 60817408,
            releaseDate: "2026-09-24",
            mandatory: false,
            releaseNotes: { new: ["Improved dental chart"] },
          },
          progress: { bytesDownloaded: 0, totalBytes: 60817408, percentage: 0 },
          notificationVisible: false,
          logs: [],
        }),
      };
    });

    render(<FullFlowHarness initialModalOpen={true} />);
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByText(/DreamDental 1\.4\.0/)).toBeInTheDocument();
    });

    // Verify only Skip this version and Download in background exist in the modal (no Update now button)
    expect(screen.getByTestId("modal-skip-btn")).toBeInTheDocument();
    expect(screen.getByTestId("modal-download-background-btn")).toBeInTheDocument();
    expect(screen.queryByTestId("modal-update-now-btn")).toBeNull();
    expect(screen.queryByTestId("global-update-notification")).toBeNull();

    // Click "Skip this version"
    await act(async () => {
      fireEvent.click(screen.getByTestId("modal-skip-btn"));
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    // Modal closes immediately
    expect(screen.queryByText(/DreamDental 1\.4\.0/)).toBeNull();

    await waitFor(() => {
      expect(skipPayload).toEqual({ version: "1.4.0" });
    });

    // No download started and no notification shown
    expect(downloadCalled).toBe(false);
    expect(screen.queryByTestId("global-update-notification")).toBeNull();
  });

  it("Test 2 — Download in background: closes modal, shows notification, downloads/verifies/stages with mode=background, says Update ready, and does NOT prompt restart", async () => {
    let downloadRequestBody = null;
    let currentServerStatus = {
      state: "available",
      currentVersion: "1.2.0",
      availableUpdate: {
        version: "1.4.0",
        size: 60817408,
        releaseDate: "2026-09-24",
        mandatory: false,
        releaseNotes: {},
      },
      progress: { bytesDownloaded: 0, totalBytes: 60817408, percentage: 0 },
      notificationVisible: false,
      logs: [],
    };

    global.fetch = vi.fn(async (url, opts) => {
      if (String(url).includes("/api/updates/download") && opts?.method === "POST") {
        downloadRequestBody = JSON.parse(opts.body);
        currentServerStatus = {
          ...currentServerStatus,
          state: "downloading",
          mode: "background",
          progress: { bytesDownloaded: 20971520, totalBytes: 60817408, percentage: 34 },
          stageMessage: "Downloading... 34%",
          notificationVisible: true,
        };
        return {
          ok: true,
          json: async () => ({ started: true, status: currentServerStatus }),
        };
      }
      return {
        ok: true,
        json: async () => currentServerStatus,
      };
    });

    render(<FullFlowHarness initialModalOpen={true} />);
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByTestId("modal-download-background-btn")).toBeInTheDocument();
    });

    // Click "Download in background"
    await act(async () => {
      fireEvent.click(screen.getByTestId("modal-download-background-btn"));
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    // 1. Modal closes immediately
    expect(screen.queryByTestId("modal-download-background-btn")).toBeNull();

    // 2. Top-right notification appears immediately
    expect(screen.getByTestId("global-update-notification")).toBeInTheDocument();

    // 3. Sent explicit background mode (autoInstall: false, mode: "background")
    await waitFor(() => {
      expect(downloadRequestBody).toEqual({ autoInstall: false, mode: "background" });
      expect(screen.getByTestId("notification-stage-message").textContent).toContain(
        "Downloading... 34%"
      );
    });

    // 4. Simulate background download completing SHA verification and staging
    currentServerStatus = {
      ...currentServerStatus,
      state: "staged",
      mode: "background",
      stagedUpdate: {
        version: "1.4.0",
        packagePath: "C:\\DreamDental\\data\\updates\\staged\\DreamDental-v1.4.0.zip",
        sha256: "abcdef1234567890",
        installOnRestart: false,
      },
      progress: { bytesDownloaded: 60817408, totalBytes: 60817408, percentage: 100 },
      stageMessage: "Update ready",
      notificationVisible: true,
    };

    await act(async () => {
      fireEvent.click(screen.getByTestId("harness-refresh-status"));
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    // Notification shows "Update ready" and NO restart modal pops open
    await waitFor(() => {
      expect(screen.getByTestId("notification-header-title").textContent).toBe("Update Ready");
      expect(screen.getByTestId("notification-stage-message").textContent).toContain(
        "Update ready"
      );
    });
    expect(screen.queryByText("Confirm Restart")).toBeNull();
  });

  it("Test 3 — Already staged: clicking Install Now does NOT re-download, uses existing staged package, shows confirmation, and installs", async () => {
    let downloadCalled = false;
    let installCalled = false;

    const stagedStatus = {
      state: "staged",
      mode: "background",
      currentVersion: "1.2.0",
      availableUpdate: {
        version: "1.4.0",
        size: 60817408,
        releaseDate: "2026-09-24",
        mandatory: false,
      },
      stagedUpdate: {
        version: "1.4.0",
        packagePath: "C:\\DreamDental\\data\\updates\\staged\\DreamDental-v1.4.0.zip",
        sha256: "abcdef1234567890",
        releaseDate: "2026-09-24",
        mandatory: false,
      },
      progress: { bytesDownloaded: 60817408, totalBytes: 60817408, percentage: 100 },
      stageMessage: "Update ready",
      notificationVisible: true,
      logs: [],
    };

    global.fetch = vi.fn(async (url, opts) => {
      if (String(url).includes("/api/updates/download")) {
        downloadCalled = true;
      }
      if (String(url).includes("/api/updates/install") && opts?.method === "POST") {
        installCalled = true;
        return {
          ok: true,
          json: async () => ({
            success: true,
            status: {
              ...stagedStatus,
              state: "installing",
              stageMessage: "Launching DreamDentalUpdater for v1.4.0 and closing DreamDental...",
            },
          }),
        };
      }
      return {
        ok: true,
        json: async () => stagedStatus,
      };
    });

    render(<FullFlowHarness initialModalOpen={true} />);
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByTestId("modal-restart-install-btn")).toBeInTheDocument();
    });

    // Click primary action in modal when already staged
    await act(async () => {
      fireEvent.click(screen.getByTestId("modal-restart-install-btn"));
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    // 1. Must NOT download the package again
    expect(downloadCalled).toBe(false);

    // 2. Must show explicit confirmation
    expect(screen.getByText("Confirm Update Installation")).toBeInTheDocument();

    // 3. Confirming triggers installation
    const confirmInstallButtons = screen.getAllByText("Install Now");
    await act(async () => {
      fireEvent.click(confirmInstallButtons[confirmInstallButtons.length - 1]);
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    await waitFor(() => {
      expect(installCalled).toBe(true);
    });
    expect(downloadCalled).toBe(false);
  });

  it("Notification X dismissal does NOT hide the navbar update pill, and failure reporting/logs continue to work", async () => {
    const manager = UpdateManager.getInstance();
    manager.setNotificationVisible(true);
    manager.addLog("Update requested by user", "info", "downloading");

    const logFilePath = path.resolve(process.cwd(), "data", "updates", "logs", "updater.log");
    expect(existsSync(logFilePath)).toBe(true);
    const logContent = readFileSync(logFilePath, "utf8");
    expect(logContent).toContain("Update requested by user");

    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ...manager.getStatus(),
        state: "downloading",
        availableUpdate: { version: "1.4.0", size: 60817408 },
        progress: { bytesDownloaded: 20971520, totalBytes: 60817408, percentage: 34 },
        notificationVisible: true,
      }),
    }));

    const { container } = render(<FullFlowHarness />);
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByTestId("global-update-notification")).toBeInTheDocument();
      expect(screen.getByTestId("background-update-downloading")).toBeInTheDocument();
    });

    const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
    expect(emojiRegex.test(container.innerHTML)).toBe(false);

    // Clicking X dismisses the notification bar, while navbar update pill remains visible!
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Dismiss update notification"));
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    expect(screen.queryByTestId("global-update-notification")).toBeNull();
    expect(screen.getByTestId("background-update-downloading")).toBeInTheDocument();
  });

  it("Test 5 — Route navigation remounts do NOT re-open UpdateModal after user closes it", async () => {
    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        state: "available",
        currentVersion: "1.2.0",
        availableUpdate: { version: "1.4.0", size: 60817408, mandatory: false },
      }),
    }));

    function SimulatedPageLayout() {
      const { status, hasPromptedAvailable, markAvailablePrompted } = useUpdateStatus();
      const [open, setOpen] = useState(false);

      useEffect(() => {
        const ver = status?.availableUpdate?.version;
        if (status?.state === "available" && ver && !hasPromptedAvailable(ver)) {
          markAvailablePrompted(ver);
          setOpen(true);
        }
      }, [status?.state, status?.availableUpdate?.version, hasPromptedAvailable, markAvailablePrompted]);

      return (
        <div>
          {open && (
            <div data-testid="simulated-modal">
              <button data-testid="close-modal" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
          )}
        </div>
      );
    }

    const { unmount } = render(<SimulatedPageLayout />);
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.getByTestId("simulated-modal")).toBeInTheDocument();
    });

    // User closes the modal on Dashboard
    await act(async () => {
      fireEvent.click(screen.getByTestId("close-modal"));
    });
    expect(screen.queryByTestId("simulated-modal")).toBeNull();

    // User navigates to Patients (unmounting previous AppLayout and mounting a fresh one)
    unmount();
    render(<SimulatedPageLayout />);
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    // Modal must NOT pop up a second time for the same v1.4.0 update
    expect(screen.queryByTestId("simulated-modal")).toBeNull();
  });
});

