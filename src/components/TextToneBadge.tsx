/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { detectTextToneRealTime } from '../utils/textToneDetector';

interface TextToneBadgeProps {
  text: string;
  compact?: boolean;
  className?: string;
}

export const TextToneBadge: React.FC<TextToneBadgeProps> = ({
  text,
  compact = false,
  className = '',
}) => {
  const tone = useMemo(() => detectTextToneRealTime(text), [text]);
  const isActive = tone.id !== 'empty';

  return (
    <span
      role="status"
      aria-live="polite"
      title={`${tone.label} — ${tone.shortHint}`}
      className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold transition-all duration-200 select-none ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      } ${tone.badgeClass} ${className}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${tone.dotClass} ${
          isActive ? 'animate-pulse' : ''
        }`}
      />
      <span className="opacity-75 font-medium hidden sm:inline">Tonalité :</span>
      <span className="font-bold tracking-tight whitespace-nowrap">{tone.label}</span>
    </span>
  );
};
