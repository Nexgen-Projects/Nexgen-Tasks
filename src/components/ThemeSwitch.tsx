"use client";

import { useTheme } from "next-themes";
import { Sun, Moon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { saveBaseMode } from "@/lib/theme-client";

function subscribeToMountState() {
  return () => undefined;
}

function getMountSnapshot() {
  return true;
}

function getMountServerSnapshot() {
  return false;
}

export default function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribeToMountState,
    getMountSnapshot,
    getMountServerSnapshot,
  );
  if (!mounted) return null;

  function handleToggle() {
    const nextMode = theme === "dark" ? "light" : "dark";
    saveBaseMode(nextMode);
    setTheme(nextMode);
  }

  return (
    <button
      onClick={handleToggle}
      className="flex items-center gap-2 px-3 py-2 rounded-full transition-all hover:bg-[var(--subbackground)]"
      title="Alternar tema"
    >
      {theme === "dark" ? (
        <Sun className="w-5 h-5 text-yellow-400" />
      ) : (
        <Moon className="w-5 h-5 text-[var(--primary)]" />
      )}
      <span className="text-sm hidden sm:inline">
        {theme === "dark" ? "Escuro" : "Claro"}
      </span>
    </button>
  );
}
