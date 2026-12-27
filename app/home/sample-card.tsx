// THE SAMPLE CARD on the logged-out home page (2026-12-27). Static, and every square is
// a real college square from the API's library (sharp-foxx-api
// src/modules/arena/bingo/square-library.ts) at its college threshold, worded for the
// page; the id beside each is the library id. 5x5 with the centre free, as a real
// card is (generate-card.ts).
//
// NO TWO SQUARES CONTRADICT: at most one square from each EXCLUSIONS set (T1/T2,
// T3/T4/T5, T21/T22, P1/P2, T6/T7, P3/P14), and T21 ("home team leads at the half")
// is left out so "Home team wins" and "Team behind at the half wins" are never joined
// by a third square that makes the trio impossible. Overtime (T11) is withheld from
// real cards, so it is not here either.
//
// THE CAPTION IS "Yours may look different", NOT "every fan gets a different one":
// a card is seeded by fan and game (issueSeed), nothing guarantees two fans differ,
// and real college cards also carry fixed corner squares this sample does not show.
// When the library changes a threshold, change it here.

const SQUARES: ReadonlyArray<readonly [string, string]> = [
  ['T1', 'Home team wins'], ['T12', 'A team makes 10 threes'], ['P1', 'A player scores 25'], ['T3', 'Decided by 3 or fewer'], ['T25', 'A team gets 10 steals'],
  ['P5', 'A player gets 10 rebounds'], ['T9', 'Both teams score 65'], ['T19', 'Both teams commit 14 fouls'], ['T26', 'A team blocks 8 shots'], ['T16', 'A team commits 12 turnovers'],
  ['T6', '150 or more total points'], ['P10', 'A player fouls out'], ['FREE', 'Free'], ['T17', 'A team gets 14 assists'], ['P3', 'A player gets a double-double'],
  ['T20', 'A team scores 50 in a half'], ['P7', 'A player makes 5 threes'], ['T14', 'A team shoots 45% or better'], ['T23', 'Team behind at the half wins'], ['P6', 'A player gets 7 assists'],
  ['T29', 'Both teams make 7 threes'], ['P8', 'A player blocks 3 shots'], ['T24', 'A team attempts 25 free throws'], ['P9', 'A player gets 4 steals'], ['T27', 'A team grabs 15 offensive rebounds'],
];

export function SampleCard() {
  return (
    <figure className="pubhome-card">
      <table className="pubhome-card-grid">
        <caption className="sr-only">Sample Square Bingo card, 5 by 5, centre square free</caption>
        <thead>
          <tr>{['B', 'I', 'N', 'G', 'O'].map((l) => <th key={l} scope="col" className="pubhome-card-letter">{l}</th>)}</tr>
        </thead>
        <tbody>
          {[0, 1, 2, 3, 4].map((r) => (
            <tr key={r}>
              {SQUARES.slice(r * 5, r * 5 + 5).map(([id, text]) => (
                <td key={id} className={id === 'FREE' ? 'pubhome-card-cell is-free' : 'pubhome-card-cell'}>
                  {id === 'FREE' ? 'FREE' : text}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <figcaption className="pubhome-card-caption">Sample card. Yours may look different.</figcaption>
    </figure>
  );
}
