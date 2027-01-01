'use client';

// /survivor -- WEEKLY SURVIVOR (2026-12-31), behind SURVIVOR_WEEKLY_ENABLED on the API (off: 404).
// Open to signed-out visitors. The fan's own run, else the newest; between runs, when the next starts.
import { useState } from 'react';
import { notFound } from 'next/navigation';
import { WeeklySurvivorView } from './weekly-survivor';

export default function SurvivorPage() {
  const [off, setOff] = useState(false);
  if (off) notFound();
  return <WeeklySurvivorView onOff={() => setOff(true)} />;
}
