'use client';

// GAMES MISSING FROM OUR SCHEDULE (admin, on /results-review): what the daily Sidearm schedule
// ingest read on a school's schedule page and could not turn into a game. Backend:
// GET /sports-data/sidearm-ingest/status (sharp-foxx-api sidearm-ingest.service.ts).
//
//   By website   the opponent is not tied to a team. Grouped by the website the row links to,
//                because one school is printed several ways across pages but links to one site.
//                "This site belongs to…" writes ONE row: every game against that school, on every
//                page, is created at the next run. Suggestions (same conference, played before, the
//                logo's text) are printed for you; nothing is chosen for you.
//   No website   the row links nowhere usable. "Add this spelling" ties that page's spelling.
//   Other        no time zone, a row that cannot be read, or a played game no event holds.
//
// "Mark reviewed" records that a person looked. It creates nothing. A wrong website or spelling is
// removed under "Websites and spellings on record"; removing one changes no game already created.

import { useState } from 'react';
import {
  addOpponentAlias,
  addOpponentSite,
  etDateTime,
  IngestSchoolOption,
  IngestStatus,
  MissingEventItem,
  removeOpponentAlias,
  removeOpponentSite,
  searchIngestSchools,
} from '../api';

const OPPONENT_REASONS = new Set(['unmapped-opponent', 'ambiguous-opponent', 'opponent-conflict']);
const moment = (iso: string) => etDateTime(iso, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) || iso;
const gameDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });

interface Props {
  status: IngestStatus;
  token: string;
  busy: boolean;
  act: (fn: (t: string) => Promise<unknown>) => Promise<void>;
  mark: (ids: string[], reviewed: boolean) => void;
  runNow: () => void;
}

