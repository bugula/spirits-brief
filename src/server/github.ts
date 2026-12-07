// Writes the app's kept Reddit items into the GitHub repo that builds the site.
import { settings } from '@devvit/web/server';
import { readItems } from './brief.ts';

const REPO = 'bugula/spirits-brief';
const PATH = 'data/reddit-items.json';
const BRANCH = 'main';
const WINDOW_MS = 7 * 86400_000; // the site keeps its own longer history

const api = `https://api.github.com/repos/${REPO}/contents/${PATH}`;

export async function pushRedditItems(): Promise<{ pushed: boolean; count: number; reason?: string }> {
  const token = await settings.get<string>('githubToken');
  if (!token) return { pushed: false, count: 0, reason: 'githubToken setting is not set' };

  const items = await readItems(Date.now() - WINDOW_MS);
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'spirits-brief-devvit',
  };

  // The current file's sha is required to update it, and lets us skip no-op writes.
  let sha: string | undefined;
  let current: string | undefined;
  const existing = await fetch(`${api}?ref=${BRANCH}`, { headers });
  if (existing.ok) {
    const body = (await existing.json()) as { sha: string; content: string };
    sha = body.sha;
    current = Buffer.from(body.content, 'base64').toString('utf8');
  } else if (existing.status !== 404) {
    throw new Error(`GitHub read failed: HTTP ${existing.status} ${(await existing.text()).slice(0, 200)}`);
  }

  // Compare items only: updatedAt changes every run.
  const itemsJson = JSON.stringify(items, null, 1);
  if (current) {
    try {
      if (JSON.stringify((JSON.parse(current) as { items: unknown }).items, null, 1) === itemsJson) {
        // Nothing new, but the site still needs its hourly check: GitHub's own schedule
        // runs only every few hours. Ask for a run; if the token can't, the write below
        // (updatedAt changes) triggers one instead.
        const run = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/site.yml/dispatches`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ref: BRANCH }),
        });
        if (run.ok) return { pushed: false, count: items.length, reason: 'no new items; site check started' };
      }
    } catch {
      // malformed file: overwrite it
    }
  }

  const content = JSON.stringify({ updatedAt: Date.now(), items }, null, 1) + '\n';
  const put = await fetch(api, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: `Reddit items: ${items.length} in the last 7 days`,
      content: Buffer.from(content, 'utf8').toString('base64'),
      branch: BRANCH,
      ...(sha ? { sha } : {}),
    }),
  });
  if (!put.ok) throw new Error(`GitHub write failed: HTTP ${put.status} ${(await put.text()).slice(0, 200)}`);
  return { pushed: true, count: items.length };
}
