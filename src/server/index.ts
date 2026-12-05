import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, getServerPort } from '@devvit/web/server';
import { collect, easternHour, runBrief, type BriefKind } from './brief.ts';

// Hours (US Eastern) when the brief runs. The scheduler ticks hourly in UTC;
// checking the Eastern hour here keeps 6am correct across daylight saving.
const MORNING_HOUR = 6;
const UPDATE_HOURS = [10, 14, 18, 22];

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

async function handle(req: IncomingMessage, res: ServerResponse) {
  // Drain the JSON body; none of these endpoints need its contents.
  for await (const _ of req) void _;
  const path = (req.url ?? '').split('?')[0];

  try {
    switch (path) {
      case '/internal/menu/github-test': {
        try {
          const r = await fetch('https://api.github.com/zen', {
            headers: { 'User-Agent': 'spirits-brief-devvit', Accept: 'application/vnd.github+json' },
          });
          const text = (await r.text()).slice(0, 120);
          console.log(`[spirits-brief] GitHub test: HTTP ${r.status} ${text}`);
          return send(res, 200, toast(`GitHub reachable: HTTP ${r.status}, "${text}"`, r.ok ? 'success' : 'neutral'));
        } catch (e) {
          console.error(`[spirits-brief] GitHub test failed: ${errMsg(e)}`);
          return send(res, 200, toast(`GitHub NOT reachable: ${errMsg(e)}`));
        }
      }

      case '/internal/cron/tick': {
        const hour = easternHour(new Date());
        const kind: BriefKind | undefined =
          hour === MORNING_HOUR ? 'morning' : UPDATE_HOURS.includes(hour) ? 'update' : undefined;
        if (kind) await runBrief(kind);
        return send(res, 200, {});
      }

      case '/internal/menu/post-now': {
        const r = await runBrief('manual');
        return send(res, 200, toast(`Posted brief: ${r.kept} kept, ${r.dropped} filtered out.`, 'success'));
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
