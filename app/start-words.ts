// What a fan calls the start of a game: football kicks off, everything else here keeps
// "tip-off" as it always read (2026-12-31, NFL bingo cards).
export const startWord = (sport: string | null | undefined): 'kickoff' | 'tip-off' => (sport === 'football' ? 'kickoff' : 'tip-off');
// At the front of a line: "Kickoff today at 1:00 PM ET".
export const startWordCap = (sport: string | null | undefined): 'Kickoff' | 'Tip-off' => (sport === 'football' ? 'Kickoff' : 'Tip-off');
