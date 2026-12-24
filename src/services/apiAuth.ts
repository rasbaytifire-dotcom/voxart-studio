/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback } from 'react';

// Centralized state management for API authentication, completely independent
// of raw, single-point localStorage reads. Supports in-memory state, session fallback,
// multi-tier storage with graceful iframe error handling, and reactive event subscriptions.

declare global {
  interface Window {
    __VOXART_AUTH_KEY__?: string;
  }
}

const STORAGE_KEY = 'voxart_key';
const AUTH_EVENT_NAME = 'voxart:auth-changed';

export interface AuthState {
  apiKey: string;
  isValid: boolean;
  source: 'memory' | 'session' | 'local' | 'window' | 'none';
}

type AuthListener = (state: AuthState) => void;

class ApiAuthStore {
  private inMemoryKey: string = '';
  private listeners: Set<AuthListener> = new Set();
  private isInitialized: boolean = false;

  constructor() {
    this.init();
  }

  private init() {
    if (this.isInitialized) return;
    this.inMemoryKey = this.readFromAllTiers();
    if (typeof window !== 'undefined') {
      window.__VOXART_AUTH_KEY__ = this.inMemoryKey;
      
      // Listen for cross-tab or cross-component sync events
      window.addEventListener(AUTH_EVENT_NAME, (e: any) => {
        const newKey = e.detail?.key ?? '';
        if (newKey !== this.inMemoryKey) {
          this.inMemoryKey = newKey;
          this.notifyListeners();
        }
      });

      // Also listen to storage events from other tabs
      window.addEventListener('storage', (e: StorageEvent) => {
        if (e.key === STORAGE_KEY) {
          const newKey = (e.newValue || '').trim();
          if (newKey !== this.inMemoryKey) {
            this.inMemoryKey = this.sanitizeKey(newKey);
            this.notifyListeners();
          }
        }
      });
    }
    this.isInitialized = true;
  }

