import { useCallback, useEffect, useState } from 'react';
import { ColorScheme } from '../types';

const STORAGE_KEY = 'zentick:colorScheme';

function readStoredScheme(): ColorScheme {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === 'cn' || val === 'us') return val;
  } catch {
    // ignore storage errors
  }
  return 'cn';
}

export function useColorScheme(): [ColorScheme, () => void] {
  const [scheme, setScheme] = useState<ColorScheme>(readStoredScheme);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === 'cn' || e.newValue === 'us')) {
        setScheme(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggle = useCallback(() => {
    setScheme((prev) => {
      const next: ColorScheme = prev === 'cn' ? 'us' : 'cn';
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  return [scheme, toggle];
}
