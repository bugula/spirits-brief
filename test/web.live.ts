// Live check of the website readers from this PC: node test/web.live.ts
import { readWebSource } from '../src/server/web.ts';
import { WEB_SOURCES } from '../src/server/sources.ts';

const cutoff = Date.now() - 7 * 86400_000; // a week, to get a useful sample
for (const src of WEB_SOURCES) {
  try {
    const r = await readWebSource(src, cutoff, new Set());
    console.log(`\n== ${src.name}  ${src.url}  kept ${r.items.length}, dropped ${r.dropped.length}`);
    for (const i of r.items) console.log(`  ${i.category.padEnd(13)} ${i.tag.padEnd(7)} ${i.title.slice(0, 90)}`);
    for (const d of r.dropped) console.log(`  DROP ${d.reason}  ${d.title.slice(0, 90)}`);
  } catch (e) {
    console.log(`\n== ${src.name}  ${src.url}  ERROR ${(e as Error).message}`);
  }
}
