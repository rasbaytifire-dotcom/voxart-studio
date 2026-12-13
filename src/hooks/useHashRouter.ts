import { useState, useEffect, useCallback, useRef } from 'react';
import { AppRouteId, hashToRoute, routeToHash } from '../types/navigation';

export function useHashRouter(defaultRoute: AppRouteId = 'home') {
  const [route, setRoute] = useState<AppRouteId>(() => {
    if (typeof window === 'undefined') return defaultRoute;
    if (window.location.hash) return hashToRoute(window.location.hash);
    try {
      const saved = localStorage.getItem('voxart_active_route');
      if (saved && saved !== 'home') {
        return saved as AppRouteId;
      }
    } catch {
      // ignore
    }
    return defaultRoute;
  });

  const initialRouteRef = useRef<AppRouteId>(route);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (!window.location.hash) {
      window.history.replaceState(null, '', routeToHash(initialRouteRef.current));
    }

    const onHashChange = () => {
      const next = hashToRoute(window.location.hash);
      setRoute((prev) => (prev === next ? prev : next));
      try {
        localStorage.setItem('voxart_active_route', next);
      } catch {
        // ignore
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((nextRoute: AppRouteId, replace = false) => {
    const targetHash = routeToHash(nextRoute);
    setRoute(nextRoute);
    try {
      localStorage.setItem('voxart_active_route', nextRoute);
    } catch {
      // ignore
    }

    if (typeof window !== 'undefined') {
      if (window.location.hash !== targetHash) {
        if (replace) {
          window.history.replaceState(null, '', targetHash);
        } else {
          window.location.hash = targetHash;
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const goHome = useCallback(() => {
    navigate('home');
  }, [navigate]);

  const goBack = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1 && route !== 'home') {
      window.history.back();
    } else {
      navigate('home');
    }
  }, [navigate, route]);

  return {
    route,
    navigate,
    goHome,
    goBack,
  };
}
