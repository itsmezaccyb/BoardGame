'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'codenames:theme';

interface ThemeValue {
  isDark: boolean;
  setDark: (dark: boolean) => void;
}

const ThemeContext = createContext<ThemeValue>({ isDark: false, setDark: () => {} });

/**
 * Codenames light/dark mode. The choice is remembered per device; with no
 * saved choice it follows the device's own dark-mode setting. Wrapping in a
 * `dark` class turns on every `dark:` style below it, and only Codenames
 * pages are wrapped, so the other games are unaffected.
 */
export function CodenamesThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch {
      /* storage blocked: fall back to the device setting */
    }
    setIsDark(saved ? saved === 'dark' : window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);

    // Keep other open Codenames tabs on this device in step
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) setIsDark(e.newValue === 'dark');
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setDark = useCallback((dark: boolean) => {
    setIsDark(dark);
    try {
      localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
    } catch {
      /* not saved, but still applies for this visit */
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ isDark, setDark }}>
      <div className={isDark ? 'dark contents' : 'contents'} style={{ colorScheme: isDark ? 'dark' : 'light' }}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export function useCodenamesTheme() {
  return useContext(ThemeContext);
}

/** On/off switch styled like the other settings toggles. */
export function DarkModeToggle({ className = '' }: { className?: string }) {
  const { isDark, setDark } = useCodenamesTheme();
  return (
    <div className={`px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between bg-gray-50 dark:bg-gray-800 rounded-lg ${className}`}>
      <span className="font-semibold text-gray-900 dark:text-gray-100">Dark Mode</span>
      <button
        onClick={() => setDark(!isDark)}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-900 ${
          isDark ? 'bg-indigo-500' : 'bg-gray-300'
        }`}
        role="switch"
        aria-checked={isDark}
        aria-label="Dark mode"
      >
        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${isDark ? 'translate-x-6' : 'translate-x-1'}`} />
      </button>
    </div>
  );
}

/** Compact sun/moon button for page headers. */
export function ThemeIconButton() {
  const { isDark, setDark } = useCodenamesTheme();
  return (
    <button
      onClick={() => setDark(!isDark)}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="px-4 py-2 rounded-lg font-semibold transition-colors bg-gray-200 text-gray-800 hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600"
    >
      {isDark ? '☀️ Light' : '🌙 Dark'}
    </button>
  );
}
