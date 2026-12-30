import React, { useEffect, useState } from 'react';
import {
  Smartphone,
  FolderSync,
  Headphones,
  Sun,
  Vibrate,
  Lock,
  Database,
  Trash2,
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

  const isApk = Boolean(getAndroidBlobDownloader());
  const isNativeV15 = hasEnhancedNativeBridge();
  const canLock = isApk && canUseNativeAppLock();

  useEffect(() => {
    setCacheStats(getRecentOfflineStats());
  }, []);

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
            {isNativeV15 ? 'APK 1.5 prêt' : 'APK détecté'}
          </span>
        )}
      </div>

      <p className="text-[11px] text-[#a6adc8]">
        Les exports sont rangés automatiquement dans <strong>Musique/VoxArt</strong>,{' '}
        <strong>Vidéos/VoxArt</strong>, <strong>Galerie/VoxArt</strong> et{' '}
        <strong>Téléchargements/VoxArt</strong>.
      </p>

      <div className="space-y-2">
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
