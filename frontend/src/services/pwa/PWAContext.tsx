import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { isJustShopping, watchUpdates } from './updates';

/** Absent des types du DOM : proposé par Chromium uniquement. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PWAContextType {
  needRefresh: boolean;
  updateApp: () => void;
  /** À appeler à chaque changement de page. */
  onNavigate: () => void;
  isInstallable: boolean;
  installApp: () => Promise<void>;
  isOnline: boolean;
}

const PWAContext = createContext<PWAContextType | null>(null);

export function PWAProvider({ children }: { children: ReactNode }) {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const updates = useRef<ReturnType<typeof watchUpdates>>();
  const updateReady = useRef(false);
  // Vrai dès qu'une valeur est saisie dans la page affichée : la recharger la ferait perdre
  const hasInput = useRef(false);

  const start = useCallback(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator) || updates.current) return;
    if (isJustShopping(navigator.serviceWorker, window.location.pathname)) return;
    updates.current = watchUpdates({
      container: navigator.serviceWorker,
      onAvailable: () => {
        updateReady.current = true;
        if (hasInput.current) setNeedRefresh(true);
        else updates.current?.apply();
      },
      reload: () => window.location.reload(),
    });
  }, []);

  useEffect(() => {
    start();
    const onInput = () => (hasInput.current = true);
    const check = () => {
      if (document.visibilityState === 'visible') updates.current?.check();
    };
    const timer = window.setInterval(check, 5 * 60_000);
    document.addEventListener('input', onInput, true);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
    };
  }, [start]);

  useEffect(() => {
    const onInstallable = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    const onConnectionChange = () => setIsOnline(navigator.onLine);

    window.addEventListener('beforeinstallprompt', onInstallable);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('online', onConnectionChange);
    window.addEventListener('offline', onConnectionChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallable);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('online', onConnectionChange);
      window.removeEventListener('offline', onConnectionChange);
    };
  }, []);

  const updateApp = useCallback(() => updates.current?.apply(), []);
  const onNavigate = useCallback(() => {
    hasInput.current = false;
    start(); // le visiteur est passé de la vitrine à l'espace du commerçant
    if (updateReady.current) updates.current?.apply();
    else updates.current?.check();
  }, [start]);

  const installApp = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    // L'événement ne peut servir qu'une fois
    setInstallEvent(null);
  }, [installEvent]);

  const value = useMemo<PWAContextType>(
    () => ({
      needRefresh,
      updateApp,
      onNavigate,
      isInstallable: installEvent !== null,
      installApp,
      isOnline,
    }),
    [needRefresh, updateApp, onNavigate, installEvent, installApp, isOnline]
  );

  return <PWAContext.Provider value={value}>{children}</PWAContext.Provider>;
}

export function usePWA() {
  const context = useContext(PWAContext);
  if (!context) throw new Error('usePWA must be used within a PWAProvider');
  return context;
}
