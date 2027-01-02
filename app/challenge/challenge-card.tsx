'use client';

// The Founding Fan Challenge on Play and on a fan's home. Drawn only while the API sends `challenge`
// (switch on, and one is on or coming). It also notes the account on this browser (ChallengeDevice).
import Link from 'next/link';
import { useEffect } from 'react';
import { ChallengePromo, sendChallengeDevice } from '../api';
import { useAuth } from '../auth-context';
import { deviceId } from '../device-id';
import { monthDay, TITLE } from './words';

export function ChallengeCard({ promo }: { promo: ChallengePromo }) {
  const { token } = useAuth(); const on = promo.state === 'on';
  return (
    <>
      <Link href={on ? '/challenge' : '/challenge/rules'} className="chal-card">
        <span><b>{TITLE}</b><span>{on ? `Week ${promo.week} of 4. Play up to 3 free games a day for Challenge points.` : `Starts Monday, ${monthDay(promo.startsOn)}. Four weeks of free games.`}</span></span>
        <span className="chal-card__go">{!on ? 'See the rules' : token ? 'My Challenge' : 'How it works'} <span aria-hidden="true">→</span></span>
      </Link>
      <ChallengeDevice />
    </>
  );
}

// Once a day for each account: the random id this browser keeps (device-id.ts), so an admin can see
// accounts that share one. Nothing about the network is sent or kept, and it never blocks anyone.
const KEY = 'sf-challenge-device';
export function ChallengeDevice() {
  const { token, user } = useAuth();
  useEffect(() => {
    if (!token || !user) return;
    const id = deviceId(); if (!id) return;
    const key = `${KEY}:${user.id}`; const today = new Date().toISOString().slice(0, 10);
    try { if (window.localStorage.getItem(key) === today) return; } catch { return; }
    sendChallengeDevice(token, id).then(() => { try { window.localStorage.setItem(key, today); } catch { /* sent again next time */ } }, () => { /* next page */ });
  }, [token, user]);
  return null;
}
