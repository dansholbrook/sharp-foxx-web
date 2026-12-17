'use client';

// The band at the top of /dashboard, where every admin lands after signing in: the Massey
// import has failed or stopped, or has findings nobody has reviewed. Nothing to say renders
// nothing. FAILING TO ASK IS SOMETHING TO SAY: a band that vanished when its own request
// broke would look the same as "all clear".

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getMasseyImportStatus, MasseyImportStatus } from './api';

export function RatingsAttention({ token }: { token: string }) {
  const [status, setStatus] = useState<MasseyImportStatus | 'failed' | null>(null);
  useEffect(() => {
    let cancelled = false;
    getMasseyImportStatus(token)
      .then((s) => { if (!cancelled) setStatus(s); })
      .catch(() => { if (!cancelled) setStatus('failed'); });
    return () => { cancelled = true; };
  }, [token]);

  if (status === null) return null;
  if (status === 'failed') {
    return <div className="error ratings-review__alert" role="alert">Couldn’t check the weekly ratings import. <Link href="/ratings-review">Open Ratings review</Link></div>;
  }
  if (status.attention === 0) return null;
  const open = status.items.filter((i) => !i.reviewedAt).length;
  return (
    <div className="error ratings-review__alert" role="status">
      {status.problems.map((p) => <p key={p} className="ratings-review__line">{p}</p>)}
      {open > 0 && (
        <p className="ratings-review__line">
          {open} {open === 1 ? 'school needs' : 'schools need'} review from Massey’s ratings file.
        </p>
      )}
      <Link href="/ratings-review">Open Ratings review</Link>
    </div>
  );
}
