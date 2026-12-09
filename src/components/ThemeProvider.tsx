"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";
export type EditorThemePreference = "system" | "light" | "dark";
export type UiDensity = "comfortable" | "compact";
export type SidebarDefaultState = "expanded" | "collapsed";

export interface AppPreferences {
  editorFontSize: number;
  editorTheme: EditorThemePreference;
  sidebarDefaultState: SidebarDefaultState;
  uiDensity: UiDensity;
}

export const DEFAULT_PREFERENCES: AppPreferences = {
  editorFontSize: 15,
  editorTheme: "system",
  sidebarDefaultState: "expanded",
  uiDensity: "comfortable",
};

export const THEME_STORAGE_KEY = "geopermits-qa-theme";
export const PREFS_STORAGE_KEY = "geopermits-qa-preferences";
export const SIDEBAR_STORAGE_KEY = "geopermits-qa-sidebar-collapsed";

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setTheme: (mode: ThemeMode) => void;
  preferences: AppPreferences;
  updatePreferences: (patch: Partial<AppPreferences>) => void;
  resetPreferences: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyThemeToDom(resolved: ResolvedTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
}

function applyDensityToDom(density: UiDensity) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.density = density;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("system");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>("light");
  const [preferences, setPreferences] = useState<AppPreferences>(DEFAULT_PREFERENCES);

  // Sync initial preferences from localStorage on client mount
  useEffect(() => {
    let savedTheme: ThemeMode = "system";
    try {
      const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (raw === "light" || raw === "dark" || raw === "system") {
        savedTheme = raw;
      }
    } catch {
      // Ignore storage errors
    }

    const resolved = savedTheme === "system" ? getSystemTheme() : savedTheme;
    setThemeState(savedTheme);
    setResolvedTheme(resolved);
    applyThemeToDom(resolved);

    let nextPrefs = { ...DEFAULT_PREFERENCES };
    try {
      const rawPrefs = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (rawPrefs) {
        const parsed = JSON.parse(rawPrefs) as Partial<AppPreferences>;
        if (
          typeof parsed.editorFontSize === "number" &&
          parsed.editorFontSize >= 13 &&
          parsed.editorFontSize <= 20
        ) {
          nextPrefs.editorFontSize = parsed.editorFontSize;
        }
        if (
          parsed.editorTheme === "system" ||
          parsed.editorTheme === "light" ||
          parsed.editorTheme === "dark"
        ) {
          nextPrefs.editorTheme = parsed.editorTheme;
        }
        if (
          parsed.sidebarDefaultState === "expanded" ||
          parsed.sidebarDefaultState === "collapsed"
        ) {
          nextPrefs.sidebarDefaultState = parsed.sidebarDefaultState;
        }
        if (parsed.uiDensity === "comfortable" || parsed.uiDensity === "compact") {
          nextPrefs.uiDensity = parsed.uiDensity;
        }
      }
    } catch {
      // Ignore storage errors
    }

    setPreferences(nextPrefs);
    applyDensityToDom(nextPrefs.uiDensity);
  }, []);

  // Listen for OS theme changes when in "system" mode
  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const handleChange = () => {
      if (theme === "system") {
        const nextResolved = media.matches ? "dark" : "light";
        setResolvedTheme(nextResolved);
        applyThemeToDom(nextResolved);
      }
    };

    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, [theme]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    const nextResolved = mode === "system" ? getSystemTheme() : mode;
    setResolvedTheme(nextResolved);
    applyThemeToDom(nextResolved);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const updatePreferences = useCallback((patch: Partial<AppPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      applyDensityToDom(next.uiDensity);
      try {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
        if (patch.sidebarDefaultState) {
          window.localStorage.setItem(
            SIDEBAR_STORAGE_KEY,
            String(patch.sidebarDefaultState === "collapsed")
          );
        }
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const resetPreferences = useCallback(() => {
    setTheme("system");
    setPreferences(DEFAULT_PREFERENCES);
    applyDensityToDom(DEFAULT_PREFERENCES.uiDensity);
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(DEFAULT_PREFERENCES));
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, "false");
    } catch {
      // Ignore storage errors
    }
  }, [setTheme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        resolvedTheme,
        setTheme,
        preferences,
        updatePreferences,
        resetPreferences,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();

  const options: { value: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { value: "light", label: "Light", icon: <Sun className="w-4 h-4" /> },
    { value: "dark", label: "Dark", icon: <Moon className="w-4 h-4" /> },
    { value: "system", label: "System", icon: <Monitor className="w-4 h-4" /> },
  ];

  return (
    <div
      role="group"
      aria-label="Color theme"
      className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-zinc-900 p-1 border border-slate-200/80 dark:border-zinc-800"
    >
      {options.map((opt) => {
        const active = theme === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => setTheme(opt.value)}
            title={`${opt.label} theme`}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-all duration-150 cursor-pointer ${
              active
                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs ring-1 ring-slate-200/70 dark:ring-zinc-700"
                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100"
            }`}
          >
            {opt.icon}
            {!compact && <span>{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
