// Store listing watcher: reports products that appear on a store's category page for the
// first time. Each listing's product ids are remembered in data/stores.json; the first
// check of a listing only records what's there (nothing is reported as new).
import { categoryFor, type Category } from '../src/server/sources.ts';
import { decodeEntities } from '../src/server/web.ts';

type Kind = 'woo-html' | 'woo-api' | 'finedrams' | 'bigcommerce' | 'prestashop' | 'shopify' | 'bottlerepublic' | 'cityhive' | 'malternative';

export type StoreListing = {
  store: string;
  label: string;
  /** Fixed category, or 'keywords' to pick one from the product name. */
  category: Category | 'keywords';
  kind: Kind;
  /** Page to read, sorted newest first where the store allows it. */
  url: string;
  /** Link shown on the site; defaults to url. */
  link?: string;
  /** Keep only products whose name (Shopify: also type/tags) matches. */
  match?: RegExp;
  /** Drop products whose name (Shopify: also type/tags; City Hive: also subtype) matches. */
  exclude?: RegExp;
  /** Extra pages for listings that can't sort newest first: url with {page}, pages 2..N. */
  morePages?: { url: string; to: number };
  /** Shopify price currency symbol (its product feed has none); default $. */
  currency?: string;
};

const sw = (label: string, category: Category, query: string, path = '/department/spirit/'): StoreListing => ({
  store: 'Saratoga Wine',
  label,
  category,
  kind: 'woo-html',
  url: `https://www.saratogawine.com${path}?${query}&orderby=date`,
  link: `https://www.saratogawine.com${path}?${query}`,
});
const fd = (label: string, category: Category): StoreListing => ({
  store: 'Fine Drams',
  label,
  category,
  kind: 'finedrams',
  url: `https://www.finedrams.com/${label.toLowerCase()}?sort=date-desc`,
  link: `https://www.finedrams.com/${label.toLowerCase()}`,
});
const wa = (label: string): StoreListing => ({
  store: 'Whisky Agents',
  label,
  category: 'Brandy',
  kind: 'shopify',
  currency: '€',
  url: 'https://whiskyagents.com/en/collections/shop',
  link: `https://whiskyagents.com/en/collections/shop?filter.p.m.custom.kategorie=${label}&sort_by=created-descending`,
  match: new RegExp(`\\b${label}\\b`, 'i'),
});
const shop = (store: string, label: string, category: Category, url: string): StoreListing => ({
  store,
  label,
  category,
  kind: 'shopify',
  url,
});
const cellar = (label: string): StoreListing => ({
  store: 'Cellar.com',
  label,
  category: 'Brandy',
  kind: 'shopify',
  url: `https://cellar.com/collections/spirits-${label.toLowerCase()}`,
});
const br = (label: string, category: Category, c: string): StoreListing => ({
  store: 'Bottle Republic',
  label,
  category,
  kind: 'bottlerepublic',
  url: `https://www.bottlerepublic.com/search?d=spirits&c=${c}`,
});
// Gary's groups are loose (its brandy group holds liqueurs, its rum group canned cocktails).
const garys = (label: string, category: Category, group: string, match: RegExp, exclude?: RegExp): StoreListing => ({
  store: "Gary's Wine",
  label,
  category,
  kind: 'cityhive',
  url: `https://garyswine.com/shop/product-groups/${group}`,
  match,
  ...(exclude ? { exclude } : {}),
});
const ott = (label: string, path: string): StoreListing => ({
  store: 'Old Town Tequila',
  label,
  category: 'Agave',
  kind: 'bigcommerce',
  url: `https://www.oldtowntequila.com/${path}/?sort=newest`,
  link: `https://www.oldtowntequila.com/${path}/`,
});

