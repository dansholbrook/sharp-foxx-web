// /t/<code> -- THE SHORT LINK behind a tracked QR code. Remembers the code (track.ts), then
// sends the visitor to the page it was made for.
//   * The FIRST code wins: sf_src is never replaced while it lasts (30 days).
//   * A member's invite link is also remembered as one (sf_inv), by the same rule.
//   * Never a dead end: an unknown code, the switch off or the API down all open the home page.
//   * A turned-off code still opens its page and sets nothing.
// ?mark=1 is the gym sign page (/g/<code>) asking for the same cookies without going anywhere.
import { NextRequest } from 'next/server';
import { resolveTrackedCode } from '../../api';
import { cookieDomain, HIT_COOKIE, INVITE_COOKIE, SOURCE_COOKIE, SOURCE_DAYS } from '../../track';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: { code: string } }) {
  const to = await resolveTrackedCode(params.code);
  const mark = req.nextUrl.searchParams.has('mark');
  // A relative address: behind the host's proxy this server doesn't know its own public name.
  const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  if (!mark) headers.set('Location', to?.path ?? '/');
  if (to?.counts) {
    const secure = req.headers.get('x-forwarded-proto') === 'https' ? '; Secure' : '';
    const rest = `; Path=/; SameSite=Lax${cookieDomain(req.headers.get('host'))}${secure}`;
    if (!req.cookies.get(SOURCE_COOKIE)) headers.append('Set-Cookie', `${SOURCE_COOKIE}=${to.code}; Max-Age=${SOURCE_DAYS * 86400}${rest}`);
    if (to.invite && !req.cookies.get(INVITE_COOKIE)) headers.append('Set-Cookie', `${INVITE_COOKIE}=${to.code}; Max-Age=${SOURCE_DAYS * 86400}${rest}`);
    headers.append('Set-Cookie', `${HIT_COOKIE}=${to.code}; Max-Age=300${rest}`);
  }
  return new Response(null, { status: mark ? 204 : 302, headers });
}
