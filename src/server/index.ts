import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, getServerPort } from '@devvit/web/server';
import { collect, collectAndStore, postDigest } from './brief.ts';
import { pushRedditItems } from './github.ts';

function send(res: ServerResponse, status: number, body: unknown) {
  // Devvit requires an explicit Content-Length on every response.
  const json = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(json) });
  res.end(json);
}

const toast = (text: string, appearance: 'success' | 'neutral' = 'neutral') => ({
  showToast: { text: text.slice(0, 200), appearance },
});

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Collect new posts, then write the last 7 days of kept items to the GitHub repo. */
async function sync(): Promise<string> {
  const c = await collectAndStore();
  const r = await pushRedditItems();
  const msg = r.pushed
    ? `Synced: ${c.kept.length} new, ${r.count} items sent to the site.`
    : `Not sent to the site (${r.reason}); ${c.kept.length} new items stored.`;
  console.log(`[spirits-brief] ${msg}`);
  return msg;
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  // Drain the JSON body; none of these endpoints need its contents.
  for await (const _ of req) void _;
  const path = (req.url ?? '').split('?')[0];

  try {
    switch (path) {
      // Hourly (devvit.json scheduler).
      case '/internal/cron/tick': {
        await sync();
        return send(res, 200, {});
      }

      case '/internal/menu/sync': {
        return send(res, 200, toast(await sync(), 'success'));
      }

      case '/internal/menu/post-now': {
        const r = await postDigest();
        return send(res, 200, toast(`Posted a digest of ${r.kept} items from the last 24 hours.`, 'success'));
      }

      case '/internal/menu/preview': {
        const c = await collect({ markSeen: false, ignoreSeen: true });
        for (const i of c.kept) console.log(`[preview] KEEP ${i.tag.padEnd(7)} ${i.source}  ${i.title}`);
        for (const d of c.dropped) console.log(`[preview] DROP ${d.reason.padEnd(8)} ${d.source}  ${d.title}`);
        for (const e of c.errors) console.log(`[preview] ERROR ${e}`);
        return send(
          res,
          200,
          toast(`Last 48h: ${c.kept.length} would be kept, ${c.dropped.length} filtered. Details in playtest log.`)
        );
      }

      default:
        return send(res, 404, { error: `unknown endpoint ${path}` });
    }
  } catch (e) {
    console.error(`[spirits-brief] ${path} failed: ${errMsg(e)}`);
    if (path.startsWith('/internal/menu/')) return send(res, 200, toast(`Spirits Brief failed: ${errMsg(e)}`));
    return send(res, 500, { error: errMsg(e) });
  }
}

createServer((req, res) => void handle(req, res)).listen(getServerPort());
