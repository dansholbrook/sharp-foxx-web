// / -- THE HOME PAGE. Two of them while the new one is tried out:
//   NEW_HOME_ENABLED on the API   home/new (2027-01-01), drawn here on the server
//   off, or the API can't be read  home/home-page.tsx, the page from before, unchanged
// home/new/home-gate.tsx picks, and sends staff and athletes to their own pages.
import './home/new/home.css';
import { HomeGate } from './home/new/home-gate';
import { readHome } from './home/new/read';
import { SignedOut } from './home/new/sections';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const read = await readHome();
  return <HomeGate read={read}>{read && <SignedOut read={read} />}</HomeGate>;
}
