// SHORT LINKS. Each opens one page. To point them at the next Keiser game, change the
// game id on the KEISER_GAME line, commit and push. Nothing else needs to change.
//
// Always temporary (307): a browser remembers a permanent redirect and would keep
// opening the old game. Capital letters, a slash at the end and anything after ? all
// work without extra lines here. Redirects run before pages, so '/games/keisermbb' never
// reaches the game page, and it can't be a real game: a game id is a UUID.
const KEISER_GAME = 'e8bb0284-be2a-4ce6-b196-a989247db486'; // Florida College at Keiser, Sat Jan 2, 2027, 2 PM ET
const SHORT_LINKS = {
  '/keiser': `/games/${KEISER_GAME}`,
  '/games/keisermbb': `/games/${KEISER_GAME}`,
};

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async redirects() {
    return Object.entries(SHORT_LINKS).map(([source, destination]) => ({ source, destination, permanent: false }));
  },
};

module.exports = nextConfig;
