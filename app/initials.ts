// TWO LETTERS FOR A NAME (2026-12-30): one rule for the squares board's claimed squares
// and the header's avatar circle, so a name never gives two different badges.
// A short badge for a claimed square: two initials from the owner's name, so 100
// cells stay legible at 30px. LETTERS ONLY (2026-12-29): "Dan (admin)" used to give
// "D(" because the second word started with a bracket. Anything in brackets is
// dropped, then the name is split on every non-letter, so digits, punctuation and
// emoji never reach the square. One word gives its first two letters ("Dan" -> "DA"),
// two or more give first and last initials ("Mary Ann Lee" -> "ML"). Falls back to a
// star when no letter is left (an unlinked user, or the just-placed optimistic square
// before its read comes back).
export function initials(name: string | null | undefined): string {
  if (!name) return '★';
  const words = name.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').split(/[^\p{L}]+/u).filter(Boolean);
  if (words.length === 0) return '★';
  if (words.length === 1) return Array.from(words[0]).slice(0, 2).join('').toUpperCase();
  return (Array.from(words[0])[0] + Array.from(words[words.length - 1])[0]).toUpperCase();
}
