// ============================================================================
// /g/[code] — THE QR LANDING PAGE. What a printed sign in a gym opens.
//
// The reader: someone who has never heard of Sharp Foxx, on a phone, on bad wifi,
// who just pointed a camera at a sign. So:
//   * SERVER-RENDERED. No 'use client' here: the matchup, the state and the one
//     action are in the HTML the phone receives, readable before any JavaScript
//     arrives. It renders through AuthProvider's restore gate on purpose
//     (isJoinLandingPath in auth-context.tsx).
//   * ONE REQUEST to build it (getJoinLanding), no images, no animation (light mode
//     is the only mode), team colours as plain CSS.
//   * ONE THING TO DO. The header is a bare wordmark on this route (site-header.tsx).
//
// The code resolves to ONE GAME AND ONE SCHOOL (drizzle/join_flow.sql). The school
// is the one on the sign; join (step 3) pre-fills it as the fan's school.
//
// THE STATES come from cards.window, which is the API's cardWindow -- the same rule
// card issue refuses on -- so this page never offers a card the POST would refuse:
//   open             the action
//   tipped           closed at tip-off (pre-tip only is FINDINGS §1, a launch blocker)
//   start-time-tba   not open yet: no confirmed start time
//   not-scheduled    final (with the score), or postponed / canceled
// and four that are not a game at all: no such code, a withdrawn code, joining
// switched off on this server (JOIN_ENABLED, 503 JOIN_DISABLED), and the API not
// answering. Each says which it is; none is folded into a generic error.
//
// THE ACTION under "open" is JoinForm (./join-form.tsx), the page's one client
// island: email, the age gate, terms. Everything else on the page is server HTML.
// ============================================================================
import Link from 'next/link';
import { JoinForm } from './join-form';
import {
  etDateTime, eventStatusLabel, getJoinLanding, JoinLanding, startLabel, teamLabel,
} from '../../api';

// Never cached: the window and the score move by the minute.
export const dynamic = 'force-dynamic';

export default async function JoinLandingPage({ params }: { params: { code: string } }) {
  const result = await getJoinLanding(params.code);

  if (result.kind === 'not-found') {
    return (
      <Shell>
        <h1 className="jl-title">We couldn&rsquo;t find that code</h1>
        <p className="jl-note">Check the code printed under the QR on the sign and try again.</p>
      </Shell>
    );
  }
  if (result.kind === 'withdrawn') {
    return (
      <Shell>
        <h1 className="jl-title">This code is no longer active</h1>
        <p className="jl-note">The sign you scanned has been taken out of use. Look for a newer one nearby.</p>
      </Shell>
    );
  }
  if (result.kind === 'disabled') {
    return (
      <Shell>
        <h1 className="jl-title">Not open yet</h1>
        <p className="jl-note">Sharp Foxx game cards aren&rsquo;t open here yet. The code on the sign is fine; check back soon.</p>
      </Shell>
    );
  }
  if (result.kind === 'unreachable') {
    return (
      <Shell>
        <h1 className="jl-title">We couldn&rsquo;t reach Sharp Foxx</h1>
        <p className="jl-note">That&rsquo;s on our side or the connection, not the code. Try again in a moment.</p>
        <a className="jl-action" href={`/g/${encodeURIComponent(params.code)}`}>Try again</a>
      </Shell>
    );
  }

  const { landing } = result;
  return (
    <Shell>
      <Matchup landing={landing} />
      <State landing={landing} />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="jl-page">{children}</main>;
}

function Matchup({ landing }: { landing: JoinLanding }) {
  const { event } = landing;
  const away = teamLabel(event.away.name, null) || 'Away';
  const home = teamLabel(event.home.name, null) || 'Home';
  return (
    <header className="jl-matchup">
      <p className="jl-school">{landing.school.name} · Square Bingo</p>
      <h1 className="jl-teams" aria-label={`${away} at ${home}`}>
        <span className="jl-team" style={teamStyle(event.away.color)}>{away}</span>
        <span className="jl-at">at</span>
        <span className="jl-team" style={teamStyle(event.home.color)}>{home}</span>
      </h1>
    </header>
  );
}

function State({ landing }: { landing: JoinLanding }) {
  const { event, cards } = landing;
  const tip = startLabel(event.scheduledAt, event.startTimeTba, (iso) => etDateTime(iso, { zone: true }));

  switch (cards.window) {
    case 'open':
      return (
        <section className="jl-state">
          <p className="jl-when">Tip-off {tip}</p>
          <p className="jl-pitch">A free bingo card for this game. Squares fill as the game happens.</p>
          <JoinForm joinCode={landing.code} eventId={event.id} ageGate={landing.ageGate} terms={landing.terms} />
        </section>
      );
    case 'tipped':
      return (
        <section className="jl-state">
          <p className="jl-when">{event.status === 'live' ? 'In progress' : `Tipped off ${tip}`}</p>
          <p className="jl-note">Cards for this game closed at tip-off. If you got one before, it&rsquo;s still yours.</p>
          <Link className="jl-secondary" href={`/arena/square-bingo/${event.id}`}>See my card</Link>
        </section>
      );
    case 'start-time-tba':
      return (
        <section className="jl-state">
          <p className="jl-when">{tip}</p>
          <p className="jl-note">Cards open once the start time is confirmed. Check back closer to the game.</p>
        </section>
      );
    case 'not-scheduled': {
      const final = event.status === 'final' && event.homeScore !== null && event.awayScore !== null;
      return (
        <section className="jl-state">
          <p className="jl-when">
            {final
              ? `Final ${teamLabel(event.away.name, null)} ${event.awayScore}, ${teamLabel(event.home.name, null)} ${event.homeScore}`
              : eventStatusLabel(event.status)}
          </p>
          <p className="jl-note">{final ? 'This game is over.' : 'This game isn’t on as scheduled.'}</p>
        </section>
      );
    }
  }
}

// A team's colour as a thin rule under its name. Stored colours are free text from
// a provider; only a plain #rgb / #rrggbb is used, anything else draws nothing.
function teamStyle(color: string | null): React.CSSProperties | undefined {
  if (!color) return undefined;
  const c = color.startsWith('#') ? color : `#${color}`;
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c) ? { borderBottomColor: c } : undefined;
}
