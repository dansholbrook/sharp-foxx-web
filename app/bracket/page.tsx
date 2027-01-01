'use client';

// /bracket -- the NFL PLAYOFF BRACKET CHALLENGE (2027-01-01), behind NFL_BRACKET_ENABLED on the API
// (off: 404 here too). Open to signed-out visitors, who can fill it in and join to save it.
import { useState } from 'react';
import { notFound } from 'next/navigation';
import { NflBracketView } from './nfl-bracket';

export default function BracketPage() {
  const [off, setOff] = useState(false);
  if (off) notFound();
  return <NflBracketView onOff={() => setOff(true)} />;
}
