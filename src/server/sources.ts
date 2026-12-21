// Everything the brief reads. Add sources here.
import type { Tag } from './filter.ts';

export type Category = 'Brandy' | 'Whiskey' | 'Agave' | 'Sake & Shochu' | 'Other spirits';
export const CATEGORIES: Category[] = ['Brandy', 'Whiskey', 'Agave', 'Sake & Shochu', 'Other spirits'];

export const SUBREDDITS: { name: string; category: Category; limit: number }[] = [
  { name: 'Brandy', category: 'Brandy', limit: 50 },
  { name: 'cognac', category: 'Brandy', limit: 50 },
  { name: 'Armagnac', category: 'Brandy', limit: 50 },
  { name: 'calvados', category: 'Brandy', limit: 50 },
  { name: 'bourbon', category: 'Whiskey', limit: 100 }, // busy sub: up to ~60 posts between 10pm and 6am
  { name: 'mezcal', category: 'Agave', limit: 50 },
  { name: 'sake', category: 'Sake & Shochu', limit: 50 },
  { name: 'shochu', category: 'Sake & Shochu', limit: 50 },
  { name: 'rum', category: 'Other spirits', limit: 100 },
];

export type WebSource =
  | {
      /** RSS or Atom. */
      kind: 'feed';
      name: string;
      url: string;
      /**
       * Fixed category, or 'keywords' to pick one from the title (off-topic items are dropped).
       * With `byKeywords`, the title's keywords win and the fixed category is the fallback.
       */
      category: Category | 'keywords';
      byKeywords?: boolean;
      defaultTag: Tag;
      /** Feed category pattern -> tag, used when the title alone doesn't say. */
      tagByCategory?: [RegExp, Tag][];
      /** Keep only entries with a feed category matching this (for sites that also write about food etc.). */
      onlyCategories?: RegExp;
    }
  | {
      kind: 'sitemap';
      name: string;
      url: string;
      category: Category;
      /** URL path pattern -> tag; URLs matching none are ignored. */
      paths: [RegExp, Tag][];
      /** CSS class of related-article dates to ignore when finding a page's own date. */
      ignoreDateClass?: string;
    };

