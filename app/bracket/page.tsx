// /bracket -- the NFL PLAYOFF BRACKET CHALLENGE (2027-01-01), behind NFL_BRACKET_ENABLED on the API
// (off: page not found here too, decided on our server). Open to signed-out visitors, who can fill
// it in and join to save it. /bracket/admin is not checked here: staff see its own "it is off".
import { onlyIf } from '../only-if';
import { BracketScreen } from './bracket-screen';

export const dynamic = 'force-dynamic';

export default async function BracketPage() {
  await onlyIf('/brackets/nfl');
  return <BracketScreen />;
}
