'use client';

// Is sign-up open? GET /auth/signup-status (the API's SIGNUP_ENABLED, off by
// default). null while unknown. Asked once per page load and shared: the header
// and /join both read it.
//
// UNKNOWN AND FAILED BOTH MEAN CLOSED to every caller -- the header hides the Join
// link until the API says yes, and /join shows no form it would refuse. A visitor
// briefly not seeing "Join" costs nothing; a form that 503s on submit costs the
// visitor's typing.

import { useEffect, useState } from 'react';
import { getSignupStatus } from './api';

let cached: Promise<{ enabled: boolean; invites: boolean }> | null = null;
const load = () => (cached ??= getSignupStatus().then((r) => ({ enabled: r.enabled === true, invites: r.invites === true }), () => ({ enabled: false, invites: false })));

function useStatus(key: 'enabled' | 'invites'): boolean | null {
  const [value, setValue] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void load().then((v) => { if (live) setValue(v[key]); });
    return () => { live = false; };
  }, [key]);
  return value;
}
export const useSignupEnabled = () => useStatus('enabled');
// Can members invite friends (the API's FOUNDING_FANS_ENABLED)? Then the sign-up page, a party's link and
// a gym sign tell a signed-in member so, with "Not you? Sign out". Off: those pages as they always were.
export const useInvitesOn = () => useStatus('invites');
