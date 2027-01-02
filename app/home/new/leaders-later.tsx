'use client';

// Fetches and draws the leaders (leaders.tsx) once the page has finished loading and the phone is
// idle, so they never compete with the first screen.
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

const Leaders = dynamic(() => import('./leaders'), { ssr: false });

export function LeadersLater() {
  const [go, setGo] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let idle: number | undefined;
    const start = () => {
      if (window.requestIdleCallback) idle = window.requestIdleCallback(() => setGo(true), { timeout: 2000 });
      else timer = setTimeout(() => setGo(true), 200);   // Safari
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    return () => { window.removeEventListener('load', start); clearTimeout(timer); if (idle !== undefined) window.cancelIdleCallback(idle); };
  }, []);
  return go ? <Leaders /> : null;
}
