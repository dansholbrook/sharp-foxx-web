'use client';

// THE BADGES A FAN WEARS (API badges/badges.ts). One component for beside a name, one for a profile.
// TO ADD ONE: a line in BADGES with its name and picture. A key not listed here draws nothing, so
// the API may send a new one first. They are shown in the order the API sends them.
import { ReactNode, useEffect, useState } from 'react';
import { getMyBadges } from './api';

const FoundingSeal = () => (
  <svg className="fan-seal" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path fill="currentColor" d="M12 1l2.6 2.3 3.4-.5 1.2 3.2 3.2 1.2-.5 3.4L24 13l-2.1 2.6.5 3.4-3.2 1.2-1.2 3.2-3.4-.5L12 25l-2.6-2.1-3.4.5-1.2-3.2L1.6 19l.5-3.4L0 13l2.1-2.4-.5-3.4L4.8 6 6 2.8l3.4.5z" transform="translate(0 -1)" />
    <path fill="var(--seal-star)" d="M12 6.2l1.8 3.7 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6z" />
  </svg>
);

const ChallengeSeal = () => (
  <svg className="fan-seal" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path fill="currentColor" d="M12 .8l9.7 5.6v11.2L12 23.2l-9.7-5.6V6.4z" />
    <path fill="var(--seal-star)" d="M6.6 13h2.6v4H6.6zm4.1-3.4h2.6V17h-2.6zm4.1-3.6h2.6v11h-2.6z" />
  </svg>
);

const BADGES: Record<string, { name: string; art: ReactNode }> = {
  founding_fan: { name: 'Founding Fan', art: <FoundingSeal /> },
  founding_challenge: { name: 'Founding Fan Challenge', art: <ChallengeSeal /> },
};
const known = (badges: string[] | undefined) => (badges ?? []).flatMap((key) => (Object.hasOwn(BADGES, key) ? [{ key, ...BADGES[key] }] : []));

// Beside a name on a leaderboard: the picture alone, its name for a screen reader.
export const BadgeMarks = ({ badges }: { badges?: string[] }) => (
  <>{known(badges).map((b) => <span key={b.key} className="fan-mark" role="img" aria-label={b.name} title={b.name}>{b.art}</span>)}</>
);
// On the profile and the fan card: the picture and its name.
export function BadgeList({ badges }: { badges?: string[] }) {
  const list = known(badges);
  return list.length === 0 ? null : <ul className="fan-badges" aria-label="Badges">{list.map((b) => <li key={b.key}>{b.art}{b.name}</li>)}</ul>;
}

// The member's own. Empty until it is known, or if it can't be read.
export function useMyBadges(token: string | null): string[] {
  const [mine, setMine] = useState<string[]>([]);
  useEffect(() => {
    if (!token) return;
    let live = true;
    getMyBadges(token).then((b) => { if (live) setMine(b); }).catch(() => { /* nothing to show */ });
    return () => { live = false; };
  }, [token]);
  return mine;
}
