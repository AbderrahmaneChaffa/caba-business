import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { usePWA } from './PWAContext';

/** Changer de page est le bon moment pour passer à la nouvelle version : aucune saisie n'est en cours. */
export function UpdateOnNavigation() {
  const { pathname } = useLocation();
  const { onNavigate } = usePWA();
  const previous = useRef(pathname);

  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    onNavigate();
  }, [pathname, onNavigate]);

  return null;
}
