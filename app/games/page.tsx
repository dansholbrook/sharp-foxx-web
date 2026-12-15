'use client';

// /games -- the schedule. The list itself is games-browse.tsx, shared with the
// public home at / until the designed home page replaces it there.
import { GamesBrowse } from './games-browse';

export default function GamesPage() {
  return <GamesBrowse basePath="/games" />;
}