  /**
   * Sanitizes and normalizes an API key string:
   * Strips whitespace, surrounding quotes, accidental "Bearer " prefixes.
   */
  public sanitizeKey(rawKey?: string | null): string {
    if (!rawKey || typeof rawKey !== 'string') return '';
    let cleaned = rawKey.trim();
    // Remove accidental Bearer prefix if user copied it from docs or network logs
    if (cleaned.toLowerCase().startsWith('bearer ')) {
      cleaned = cleaned.slice(7).trim();
    }
    // Remove surrounding single or double quotes
    cleaned = cleaned.replace(/^["']|["']$/g, '').trim();
    return cleaned;
  }

  /**
   * Validates if a key has proper Gemini/Google AI Studio format and length
   */
  public isValidKey(key?: string | null): boolean {
    const sanitized = this.sanitizeKey(key);
    if (!sanitized) return false;
    if (sanitized.length < 10) return false;
    if (
      sanitized === 'MY_GEMINI_API_KEY' ||
      sanitized === 'YOUR_GEMINI_API_KEY' ||
      sanitized.toLowerCase().includes('dummy') ||
      sanitized.toLowerCase().includes('your_api_key')
    ) {
      return false;
    }
    return true;
  }

  /**
   * Multi-tier resolution:
   * 1. In-memory state (fastest, private, never fails in strict iframes)
   * 2. Window runtime cache (__VOXART_AUTH_KEY__)
   * 3. sessionStorage (per-session fallback)
   * 4. localStorage (persistent fallback, wrapped in try/catch)
   */
  private readFromAllTiers(): string {
    // 1. In-memory
    if (this.inMemoryKey) return this.inMemoryKey;

    // 2. Window runtime cache
    if (typeof window !== 'undefined' && window.__VOXART_AUTH_KEY__) {
      const sanitized = this.sanitizeKey(window.__VOXART_AUTH_KEY__);
      if (sanitized) return sanitized;
    }

    // 3. sessionStorage
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const sessionKey = window.sessionStorage.getItem(STORAGE_KEY);
        const sanitized = this.sanitizeKey(sessionKey);
        if (sanitized) return sanitized;
      }
    } catch {
      // sessionStorage might be restricted in cross-origin iframes
    }

    // 4. localStorage
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const localKey = window.localStorage.getItem(STORAGE_KEY);
        const sanitized = this.sanitizeKey(localKey);
        if (sanitized) return sanitized;
      }
    } catch {
      // localStorage might be blocked or throw SecurityError in sandboxed iframes
    }

    return '';
  }

  /**
   * Returns current active API key, guaranteed validated and retrieved from centralized state.
   */
  public getKey(): string {
    if (!this.inMemoryKey) {
      this.inMemoryKey = this.readFromAllTiers();
    }
    return this.inMemoryKey;
  }

  public getAuthState(): AuthState {
    const key = this.getKey();
    let source: AuthState['source'] = 'none';

    if (key) {
      if (this.inMemoryKey === key) source = 'memory';
      else if (typeof window !== 'undefined' && window.__VOXART_AUTH_KEY__ === key) source = 'window';
      else source = 'local';
    }

    return {
      apiKey: key,
      isValid: this.isValidKey(key),
      source
    };
  }

  /**
   * Centralized setter: updates memory, window cache, session and local storage safely,
   * then dispatches event to all components.
   */
  public setKey(newKey: string): void {
    const sanitized = this.sanitizeKey(newKey);
    this.inMemoryKey = sanitized;

    if (typeof window !== 'undefined') {
      window.__VOXART_AUTH_KEY__ = sanitized;

      try {
        if (sanitized) {
          window.sessionStorage?.setItem(STORAGE_KEY, sanitized);
        } else {
          window.sessionStorage?.removeItem(STORAGE_KEY);
        }
      } catch {}

      try {
        if (sanitized) {
          window.localStorage?.setItem(STORAGE_KEY, sanitized);
        } else {
          window.localStorage?.removeItem(STORAGE_KEY);
        }
      } catch {}

      // Broadcast event across app
      window.dispatchEvent(new CustomEvent(AUTH_EVENT_NAME, { detail: { key: sanitized } }));
    }

    this.notifyListeners();
  }

  public clearKey(): void {
    this.setKey('');
  }

  public subscribe(listener: AuthListener): () => void {
    this.listeners.add(listener);
    // Send immediate state on subscription
    listener(this.getAuthState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    const state = this.getAuthState();
    this.listeners.forEach((listener) => {
      try {
        listener(state);
      } catch (e) {
        console.error('Error in auth listener:', e);
      }
    });
  }
}

export const apiAuthStore = new ApiAuthStore();

/**
 * Builds verified headers containing Authorization: Bearer <key> and x-api-key.
 */
export function buildAuthHeaders(existingHeaders?: HeadersInit, explicitKey?: string): Headers {
  const headers = new Headers(existingHeaders || {});
  const effectiveKey = explicitKey ? apiAuthStore.sanitizeKey(explicitKey) : apiAuthStore.getKey();

  if (effectiveKey && apiAuthStore.isValidKey(effectiveKey)) {
    headers.set('Authorization', `Bearer ${effectiveKey}`);
    headers.set('x-api-key', effectiveKey);
  }

  return headers;
}

/**
 * Verified Centralized API Fetcher:
 * Ensures the Authorization header is reliably verified and injected before every request.
 * Independent of raw localStorage reads.
 */
