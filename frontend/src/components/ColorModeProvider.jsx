import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'nyova-color-mode';
const ColorModeContext = createContext(null);

function getPreferredColorMode() {
  if (typeof window === 'undefined') {
    return 'dark';
  }

  const storedMode = window.localStorage.getItem(STORAGE_KEY);
  if (storedMode === 'light' || storedMode === 'dark') {
    return storedMode;
  }

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ColorModeProvider({ children }) {
  const [colorMode, setColorMode] = useState(getPreferredColorMode);

  useEffect(() => {
    const root = document.documentElement;

    root.classList.remove('light', 'dark');
    root.classList.add(colorMode);
    root.dataset.theme = colorMode;
    root.style.colorScheme = colorMode;

    window.localStorage.setItem(STORAGE_KEY, colorMode);
  }, [colorMode]);

  const value = useMemo(() => ({
    colorMode,
    isDark: colorMode === 'dark',
    setColorMode,
    toggleColorMode: () => {
      setColorMode((currentMode) => (currentMode === 'dark' ? 'light' : 'dark'));
    },
  }), [colorMode]);

  return (
    <ColorModeContext.Provider value={value}>
      {children}
    </ColorModeContext.Provider>
  );
}

export function useColorMode() {
  const context = useContext(ColorModeContext);

  if (!context) {
    throw new Error('useColorMode must be used within ColorModeProvider.');
  }

  return context;
}