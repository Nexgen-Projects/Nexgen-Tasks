"use client";

import { useEffect, useState, useCallback } from "react";
import { SessionProvider, useSession } from "next-auth/react";
import { ThemeProvider, useTheme } from "next-themes";
import {
  applyDomTheme,
  getStoredBaseMode,
  resetCosmeticThemeToBaseMode,
} from "@/lib/theme-client";
import { resolveEffectiveTheme, type ServerThemeState } from "@/lib/themes";
import SplashScreen from "./SplashScreen";

function ThemeSync({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const { setTheme } = useTheme();
  const sessionEmail = session?.user?.email ?? null;

  useEffect(() => {
    if (status === "loading") {
      return;
    }

    if (!sessionEmail) {
      resetCosmeticThemeToBaseMode(setTheme);
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const res = await fetch("/api/theme", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as ServerThemeState;
        if (cancelled) return;

        const effectiveTheme = resolveEffectiveTheme(data, getStoredBaseMode());
        applyDomTheme(effectiveTheme);
        setTheme(effectiveTheme);
      } catch {
        // ignore theme sync failures
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [status, sessionEmail, setTheme]);

  return <>{children}</>;
}

export default function Providers({ children }: { children: React.ReactNode }) {
  const [showSplash, setShowSplash] = useState(true);

  const handleSplashFinish = useCallback(() => setShowSplash(false), []);

  return (
    <ThemeProvider
      attribute="data-theme"
      defaultTheme="light"
      enableSystem={false}
    >
      <SessionProvider>
        <ThemeSync>
          {showSplash && <SplashScreen onFinish={handleSplashFinish} />}
          {children}
        </ThemeSync>
      </SessionProvider>
    </ThemeProvider>
  );
}
