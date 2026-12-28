import React, { createContext, useContext, useEffect } from 'react';

// BrisketBox is light-only. The dark palette was removed from the interface
// because it never matched the brand; this provider makes sure no stale dark
// class or saved preference can bring it back.
type Theme = 'light';

interface ThemeContextType {
  theme: Theme;
}

const ThemeContext = createContext<ThemeContextType>({ theme: 'light' });

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    try {
      document.documentElement.classList.remove('dark');
      localStorage.removeItem('brisketbox_theme');
    } catch {
      // ignore
    }
  }, []);

  return <ThemeContext.Provider value={{ theme: 'light' }}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => useContext(ThemeContext);
