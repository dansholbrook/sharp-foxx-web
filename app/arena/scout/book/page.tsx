// Scout notifications sent before 2026-12-17 link here, and the book is a section of
// /arena/scout, not a page. Without this file /arena/scout/[cardId] reads "book" as a card.
import { redirect } from 'next/navigation';

export default function Page() {
  redirect('/arena/scout');
}
