// Keyword + flair filter. Keeps release announcements, news and reviews;
// drops questions and general chat. Pure function so it can be tested locally.

export type Tag = 'release' | 'news' | 'review';
export type Verdict =
  | { keep: true; tag: Tag }
  | { keep: false; reason: 'question' | 'chat' | 'flair' };

const FLAIR_KEEP: [RegExp, Tag][] = [
  [/review|tasting/i, 'review'],
  [/release|new bottle|announce/i, 'release'],
  [/news|event|\bama\b/i, 'news'],
];
const FLAIR_DROP = /question|help|recommend|discussion|beginner|meme|haul|collection|price|id request/i;

const REVIEW =
  /\b(review(ed|s)?|tasting( notes?)?|tasted|taste[- ]test(s|ing)?|first impressions?|verdict)\b|\b\d{1,2}(\.\d)?\s?\/\s?10\b|\b\d{2}\s?\/\s?100\b/i;
const RELEASE =
  /\b(new release|releas(e|ed|es|ing)|announc\w*|launch\w*|limited (edition|release)|single cask|new bottling|batch\s?#?\d+|coming soon|now available|available now|allocation|pre-?orders?|new drop|dropped|dropping|just (landed|arrived)|first look|new expression)\b/i;
const NEWS =
  /\b(news|ama|acqui(res?|red|sition)|tariffs?|price (increase|hike)s?|interview|awards?|medals?|competition|harvest|distillery|closure|closing|festival|bankrupt\w*|merger|lawsuit)\b/i;

const QUESTION_START =
  /^(which|what|what's|whats|how|where|when|why|who|should|is|are|was|were|any|anyone|can|could|does|do|did|has|have|help|need|looking for|recommend\w*|suggest\w*|beginner|newbie|first time|thoughts on|opinions? on|eli5|wtb|iso)\b/i;
const QUESTION_WORDS =
  /\b(question|worth it|how much|recommendations?|suggestions?|advice|help me|price check|value of|identify)\b/i;

export function classify(title: string, flair?: string): Verdict {
  const t = title.trim();

  if (flair) {
    for (const [re, tag] of FLAIR_KEEP) if (re.test(flair)) return { keep: true, tag };
    if (FLAIR_DROP.test(flair)) return { keep: false, reason: 'flair' };
  }

  const startsAsQuestion = QUESTION_START.test(t);
  if (!startsAsQuestion) {
    if (REVIEW.test(t)) return { keep: true, tag: 'review' };
    if (RELEASE.test(t)) return { keep: true, tag: 'release' };
    if (NEWS.test(t)) return { keep: true, tag: 'news' };
  }

  if (startsAsQuestion || /\?\s*$/.test(t) || QUESTION_WORDS.test(t)) {
    return { keep: false, reason: 'question' };
  }
  return { keep: false, reason: 'chat' };
}
