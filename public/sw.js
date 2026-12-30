/**
 * VoxArt Studio - Service Worker for PWA Offline, Live Updates & Web Share Target
 */

const CACHE_NAME = 'voxart-cache-v20-ridialart';
const SHARE_DB_NAME = 'voxart-share-db';
const SHARE_DB_VERSION = 1;
const SHARE_STORE_NAME = 'incoming_shares';

const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/manifest.json',
  '/favicon.ico',
  '/icon.svg',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/logo.png',
  '/logo.jpg'
];

function openShareDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB_NAME, SHARE_DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
        db.createObjectStore(SHARE_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveIncomingShare(payload) {
  const db = await openShareDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SHARE_STORE_NAME, 'readwrite');
    const store = tx.objectStore(SHARE_STORE_NAME);
    store.put(payload);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('Pre-cache warning (some assets could be deferred):', err);
      });
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Never intercept blob:, data:, chrome-extension:, or external cross-origin requests
  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  // Intercept Android / Desktop Web Share Target POST requests
  if (event.request.method === 'POST' && url.pathname === '/share-target') {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const title = String(formData.get('title') || '').trim();
          const text = String(formData.get('text') || '').trim();
          const sharedUrl = String(formData.get('url') || '').trim();
          const rawFiles = formData.getAll('media');

          const serializedFiles = [];
          for (const item of rawFiles) {
            if (item && typeof item === 'object' && typeof item.arrayBuffer === 'function' && item.size > 0) {
              const buffer = await item.arrayBuffer();
              serializedFiles.push({
                name: item.name || `fichier_partage_${Date.now()}`,
                type: item.type || 'application/octet-stream',
                size: item.size || buffer.byteLength,
                lastModified: item.lastModified || Date.now(),
                buffer
              });
            }
          }

          await saveIncomingShare({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            receivedAt: Date.now(),
            title,
            text,
            url: sharedUrl,
            files: serializedFiles
          });

          const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
          windowClients.forEach((client) => {
            try {
              client.postMessage({ type: 'VOXART_INCOMING_SHARE' });
            } catch {}
          });

          return Response.redirect('/?shared=1', 303);
        } catch (err) {
          console.error('SW share-target error:', err);
          return Response.redirect('/?shared=1&shareError=1', 303);
        }
      })()
    );
    return;
  }

  // Never cache POST, PUT, DELETE, WebSocket, Range, or API routes
  if (
    event.request.method !== 'GET' ||
    url.pathname.startsWith('/api/') ||
    event.request.headers.has('range')
  ) {
    return;
  }

  const isHashedAsset =
    /^\/assets\/.+-[A-Za-z0-9_-]{6,}\.(js|mjs|css|woff2?|png|jpe?g|webp|svg)$/.test(url.pathname);

  // Cache-First for immutable hashed Vite bundles (instant repeat load even on slow 4G)
  if (isHashedAsset) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // Navigation requests: Network-First with fast 5s timeout fallback to cached app shell
  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const fetchWithTimeout = () =>
          new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('network-timeout')), 5000);
            fetch(event.request)
              .then((resp) => {
                clearTimeout(timer);
                resolve(resp);
              })
              .catch((err) => {
                clearTimeout(timer);
                reject(err);
              });
          });

        try {
          const networkResponse = await fetchWithTimeout();
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
          }
          return networkResponse;
        } catch {
          const cached =
            (await caches.match(event.request)) ||
            (await caches.match('/index.html')) ||
            (await caches.match('/'));
          if (cached) return cached;

          return new Response(
            '<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VoxArt Hors-ligne</title></head><body style="background:#181825;color:#cdd6f4;font-family:sans-serif;padding:2rem;text-align:center;"><h1>VoxArt Studio</h1><p>Connexion très lente ou absente. Vérifiez votre réseau puis rechargez.</p><button onclick="location.reload()" style="margin-top:1rem;padding:0.75rem 1.25rem;border-radius:0.75rem;border:none;background:#89b4fa;color:#11111b;font-weight:700;cursor:pointer;">Réessayer</button></body></html>',
            {
              status: 200,
              headers: { 'Content-Type': 'text/html; charset=utf-8' }
            }
          );
        }
      })()
    );
    return;
  }

  // Other GET assets: Network-First with Cache fallback strategy
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && event.request.method === 'GET') {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        return new Response('Offline - asset not in cache', {
          status: 503,
          statusText: 'Service Unavailable (Offline)'
        });
      })
  );
});
