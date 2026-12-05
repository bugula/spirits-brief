// Run with: node test/filter.test.ts  (Node 22.6+ strips the types)
import assert from 'node:assert/strict';
import { classify } from '../src/server/filter.ts';

const cases: [string, string | undefined, string][] = [
  // Real r/cognac titles from the 2026-12-05 test run
  ['Armagnac gift question', undefined, 'drop'],
  ['How much is it worth?', undefined, 'drop'],
  ['AMA, Cognac Dudognon', undefined, 'news'],
  ['Help with comparison.', undefined, 'drop'],
  ["I've never tried a cognac in my life. Which should I start with?", undefined, 'drop'],
  ['What are you imbibing this evening?', undefined, 'drop'],
  ['Beginner Recommendations for Cognac?', undefined, 'drop'],
  ['Tiffon for Tonight', undefined, 'drop'],
  // Typical keepers
  ['Review #14: Pierre Ferrand 1840', undefined, 'review'],
  ['Hine Homage tasting notes', undefined, 'review'],
  ['Roger Groult 8 ans - 88/100', undefined, 'review'],
  ['Château de Laubade announces 1985 vintage release', undefined, 'release'],
  ['Christian Drouin limited edition now available in the US', undefined, 'release'],
  ['EU brandy tariffs: what it means for importers', undefined, 'news'],
  ['Anyone tried the new release from Darroze?', undefined, 'drop'],
  // Flair wins
  ['Paul Marie & Fils', 'Review', 'review'],
  ['Is this any good', 'Question', 'drop'],
];

let failed = 0;
for (const [title, flair, want] of cases) {
  const v = classify(title, flair);
  const got = v.keep ? v.tag : 'drop';
  const ok = got === want;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${got.padEnd(7)} ${title}${flair ? `  [flair: ${flair}]` : ''}`);
}
assert.equal(failed, 0, `${failed} filter case(s) failed`);
console.log('all filter cases pass');
