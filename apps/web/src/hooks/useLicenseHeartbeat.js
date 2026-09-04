"use client";
import { useState, useEffect, useRef } from "react";

export function useLicenseHeartbeat() {
  // Assume licensed initially to prevent flicker, until proven otherwise
  const [isLicensed, setIsLicensed] = useState(true); 
  const [isOnline, setIsOnline] = useState(typeof window !== "undefined" ? window.navigator.onLine : true);
  const [isLocked, setIsLocked] = useState(false);
  const [isLicenseLoading, setIsLicenseLoading] = useState(true);
  
  const offlineTimer = useRef(null);
  const failedPingsRef = useRef(0);
  const MAX_CONSECUTIVE_FAILURES = 3; // Require 3 consecutive ping failures before considering offline

  const handleOffline = () => {
    setIsOnline(false);
    // 30 second debounce before locking the UI so minor hiccups are ignored
    if (offlineTimer.current) clearTimeout(offlineTimer.current);
    offlineTimer.current = setTimeout(() => {
      setIsLocked(true);
    }, 30000);
  };

  const handleOnline = () => {
    failedPingsRef.current = 0;
    setIsOnline(true);
    setIsLocked(false);
    if (offlineTimer.current) {
      clearTimeout(offlineTimer.current);
      offlineTimer.current = null;
    }
  };

  const checkLicenseStatus = async () => {
    try {
      const res = await fetch(`/api/license/check?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();
      
      if (data.valid) {
        failedPingsRef.current = 0;
        setIsLicensed(true);
        handleOnline();
      } else if (data.offline) {
        failedPingsRef.current += 1;
        if (failedPingsRef.current >= MAX_CONSECUTIVE_FAILURES) {
          handleOffline();
        }
      } else {
        // Explicitly invalid or revoked
        failedPingsRef.current = 0;
        setIsLicensed(false);
      }
    } catch (e) {
      console.warn("[License] Status check encountered network hiccup:", e);
      failedPingsRef.current += 1;
      if (failedPingsRef.current >= MAX_CONSECUTIVE_FAILURES) {
        handleOffline();
      }
    } finally {
      setIsLicenseLoading(false);
    }
  };

  useEffect(() => {
    checkLicenseStatus();
  }, []);

  useEffect(() => {
    if (!isLicensed) return;

    const onWindowOnline = () => {
      handleOnline();
      checkLicenseStatus();
    };

    const onWindowOffline = () => {
      // Don't instantly lock; offline grace period allows normal operation
      setIsOnline(false);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkLicenseStatus();
      }
    };

    window.addEventListener("online", onWindowOnline);
    window.addEventListener("offline", onWindowOffline);
    document.addEventListener("visibilitychange", onVisibilityChange);

    // Periodic heartbeat check every 5 minutes (reduced from 20s to eliminate DB query storms)
    const HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000;
    const pingInterval = setInterval(() => {
      checkLicenseStatus();
    }, HEARTBEAT_INTERVAL_MS);

    return () => {
      window.removeEventListener("online", onWindowOnline);
      window.removeEventListener("offline", onWindowOffline);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (offlineTimer.current) clearTimeout(offlineTimer.current);
      clearInterval(pingInterval);
    };
  }, [isLicensed]);

  const forceRetry = async () => {
    await checkLicenseStatus();
  };

  return {
    isLicensed,
    isOnline,
    isLocked,
    isLicenseLoading,
    forceRetry
  };
}

