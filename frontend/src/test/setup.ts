import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { LOCALES, loadMessages } from '../shared/i18n/catalog';

// Les pages sont importées à la demande : le premier import d'un fichier de test peut dépasser la
// seconde accordée par défaut, et même huit quand l'ordinateur fait autre chose. Un essai qui réussit
// n'attend jamais ce délai.
configure({ asyncUtilTimeout: 20_000 });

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

// Un changement de langue est ainsi immédiat, comme quand le fichier est déjà là
await Promise.all(LOCALES.map(({ code }) => loadMessages(code)));

afterEach(cleanup);
