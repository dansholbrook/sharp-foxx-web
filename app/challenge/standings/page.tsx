'use client';

// /challenge/standings -- the top 100 who can win, and the fan's own row. Open to signed-out visitors.
import { notFound } from 'next/navigation';
import { useCallback } from 'react';
import { ChallengeRow, etDateTime, getChallengeStandings } from '../../api';
import { useAuth } from '../../auth-context';
import { BadgeMarks } from '../../badges';
import { ChallengeShell, Loading, useChallengeRead, whenWords } from '../shell';
import { ONLY_HERE } from '../words';

export default function ChallengeStandingsPage() {
  const { token } = useAuth();
  const { data, failed, off, again } = useChallengeRead(useCallback(() => getChallengeStandings(token), [token]));
  if (off) notFound();
  return (
    <ChallengeShell title="Standings" when={data ? whenWords(data.run, data.next) : undefined}>
      {!data ? <Loading failed={failed} again={again} /> : data.rows.length === 0 ? <p className="surv-fine chal-prizes">Nobody has Challenge points yet.</p> : (
        <>
          <table className="chal-board">
            <thead><tr><th scope="col">Place</th><th scope="col">Fan</th><th scope="col">Points</th><th scope="col">Wins</th><th scope="col">Days</th></tr></thead>
            <tbody>
              {data.rows.map((r, i) => <Row key={i} r={r} />)}
              {data.me && <><tr className="chal-gap"><td colSpan={5}><span aria-hidden="true">…</span></td></tr><Row r={data.me} /></>}
            </tbody>
          </table>
          <p className="surv-fine">{ONLY_HERE} {data.more && 'The top 100. '}Ties go to the most wins, then the most days played, then whoever reached the score first.
            {data.run?.state === 'on' && data.run.refreshedAt && ` Updated ${etDateTime(data.run.refreshedAt, { hour: 'numeric', minute: '2-digit', zone: true })}, and again every 10 minutes.`}</p>
        </>
      )}
    </ChallengeShell>
  );
}

const Row = ({ r }: { r: ChallengeRow }) => (
  <tr className={r.me ? 'me' : undefined}>
    <td>{r.place}</td><th scope="row">{r.name}{r.me && ' (you)'}<BadgeMarks badges={r.badges} /></th><td><b>{r.score}</b></td><td>{r.wins}</td><td>{r.daysPlayed}</td>
  </tr>
);
