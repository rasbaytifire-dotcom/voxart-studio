import React, { useCallback, useEffect, useState } from 'react';
import {
  Smartphone,
  FolderSync,
  Headphones,
  Sun,
  Vibrate,
  Lock,
  Database,
  Trash2,
  FolderSearch,
  BookOpen,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { getAndroidBlobDownloader } from '../utils/audioExport';
import {
  NativeFeaturePrefs,
  canUseNativeAppLock,
  hasEnhancedNativeBridge,
  isNativeAppLockEnabled,
  loadNativePrefs,
  saveNativePrefs,
  setNativeAppLockEnabled,
  triggerHaptic,
} from '../utils/nativeFeatures';
import { clearRecentOfflineCache, getRecentOfflineStats } from '../utils/recentOfflineCache';
import {
  getKemanOfflineCacheStats,
  syncKemanOfflineMemory,
} from '../services/knowledgeRag';
import {
  hasDeviceSearchSupport,
  hasPhoneAllFilesAccess,
  requestPhoneAllFilesAccess,
} from '../services/offlineKemanEngine';

interface NativeOptionsPanelProps {
  onToast?: (message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export const NativeOptionsPanel: React.FC<NativeOptionsPanelProps> = ({ onToast }) => {
  const [prefs, setPrefs] = useState<NativeFeaturePrefs>(() => loadNativePrefs());
  const [appLockOn, setAppLockOn] = useState<boolean>(() => isNativeAppLockEnabled());
  const [cacheStats, setCacheStats] = useState<{ count: number; totalBytes: number }>(() =>
    getRecentOfflineStats()
  );
  const [allFilesGranted, setAllFilesGranted] = useState<boolean>(() =>
    hasPhoneAllFilesAccess()
  );
  const [kemanMemory, setKemanMemory] = useState<{ count: number; savedAt: number | null }>({
    count: 0,
    savedAt: null,
  });
  const [isSyncingKeman, setIsSyncingKeman] = useState(false);

  const isApk = Boolean(getAndroidBlobDownloader());
  const isNativeV15 = hasEnhancedNativeBridge();
  const isNativeV16 = hasDeviceSearchSupport();
  const canLock = isApk && canUseNativeAppLock();

  const refreshNativeStatus = useCallback(() => {
    setCacheStats(getRecentOfflineStats());
    setAllFilesGranted(hasPhoneAllFilesAccess());
    void getKemanOfflineCacheStats().then(setKemanMemory).catch(() => {});
  }, []);

  useEffect(() => {
    refreshNativeStatus();
    const onResume = () => refreshNativeStatus();
    window.addEventListener('focus', onResume);
    window.addEventListener('voxart-android-resume', onResume);
    return () => {
      window.removeEventListener('focus', onResume);
      window.removeEventListener('voxart-android-resume', onResume);
    };
  }, [refreshNativeStatus]);

  const updatePref = (patch: Partial<NativeFeaturePrefs>) => {
    const next = saveNativePrefs(patch);
    setPrefs(next);
    triggerHaptic('light');
  };

  const handleToggleAppLock = () => {
    if (!canLock) {
      onToast?.(
        isApk
          ? 'Activez un code PIN ou une empreinte dans les réglages Android.'
          : 'Disponible dans l’application Android (APK).',
        'warning'
      );
      return;
    }
    const next = !appLockOn;
    const ok = setNativeAppLockEnabled(next);
    if (ok) {
      setAppLockOn(next);
      triggerHaptic(next ? 'success' : 'light');
      onToast?.(
        next ? 'Verrouillage par empreinte / code activé.' : 'Verrouillage désactivé.',
        'success'
      );
    } else {
      onToast?.('Impossible de modifier le verrouillage sur cet appareil.', 'error');
    }
  };

  const handleRequestAllFiles = () => {
    if (!isApk || !isNativeV16) {
      onToast?.(
        isApk
          ? 'Mettez à jour l’APK Android (v1.6) pour activer l’accès complet aux dossiers.'
          : 'Disponible uniquement dans l’application Android (APK).',
        'info'
      );
      return;
    }
    triggerHaptic('light');
    requestPhoneAllFilesAccess();
  };

  const handleSyncKemanMemory = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      onToast?.('Connectez-vous à internet une fois pour mettre à jour la mémoire Keman AI.', 'warning');
      return;
    }
    setIsSyncingKeman(true);
    try {
      const res = await syncKemanOfflineMemory();
      setKemanMemory({ count: res.count, savedAt: res.savedAt });
      triggerHaptic('success');
      onToast?.(
        `${res.count} fiche${res.count > 1 ? 's' : ''} Keman AI mémorisée${res.count > 1 ? 's' : ''} hors-ligne.`,
        'success'
      );
    } catch {
      onToast?.('Impossible de synchroniser la mémoire Keman AI pour le moment.', 'error');
    } finally {
      setIsSyncingKeman(false);
    }
  };

  const handleClearCache = async () => {
    await clearRecentOfflineCache();
    setCacheStats({ count: 0, totalBytes: 0 });
    triggerHaptic('light');
    onToast?.('Cache hors-ligne vidé.', 'info');
  };

  const ToggleRow: React.FC<{
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    checked: boolean;
    onToggle: () => void;
    disabled?: boolean;
  }> = ({ icon, title, subtitle, checked, onToggle, disabled }) => (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      className="w-full flex items-center justify-between gap-3 py-2.5 px-3 rounded-xl bg-[#11111b] border border-[#313244] hover:border-[#45475a] transition-colors text-left cursor-pointer disabled:opacity-50"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <div className="mt-0.5 text-[#f59e0b] shrink-0">{icon}</div>
        <div className="min-w-0">
          <div className="text-xs font-bold text-[#cdd6f4] leading-snug">{title}</div>
          <div className="text-[11px] text-[#a6adc8] leading-snug mt-0.5">{subtitle}</div>
        </div>
      </div>
      <span
        className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
          checked ? 'bg-emerald-500 justify-end' : 'bg-[#313244] justify-start'
        }`}
      >
        <span className="w-5 h-5 rounded-full bg-white shadow" />
      </span>
    </button>
  );

  return (
    <div className="p-4 bg-[#181825] rounded-xl border border-[#313244] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-[#f59e0b]" />
          <h3 className="text-xs font-bold text-[#cdd6f4]">
            Options natives Android &amp; Mobile
          </h3>
        </div>
        {isApk && (
          <span className="text-[10px] font-bold text-emerald-400">
            {isNativeV16 ? 'APK 1.6 prêt' : isNativeV15 ? 'APK 1.5 prêt' : 'APK détecté'}
          </span>
        )}
      </div>

      <p className="text-[11px] text-[#a6adc8]">
        Les exports sont rangés automatiquement dans <strong>Musique/VoxArt</strong>,{' '}
        <strong>Vidéos/VoxArt</strong>, <strong>Galerie/VoxArt</strong> et{' '}
        <strong>Téléchargements/VoxArt</strong>.
      </p>

      <div className="space-y-2">
        <div className="w-full flex items-center justify-between gap-3 py-2.5 px-3 rounded-xl bg-[#11111b] border border-[#313244]">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="mt-0.5 text-[#f59e0b] shrink-0">
              <FolderSearch className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#cdd6f4] leading-snug">
                Recherche Keman AI dans tous les dossiers du téléphone
              </div>
              <div className="text-[11px] text-[#a6adc8] leading-snug mt-0.5">
                {allFilesGranted
                  ? 'Accès complet actif : Keman AI peut lire vos écrits (.txt, .md, .srt, .json…) et retrouver vos médias dans tout le stockage, même sans internet.'
                  : isApk
                    ? 'Autorisez l’accès à tous les fichiers pour que Keman AI recherche vos notes, textes et documents dans tout le téléphone.'
                    : 'Disponible dans l’application Android (APK 1.6+) pour explorer les dossiers du téléphone.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRequestAllFiles}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer flex items-center gap-1.5 ${
              allFilesGranted
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-[#f59e0b] hover:bg-amber-400 text-[#11111b]'
            }`}
          >
            {allFilesGranted ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Autorisé</span>
              </>
            ) : (
              <span>Autoriser</span>
            )}
          </button>
        </div>

        <div className="w-full flex items-center justify-between gap-3 py-2.5 px-3 rounded-xl bg-[#11111b] border border-[#313244]">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="mt-0.5 text-[#89b4fa] shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#cdd6f4] leading-snug">
                Mémoire locale Keman AI (hors-ligne)
              </div>
              <div className="text-[11px] text-[#a6adc8] leading-snug mt-0.5">
                {kemanMemory.count > 0
                  ? `${kemanMemory.count} fiche${kemanMemory.count > 1 ? 's' : ''} culturelle${kemanMemory.count > 1 ? 's' : ''} disponible${kemanMemory.count > 1 ? 's' : ''} sans internet.`
                  : 'Aucune fiche encore mise en cache. Synchronisez une fois en ligne pour répondre sans internet.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSyncKemanMemory()}
            disabled={isSyncingKeman}
            className="px-3 py-1.5 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[11px] font-bold text-[#cdd6f4] shrink-0 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingKeman ? 'animate-spin' : ''}`} />
            <span>{isSyncingKeman ? 'Sync...' : 'Synchroniser'}</span>
          </button>
        </div>

        <ToggleRow
          icon={<FolderSync className="w-4 h-4" />}
          title="Export automatique vers le téléphone"
          subtitle="Copie chaque nouvelle création enregistrée dans la Bibliothèque vers les dossiers du téléphone."
          checked={prefs.autoExportToPhone}
          onToggle={() => updatePref({ autoExportToPhone: !prefs.autoExportToPhone })}
        />

        <ToggleRow
          icon={<Headphones className="w-4 h-4" />}
          title="Lecture en arrière-plan & écran verrouillé"
          subtitle="Contrôles Play/Pause/±10s dans les notifications et écran verrouillé."
          checked={prefs.backgroundAudioEnabled}
          onToggle={() => updatePref({ backgroundAudioEnabled: !prefs.backgroundAudioEnabled })}
        />

        <ToggleRow
          icon={<Sun className="w-4 h-4" />}
          title="Maintenir l'écran allumé"
          subtitle="Évite la mise en veille pendant vos enregistrements, mixages et exports."
          checked={prefs.keepScreenAwake}
          onToggle={() => updatePref({ keepScreenAwake: !prefs.keepScreenAwake })}
        />

        <ToggleRow
          icon={<Vibrate className="w-4 h-4" />}
          title="Vibrations haptiques discrètes"
          subtitle="Petit retour tactile lors des actions et confirmations d'enregistrement."
          checked={prefs.hapticsEnabled}
          onToggle={() => {
            const nextVal = !prefs.hapticsEnabled;
            updatePref({ hapticsEnabled: nextVal });
            if (nextVal) {
              setTimeout(() => triggerHaptic('medium'), 60);
            }
          }}
        />

        <ToggleRow
          icon={<Lock className="w-4 h-4" />}
          title="Verrouillage empreinte / code PIN"
          subtitle={
            canLock
              ? 'Protège vos projets à l’ouverture de l’APK et après 30s en arrière-plan.'
              : isApk
                ? 'Activez un verrouillage système Android pour utiliser cette option.'
                : 'Disponible dans l’APK Android installé sur votre téléphone.'
          }
          checked={appLockOn}
          onToggle={handleToggleAppLock}
        />

        <ToggleRow
          icon={<Database className="w-4 h-4" />}
          title="Cache hors-ligne des fichiers récents"
          subtitle={`Garde jusqu'à 25 audios/scripts récents prêts sans réseau (${cacheStats.count} fichier${cacheStats.count > 1 ? 's' : ''} · ${formatBytes(cacheStats.totalBytes)}).`}
          checked={prefs.offlineRecentCacheEnabled}
          onToggle={() =>
            updatePref({ offlineRecentCacheEnabled: !prefs.offlineRecentCacheEnabled })
          }
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-[10px] text-[#a6adc8]">
          Astuce : ajoutez la tuile <strong>VoxArt Studio</strong> dans le volet rapide Android.
        </span>
        {cacheStats.count > 0 && (
          <button
            type="button"
            onClick={() => void handleClearCache()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[11px] font-semibold text-[#cdd6f4] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Vider le cache
          </button>
        )}
      </div>
    </div>
  );
};
