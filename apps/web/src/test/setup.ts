import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';

if (!window.localStorage) {
  const values = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', {
    value: {
      get length() { return values.size; },
      clear: () => values.clear(),
      getItem: (key: string) => values.get(key) ?? null,
      key: (index: number) => [...values.keys()][index] ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => values.set(key, String(value)),
    },
  });
}

afterEach(() => {
  document.body.innerHTML = '';
  window.history.replaceState(null, '', '/Ridemybus/');
  vi.restoreAllMocks();
});
