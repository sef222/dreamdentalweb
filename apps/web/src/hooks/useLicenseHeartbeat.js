"use client";
import { useState, useEffect, useRef } from "react";

const LICENSE_CACHE_TTL_MS = 60 * 1000;
let lastVerifiedAt = 0;
let lastLicensedResult = true;
let inFlightCheckPromise = null;

export function useLicenseHeartbeat() {
  // Assume licensed initially to prevent flicker, until proven otherwise
  const [isLicensed, setIsLicensed] = useState(lastLicensedResult); 
  const [isOnline, setIsOnline] = useState(typeof window !== "undefined" ? window.navigator.onLine : true);
  const [isLocked, setIsLocked] = useState(false);
  const [isLicenseLoading, setIsLicenseLoading] = useState(lastVerifiedAt === 0);
  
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

  const checkLicenseStatus = async (force = false) => {
    if (!force && lastVerifiedAt > 0 && Date.now() - lastVerifiedAt < LICENSE_CACHE_TTL_MS) {
      setIsLicensed(lastLicensedResult);
      setIsLicenseLoading(false);
      return;
    }

    try {
      if (!inFlightCheckPromise || force) {
        inFlightCheckPromise = fetch(`/api/license/check?t=${Date.now()}`, { cache: 'no-store' })
          .then((res) => res.json())
          .finally(() => {
            inFlightCheckPromise = null;
          });
      }
      const data = await inFlightCheckPromise;
      
      if (data.valid) {
        failedPingsRef.current = 0;
        lastVerifiedAt = Date.now();
        lastLicensedResult = true;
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
        lastVerifiedAt = Date.now();
        lastLicensedResult = false;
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
    checkLicenseStatus(false);
  }, []);

  useEffect(() => {
    if (!isLicensed) return;

    const onWindowOnline = () => {
      handleOnline();
      checkLicenseStatus(true);
    };

    const onWindowOffline = () => {
      // Don't instantly lock; offline grace period allows normal operation
      setIsOnline(false);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkLicenseStatus(false);
      }
    };

    window.addEventListener("online", onWindowOnline);
    window.addEventListener("offline", onWindowOffline);
    document.addEventListener("visibilitychange", onVisibilityChange);

    // Periodic heartbeat check every 5 minutes (reduced from 20s to eliminate DB query storms)
    const HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000;
    const pingInterval = setInterval(() => {
      checkLicenseStatus(true);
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
    await checkLicenseStatus(true);
  };

  return {
    isLicensed,
    isOnline,
    isLocked,
    isLicenseLoading,
    forceRetry
  };
}

