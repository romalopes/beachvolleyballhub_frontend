import { useEffect, useState, type ReactNode } from "react";
import { api } from "../../api";

interface Props {
  path?: string | null;
  alt: string;
  className?: string;
  fallback?: ReactNode;
}

/** Fetches authorized media with the same bearer/test-access headers as the API.
 * Object URLs are revoked on change/unmount; private media never needs a token
 * in an <img> URL or query string. */
export function AuthorizedImage({ path, alt, className, fallback = null }: Props) {
  const [media, setMedia] = useState<{ path: string; url?: string; failed?: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    if (!path) return () => { cancelled = true; };

    api.fetchProfileMedia(path).then((blob) => {
      if (cancelled) return;
      objectUrl = URL.createObjectURL(blob);
      setMedia({ path, url: objectUrl });
    }).catch(() => { if (!cancelled) setMedia({ path, failed: true }); });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);

  const current = media?.path === path ? media : null;
  if (!path || current?.failed || !current?.url) {
    return <span className={className} role="img" aria-label={alt}>{fallback}</span>;
  }
  return <img className={className} src={current.url} alt={alt} loading="lazy" />;
}