export const STORE_LISTINGS: StoreListing[] = [
  sw('Cognac', 'Brandy', '_varietal=cognac'),
  sw('Calvados', 'Brandy', '_varietal=calvados'),
  sw('Brandy', 'Brandy', '_varietal=brandy'),
  sw('Armagnac', 'Brandy', '_varietal=armagnac'),
  sw('Mezcal', 'Agave', '_varietal=mezcal'),
  sw('Sake', 'Sake & Shochu', '_varietal=sake', '/shop/'),
  {
    // No shochu category; the search can't sort by date, so read its first pages.
    store: 'Saratoga Wine',
    label: 'Shochu',
    category: 'Sake & Shochu',
    kind: 'woo-html',
    url: 'https://www.saratogawine.com/?s=shochu&post_type=product',
    morePages: { url: 'https://www.saratogawine.com/page/{page}/?s=shochu&post_type=product', to: 2 },
    match: /shochu/i,
  },
  { store: 'True Sake', label: 'Sake', category: 'Sake & Shochu', kind: 'shopify', url: 'https://www.truesake.com/collections/all' },
  { store: 'Umami Mart', label: 'Sake', category: 'Sake & Shochu', kind: 'shopify', url: 'https://umamimart.com/collections/sake-and-spirits-sake' },
  { store: 'Umami Mart', label: 'Shochu', category: 'Sake & Shochu', kind: 'shopify', url: 'https://umamimart.com/collections/sake-and-spirits-shochu' },
  wa('Armagnac'),
  wa('Calvados'),
  wa('Cognac'),
  fd('Cognac', 'Brandy'),
  fd('Armagnac', 'Brandy'),
  fd('Brandy', 'Brandy'),
  fd('Calvados', 'Brandy'),
  fd('Marc', 'Brandy'),
  shop("Seelbach's", 'Rum', 'Other spirits', 'https://seelbachs.com/collections/rum'),
  shop("Seelbach's", 'Tequila', 'Agave', 'https://seelbachs.com/collections/tequila'),
  shop("Seelbach's", 'Brandy', 'Brandy', 'https://seelbachs.com/collections/brandy'),
  // No mezcal collection; new mezcal shows up in their new-products collection.
  { ...shop("Seelbach's", 'Mezcal', 'Agave', 'https://seelbachs.com/collections/new-products'), match: /mezcal/i },
  shop('SharedPour', 'Brandy', 'Brandy', 'https://sharedpour.com/collections/brandy'),
  shop('SharedPour', 'Mezcal', 'Agave', 'https://sharedpour.com/collections/mezcal'),
  shop('SharedPour', 'Rum', 'Other spirits', 'https://sharedpour.com/collections/rum'),
  shop('SharedPour', 'Armagnac', 'Brandy', 'https://sharedpour.com/collections/armagnac'),
  {
    store: 'Palate Project',
    label: 'Sake',
    category: 'Sake & Shochu',
    kind: 'shopify',
    url: 'https://palateproject.co/collections/all',
    match: /\bAlcohol\b(?!-Free)/, // product type; skips glassware and merchandise
  },
  {
    store: 'Authentic Spirits',
    label: 'New products',
    category: 'keywords',
    kind: 'woo-api',
    url: 'https://www.authentic-spirits.com/wp-json/wc/store/v1/products?orderby=date&order=desc&per_page=50',
    link: 'https://www.authentic-spirits.com/',
  },
  cellar('Armagnac'),
  cellar('Brandy'),
  cellar('Cognac'),
  ott('Agave spirits', 'agave-spirits'),
  ott('Mezcal', 'mezcal'),
  br('Mezcal', 'Agave', 'mezcal'),
  br('Brandy & Cognac', 'Brandy', 'brandy'),
  br('Rum', 'Other spirits', 'rum'),
  garys('Sake', 'Sake & Shochu', 'sake', /./),
  garys('Rum', 'Other spirits', 'rum', /./, /\brtd\b|cocktail|\bcans?\b|vodka|cream|liq?ueu?r|chata/i),
  garys('Brandy', 'Brandy', 'brandy', /brandy|cognac|armagnac|calvados|pisco|grappa|eau[- ]de[- ]vie|\bmarc\b|applejack|kirsch|slivovitz|rakia|p[aá]linka|\bvsop?\b|\bxo\b|r[eé]my|martell|hennessy|courvoisier/i,
    /liq?ueu?r|peach|apricot|blackberry|flavou?red|truffles?/i),
  shop('Del Mesa Liquor', 'Mezcal', 'Agave', 'https://www.delmesaliquor.com/collections/mezcal'),
  shop('Del Mesa Liquor', 'Rum', 'Other spirits', 'https://www.delmesaliquor.com/collections/rum'),
  shop('Del Mesa Liquor', 'Brandy', 'Brandy', 'https://www.delmesaliquor.com/collections/brandy'),
  shop('Del Mesa Liquor', 'Cognac', 'Brandy', 'https://www.delmesaliquor.com/collections/cognac'),
  shop('Klocke Estate', 'Brandy', 'Brandy', 'https://www.klocke-estate.com/collections/brandy'),
  shop('Hi Proof', 'Mezcal', 'Agave', 'https://www.hiproof.com/collections/mezcal'),
  shop('Hi Proof', 'Cognac/Armagnac/Brandy', 'Brandy', 'https://www.hiproof.com/collections/cognac-armagnac-brandy'),
  shop('Hi Proof', 'Sake', 'Sake & Shochu', 'https://www.hiproof.com/collections/sake-all'),
  shop("Chip's Liquor", 'Mezcal', 'Agave', 'https://chipsliquor.com/collections/mezcal'),
  shop("Chip's Liquor", 'Rum', 'Other spirits', 'https://chipsliquor.com/collections/rum'),
  shop("Chip's Liquor", 'Brandy', 'Brandy', 'https://chipsliquor.com/collections/brandy'),
  shop("Chip's Liquor", 'Cognac', 'Brandy', 'https://chipsliquor.com/collections/cognac'),
  shop("Chip's Liquor", 'Sake', 'Sake & Shochu', 'https://chipsliquor.com/collections/sake-soju'),
  { ...shop('Armagnac.de', 'Armagnac', 'Brandy', 'https://www.armagnac.de/en/collections/armagnac'), currency: '€' },
  { ...shop('Armagnac.de', 'Cognac', 'Brandy', 'https://www.armagnac.de/en/collections/cognac'), currency: '€' },
  { ...shop('Armagnac.de', 'Brandy', 'Brandy', 'https://www.armagnac.de/en/collections/braende'), currency: '€' },
  { ...shop('Armagnac.de', 'Rum', 'Other spirits', 'https://www.armagnac.de/en/collections/rum'), currency: '€' },
  // A brand the user follows: only Swell de Spirits bottles from the whisky collection.
  { ...shop('Armagnac.de', 'Swell de Spirits', 'Whiskey', 'https://www.armagnac.de/en/collections/whisky'), currency: '€', match: /Swell de Spirits/i,
    link: 'https://www.armagnac.de/en/collections/whisky?filter.p.vendor=Swell+de+Spirits' },
  // Producers and small bottlers the user follows: whole stores, newest first where possible.
  { store: 'Swell de Spirits', label: 'All bottles', category: 'keywords', kind: 'shopify', url: 'https://www.swelldespirits.com/en/collections/all', currency: '€',
    link: 'https://www.swelldespirits.com/en' },
  { store: 'Amateur Spirit', label: 'All bottles', category: 'keywords', kind: 'woo-api',
    url: 'https://amateurspirit.com/wp-json/wc/store/v1/products?orderby=date&order=desc&per_page=50', link: 'https://amateurspirit.com/' },
  { store: 'Malternative Belgium', label: 'Latest bottlings', category: 'keywords', kind: 'malternative', url: 'https://www.malternative-belgium.com/?Lng=en' },
];

