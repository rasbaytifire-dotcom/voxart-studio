/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Home,
  Mic,
  Sparkles,
  Layers,
  Film,
  Subtitles,
  Feather,
  Drum,
  Sliders,
  Bot,
  BookOpen,
  Folder,
  Settings,
  Info,
  Check,
  X,
} from 'lucide-react';
import { AppRouteId, ROUTE_TITLES } from '../types/navigation';

interface NavigationDrawerMenuProps {
  currentRoute: AppRouteId;
  onNavigate: (route: AppRouteId) => void;
  customVoicesCount?: number;
  projectCount?: number;
  variant?: 'home' | 'subpage';
}

interface NavGroupItem {
  route: AppRouteId;
  label: string;
  icon: React.FC<{ className?: string }>;
  accent: string;
  badge?: string;
}

interface NavGroup {
  title: string;
  items: NavGroupItem[];
}

export const NavigationDrawerMenu: React.FC<NavigationDrawerMenuProps> = ({
  currentRoute,
  onNavigate,
  customVoicesCount = 0,
  projectCount = 0,
  variant = 'subpage',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const groups: NavGroup[] = [
    {
      title: 'Studio Vocal',
      items: [
        { route: 'vocal_single', label: 'Synthèse Vocale', icon: Mic, accent: 'text-[#89b4fa]' },
        {
          route: 'vocal_voice_custom',
          label: 'Ma Voix Personnalisée',
          icon: Sparkles,
          accent: 'text-[#fbbf24]',
          badge: customVoicesCount > 0 ? String(customVoicesCount) : undefined,
        },
        { route: 'vocal_batch', label: 'Production par Lots', icon: Layers, accent: 'text-[#74c7ec]' },
      ],
    },
    {
      title: 'Vidéo & Texte',
      items: [
        { route: 'video_dubbing', label: 'Doublage Vidéo', icon: Film, accent: 'text-[#fbbf24]' },
        { route: 'video_transcription', label: 'Transcription & SRT', icon: Subtitles, accent: 'text-[#fab387]' },
      ],
    },
    {
      title: 'Création',
      items: [
        { route: 'slam_poetry', label: 'Slam & Poésie', icon: Feather, accent: 'text-[#f59e0b]' },
        { route: 'writings_book', label: 'Livre des Écrits', icon: BookOpen, accent: 'text-[#a6e3a1]' },
        { route: 'music_rhythm', label: 'Atelier Rythmes', icon: Drum, accent: 'text-[#f9e2af]' },
        { route: 'music_mixer', label: 'Fond Sonore & Mix', icon: Sliders, accent: 'text-[#94e2d5]' },
      ],
    },
    {
      title: 'IA & Savoir',
      items: [
        { route: 'ai_assistant', label: 'Keman AI', icon: Bot, accent: 'text-[#cba6f7]' },
        { route: 'ai_knowledge', label: 'Base de Connaissance', icon: BookOpen, accent: 'text-[#b4befe]' },
      ],
    },
    {
      title: 'Gestion',
      items: [
        {
          route: 'library',
          label: 'Bibliothèque',
          icon: Folder,
          accent: 'text-[#a6e3a1]',
          badge: projectCount > 0 ? String(projectCount) : undefined,
        },
        { route: 'settings', label: 'Réglages voix', icon: Settings, accent: 'text-[#94e2d5]' },
        { route: 'about', label: 'À propos & Vision', icon: Info, accent: 'text-[#f9e2af]' },
      ],
    },
  ];

  const triggerLabel =
    variant === 'home'
      ? 'Rubriques'
      : currentRoute.startsWith('about_')
      ? ROUTE_TITLES[currentRoute]
      : ROUTE_TITLES[currentRoute] || 'Rubriques';

  const handleSelect = (route: AppRouteId) => {
    setOpen(false);
    onNavigate(route);
  };

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Passer d'une rubrique à l'autre"
        className={`min-h-[38px] max-w-[165px] sm:max-w-[220px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
          open
            ? 'bg-[#313244] border-[#89b4fa]/70 text-[#cdd6f4]'
            : 'bg-[#1e1e2e] border-[#313244] hover:border-[#89b4fa]/50 text-[#cdd6f4]'
        }`}
      >
        <span className="truncate whitespace-nowrap">{triggerLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#89b4fa] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <>
          {/* Subtle backdrop for mobile tap-outside */}
          <div
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] sm:hidden"
            onClick={() => setOpen(false)}
          />

          <div
            role="menu"
            className="fixed inset-x-3 top-[60px] max-h-[78vh] overflow-y-auto z-50 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[272px] sm:max-h-[72vh] rounded-2xl bg-[#181825]/98 border border-[#313244] shadow-2xl shadow-black/60 p-2 backdrop-blur-xl"
          >
            {/* Compact header inside sheet on mobile */}
            <div className="flex items-center justify-between px-2.5 py-1.5 mb-1 border-b border-[#313244]/70 sm:hidden">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#a6adc8]">
                Navigation
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer le menu"
                className="p-1 rounded-lg text-[#a6adc8] hover:text-[#cdd6f4] hover:bg-[#313244] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Direct Home entry */}
            <button
              type="button"
              role="menuitem"
              onClick={() => handleSelect('home')}
              className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                currentRoute === 'home'
                  ? 'bg-[#89b4fa]/15 text-[#cdd6f4]'
                  : 'text-[#cdd6f4] hover:bg-[#313244]/70'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Home className="w-4 h-4 text-[#89b4fa] shrink-0" />
                <span className="truncate whitespace-nowrap">Accueil VoxArt</span>
              </span>
              {currentRoute === 'home' && <Check className="w-3.5 h-3.5 text-[#89b4fa] shrink-0" />}
            </button>

            <div className="mt-1.5 space-y-2.5">
              {groups.map((group) => (
                <div key={group.title} className="space-y-0.5">
                  <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6c7086]">
                    {group.title}
                  </div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      currentRoute === item.route ||
                      (item.route === 'about' && currentRoute.startsWith('about_'));
                    return (
                      <button
                        key={item.route}
                        type="button"
                        role="menuitem"
                        onClick={() => handleSelect(item.route)}
                        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#313244] text-white'
                            : 'text-[#cdd6f4]/90 hover:bg-[#313244]/60 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className={`w-4 h-4 shrink-0 ${item.accent}`} />
                          <span className="truncate whitespace-nowrap">{item.label}</span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {item.badge && (
                            <span className="text-[10px] font-semibold text-[#a6adc8] tabular-nums">
                              {item.badge}
                            </span>
                          )}
                          {isActive && <Check className="w-3.5 h-3.5 text-[#fbbf24]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
