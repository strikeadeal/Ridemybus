import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  document.body.innerHTML = '';
  window.history.replaceState(null, '', '/Ridemybus/');
  vi.restoreAllMocks();
});