export type Product = { id: string; name: string; /** Store category, used to file items whose names say nothing. */ type?: string; url: string; image?: string; price?: string; size?: string };

export type StoreItem = Product & {
  store: string;
  listing: string;
  category: Category;
  foundAt: number;
};

const USER_AGENT = 'spirits-brief/1.0 (personal digest; checks a few store pages hourly)';

async function get(url: string, accept = 'text/html'): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: accept }, signal: AbortSignal.timeout(30_000) });
  const body = await res.text();
  if (!res.ok) {
    const why = /Just a moment|Verifying your connection|captcha/i.test(body) ? 'blocked by bot protection' : `HTTP ${res.status}`;
    throw new Error(why);
  }
  if (/<title>Just a moment\.\.\.<\/title>|Verifying your connection/i.test(body)) throw new Error('blocked by bot protection');
  return body;
}

const text = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, ' '));
const abs = (url: string, base: string) => new URL(decodeEntities(url), base).toString();

/** Splits a listing page into product-card chunks starting at each match of `start`. */
function cards(html: string, start: RegExp): RegExpExecArray[] {
  const out: RegExpExecArray[] = [];
  const re = new RegExp(start.source, 'g' + start.flags.replace('g', ''));
  for (let m = re.exec(html); m; m = re.exec(html)) out.push(m);
  return out;
}
function chunk(html: string, ms: RegExpExecArray[], i: number, max = 6000): string {
  const end = i + 1 < ms.length ? ms[i + 1].index : ms[i].index + max;
  return html.slice(ms[i].index, Math.min(end, ms[i].index + max));
}

