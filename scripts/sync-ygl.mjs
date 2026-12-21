// Pulls current rental listings from the YouGotListings API and writes data/listings.json.
// Needs the YGL_API_KEY environment variable (stored as a GitHub Actions secret).
// Optional: YGL_API_URL to override the endpoint; YGL_XML_FILE to parse a local file instead (for testing).
import { writeFile, readFile } from 'node:fs/promises';

const KEY = process.env.YGL_API_KEY;
const ENDPOINTS = process.env.YGL_API_URL
  ? [process.env.YGL_API_URL]
  : ['https://api.ygl.is/rentals/search.php', 'https://www.yougotlistings.com/api/rentals/search.php'];
const PAGE_SIZE = 50;

// Minimal XML reader: returns the inner text of every <tag>…</tag> in a block.
const unescape = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').trim();
const blocks = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g'))].map(m => m[1]);
const field = (xml, ...tags) => {
  for (const t of tags) {
    const m = xml.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`));
    if (m) return unescape(m[1]);
  }
  return '';
};

// YGL dates come as MM/DD/YYYY; store as YYYY-MM-DD to match the page's date fields.
const isoDate = s => {
  const m = String(s).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : (/^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '');
};

const STATUS = { ONMARKET: 'Active', ON_MARKET: 'Active', ACTIVE: 'Active', APP: 'Applied', PENDING: 'Applied',
  OFFMARKET: 'Off market', OFF_MARKET: 'Off market', RENTED: 'Leased / Sold', LEASED: 'Leased / Sold' };

export function parseListings(xml) {
  return blocks(xml, 'Listing').map(l => {
    const street = [field(l, 'StreetNumber'), field(l, 'StreetName')].filter(Boolean).join(' ') || field(l, 'Address', 'StreetAddress');
    const raw = field(l, 'Status').toUpperCase().replace(/\s+/g, '_');
    const photo = field(blocks(l, 'Photos')[0] || '', 'Photo');
    return {
      yglId: field(l, 'ID', 'ListingID'),
      address: street,
      unit: field(l, 'Unit'),
      area: field(l, 'Neighborhood') || field(l, 'City'),
      city: field(l, 'City'),
      price: field(l, 'Price', 'Rent'),
      beds: field(l, 'Beds', 'Bedrooms'),
      baths: field(l, 'Baths', 'Bathrooms'),
      available: isoDate(field(l, 'AvailableDate', 'Available')),
      status: STATUS[raw] || (raw ? 'Active' : 'Active'),
      rawStatus: field(l, 'Status'),
      photo,
      updated: field(l, 'UpdateDate', 'LastUpdated'),
    };
  }).filter(l => l.yglId);
}

async function fetchAll() {
  let lastErr;
  for (const base of ENDPOINTS) {
    try {
      const all = [];
      for (let page = 1; page <= 100; page++) {
        const url = `${base}?key=${encodeURIComponent(KEY)}&page_count=${PAGE_SIZE}&page_index=${page}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} from ${base}`);
        const xml = await res.text();
        const code = (xml.match(/responseCode="(\d+)"/) || [])[1];
        if (code && code !== '300') throw new Error(`YGL responseCode ${code}: ${field(xml, 'Error', 'Message') || 'see API docs'}`);
        const items = parseListings(xml);
        all.push(...items);
        const pages = Number((xml.match(/<Listings[^>]*\bpageCount="(\d+)"/) || [])[1] || 0);
        if (items.length < PAGE_SIZE || (pages && page >= pages)) break;
      }
      return all;
    } catch (e) { lastErr = e; console.warn(`Failed with ${base}: ${e.message}`); }
  }
  throw lastErr;
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  let listings;
  if (process.env.YGL_XML_FILE) listings = parseListings(await readFile(process.env.YGL_XML_FILE, 'utf8'));
  else {
    if (!KEY) { console.error('YGL_API_KEY is not set. Add it as a repository secret.'); process.exit(1); }
    listings = await fetchAll();
  }
  const out = { syncedAt: new Date().toISOString(), source: 'YouGotListings', count: listings.length, listings };
  await writeFile(new URL('../data/listings.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
  console.log(`Wrote ${listings.length} listings.`);
}
