'use client';

// Is Share Studio open? GET /share/status once per page load, shared by every Share button.
// Off (SHARE_STUDIO_ENABLED unset), or a failed read: no buttons anywhere, and /share/new
// says it isn't open.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getShareStatus } from '../api';
import { useAuth } from '../auth-context';
import { joinHref } from '../safe-next';

let cached: Promise<boolean> | null = null;
export function useShareStudioOn(): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    (cached ??= getShareStatus().then((r) => r.enabled, () => { cached = null; return false; })).then((v) => { if (live) setOn(v); });
    return () => { live = false; };
  }, []);
  return on;
}

// "Make a picture": opens the studio with this player, team, pair or result already in it.
// Signed out, it goes through /join (which offers Log in too) and comes back to the studio.
export function MakePictureButton({ query, label = 'Make a picture', className = 'pubhome-btn-ghost' }: { query: Record<string, string>; label?: string; className?: string }) {
  const on = useShareStudioOn();
  const { token } = useAuth();
  if (!on) return null;
  const href = `/share/new?${new URLSearchParams(query).toString()}`;
  return <Link href={token ? href : joinHref(href)} className={`share-make ${className}`}>{label}</Link>;
}