function parseWooHtml(html: string, base: string): Product[] {
  const ms = cards(html, /<li class="product type-product post-(\d+)/);
  return ms.flatMap((m, i) => {
    const c = chunk(html, ms, i);
    const a = /woocommerce-loop-product__title"><a[^>]*href="([^"]+)"[^>]*>([^<]+)/.exec(c);
    if (!a) return [];
    const img = /<img[^>]*\bsrc="([^"]+\/uploads\/[^"]+)"/.exec(c)?.[1]; // not theme icons
    const price = /woocommerce-Price-amount amount"><bdi>([\s\S]*?)<\/bdi>/.exec(c)?.[1];
    return [{ id: m[1], name: decodeEntities(a[2]), url: abs(a[1], base), ...(img ? { image: abs(img, base) } : {}), ...(price ? { price: text(price) } : {}) }];
  });
}

type WooApiProduct = {
  id: number;
  name: string;
  permalink: string;
  images?: { src: string; thumbnail?: string }[];
  prices?: { price: string; currency_minor_unit: number; currency_symbol: string };
  categories?: { name: string }[];
};
function parseWooApi(json: string): Product[] {
  return (JSON.parse(json) as WooApiProduct[]).map((p) => {
    const img = p.images?.[0]?.thumbnail ?? p.images?.[0]?.src;
    const price = p.prices ? `${p.prices.currency_symbol}${(Number(p.prices.price) / 10 ** p.prices.currency_minor_unit).toFixed(2)}` : undefined;
    const type = p.categories?.map((c) => decodeEntities(c.name)).join(' ');
    return { id: String(p.id), name: decodeEntities(p.name), url: p.permalink, ...(type ? { type } : {}), ...(img ? { image: img } : {}), ...(price ? { price } : {}) };
  });
}

// Malternative Belgium: a home page showing its latest bottlings as product cards.
function parseMalternative(html: string, base: string): Product[] {
  const ms = cards(html, /<a href="([^"]+)" class="product-name"><strong>([^<]+)/);
  return ms.map((m, i) => {
    const before = html.slice(Math.max(0, m.index - 6000), m.index);
    const img = [...before.matchAll(/srcset="([^"]+\/ProductPhotos\/[^"]+?\.jpg)"/g)].pop()?.[1];
    const pr = /class="price price1">\s*([\d.]+),<span class="decimals">(\d+)/.exec(chunk(html, ms, i))?.slice(1);
    return {
      id: m[1],
      name: decodeEntities(m[2].trim()),
      url: abs(m[1], base),
      ...(img ? { image: abs(img, base) } : {}),
      ...(pr ? { price: `€${pr[0]}.${pr[1]}` } : {}),
    };
  });
}

function parseFineDrams(html: string, base: string): Product[] {
  const ms = cards(html, /<li><a class="product" href="([^"]+)"/);
  return ms.flatMap((m, i) => {
    const c = chunk(html, ms, i);
    const name = /<h5 class="name">([^<]+)/.exec(c)?.[1];
    if (!name) return [];
    const extra = /<span class="name_extra">([^<]+)/.exec(c)?.[1];
    const img = /<img[^>]*\bsrc="([^"]+)"/.exec(c)?.[1];
    const price = /<div class="price">([^<]+)/.exec(c)?.[1];
    return [
      {
        id: m[1],
        name: decodeEntities(name) + (extra ? ` (${decodeEntities(extra)})` : ''),
        url: abs(m[1], base),
        ...(img ? { image: abs(img, base) } : {}),
        ...(price ? { price: decodeEntities(price) } : {}),
      },
    ];
  });
}

