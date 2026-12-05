// Everything the brief reads. Add sources here.
import type { Tag } from './filter.ts';

export type Category = 'Brandy' | 'Whiskey' | 'Agave' | 'Sake & Shochu';
export const CATEGORIES: Category[] = ['Brandy', 'Whiskey', 'Agave', 'Sake & Shochu'];

export const SUBREDDITS: { name: string; category: Category; limit: number }[] = [
  { name: 'Brandy', category: 'Brandy', limit: 50 },
  { name: 'cognac', category: 'Brandy', limit: 50 },
  { name: 'Armagnac', category: 'Brandy', limit: 50 },
  { name: 'calvados', category: 'Brandy', limit: 50 },
  { name: 'bourbon', category: 'Whiskey', limit: 100 }, // busy sub: up to ~60 posts between 10pm and 6am
  { name: 'mezcal', category: 'Agave', limit: 50 },
  { name: 'sake', category: 'Sake & Shochu', limit: 50 },
  { name: 'shochu', category: 'Sake & Shochu', limit: 50 },
];

export type WebSource =
  | {
      kind: 'atom';
      name: string;
      url: string;
      /** Fixed category, or 'keywords' to pick one from the title (off-topic items are dropped). */
      category: Category | 'keywords';
      defaultTag: Tag;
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
  { kind: 'atom', name: '88 Bamboo', url: 'https://88bamboo.co/blogs/news.atom', category: 'keywords', defaultTag: 'news' },
  { kind: 'atom', name: '88 Bamboo', url: 'https://88bamboo.co/blogs/features.atom', category: 'keywords', defaultTag: 'news' },
  { kind: 'atom', name: '88 Bamboo', url: 'https://88bamboo.co/blogs/sake.atom', category: 'Sake & Shochu', defaultTag: 'review' },
  { kind: 'atom', name: '88 Bamboo', url: 'https://88bamboo.co/blogs/whisky-reviews.atom', category: 'Whiskey', defaultTag: 'review' },
  {
    kind: 'atom',
    name: '88 Bamboo',
    url: 'https://88bamboo.co/blogs/tequila-mezcal-reviews.atom',
    category: 'Agave',
    defaultTag: 'review',
  },
];

// Used for general-interest feeds. Checked in this order; first match wins.
const CATEGORY_KEYWORDS: [Category, RegExp][] = [
  ['Sake & Shochu', /\b(sake|shochu|awamori|nihonshu|junmai|ginjo|daiginjo|umeshu)\b/i],
  ['Agave', /\b(tequila|mezcal|agave|raicilla|sotol|bacanora)\b/i],
  ['Brandy', /\b(cognac|armagnac|calvados|brandy|pisco|grappa|eau[- ]de[- ]vie|applejack)\b/i],
  ['Whiskey', /\b(whiske?y|bourbon|scotch|single malt|rye|kentucky)\b/i],
];

export function categoryFor(title: string): Category | undefined {
  for (const [cat, re] of CATEGORY_KEYWORDS) if (re.test(title)) return cat;
  return undefined;
}
