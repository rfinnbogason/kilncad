"use client";

import { useEffect, useState } from "react";
import { checkAppUpdate, dismissUpdate as storeDismissUpdate, isUpdateDismissed, type AppUpdateInfo } from "./appUpdate";
import { KILN_SITE_URL } from "./kilnSite";

// Kiln's own website, if it ever hosts the editor, is updated whenever Kiln is
// published, and the service worker tells about a new version there. Asking
// GitHub would only announce a release it may never get - a fix to the start
// scripts, say - and the notice would stay for good. Every other copy (the
// desktop package above all) still asks.
const PUBLISHED_HOSTS = new Set([new URL(KILN_SITE_URL).hostname.toLowerCase(), "kiln.server"]);

function asksGitHubForUpdates() {
  return typeof window === "undefined" || !PUBLISHED_HOSTS.has(window.location.hostname.toLowerCase());
}

export function useAppUpdate(currentVersion: string) {
  const [update, setUpdate] = useState<AppUpdateInfo | null>(null);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  useEffect(() => {
    if (!asksGitHubForUpdates()) return;
    let cancelled = false;
    setIsChecking(true);
    checkAppUpdate(currentVersion)
      .then((info) => {
        if (!cancelled && info) {
          setUpdate(info);
          setIsDismissed(isUpdateDismissed(info.latestVersion));
        }
      })
      .finally(() => {
        if (!cancelled) setIsChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentVersion]);

  const dismiss = () => {
    if (update) {
      storeDismissUpdate(update.latestVersion);
      setIsDismissed(true);
    }
  };

  return {
    update,
    isDismissed,
    isChecking,
    dismiss,
  };
}