function parseBigCommerce(html: string, base: string): Product[] {
  const ms = cards(html, /<article class="card\b/);
  return ms.flatMap((m, i) => {
    const c = chunk(html, ms, i);
    const id = /data-product-id="(\d+)"/.exec(c)?.[1];
    const a = /<h4 class="card-title">\s*<a href="([^"]+)"[^>]*>([^<]+)/.exec(c);
    if (!id || !a) return [];
    const src = /<img[^>]*\bsrc="([^"]+)"/.exec(c)?.[1];
    const img = src && !src.includes('ProductDefault') ? src : undefined; // no-photo placeholder
    const price = /data-product-price-without-tax[^>]*>([^<]+)/.exec(c)?.[1];
    return [{ id, name: decodeEntities(a[2]), url: abs(a[1], base), ...(img ? { image: abs(img, base) } : {}), ...(price?.trim() ? { price: price.trim() } : {}) }];
  });
}

function parsePrestaShop(html: string, base: string): Product[] {
  const ms = cards(html, /<article class="product-miniature[^"]*" data-id-product="(\d+)"/);
  const seen = new Set<string>();
  return ms.flatMap((m, i) => {
    if (seen.has(m[1])) return []; // one card per product, not per size
    seen.add(m[1]);
    const c = chunk(html, ms, i);
    const a = /class="h3 product-title">\s*<a href="([^"]+)"[^>]*>([^<]+)/.exec(c);
    if (!a) return [];
    const img = /data-src="([^"]+)"/.exec(c)?.[1];
    const price = /<span class="product-price"[^>]*>([^<]+)/.exec(c)?.[1];
    return [
      {
        id: m[1],
        name: decodeEntities(a[2]),
        url: abs(a[1].replace(/\?id_product_attribute=\d+$/, ''), base),
        ...(img ? { image: abs(img, base) } : {}),
        ...(price ? { price: decodeEntities(price) } : {}),
      },
    ];
  });
}

type ShopifyProduct = {
  id: number;
  title: string;
  handle: string;
  vendor?: string;
  product_type?: string;
  tags?: string[] | string;
  published_at?: string;
  images?: { src: string }[];
  variants?: { price: string; title?: string; available?: boolean }[];
};
// Shopify rate-limits an IP across all its stores, so these requests go one at a time.
let shopifyQueue: Promise<unknown> = Promise.resolve();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function shopifyGet(url: string): Promise<string> {
  const run = shopifyQueue.then(async () => {
    await sleep(1500);
    try {
      return await get(url, 'application/json');
    } catch (e) {
      if (!/HTTP 429/.test((e as Error).message)) throw e;
      await sleep(20_000); // one retry after a pause
      return get(url, 'application/json');
    }
  });
  shopifyQueue = run.catch(() => undefined);
  return run;
}

// Several listings can share one collection (Whisky Agents); fetch it once per run.
const shopifyCache = new Map<string, Promise<ShopifyProduct[]>>();
function shopifyProducts(collectionUrl: string): Promise<ShopifyProduct[]> {
  let p = shopifyCache.get(collectionUrl);
  if (!p) {
    p = (async () => {
      const all: ShopifyProduct[] = [];
      for (let page = 1; page <= 4; page++) {
        const body = JSON.parse(await shopifyGet(`${collectionUrl}/products.json?limit=250&page=${page}`)) as {
          products: ShopifyProduct[];
        };
        all.push(...body.products);
        if (body.products.length < 250) break;
      }
      return all;
    })();
    shopifyCache.set(collectionUrl, p);
  }
  return p;
}

async function readShopify(l: StoreListing): Promise<Product[]> {
  // Keeps a locale prefix such as /en, so links open in the same language.
  const origin = l.url.replace(/\/collections\/.*$/, "");
  const out: Product[] = [];
  {
    for (const p of await shopifyProducts(l.url)) {
      const tags = Array.isArray(p.tags) ? p.tags.join(' ') : (p.tags ?? '');
      const desc = `${p.title} ${p.vendor ?? ''} ${p.product_type ?? ''} ${tags}`;
      if ((l.match && !l.match.test(desc)) || l.exclude?.test(desc)) continue;
      const v = p.variants?.[0];
      const img = p.images?.[0]?.src;
      out.push({
        id: String(p.id),
        name: p.title + (v?.title && v.title !== 'Default Title' ? ` (${v.title})` : ''),
        url: `${origin}/products/${p.handle}`,
        ...(img ? { image: img.replace(/(\.[a-z]+)(\?|$)/i, '_200x$1$2') } : {}),
        ...(v?.price ? { price: `${l.currency ?? '$'}${v.price}` } : {}),
      });
    }
  }
  return out;
}

