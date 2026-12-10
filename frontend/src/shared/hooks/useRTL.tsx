import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { useAuth } from '../../services/auth/AuthContext';

type Direction = 'ltr' | 'rtl';

interface RTLContextType {
  direction: Direction;
  locale: string;
  setLocale: (locale: string) => void;
  isRTL: boolean;
}

const RTLContext = createContext<RTLContextType | null>(null);

const RTL_LOCALES = ['ar', 'he', 'fa', 'ur'];

export function RTLProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [locale, setLocaleState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('locale') || user?.locale || 'fr';
    }
    return 'fr';
  });

  const [direction, setDirection] = useState<Direction>('ltr');

  // Determine direction from locale
  useEffect(() => {
    const isRTL = RTL_LOCALES.includes(locale.split('-')[0]);
    const newDirection = isRTL ? 'rtl' : 'ltr';
    setDirection(newDirection);

    // Apply to document
    document.documentElement.dir = newDirection;
    document.documentElement.lang = locale;
    localStorage.setItem('locale', locale);
  }, [locale]);

  const setLocale = (newLocale: string) => {
    setLocaleState(newLocale);
  };

  const value: RTLContextType = {
    direction,
    locale,
    setLocale,
    isRTL: direction === 'rtl',
  };

  return (
    <RTLContext.Provider value={value}>
      {children}
    </RTLContext.Provider>
  );
}

export function useRTL() {
  const context = useContext(RTLContext);
  if (!context) {
    throw new Error('useRTL must be used within an RTLProvider');
  }
  return context;
}