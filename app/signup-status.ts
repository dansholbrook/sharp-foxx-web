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

let cached: Promise<boolean> | null = null;
const load = () => (cached ??= getSignupStatus().then((r) => r.enabled === true, () => false));

export function useSignupEnabled(): boolean | null {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void load().then((v) => { if (live) setEnabled(v); });
    return () => { live = false; };
  }, []);
  return enabled;
}