// Bottle Republic's site is an app over this API; "active-date" is its New Arrivals order.
async function readBottleRepublic(l: StoreListing): Promise<Product[]> {
  const c = new URL(l.url).searchParams.get('c');
  const res = await fetch('https://bottlerepublic-api-316c1851ed6e.herokuapp.com/app/product/list', {
    method: 'POST',
    headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ search: '', orderBy: 'active-date', orderDirection: 'DESC', store: 'somerset', orderType: 'shipping',
      page: 0, limit: 60, department: 'spirits', category: c }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const list = (await res.json()) as { cid: string; name: string; price?: number; size?: string; images?: { small?: string } }[];
  if (!Array.isArray(list)) throw new Error('unexpected response');
  return list.map((p) => ({
    id: p.cid,
    name: p.name,
    url: `https://www.bottlerepublic.com/product/${p.cid}`,
    ...(p.images?.small ? { image: p.images.small } : {}),
    ...(p.price ? { price: `${p.price.toFixed(2)}` } : {}),
    ...(p.size ? { size: p.size } : {}),
  }));
}

// City Hive stores (Gary's Wine) put each page's products in the HTML as encoded JSON, 18 at a time.
type CityHiveProduct = {
  id: string;
  name: string;
  size?: { measure?: string; quantity?: string };
  additional_properties?: { subtype?: string };
  images?: { primary?: { medium?: string } };
  merchants?: { product_options?: { price?: number; product_url?: string }[] }[];
};
async function readCityHive(l: StoreListing): Promise<Product[]> {
  const out = new Map<string, Product>();
  for (let skip = 0; skip < 18 * 20; skip += 18) {
    const html = await get(skip ? `${l.url}?skip=${skip}` : l.url);
    const at = html.indexOf('decodeURIComponent("', html.indexOf('ch-elements.search-results'));
    if (at < 0) {
      if (skip === 0) throw new Error('no product data on the page');
      break;
    }
    const start = at + 'decodeURIComponent("'.length;
    const data = JSON.parse(decodeURIComponent(html.slice(start, html.indexOf('"', start)))) as { products?: CityHiveProduct[] };
    const list = data.products ?? [];
    if (!list.length || list.every((p) => out.has(p.id))) break;
    for (const p of list) {
      const desc = `${p.name} ${p.additional_properties?.subtype ?? ''}`;
      if ((l.match && !l.match.test(p.name)) || l.exclude?.test(desc)) {
        out.set(p.id, { id: p.id, name: '', url: '' }); // remembered, never shown
        continue;
      }
      const o = p.merchants?.[0]?.product_options?.[0];
      const size = p.size?.quantity ? `${p.size.quantity} ${p.size.measure ?? ''}`.trim() : undefined;
      out.set(p.id, {
        id: p.id,
        name: p.name,
        url: o?.product_url?.split('?')[0] ?? l.url,
        ...(p.images?.primary?.medium ? { image: p.images.primary.medium } : {}),
        ...(o?.price ? { price: `${o.price.toFixed(2)}` } : {}),
        ...(size ? { size } : {}),
      });
    }
    if (list.length < 18) break;
  }
  return [...out.values()];
}

export async function readListing(l: StoreListing): Promise<Product[]> {
  switch (l.kind) {
    case 'woo-html': {
      const urls = [l.url];
      for (let n = 2; l.morePages && n <= l.morePages.to; n++) urls.push(l.morePages.url.replace('{page}', String(n)));
      const pages = await Promise.all(urls.map((u, i) => (i === 0 ? get(u) : get(u).catch(() => ''))));
      const all = pages.flatMap((html, i) => parseWooHtml(html, urls[i]));
      const unique = [...new Map(all.map((p) => [p.id, p])).values()];
      return l.match ? unique.filter((p) => l.match!.test(p.name)) : unique;
    }
    case 'woo-api':
      return parseWooApi(await get(l.url, 'application/json'));
    case 'finedrams':
      return parseFineDrams(await get(l.url), l.url);
    case 'bigcommerce':
      return parseBigCommerce(await get(l.url), l.url);
    case 'prestashop':
      return parsePrestaShop(await get(l.url), l.url);
    case 'shopify':
      return readShopify(l);
    case 'bottlerepublic':
      return readBottleRepublic(l);
    case 'cityhive':
      return readCityHive(l);
    case 'malternative':
      return parseMalternative(await get(l.url), l.url);
  }
}

/** Never reported, at any store (the user doesn't want these brands). */
const BLOCKED_BRANDS =
  /\bbacardi\b|\bsailor\s+jerry\b|\bcaptain\s+morgan\b|\bmalibu\b|\bpaul\s+masson\b|\bhennessy\b/i;
/** Canned drinks and multipacks. */
const CANS = /\bcans?\b|\b\d+\s?-?\s?pk\b|\b\d+\s?-?\s?pack\b/i;
export function isUnwanted(p: Product): boolean {
  const s = `${p.name} ${p.size ?? ''}`;
  return !p.name || isMiniature(s) || BLOCKED_BRANDS.test(s) || CANS.test(s);
}

/** Miniatures and samples: 10 cl / 100 ml and under. */
export function isMiniature(name: string): boolean {
  return /\b(?:[1-9]|10)\s?cl\b|\b(?:[1-9]|[1-9]\d|100)\s?ml\b|\bminiatures?\b|\bmini\b|\bsamples?\b/i.test(name);
}

/** Includes the URL, so pointing a listing at a different page starts it fresh instead of flagging everything as new. */
export const listingKey = (l: StoreListing) => `${l.store}|${l.label}|${l.url}`;
const legacyKey = (l: StoreListing) => `${l.store}|${l.label}`; // before URLs were part of the key

export type StoreState = {
  /** Product ids seen per listing; a listing without an entry hasn't been checked yet. */
  seen: Record<string, string[]>;
  items: StoreItem[];
};

/**
 * Checks every listing and returns state with newly listed products added.
 * Products missing from one check are remembered, so a sold-out item that comes back isn't "new".
 */
export async function checkStores(state: StoreState, notes: string[], now = Date.now()): Promise<StoreState> {
  const seen = { ...state.seen };
  const items = [...state.items];
  const results = await Promise.all(
    STORE_LISTINGS.map(async (l) => {
      try {
        return { l, products: await readListing(l) };
      } catch (e) {
        return { l, error: (e as Error).message };
      }
    })
  );
  for (const r of results) {
    const key = listingKey(r.l);
    // One-time move of state saved under the old key (all listings' URLs were current when it was written).
    if (!seen[key] && seen[legacyKey(r.l)]) seen[key] = seen[legacyKey(r.l)];
    delete seen[legacyKey(r.l)];
    if ('error' in r) {
      notes.push(`${r.l.store} (${r.l.label}): ${r.error}`);
      console.error(`store ${key}: ${r.error}`);
      continue;
    }
    // An empty Shopify collection is real (everything sold out); an empty HTML page means the layout changed.
    if (r.products.length === 0 && r.l.kind !== 'shopify') {
      notes.push(`${r.l.store} (${r.l.label}): no products found on the page`);
      console.error(`store ${key}: no products parsed`);
      continue;
    }
    const known = seen[key];
    const fresh = known ? r.products.filter((p) => !known.includes(p.id)) : [];
    for (const p of fresh) {
      if (isUnwanted(p)) continue;
      const category = r.l.category === 'keywords' ? (categoryFor(`${p.name} ${p.type ?? ''}`, true) ?? 'Other spirits') : r.l.category;
      // Same product in two listings of one store (e.g. Authentic Spirits) is reported once.
      if (items.some((i) => i.store === r.l.store && i.id === p.id)) continue;
      items.push({ ...p, store: r.l.store, listing: r.l.label, category, foundAt: now });
    }
    seen[key] = [...new Set([...(known ?? []), ...r.products.map((p) => p.id)])];
    console.log(`store ${key}: ${r.products.length} on page, ${known ? `${fresh.length} new` : 'first check, recorded'}`);
  }
  const cutoff = now - 90 * 86400_000;
  return { seen, items: items.filter((i) => i.foundAt >= cutoff && !BLOCKED_BRANDS.test(i.name)).sort((a, b) => b.foundAt - a.foundAt) };
}