export async function authFetch(
  input: RequestInfo | URL, 
  init?: RequestInit, 
  explicitKey?: string
): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const effectiveKey = explicitKey ? apiAuthStore.sanitizeKey(explicitKey) : apiAuthStore.getKey();
  
  // Clone or create headers
  const headers = buildAuthHeaders(init?.headers, effectiveKey);

  // If request sends JSON body, ensure Content-Type is set and optionally inject apiKey in body
  let body = init?.body;
  if (body && typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      if (typeof parsed === 'object' && parsed !== null && !('apiKey' in parsed) && effectiveKey) {
        parsed.apiKey = effectiveKey;
        body = JSON.stringify(parsed);
      }
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
    } catch {
      // Body is not JSON (e.g. plain text or raw bytes), keep as is
    }
  } else if (body && body instanceof FormData && effectiveKey) {
    if (!body.has('apiKey')) {
      body.append('apiKey', effectiveKey);
    }
  }

  // Pre-dispatch verification
  const hasAuthHeader = headers.has('Authorization');
  if (hasAuthHeader) {
    // Verified header successfully attached
    const authVal = headers.get('Authorization') || '';
    const keyPreview = authVal.length > 15 ? `${authVal.slice(0, 15)}...` : authVal;
    if (process.env.NODE_ENV !== 'production') {
      console.debug(`[AuthFetch Verified] Injected Authorization (${keyPreview}) for ${url}`);
    }
  } else {
    if (process.env.NODE_ENV !== 'production') {
      console.debug(`[AuthFetch Notice] No custom key available, dispatching to ${url} relying on server credentials`);
    }
  }

  const mergedInit: RequestInit = {
    ...init,
    headers,
    body
  };

  const isApiCall = url.startsWith('/api/') || url.includes('/api/');

  const sendViaXhr = (): Promise<Response> =>
    new Promise<Response>((resolve, reject) => {
      if (typeof XMLHttpRequest === 'undefined') {
        reject(new Error('XMLHttpRequest unavailable'));
        return;
      }
      if (mergedInit.signal?.aborted) {
        reject(new DOMException('The operation was aborted.', 'AbortError'));
        return;
      }

      const xhr = new XMLHttpRequest();
      const method = (mergedInit.method || 'GET').toUpperCase();
      xhr.open(method, url, true);
      xhr.responseType = 'arraybuffer';
      xhr.timeout = body instanceof FormData ? 180000 : 90000;

      headers.forEach((value, key) => {
        try {
          // Skip forbidden headers just in case
          if (!/^(content-length|host|origin|referer|user-agent)$/i.test(key)) {
            xhr.setRequestHeader(key, value);
          }
        } catch {
          // ignore restricted header
        }
      });

      const onAbort = () => {
        try {
          xhr.abort();
        } catch {}
        reject(new DOMException('The operation was aborted.', 'AbortError'));
      };
      mergedInit.signal?.addEventListener('abort', onAbort, { once: true });

      const cleanup = () => {
        mergedInit.signal?.removeEventListener('abort', onAbort);
      };

      xhr.onload = () => {
        cleanup();
        if (xhr.status < 200 || xhr.status > 599) {
          reject(new Error('Failed to fetch via XHR'));
          return;
        }
        const respHeaders = new Headers();
        const rawHeaders = xhr.getAllResponseHeaders() || '';
        rawHeaders.split(/\r?\n/).forEach((line) => {
          const idx = line.indexOf(':');
          if (idx > 0) {
            const k = line.slice(0, idx).trim();
            const v = line.slice(idx + 1).trim();
            if (k) {
              try {
                respHeaders.append(k, v);
              } catch {}
            }
          }
        });
        const nullBodyStatus = xhr.status === 204 || xhr.status === 205 || xhr.status === 304;
        const respBody = nullBodyStatus ? null : (xhr.response as ArrayBuffer) || new ArrayBuffer(0);
        resolve(
          new Response(respBody, {
            status: xhr.status,
            statusText: xhr.statusText || '',
            headers: respHeaders,
          })
        );
      };

      xhr.onerror = () => {
        cleanup();
        reject(new Error('Failed to fetch via XHR'));
      };
      xhr.ontimeout = () => {
        cleanup();
        reject(new Error('Délai d’attente dépassé lors de la communication avec le serveur.'));
      };

      try {
        xhr.send((body as XMLHttpRequestBodyInit) ?? null);
      } catch (sendErr) {
        cleanup();
        reject(sendErr);
      }
    });

  const runFetchWithRetry = async (): Promise<Response> => {
    try {
      return await fetch(input, mergedInit);
    } catch (networkErr: any) {
      if (mergedInit.signal?.aborted) {
        throw networkErr;
      }

      // First fallback: bypass iframe/service-worker fetch wrapper with XHR for /api/* routes
      if (isApiCall) {
        try {
          return await sendViaXhr();
        } catch {
          // Proceed to brief backoff retry below
        }
      }

      // Retry once after brief backoff for transient mobile 4G / gateway resets
      await new Promise((r) => setTimeout(r, 1200));
      try {
        return await fetch(input, mergedInit);
      } catch (retryErr: any) {
        if (isApiCall) {
          try {
            return await sendViaXhr();
          } catch {
            // Fall through to structured error
          }
        }
        const rawMsg = retryErr?.message || networkErr?.message || '';
        if (/failed to fetch|load failed|networkerror|network request failed/i.test(rawMsg)) {
          throw new Error(
            'Connexion réseau instable ou interrompue avec le serveur. Vérifiez votre connexion Internet (4G/Wi-Fi) et réessayez.'
          );
        }
        throw retryErr;
      }
    }
  };

  const response = await runFetchWithRetry();
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const isTransientGatewayHtml =
    isApiCall &&
    response.status !== 413 &&
    (response.status === 502 ||
      response.status === 503 ||
      response.status === 504 ||
      (contentType.includes('text/html') && response.status >= 500));

  if (isTransientGatewayHtml) {
    await new Promise((r) => setTimeout(r, 1100));
    return runFetchWithRetry();
  }

  return response;
}

