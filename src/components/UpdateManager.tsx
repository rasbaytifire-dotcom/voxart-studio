import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, CheckCircle2, ArrowDownCircle, Sparkles, Smartphone, RotateCcw, Download, Upload, ShieldCheck } from 'lucide-react';
import { safeJsonResponse } from '../services/apiAuth';
import { exportFullLocalBackup, restoreFullLocalBackup } from '../utils/localBackup';

export const APP_VERSION = "3.1.0";

const VERSION_STORAGE_KEY = 'voxart_client_version';
const BUILD_ID_STORAGE_KEY = 'voxart_client_build_id';

interface UpdateStatus {
  isChecking: boolean;
  hasUpdate: boolean;
  lastChecked: Date | null;
  serverVersion: string | null;
  serverBuildId: string | null;
  message: string | null;
}

export function useAppUpdate(showToast?: (msg: string, type?: 'info' | 'success' | 'error') => void) {
  const [status, setStatus] = useState<UpdateStatus>({
    isChecking: false,
    hasUpdate: false,
    lastChecked: null,
    serverVersion: null,
    serverBuildId: null,
    message: null,
  });
  const latestServerMetaRef = useRef<{ version: string; buildId: string | null }>({
    version: APP_VERSION,
    buildId: null,
  });

  const checkForUpdate = async (manual = true) => {
    setStatus(prev => ({
      ...prev,
      isChecking: true,
      message: manual ? null : prev.message,
    }));
    let detectedNewVersion = false;
    let remoteVersion = APP_VERSION;
    let remoteBuildId: string | null = null;

    try {
      // 1. Check server API version & buildId endpoint with cache busting
      try {
        const response = await fetch(`/api/version?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache, no-store' }
        });
        if (response.ok) {
          const data = await safeJsonResponse<any>(response, 'de version');
          remoteVersion = data.version || APP_VERSION;
          remoteBuildId = data.buildId ? String(data.buildId) : null;
          latestServerMetaRef.current = { version: remoteVersion, buildId: remoteBuildId };

          const localStoredVer = localStorage.getItem(VERSION_STORAGE_KEY);
          const localStoredBuildId = localStorage.getItem(BUILD_ID_STORAGE_KEY);

          if (!localStoredVer) {
            localStorage.setItem(VERSION_STORAGE_KEY, remoteVersion);
          } else if (localStoredVer !== remoteVersion) {
            detectedNewVersion = true;
          }

          if (remoteBuildId) {
            if (!localStoredBuildId) {
              localStorage.setItem(BUILD_ID_STORAGE_KEY, remoteBuildId);
            } else if (localStoredBuildId !== remoteBuildId) {
              detectedNewVersion = true;
            }
          }
        }
      } catch (err) {
        if (manual) {
          console.warn("Could not query /api/version:", err);
        }
      }

      // 2. Query Service Worker registration for waiting updates
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting || reg.installing) {
            detectedNewVersion = true;
          }
        }
      }

      setStatus({
        isChecking: false,
        hasUpdate: detectedNewVersion,
        lastChecked: new Date(),
        serverVersion: remoteVersion,
        serverBuildId: remoteBuildId,
        message: detectedNewVersion
          ? "Une nouvelle version de VoxArt est prête à être installée."
          : (manual ? "Votre application est déjà à jour." : null),
      });

      if (manual && showToast) {
        if (detectedNewVersion) {
          showToast("Nouvelle mise à jour prête ! Touchez « Installer la mise à jour ».", "success");
        } else {
          showToast(`Votre application est à jour (v${remoteVersion}).`, "info");
        }
      }
    } catch (err: any) {
      console.warn("Check for updates error:", err);
      setStatus(prev => ({
        ...prev,
        isChecking: false,
        message: manual
          ? "Impossible de vérifier les mises à jour (vérifiez votre connexion)."
          : prev.message,
      }));
      if (manual && showToast) {
        showToast("Impossible de vérifier les mises à jour en ligne.", "error");
      }
    }
  };

  // Silent check on startup and when returning to the app on mobile
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (!cancelled && reg?.waiting) {
          setStatus(prev => ({
            ...prev,
            hasUpdate: true,
            message: "Une nouvelle version de VoxArt est prête à être activée.",
          }));
        }
      }).catch(() => {});
    }

    const timer = window.setTimeout(() => {
      if (!cancelled) {
        void checkForUpdate(false);
      }
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const applyUpdate = async () => {
    try {
      if (showToast) {
        showToast("Mise à jour et rafraîchissement en cours...", "info");
      }

      // 1. Purge all cached assets in caches API
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }

      // 2. Instruct active service worker to skip waiting
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }

      // 3. Store latest known server version and buildId
      const targetVersion = status.serverVersion || latestServerMetaRef.current.version || APP_VERSION;
      const targetBuildId = status.serverBuildId || latestServerMetaRef.current.buildId;
      localStorage.setItem(VERSION_STORAGE_KEY, targetVersion);
      if (targetBuildId) {
        localStorage.setItem(BUILD_ID_STORAGE_KEY, targetBuildId);
      }

      // 4. Force reload without cache
      setTimeout(() => {
        window.location.reload();
      }, 400);
    } catch (e) {
      console.error("Failed to apply update:", e);
      window.location.reload();
    }
  };

  return {
    ...status,
    checkForUpdate,
    applyUpdate,
  };
}

/**
 * Compact Header Badge: visible ONLY when a real update is ready to install.
 */
export const TopBarUpdateButton: React.FC<{
  onCheck: () => void;
  isChecking: boolean;
  hasUpdate: boolean;
  onApplyUpdate: () => void;
}> = ({ hasUpdate, onApplyUpdate }) => {
  if (!hasUpdate) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={onApplyUpdate}
      className="min-h-[38px] px-2.5 py-1 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white border-emerald-400 shadow-md animate-pulse cursor-pointer"
      title="Nouvelle version disponible ! Cliquez pour installer et recharger."
    >
      <ArrowDownCircle className="w-3.5 h-3.5" />
      <span>Mettre à jour</span>
    </button>
  );
};

/**
 * Single Unified Settings Card for App Version & Update Management
 */
export const UpdateSettingsSection: React.FC<{
  isChecking: boolean;
  hasUpdate: boolean;
  lastChecked: Date | null;
  serverVersion: string | null;
  serverBuildId?: string | null;
  message: string | null;
  onCheck: () => void;
  onApply: () => void;
  showToast?: (msg: string, type?: 'info' | 'success' | 'error') => void;
}> = ({ isChecking, hasUpdate, lastChecked, serverVersion, serverBuildId, message, onCheck, onApply, showToast }) => {
  const [backupBusy, setBackupBusy] = useState<'idle' | 'export' | 'restore'>('idle');
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportBackup = async () => {
    if (backupBusy !== 'idle') return;
    setBackupBusy('export');
    setBackupFeedback(null);
    try {
      const summary = await exportFullLocalBackup({ includeMediaBlobs: true });
      const mb = (summary.sizeBytes / (1024 * 1024)).toFixed(2);
      const locationLabel = summary.savedViaApk ? 'Téléchargements / VoxArt / Scripts' : 'vos téléchargements';
      const skippedNote = summary.skippedBlobsCount > 0 ? ` (${summary.skippedBlobsCount} média(s) lourd(s) ignoré(s))` : '';
      const msg = `Sauvegarde enregistrée dans ${locationLabel} : ${summary.projectsCount} projet(s), ${summary.settingsCount} réglage(s), ${summary.blobsCount} média(s) (${mb} Mo)${skippedNote}.`;
      setBackupFeedback(msg);
      showToast?.('Sauvegarde complète prête ! Conservez ce fichier avant toute réinstallation.', 'success');
    } catch (err: any) {
      const msg = err?.message || 'Impossible de créer la sauvegarde locale.';
      setBackupFeedback(msg);
      showToast?.(msg, 'error');
    } finally {
      setBackupBusy('idle');
    }
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || backupBusy !== 'idle') return;
    setBackupBusy('restore');
    setBackupFeedback(null);
    try {
      const res = await restoreFullLocalBackup(file);
      const msg = `Données restaurées (${res.projectsRestored} projet(s), ${res.settingsRestored} réglage(s), ${res.blobsRestored} média(s)). Rechargement...`;
      setBackupFeedback(msg);
      showToast?.('Sauvegarde restaurée ! Rechargement de VoxArt...', 'success');
      window.setTimeout(() => {
        window.location.reload();
      }, 1200);
    } catch (err: any) {
      const msg = err?.message || 'Échec de la restauration du fichier.';
      setBackupFeedback(msg);
      showToast?.(msg, 'error');
      setBackupBusy('idle');
    }
  };
  const displayVersion = serverVersion || APP_VERSION;
  const formattedBuildDate = (() => {
    const ms = serverBuildId ? Number(serverBuildId) : NaN;
    if (!Number.isFinite(ms) || ms <= 0) return null;
    try {
      return new Date(ms).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
      });
    } catch {
      return null;
    }
  })();

  return (
    <div className="p-4 bg-[#1e1e2e] rounded-xl border border-[#313244] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-[#89b4fa]/10 text-[#89b4fa] shrink-0">
            <Smartphone className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#cdd6f4]">Version & Mise à jour</h3>
            <p className="text-[11px] text-[#a6adc8]">Synchronisation de l'application et du cache hors ligne</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] bg-[#313244] text-[#89b4fa] font-mono px-2 py-0.5 rounded-full border border-[#45475a]">
            v{displayVersion}{formattedBuildDate ? ` · ${formattedBuildDate}` : ''}
          </span>
          {hasUpdate && (
            <span className="text-[10px] bg-emerald-500/20 text-emerald-400 font-semibold px-2 py-0.5 rounded-full border border-emerald-500/40 animate-pulse">
              Disponible
            </span>
          )}
        </div>
      </div>

      {message && (
        <div className={`p-2.5 rounded-lg text-xs flex items-center gap-2 ${
          hasUpdate
            ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
            : 'bg-[#181825] border border-[#313244] text-[#a6adc8]'
        }`}>
          {hasUpdate ? (
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#89b4fa] shrink-0" />
          )}
          <span>{message}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-0.5">
        {hasUpdate ? (
          <button
            type="button"
            onClick={onApply}
            className="flex-1 min-h-[40px] py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer transition-all"
          >
            <ArrowDownCircle className="w-4 h-4" />
            <span>Installer la mise à jour (Redémarrer)</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onCheck}
            disabled={isChecking}
            className="flex-1 min-h-[40px] py-2 px-3 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-xs shadow transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            <span>{isChecking ? 'Vérification en cours...' : 'Vérifier les mises à jour'}</span>
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-[10px] text-[#6c7086] pt-0.5">
        <span>
          {lastChecked
            ? `Dernière vérification : ${lastChecked.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : 'Vérification automatique active au démarrage'}
        </span>
        <button
          type="button"
          onClick={onApply}
          className="inline-flex items-center gap-1 text-[#a6adc8] hover:text-[#f38ba8] underline underline-offset-2 transition-colors cursor-pointer"
          title="Réinitialise le cache local en cas de problème d'affichage"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Réparer le cache</span>
        </button>
      </div>

      {/* Sauvegarde & Restauration avant réinstallation APK */}
      <div className="pt-3 mt-1 border-t border-[#313244] space-y-2.5">
        <div className="flex items-start gap-2">
          <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 shrink-0 mt-0.5">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-[#cdd6f4]">Garder mes données locales (réinstallation APK)</h4>
            <p className="text-[11px] text-[#a6adc8] leading-snug">
              Sauvegardez vos projets, écrits, voix personnalisées et réglages avant de réinstaller l’APK, puis restaurez-les en un clic.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            disabled={backupBusy !== 'idle'}
            className="min-h-[38px] py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{backupBusy === 'export' ? 'Sauvegarde...' : 'Sauvegarder mes données'}</span>
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            disabled={backupBusy !== 'idle'}
            className="min-h-[38px] py-2 px-3 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] border border-[#45475a] font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{backupBusy === 'restore' ? 'Restauration...' : 'Restaurer une sauvegarde'}</span>
          </button>
        </div>

        {backupFeedback && (
          <p className="text-[11px] text-[#bac2de] bg-[#181825] border border-[#313244] rounded-lg p-2 leading-snug">
            {backupFeedback}
          </p>
        )}
      </div>
    </div>
  );
};
