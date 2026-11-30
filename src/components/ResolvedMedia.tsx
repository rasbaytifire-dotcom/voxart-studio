/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { isIdbMediaUri, resolveMediaSourceUrl } from '../utils/indexedDBStorage';

export function useResolvedMediaUrl(src?: string | null, fallback?: string): string {
  const [resolved, setResolved] = useState<string>(() => {
    if (!src) return fallback || '';
    return isIdbMediaUri(src) ? fallback || '' : src;
  });

  useEffect(() => {
    if (!src) {
      setResolved(fallback || '');
      return;
    }
    if (!isIdbMediaUri(src)) {
      setResolved(src);
      return;
    }
    let cancelled = false;
    void resolveMediaSourceUrl(src).then((url) => {
      if (!cancelled) {
        setResolved(url || fallback || '');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [src, fallback]);

  return resolved;
}

interface ResolvedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  thumbnail?: string;
}

export const ResolvedImage: React.FC<ResolvedImageProps> = ({ src, thumbnail, alt, ...rest }) => {
  const url = useResolvedMediaUrl(src, thumbnail);
  if (!url) return null;
  return <img src={url} alt={alt || ''} {...rest} />;
};

interface ResolvedVideoProps extends React.VideoHTMLAttributes<HTMLVideoElement> {
  src?: string;
}

export const ResolvedVideo: React.FC<ResolvedVideoProps> = ({ src, ...rest }) => {
  const url = useResolvedMediaUrl(src);
  if (!url) return null;
  return <video src={url} {...rest} />;
};
