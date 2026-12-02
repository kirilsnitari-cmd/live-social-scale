import { useEffect, type ReactNode } from "react";
import { applyTenantTheme, resolveTenantFromLocation } from "@/lib/tenant-theme";

/**
 * Applies White Label theme based on URL (?tenant= or subdomain).
 * Place once near the root of the app.
 */
export function TenantThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const theme = resolveTenantFromLocation();
    applyTenantTheme(theme);

    return () => {
      applyTenantTheme(null);
    };
  }, []);

  return <>{children}</>;
}
