import { useEffect, useState, type CSSProperties } from 'react';
import { imageSrc, imageSrcWithVariant } from '../utils/image';

type PublicFeedImageProps = {
  src: string | null | undefined;
  alt: string;
  className?: string;
  style?: CSSProperties;
  width?: number;
  height?: number;
  /** First visible hero — eager load for LCP */
  priority?: boolean;
};

/** Feed images with fixed aspect box to limit CLS; below-fold uses native lazy loading. */
export function PublicFeedImage({
  src,
  alt,
  className,
  style,
  width = 600,
  height = 220,
  priority = false,
}: PublicFeedImageProps) {
  const optimized = imageSrcWithVariant(src, 'feed');
  const fallback = imageSrc(src);
  const [activeSrc, setActiveSrc] = useState(optimized);

  useEffect(() => {
    setActiveSrc(optimized);
  }, [optimized]);

  if (!fallback) return null;

  return (
    <img
      src={activeSrc || fallback}
      alt={alt}
      className={className}
      style={style}
      width={width}
      height={height}
      decoding="async"
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      onError={() => {
        if (fallback && activeSrc !== fallback) setActiveSrc(fallback);
      }}
    />
  );
}