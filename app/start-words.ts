// What a fan calls the start of a game: football kicks off, hockey starts at puck drop (2027-01-01,
// NHL bingo cards), everything else here keeps "tip-off" as it always read.
export type StartWord = 'kickoff' | 'puck drop' | 'tip-off';
export const startWord = (sport: string | null | undefined): StartWord => (sport === 'football' ? 'kickoff' : sport === 'hockey' ? 'puck drop' : 'tip-off');
// At the front of a line: "Kickoff today at 1:00 PM ET".
export const startWordCap = (sport: string | null | undefined): string => { const w = startWord(sport); return w[0].toUpperCase() + w.slice(1); };