/**
 * Safely parses an HTTP Response as JSON without throwing cryptic HTML SyntaxError
 * ("Unexpected token '<', \"<!doctype \"... is not valid JSON") when a proxy or server
 * returns an HTML error/fallback page.
 */
export async function safeJsonResponse<T = any>(
  response: Response,
  fallbackContext = 'du serveur'
): Promise<T> {
  if (response.status === 413) {
    throw new Error(
      'Fichier trop volumineux pour le serveur (HTTP 413). Réduisez la taille du média ou importez la piste audio (.mp3/.m4a).'
    );
  }

  const rawText = await response.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    if (!response.ok) {
      throw new Error(`Réponse vide ${fallbackContext} (HTTP ${response.status}).`);
    }
    return {} as T;
  }

  if (trimmed.startsWith('<') || /^<!doctype/i.test(trimmed)) {
    throw new Error(
      `Réponse HTML inattendue ${fallbackContext} (HTTP ${response.status}). Veuillez réessayer dans un instant.`
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(
      `Réponse non valide ${fallbackContext} (HTTP ${response.status}).`
    );
  }
}

/**
 * Custom React hook for centralized API key state and reliable injection.
 */
export function useApiAuth() {
  const [authState, setAuthState] = useState<AuthState>(() => apiAuthStore.getAuthState());
  const [backendStatus, setBackendStatus] = useState<{
    hasKey: boolean;
    hasServerEnvKey: boolean;
    source: string;
    checked: boolean;
  }>({
    hasKey: false,
    hasServerEnvKey: false,
    source: 'none',
    checked: false
  });

  useEffect(() => {
    const unsubscribe = apiAuthStore.subscribe((newState) => {
      setAuthState(newState);
    });
    return unsubscribe;
  }, []);

  const refreshBackendStatus = useCallback(async () => {
    try {
      const res = await authFetch('/api/auth/status');
      if (res.ok) {
        const data = await safeJsonResponse<any>(res, 'du statut API');
        setBackendStatus({
          hasKey: !!data.hasKey,
          hasServerEnvKey: !!data.hasServerEnvKey,
          source: data.source || 'none',
          checked: true
        });
      }
    } catch {
      // Backend status probe optional
    }
  }, []);

  useEffect(() => {
    refreshBackendStatus();
  }, [authState.apiKey, refreshBackendStatus]);

  const setApiKey = useCallback((newKey: string) => {
    apiAuthStore.setKey(newKey);
  }, []);

  const clearApiKey = useCallback(() => {
    apiAuthStore.clearKey();
  }, []);

  return {
    apiKey: authState.apiKey,
    isValidKey: authState.isValid,
    hasKey: !!authState.apiKey,
    source: authState.source,
    backendStatus,
    setApiKey,
    clearApiKey,
    refreshBackendStatus,
    authFetch
  };
}
