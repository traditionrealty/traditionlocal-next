// The list Google reads to find every page. Live mode only: the draft preview publishes an empty list.
import { businesses, reviews, posts, profiles, events, byName, isClosed, href, url, IS_PREVIEW, apartmentCommunities, developments } from '../lib/data';
import { stubCountries, countrySlug } from '../lib/destinations';
import { areaPages } from '../lib/helpers';
import { issues } from '../lib/issues';
import { hostsRsvp } from '../lib/rsvp';
import { isEnded } from '../lib/data';

const fixed = ['/', '/food', '/neighborhoods', '/things-to-do', '/videos', '/openings-and-closings', '/newsletters', '/make-it-home', '/find-your-fit', '/new-builds', '/relocation', '/apartments', '/commercial', '/international', '/off-market', '/tradition-realty-group', '/ask-dillon', '/ask-sara', '/destinations', '/portugal', '/local-directory', '/about', '/how-we-review', '/contact', '/privacy', '/disclosures'];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function GET({ site }: { site?: URL }) {
  const origin = site || new URL('https://traditionlocal.com');
  const out = new Set<string>();
  const add = (p: string) => out.add(p.endsWith('/') ? p : p + '/');
  if (!IS_PREVIEW) {
    for (const p of fixed) add(url(p));
    for (const b of businesses()) if (!isClosed(b)) add(href(b));
    for (const r of reviews()) { const b = byName(r.profile); if (!b || !isClosed(b)) add(href(r)); }
    for (const p of profiles.filter((x) => x.type === 'Place' || x.type === 'Subdivision')) if (!isClosed(p)) add(href(p));
    for (const p of areaPages()) add(href(p));
    // Ended events leave the sitemap and live on the archive page. Tradition Local's own events stay.
    for (const e of events()) if (!isEnded(e) || hostsRsvp(e)) add(href(e));
    add(url('/events/archive'));
    for (const p of posts()) add(href(p));
    for (const a of apartmentCommunities) add(url('/apartments/' + a.slug));
    for (const d of developments) add(url('/developments/' + d.slug));
    for (const c of stubCountries) add(url('/destinations/' + countrySlug(c)));
    for (const s of issues) add(url('/newsletters/' + s.slug));
  }
  const rows = [...out].sort().map((p) => '  <url><loc>' + esc(new URL(p, origin).href) + '</loc></url>').join('\n');
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + rows + (rows ? '\n' : '') + '</urlset>\n';
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
}
