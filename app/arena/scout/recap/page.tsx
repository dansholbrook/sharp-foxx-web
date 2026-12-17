// Scout notifications sent before 2026-12-17 link here, and the recap is a section of
// /arena/scout, not a page. Without this file /arena/scout/[cardId] reads "recap" as a card.
import { redirect } from 'next/navigation';

export default function Page() {
  redirect('/arena/scout#scout-recap-h');
}
