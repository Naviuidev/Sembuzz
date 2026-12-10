import React, { useEffect, useState } from 'react';
import { Image as ExpoImage, type ImageContentFit, type ImageProps as ExpoImageProps } from 'expo-image';
import type { StyleProp, ImageStyle } from 'react-native';

type CachedImageProps = Omit<ExpoImageProps, 'source'> & {
  uri: string;
  /** When set, retry this URI if the primary fails (e.g. feed WebP variant → original). */
  fallbackUri?: string;
  style?: StyleProp<ImageStyle>;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'center';
};

function toContentFit(resizeMode: CachedImageProps['resizeMode']): ImageContentFit {
  if (resizeMode === 'stretch') return 'fill';
  if (resizeMode === 'center') return 'none';
  return resizeMode ?? 'cover';
}

export function CachedImage({ uri, fallbackUri, style, resizeMode = 'cover', ...rest }: CachedImageProps) {
  const trimmed = String(uri ?? '').trim();
  const fallback = String(fallbackUri ?? '').trim();
  const [activeUri, setActiveUri] = useState(trimmed);

  useEffect(() => {
    setActiveUri(trimmed);
  }, [trimmed]);

  if (!trimmed) return null;
  return (
    <ExpoImage
      source={{ uri: activeUri }}
      style={style}
      contentFit={toContentFit(resizeMode)}
      cachePolicy="memory-disk"
      recyclingKey={activeUri}
      transition={120}
      onError={() => {
        if (fallback && activeUri !== fallback) setActiveUri(fallback);
      }}
      {...rest}
    />
  );
}