'use client';

import { useEffect, useState } from 'react';

/**
 * Debounces a rapidly changing value (e.g. search input) to avoid
 * triggering excessive API requests on every keystroke.
 */
export function useDebounce<T>(value: T, delayMs: number = 300): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
