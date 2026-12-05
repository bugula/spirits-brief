# Spirits Brief

A personal digest of releases, news and reviews for brandy, whiskey, agave, sake and shochu.

- **Site:** GitHub Pages, rebuilt hourly by `.github/workflows/site.yml`.
- **Websites:** Breaking Bourbon (sitemap) and 88 Bamboo (Atom feeds), read directly by the site job.
- **Reddit:** r/Brandy, r/cognac, r/Armagnac, r/calvados, r/bourbon, r/mezcal, r/sake, r/shochu,
  read by a Devvit app (Reddit blocks reading from cloud servers, so the GitHub job can't read Reddit itself).

## Layout

| Path | What |
|---|---|
| `src/server/sources.ts` | Every source: subreddits, websites, categories. Add sources here. |
| `src/server/filter.ts` | Keyword and flair rules: keep releases, news and reviews; drop questions and chat. |
| `src/server/web.ts` | Website readers (Atom feeds, sitemaps). Plain Node, no Devvit imports. |
| `src/server/brief.ts`, `index.ts` | The Devvit app: reads subreddits, posts digests to r/bugulaSpiritsBrief. |
| `scripts/build-site.ts`, `render.ts` | The site build: merges sources into `data/items.json`, renders `_site/index.html`. |
| `data/items.json` | Everything collected (90 days), committed by the site job. |
| `data/reddit-items.json` | Reddit items written by the Devvit app (once connected). |

## Devvit app

Schedule (US Eastern, follows daylight saving): 6 AM brief, updates at 10 AM, 2 PM, 6 PM and 10 PM
when something new turned up. Moderator menu items on r/bugulaSpiritsBrief: post now, preview filter,
test GitHub connection.

```powershell
npm install
npm run dev              # playtest on r/bugulaSpiritsBrief (rebuilds on save)
npm run upload           # publish a version that keeps running without your PC
```

## Site

```powershell
node scripts/build-site.ts    # collect + render into _site/
node scripts/serve.mjs        # preview at http://localhost:4173
```

## Checks

```powershell
npm run typecheck
npm run test:filter
node test/web.live.ts         # website readers against the live sites
```