export function MissingGames({ status, token, busy, act, mark, runNow }: Props) {
  const open = status.items.filter((i) => !i.reviewedAt);
  const done = status.items.filter((i) => i.reviewedAt);
  const opp = open.filter((i) => OPPONENT_REASONS.has(i.evidence.reason));
  const byHost = new Map<string, MissingEventItem[]>();
  for (const i of opp.filter((x) => x.opponentHost)) byHost.set(i.opponentHost!, [...(byHost.get(i.opponentHost!) ?? []), i]);
  // Websites with an upcoming game first, then the most games.
  const groups = [...byHost.entries()].sort(([, a], [, b]) =>
    Number(b.some((i) => i.upcoming)) - Number(a.some((i) => i.upcoming)) || b.length - a.length);
  const noHost = opp.filter((i) => !i.opponentHost);
  const other = open.filter((i) => !OPPONENT_REASONS.has(i.evidence.reason));

  return (
    <>
      {status.problems.map((p) => (
        <div key={p} className="error ratings-review__alert" role="alert">{p}</div>
      ))}
      <section className="card">
        <div className="ratings-review__head"><h2>Schedules</h2></div>
        {!status.enabled && (
          <p className="ratings-review__line">
            The daily schedule job is off on this server (SIDEARM_INGEST_ENABLED). You can still run it here.
          </p>
        )}
        <p className="ratings-review__line">
          Every morning at 5:45 ET the schedule pages of {status.schools.length} school{status.schools.length === 1 ? '' : 's'} are
          read ({status.schools.map((s) => s.label).join(', ') || 'none yet'}), and their games are created or updated.
        </p>
        <p className="ratings-review__line" role="status">
          {status.lastRun
            ? `Last run ${moment(status.lastRun.finishedAt)} ET (${status.lastRun.trigger === 'admin' ? 'by hand' : 'scheduled'}): ${status.lastRun.detail}`
            : 'No schedule run has been recorded yet.'}
        </p>
        <button type="button" className="link-btn" disabled={busy} onClick={runNow}>
          {busy ? 'Working…' : 'Run the schedules now'}
        </button>
      </section>

      {groups.length > 0 && (
        <section className="card">
          <div className="ratings-review__head">
            <h2>Games missing from our schedule, by website ({groups.length})</h2>
          </div>
          <p className="muted">
            These rows link to a website we can’t tie to a school. Tell us whose site it is once, and every game
            against that school is created at the next run, however each page spells the name.
          </p>
          {groups.map(([host, items]) => (
            <HostGroup key={host} host={host} items={items} token={token} busy={busy} act={act} mark={mark} />
          ))}
        </section>
      )}

      {noHost.length > 0 && (
        <section className="card">
          <div className="ratings-review__head"><h2>Missing, with no website to go on ({noHost.length})</h2></div>
          <p className="muted">These rows link nowhere usable. Tie the page’s spelling to a school; it applies to that page only.</p>
          {noHost.map((i) => (
            <article key={i.id} className="results-review__game">
              <ItemHeading item={i} />
              <p className="muted">{i.reason}</p>
              <Evidence items={[i]} />
              {i.mappedTo ? (
                <p className="ratings-review__sub">Tied to {i.mappedTo.institution}: created at the next run.</p>
              ) : (
                <SchoolPicker
                  token={token} busy={busy} label={`“${i.opponentPrinted}” on ${i.site} is…`} action="Add this spelling"
                  onPick={(s) => act((t) => addOpponentAlias(t, i.site, i.opponentPrinted, s.id))}
                />
              )}
              <div className="results-review__actions">
                <button type="button" className="link-btn" disabled={busy} onClick={() => mark([i.id], true)}>Mark reviewed</button>
              </div>
            </article>
          ))}
        </section>
      )}

      {other.length > 0 && (
        <section className="card">
          <div className="ratings-review__head">
            <h2>Other schedule rows ({other.length})</h2>
            <button type="button" className="link-btn" disabled={busy} onClick={() => mark(other.map((i) => i.id), true)}>
              {other.length === 1 ? 'Mark reviewed' : `Mark all ${other.length} reviewed`}
            </button>
          </div>
          <p className="muted">No time zone, a row the page prints that can’t be read, or a played game none of our events holds. Played games are never created automatically.</p>
          <MissingTable rows={other} busy={busy} onMark={(i) => mark([i.id], true)} />
        </section>
      )}

      {done.length > 0 && (
        <details className="card">
          <summary>Schedule rows reviewed, and still open ({done.length})</summary>
          <p className="muted">Reviewing creates nothing. A row comes back if what the job finds changes.</p>
          <MissingTable rows={done} busy={busy} onMark={(i) => mark([i.id], false)} />
        </details>
      )}

      {(status.sites.length > 0 || status.aliases.length > 0) && (
        <details className="card">
          <summary>Websites and spellings on record ({status.sites.length + status.aliases.length})</summary>
          <p className="muted">Removing one stops it being used from the next run. Games already created with it stay as they are.</p>
          <ul className="results-review__mappings">
            {status.sites.map((s) => (
              <li key={s.host}>
                <a href={`https://${s.host}/`} target="_blank" rel="noreferrer">{s.host}</a> → {s.institution}{' '}
                <button type="button" className="link-btn" disabled={busy}
                  onClick={() => window.confirm(`Stop treating ${s.host} as ${s.institution}?`) && act((t) => removeOpponentSite(t, s.host))}>
                  Remove
                </button>
              </li>
            ))}
            {status.aliases.map((a) => (
              <li key={`${a.site} ${a.printed}`}>
                “{a.printed}” on {a.site} → {a.institution}{' '}
                <button type="button" className="link-btn" disabled={busy}
                  onClick={() => window.confirm(`Stop treating “${a.printed}” on ${a.site} as ${a.institution}?`) && act((t) => removeOpponentAlias(t, a.site, a.printed))}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function HostGroup({ host, items, token, busy, act, mark }: {
  host: string; items: MissingEventItem[]; token: string; busy: boolean;
  act: Props['act']; mark: Props['mark'];
}) {
  const upcoming = items.filter((i) => i.upcoming).length;
  const spellings = [...new Set(items.map((i) => i.opponentPrinted))];
  const mapped = items.find((i) => i.mappedTo)?.mappedTo ?? null;
  const known = items.some((i) => i.evidence.hostKnown);
  return (
    <article className="results-review__game">
      <h3 className="results-review__title">
        <a href={`https://${host}/`} target="_blank" rel="noreferrer">{host}</a>
        <span className="ratings-review__sub">
          {items.length} game{items.length === 1 ? '' : 's'} · {upcoming} upcoming, {items.length - upcoming} played
          · printed {spellings.map((s) => `“${s}”`).join(', ')}
        </span>
      </h3>
      <ul className="results-review__rows">
        {items.map((i) => (
          <li key={i.id}>
            {gameDay(i.gameDate)}: “{i.opponentPrinted}” on {i.evidence.school}’s page ({i.evidence.side}){i.upcoming ? '' : ', played'}
            <span className="ratings-review__sub">{i.reason}</span>
          </li>
        ))}
      </ul>
      <Evidence items={items} />
      {mapped ? (
        <p className="ratings-review__sub">
          {host} is {mapped.institution}
          {mapped.by === 'sidearm-ref' ? ' (its own Sidearm site on record)' : ''}. These rows are resolved at the next run, or say why not.
        </p>
      ) : known ? (
        <p className="ratings-review__sub">This website is already tied to a school; see each row’s reason.</p>
      ) : (
        <SchoolPicker
          token={token} busy={busy} label={`${host} belongs to…`} action="This is the school"
          onPick={(s) => act((t) => addOpponentSite(t, host, s.id))}
        />
      )}
      <div className="results-review__actions">
        <button type="button" className="link-btn" disabled={busy} onClick={() => mark(items.map((i) => i.id), true)}>
          {items.length === 1 ? 'Mark reviewed' : `Mark all ${items.length} reviewed`}
        </button>
      </div>
    </article>
  );
}

function ItemHeading({ item }: { item: MissingEventItem }) {
  return (
    <h3 className="results-review__title">
      {item.title}
      <span className="ratings-review__sub">{item.upcoming ? 'upcoming' : 'played'} · <a href={item.evidence.pageUrl} target="_blank" rel="noreferrer">schedule page</a></span>
    </h3>
  );
}

// What the pages say about the opponent beyond its name, and the suggestions: never applied.
function Evidence({ items }: { items: MissingEventItem[] }) {
  const logos = [...new Set(items.map((i) => i.evidence.logoAlt).filter(Boolean))];
  const candidates = [...new Map(items.flatMap((i) => i.evidence.candidates).map((c) => [c.teamId, c])).values()];
  const suggestions = [...new Set(items.flatMap((i) => i.evidence.suggestions))];
  if (!logos.length && !candidates.length && !suggestions.length) return null;
  return (
    <div className="ratings-review__sub">
      {logos.length > 0 && <p>Logo text: {logos.map((l) => `“${l}”`).join(', ')}</p>}
      {candidates.length > 0 && <p>Schools the name could be: {candidates.map((c) => `${c.institution} (${c.state ?? '?'})`).join('; ')}</p>}
      {suggestions.length > 0 && (
        <p>Hints, not decisions: {suggestions.join(' ')}</p>
      )}
    </div>
  );
}

function SchoolPicker({ token, busy, label, action, onPick }: {
  token: string; busy: boolean; label: string; action: string; onPick: (s: IngestSchoolOption) => void;
}) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<IngestSchoolOption[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const search = async () => {
    setErr(null);
    try { setFound(await searchIngestSchools(token, q)); } catch (e) { setErr(e instanceof Error ? e.message : 'Search failed'); }
  };
  return (
    <div className="results-review__picker">
      <form onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 2) search(); }}>
        <label>
          {label}{' '}
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search schools with a men’s team" disabled={busy} />
        </label>{' '}
        <button type="submit" className="link-btn" disabled={busy || q.trim().length < 2}>Find</button>
      </form>
      {err && <div className="error" role="alert">{err}</div>}
      {found && found.length === 0 && (
        <p className="muted">No school with a men’s college team by that name. If it isn’t in our data at all, it needs an institution first (a data fix).</p>
      )}
      {found && found.length > 0 && (
        <ul className="results-review__rows">
          {found.map((s) => (
            <li key={s.id}>
              {s.name}{s.shortName ? ` (“${s.shortName}”)` : ''} — {[s.city, s.state].filter(Boolean).join(', ')} · {s.tier}{' '}
              <button type="button" disabled={busy}
                onClick={() => window.confirm(`${action}: ${s.name}?`) && onPick(s)}>
                {action}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MissingTable({ rows, busy, onMark }: { rows: MissingEventItem[]; busy: boolean; onMark: (item: MissingEventItem) => void }) {
  return (
    <div className="ratings-review__scroll">
      <table className="report-table">
        <thead>
          <tr>
            <th>Row</th>
            <th>Why</th>
            <th>{rows[0].reviewedAt ? 'Reviewed' : 'Website'}</th>
            <th><span className="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i.id}>
              <td>{i.title}<span className="ratings-review__sub">{i.upcoming ? 'upcoming' : 'played'}</span></td>
              <td>{i.reason}</td>
              <td>{i.reviewedAt ? `${i.reviewedBy}` : i.opponentHost ?? '—'}</td>
              <td>
                <button type="button" className="link-btn" disabled={busy}
                  aria-label={`${i.reviewedAt ? 'Put back' : 'Mark reviewed'}: ${i.title}`} onClick={() => onMark(i)}>
                  {i.reviewedAt ? 'Put back' : 'Mark reviewed'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
