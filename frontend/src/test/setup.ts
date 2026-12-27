import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// API du navigateur absentes de jsdom. Les stockages (localStorage, sessionStorage) sont ceux de
// jsdom, réels : la persistance de la session est justement ce qui est testé.
class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('IntersectionObserver', ObserverStub);
vi.stubGlobal('ResizeObserver', ObserverStub);

vi.stubGlobal('matchMedia', (query: string) => ({
  matches: false,
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
}));

window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};
// Utilisées par les menus Radix
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => {};

afterEach(cleanup);
