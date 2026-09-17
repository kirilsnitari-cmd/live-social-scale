import { useEffect, useState } from "react";

import { usePWAInstall } from "@/hooks/usePWAInstall";

/**
 * Development-only PWA install diagnostics. Renders nothing in production
 * builds so users never see it.
 */
export function InstallDiagnostics() {
  const { hydrated, android, ios, installed, canInstall, canPrompt, promptReceived } = usePWAInstall();
  const [swRegistered, setSwRegistered] = useState(false);
  const [manifestDetected, setManifestDetected] = useState(false);

  useEffect(() => {
    setManifestDetected(Boolean(document.querySelector('link[rel="manifest"]')));
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      setSwRegistered(registrations.length > 0);
    });
  }, []);

  if (import.meta.env.PROD || !hydrated) return null;

  const rows: Array<[string, boolean]> = [
    ["isAndroid", android],
    ["isIOS", ios],
    ["isStandalone", installed],
    ["canInstall", canInstall],
    ["beforeinstallprompt", promptReceived || canPrompt],
    ["serviceWorker", swRegistered],
    ["manifest", manifestDetected],
  ];

  return (
    <div className="glass rounded-2xl p-3 font-mono text-[11px] text-muted-foreground">
      <p className="text-foreground mb-1 font-semibold">PWA install diagnostics (dev only)</p>
      <ul className="grid grid-cols-2 gap-x-3">
        {rows.map(([label, value]) => (
          <li key={label} className="flex items-center justify-between gap-2">
            <span>{label}</span>
            <span className={value ? "text-social" : "text-live"}>{value ? "true" : "false"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