export const WEB_SOURCES: WebSource[] = [
  {
    kind: 'sitemap',
    name: 'Breaking Bourbon',
    url: 'https://www.breakingbourbon.com/sitemap.xml',
    category: 'Whiskey',
    paths: [
      [/\/review\//, 'review'],
      [/\/bourbon-whiskey-press-releases\//, 'release'],
      [/\/article\//, 'news'],
    ],
    ignoreDateClass: 'text-block-77',
  },
  { kind: 'feed', name: '88 Bamboo', url: 'https://88bamboo.co/blogs/news.atom', category: 'keywords', defaultTag: 'news' },
  { kind: 'feed', name: '88 Bamboo', url: 'https://88bamboo.co/blogs/features.atom', category: 'keywords', defaultTag: 'news' },
  { kind: 'feed', name: '88 Bamboo', url: 'https://88bamboo.co/blogs/sake.atom', category: 'Sake & Shochu', defaultTag: 'review' },
  { kind: 'feed', name: '88 Bamboo', url: 'https://88bamboo.co/blogs/whisky-reviews.atom', category: 'Whiskey', defaultTag: 'review' },
  {
    kind: 'feed',
    name: '88 Bamboo',
    url: 'https://88bamboo.co/blogs/tequila-mezcal-reviews.atom',
    category: 'Agave',
    defaultTag: 'review',
  },
  {
    kind: 'feed',
    name: 'Bourbon Culture',
    url: 'https://thebourbonculture.com/feed/',
    category: 'Whiskey',
    defaultTag: 'news',
    tagByCategory: [[/review/i, 'review']],
  },
  {
    kind: 'feed',
    name: 'Amongst the Whiskey',
    url: 'https://www.amongstthewhiskey.com/blog-feed.xml',
    category: 'Whiskey',
    byKeywords: true,
    defaultTag: 'review',
    tagByCategory: [[/press release/i, 'release']],
  },
  {
    kind: 'feed',
    name: 'Bourbon Veach',
    url: 'https://bourbonveach.com/feed/',
    category: 'Whiskey',
    defaultTag: 'news',
    tagByCategory: [[/tasting notes|whiskey of the month/i, 'review']],
  },
  {
    kind: 'feed',
    name: 'Thirty-One Whiskey',
    url: 'https://www.thirtyonewhiskey.com/feed/',
    category: 'Whiskey',
    byKeywords: true,
    defaultTag: 'review',
    onlyCategories: /spirits|whiske?y|distillery/i, // skips grill gadgets etc.
    tagByCategory: [[/distillery tour/i, 'news']],
  },
  {
    kind: 'feed',
    name: 'Chuck Cowdery',
    url: 'https://chuckcowdery.blogspot.com/feeds/posts/default',
    category: 'Whiskey',
    byKeywords: true,
    defaultTag: 'news',
  },
  {
    kind: 'feed',
    name: 'Phenomenology of Spirits',
    url: 'https://phenomenologyofspirits.com/feed/',
    category: 'Whiskey',
    byKeywords: true,
    defaultTag: 'review',
  },
  {
    kind: 'feed',
    name: 'My Annoying Opinions',
    url: 'https://myannoyingopinions.com/feed/',
    category: 'Whiskey',
    byKeywords: true,
    defaultTag: 'review',
    // Mostly restaurant reviews; keep the drinks posts only.
    onlyCategories: /whisk|scotch|bourbon|\brye\b|single malt|cognac|armagnac|brandy|calvados|\brum\b|tequila|mezcal|sake|shochu/i,
  },
  {
    kind: 'feed',
    name: 'Whiskyfun',
    url: 'https://www.whiskyfun.com/whatsnew.xml',
    category: 'Whiskey',
    byKeywords: true,
    defaultTag: 'review',
  },
  {
    kind: 'feed',
    name: 'WhiskyNotes',
    url: 'https://www.whiskynotes.be/feed/',
    category: 'Whiskey',
    byKeywords: true, // also reviews cognac, armagnac, rum
    defaultTag: 'review',
  },
  {
    kind: 'feed',
    name: "Hors d'Age",
    url: 'https://horsdage.fr/feed/',
    category: 'Brandy', // cognac and armagnac tasting notes
    defaultTag: 'review',
  },
  {
    kind: 'feed',
    name: 'More Drams, Less Drama',
    url: 'https://moredramslessdrama.com/feed/',
    category: 'Whiskey',
    byKeywords: true,
    defaultTag: 'review',
  },
  {
    kind: 'feed',
    name: 'Brandy Reviews',
    url: 'https://brandyreviews.com/feed/',
    category: 'Brandy',
    defaultTag: 'review',
  },
  {
    kind: 'feed',
    name: "Seelbach's",
    url: 'https://seelbachs.com/blogs/news.atom',
    category: 'Whiskey',
    byKeywords: true,
    defaultTag: 'news',
  },
];

// Used for general-interest feeds. Checked in this order; first match wins.
const CATEGORY_KEYWORDS: [Category, RegExp][] = [
  ['Sake & Shochu', /\b(sake|shochu|awamori|nihonshu|junmai|ginjo|daiginjo|umeshu)\b/i],
  ['Agave', /\b(tequila|mezcal|agave|raicilla|sotol|bacanora)\b/i],
  ['Brandy', /\b(cognac|armagnac|calvados|brandy|pisco|grappa|eau[- ]de[- ]vie|applejack)\b/i],
  ['Whiskey', /\b(whiske?y|bourbon|scotch|single malt|rye|kentucky)\b/i],
  ['Other spirits', /\b(rums?|rhums?|cacha[cç]a|gin|vodka|liqueur|amaro|mal[oö]rt|aquavit|akvavit|baijiu)\b/i],
];

/** Category from title keywords. 'Other spirits' only when `other` is set (general news feeds skip it). */
export function categoryFor(title: string, other = false): Category | undefined {
  for (const [cat, re] of CATEGORY_KEYWORDS) if (re.test(title) && (other || cat !== 'Other spirits')) return cat;
  return undefined;
}
