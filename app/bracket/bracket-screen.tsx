'use client';

// The bracket, or "Page not found" if it is switched off while the page is open. That screen is
// drawn here and not with notFound(): called after the page is up, in the browser, notFound() in
// this version of Next often crashes the whole page ("Application error").
import { useState } from 'react';
import NotFound from '../not-found';
import { NflBracketView } from './nfl-bracket';

export function BracketScreen() {
  const [off, setOff] = useState(false);
  return off ? <NotFound /> : <NflBracketView onOff={() => setOff(true)} />;
}
