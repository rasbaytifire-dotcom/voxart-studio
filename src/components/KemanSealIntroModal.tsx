/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { KEMAN_SEAL_INTRO_VIDEO_URL } from '../utils/kemanSeal';

interface KemanSealIntroModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const KemanSealIntroModal: React.FC<KemanSealIntroModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[340px] bg-[#11111b] border border-amber-400/45 rounded-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#181825] border-b border-[#313244]">
          <span className="text-xs font-bold text-amber-300 tracking-wide">
            Sceau Keman AI · by RidiaLArt
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/10 text-[#a6adc8] hover:text-white transition-colors cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="aspect-[9/16] bg-black">
          <video
            src={KEMAN_SEAL_INTRO_VIDEO_URL}
            autoPlay
            playsInline
            loop
            controls
            className="w-full h-full object-contain"
          />
        </div>
      </div>
    </div>
  );
};
