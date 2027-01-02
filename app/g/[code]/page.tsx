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
//   open              before tip-off: the action
//   halftime-open     at halftime, until the second half starts: the action (a card
//                     dealt only from squares still live -- the API's mid-game issue)
//   waiting-for-half  in the first half: "your card is ready at halftime"
//   closed            second half started, the game is over, or no halftime card for
//                     the league: the sign-up-for-next-game form (no card)
//   unavailable       in play but live game data is not coming in: said plainly
//   start-time-tba    not open yet: no confirmed start time
//   not-scheduled     postponed / canceled
// and four that are not a game at all: no such code, a withdrawn code, joining
// switched off on this server (JOIN_ENABLED, 503 JOIN_DISABLED), and the API not
// answering. Each says which it is; none is folded into a generic error.
//
// THE ACTION under "open" is JoinForm (./join-form.tsx), the page's one client
// island: email, the age gate, terms. Everything else on the page is server HTML.
// ============================================================================
import Link from 'next/link';
import { JoinForm } from './join-form';
import { TrackSign } from '../../track-beacon';
import { DayGames, labelled, OtherCardOffer } from '../../game-label';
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
      <DayGames label={landing.gameLabel} here={landing.event} hrefFor={(x) => `/games/${x}`} />
      <Matchup landing={landing} />
      <OtherCardOffer label={landing.gameLabel} over={landing.cards.window === 'closed'} signedIn={false} />
      <State landing={landing} />
      {landing.tracked && <TrackSign code={landing.code} />}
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
      <p className="jl-school">{landing.school.name} · {landing.gameLabel ? `${landing.gameLabel.word} ` : ''}Bingo</p>
      <h1 className="jl-teams" aria-label={labelled(landing.gameLabel, `${away} at ${home}`)}>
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
          <JoinForm invites={landing.invites} joinCode={landing.code} eventId={event.id} ageGate={landing.ageGate} terms={landing.terms} />
        </section>
      );
    case 'halftime-open':
      return (
        <section className="jl-state">
          <p className="jl-when">Halftime</p>
          <p className="jl-pitch">A free bingo card for the second half. Every square on it is still in play.</p>
          <JoinForm invites={landing.invites} joinCode={landing.code} eventId={event.id} ageGate={landing.ageGate} terms={landing.terms} />
        </section>
      );
    case 'waiting-for-half':
      return (
        <section className="jl-state">
          <p className="jl-when">First half</p>
          <p className="jl-note">Your card will be ready at halftime. Scan this sign again at the break.</p>
          <Link className="jl-secondary" href={`/arena/square-bingo/${event.id}`}>See my card</Link>
        </section>
      );
    case 'unavailable':
      return (
        <section className="jl-state">
          <p className="jl-when">In progress</p>
          <p className="jl-note">Live game data isn&rsquo;t coming in right now, so we can&rsquo;t deal a fair card. Try again in a few minutes.</p>
          <Link className="jl-secondary" href={`/arena/square-bingo/${event.id}`}>See my card</Link>
        </section>
      );
    case 'closed': {
      const final = event.status === 'final' && event.homeScore !== null && event.awayScore !== null;
      return (
        <section className="jl-state">
          <p className="jl-when">
            {final ? `Final ${teamLabel(event.away.name, null)} ${event.awayScore}, ${teamLabel(event.home.name, null)} ${event.homeScore}` : landing.gameLabel?.word === "Women's" ? 'In progress' : 'Second half'}
          </p>
          <JoinForm invites={landing.invites} joinCode={landing.code} eventId={event.id} ageGate={landing.ageGate} terms={landing.terms} mode="signup" />
          <Link className="jl-secondary" href={`/arena/square-bingo/${event.id}`}>See my card</Link>
        </section>
      );
    }
    case 'start-time-tba':
      return (
        <section className="jl-state">
          <p className="jl-when">{tip}</p>
          <p className="jl-note">Cards open once the start time is confirmed. Check back closer to the game.</p>
        </section>
      );
    case 'not-scheduled':
      return (
        <section className="jl-state">
          <p className="jl-when">{eventStatusLabel(event.status)}</p>
          <p className="jl-note">This game isn&rsquo;t on as scheduled.</p>
        </section>
      );
  }
}

// A team's colour as a thin rule under its name. Stored colours are free text from
// a provider; only a plain #rgb / #rrggbb is used, anything else draws nothing.
function teamStyle(color: string | null): React.CSSProperties | undefined {
  if (!color) return undefined;
  const c = color.startsWith('#') ? color : `#${color}`;
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c) ? { borderBottomColor: c } : undefined;
}
