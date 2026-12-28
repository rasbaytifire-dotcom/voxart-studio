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
  const historyStackRef = useRef<AppRouteId[]>([]);
  const [previousRoute, setPreviousRoute] = useState<AppRouteId | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (!window.location.hash) {
      window.history.replaceState(null, '', routeToHash(initialRouteRef.current));
    }

    const onHashChange = () => {
      const next = hashToRoute(window.location.hash);
      setRoute((prev) => {
        if (prev === next) return prev;
        const stack = historyStackRef.current;
        // If user hit browser Back to match top of stack, pop it
        if (stack.length > 0 && stack[stack.length - 1] === next) {
          stack.pop();
        } else {
          stack.push(prev);
          if (stack.length > 25) stack.shift();
        }
        setPreviousRoute(stack.length > 0 ? stack[stack.length - 1] : null);
        return next;
      });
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
    setRoute((prev) => {
      if (prev === nextRoute) return prev;
      if (!replace) {
        historyStackRef.current.push(prev);
        if (historyStackRef.current.length > 25) historyStackRef.current.shift();
        setPreviousRoute(historyStackRef.current[historyStackRef.current.length - 1] || null);
      }
      return nextRoute;
    });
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
          window.history.pushState(null, '', targetHash);
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const goHome = useCallback(() => {
    navigate('home');
  }, [navigate]);

  const goBack = useCallback(() => {
    const stack = historyStackRef.current;
    if (stack.length > 0) {
      const target = stack.pop()!;
      setPreviousRoute(stack.length > 0 ? stack[stack.length - 1] : null);
      setRoute(target);
      try {
        localStorage.setItem('voxart_active_route', target);
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined') {
        const targetHash = routeToHash(target);
        if (window.location.hash !== targetHash) {
          window.history.replaceState(null, '', targetHash);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    if (route.startsWith('about_')) {
      navigate('about', true);
    } else if (route !== 'home') {
      navigate('home', true);
    }
  }, [navigate, route]);

  return {
    route,
    previousRoute,
    canGoBack: route !== 'home' || previousRoute !== null,
    navigate,
    goHome,
    goBack,
  };
}
