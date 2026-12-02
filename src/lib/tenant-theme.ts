/**
 * White Label / multi-tenant theming.
 *
 * Each club (tenant) can override a subset of design tokens.
 * Values are applied as CSS custom properties on <html>.
 * Missing keys fall back to the default LiveSocial theme defined in styles.css.
 */

export type TenantTheme = {
  id: string;
  name: string;
  /** Primary brand color (oklch or hex). Maps to --brand / --primary */
  primary?: string;
  primaryForeground?: string;
  /** Accent / live color */
  live?: string;
  liveForeground?: string;
  /** Secondary brand */
  secondary?: string;
  /** Background & surface overrides */
  background?: string;
  surface?: string;
  foreground?: string;
  /** Logo URL (optional) */
  logoUrl?: string;
  /** Favicon override (optional) */
  faviconUrl?: string;
};

const CSS_VAR_MAP: Record<keyof Omit<TenantTheme, "id" | "name" | "logoUrl" | "faviconUrl">, string> = {
  primary: "--brand",
  primaryForeground: "--brand-foreground",
  live: "--live",
  liveForeground: "--live-foreground",
  secondary: "--secondary",
  background: "--background",
  surface: "--surface",
  foreground: "--foreground",
};

/** Apply tenant overrides. Call with null/undefined to reset to defaults. */
export function applyTenantTheme(theme: TenantTheme | null | undefined) {
  if (typeof document === "undefined") return;

  const root = document.documentElement;

  // Clear previous tenant overrides
  Object.values(CSS_VAR_MAP).forEach((cssVar) => {
    root.style.removeProperty(cssVar);
  });
  root.removeAttribute("data-tenant");

  if (!theme) return;

  root.setAttribute("data-tenant", theme.id);

  (Object.keys(CSS_VAR_MAP) as Array<keyof typeof CSS_VAR_MAP>).forEach((key) => {
    const value = theme[key];
    if (value) {
      root.style.setProperty(CSS_VAR_MAP[key], value);
    }
  });

  // Also keep --primary in sync with --brand for shadcn components
  if (theme.primary) {
    root.style.setProperty("--primary", theme.primary);
  }
  if (theme.primaryForeground) {
    root.style.setProperty("--primary-foreground", theme.primaryForeground);
  }
}

/** Example tenants for development / demo. Later load from Supabase. */
export const EXAMPLE_TENANTS: Record<string, TenantTheme> = {
  default: {
    id: "default",
    name: "LiveSocial",
  },
  tennisclub: {
    id: "tennisclub",
    name: "Tennis Club Demo",
    primary: "oklch(0.55 0.18 145)", // green
    primaryForeground: "oklch(1 0 0)",
    live: "oklch(0.65 0.2 145)",
    background: "oklch(0.18 0.03 150)",
    surface: "oklch(0.22 0.04 150)",
  },
  padelpro: {
    id: "padelpro",
    name: "Padel Pro",
    primary: "oklch(0.6 0.22 50)", // orange
    primaryForeground: "oklch(1 0 0)",
    live: "oklch(0.7 0.2 40)",
  },
};

/** Resolve tenant from URL (subdomain, ?tenant=, or path prefix). */
export function resolveTenantFromLocation(location?: Location): TenantTheme | null {
  if (typeof window === "undefined") return null;
  const loc = location ?? window.location;

  // 1. Query param (easiest for testing): ?tenant=tennisclub
  const params = new URLSearchParams(loc.search);
  const fromQuery = params.get("tenant");
  if (fromQuery && EXAMPLE_TENANTS[fromQuery]) {
    return EXAMPLE_TENANTS[fromQuery];
  }

  // 2. Subdomain: tennisclub.livesocial.app or tennisclub.localhost
  const host = loc.hostname;
  const parts = host.split(".");
  if (parts.length >= 3 || (parts.length === 2 && parts[1] === "localhost")) {
    const subdomain = parts[0];
    if (subdomain && subdomain !== "www" && EXAMPLE_TENANTS[subdomain]) {
      return EXAMPLE_TENANTS[subdomain];
    }
  }

  return null;
}
