#!/usr/bin/env node
/**
 * Builds the static Premier League snapshot under public/data/pl/.
 *
 *   node --import tsx scripts/fetch-pl-stats.mjs
 *
 * - The PitchAPI key is read ONLY from the PITCHAPI_KEY environment variable.
 *   It is sent as a request header and is never printed, written to disk or
 *   placed in any output file.
 * - Raw per-match responses are cached in PL_CACHE_DIR (default .cache/pitchapi,
 *   persisted between CI runs with actions/cache), so only new matches cost requests.
 * - Without a key the script still rebuilds the snapshot from whatever is cached,
 *   and exits 0 with nothing written when there is no cache either.
 */
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { aggregatePlayers, matchPlayers } from '../src/utils/statsData.ts';
import { METRICS } from '../src/utils/statsMetrics.ts';

const API = 'https://api.pitchapi.dev';
const KEY = (process.env.PITCHAPI_KEY ?? '').trim();
const CACHE = path.resolve(process.env.PL_CACHE_DIR ?? '.cache/pitchapi');
const OUT = path.resolve(process.env.PL_OUT_DIR ?? 'public/data/pl');
const SEASON_COUNT = Math.max(1, Number(process.env.PL_SEASON_COUNT ?? 2)); // current + previous
const MAX_REQUESTS = Number(process.env.PL_MAX_REQUESTS ?? 4000); // daily quota is 15,000
const SPACING_MS = Number(process.env.PL_REQUEST_SPACING_MS ?? 220); // ≈270/min, limit is 600/min
const RETRY_UNAVAILABLE_DAYS = 14; // provider analytics can land a day or two after full time
const ENDPOINTS = { players:'players', advanced:'advanced/players', lineups:'lineups', shots:'shots', momentum:'momentum', network:'advanced/network' };

const log = (...args) => console.log('[pl-stats]', ...args);
const slug = season => season.replace('/', '-');
const seasonLabel = season => /^\d{4}\/\d{4}$/.test(season) ? `${season.slice(0, 4)}/${season.slice(7)}` : season;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function readJson(file) { try { return JSON.parse(await readFile(file, 'utf8')); } catch { return null; } }
async function writeJson(file, value) { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, JSON.stringify(value)); }

let requests = 0, nextSlot = 0;
class Unavailable extends Error {}
class BudgetSpent extends Error {}
async function api(apiPath) {
  if (!KEY) throw new Error('no key');
  for (let attempt = 0; ; attempt++) {
    if (requests >= MAX_REQUESTS) throw new BudgetSpent(`request budget of ${MAX_REQUESTS} reached`);
    // Reserve a start slot: request starts are spaced SPACING_MS apart even when several are in flight.
    const slot = Math.max(Date.now(), nextSlot); nextSlot = slot + SPACING_MS; requests++;
    if (slot > Date.now()) await sleep(slot - Date.now());
    let response;
    try {
      response = await fetch(API + apiPath, { headers: { 'X-API-KEY': KEY, Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(30000) });
    } catch (error) {
      if (attempt < 3) { log(`retry ${apiPath}: ${error.cause?.code ?? error.name}`); await sleep(2000 * 2 ** attempt); continue; }
      throw new Error(`${apiPath}: network error (${error.name})`);
    }
    if (response.ok) {
      const body = await response.json();
      if (!body || !Object.hasOwn(body, 'data')) throw new Error(`${apiPath}: unexpected response`);
      return body.data;
    }
    let code; try { code = (await response.json())?.error?.code; } catch {}
    if (response.status === 404 || code === 'ANALYTICS_UNAVAILABLE') throw new Unavailable(`${apiPath}: ${code ?? 404}`);
    if (response.status === 401 || response.status === 403) throw new Error(`PitchAPI rejected the key (HTTP ${response.status}). Check the PITCHAPI_KEY secret.`);
    if ((response.status === 429 || response.status >= 500) && attempt < 4) {
      const retryAfter = Number(response.headers.get('retry-after'));
      log(`retry ${apiPath}: HTTP ${response.status}${retryAfter ? `, retry-after ${retryAfter}s` : ''}`);
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 5000 * 2 ** attempt); continue;
    }
    throw new Error(`${apiPath}: HTTP ${response.status}${code ? ` ${code}` : ''}`);
  }
}

/** Fetch the endpoints this cached match still needs. Returns true when something changed. */
async function refreshMatch(match, file) {
  const cached = (await readJson(file)) ?? { id: match.id };
  const ageDays = (Date.now() - Date.parse(match.time_utc ?? match.date)) / 86_400_000;
  let changed = false, budget = null;
  const due = Object.entries(ENDPOINTS).filter(([name]) => {
    const entry = cached[name];
    return entry === undefined || (entry?.unavailable && ageDays <= RETRY_UNAVAILABLE_DAYS && Date.now() - Date.parse(entry.checkedAt) > 18 * 3600_000);
  });
  // A match's endpoints go out together (≤ 6 in flight); the slot spacing keeps the overall rate down.
  await Promise.all(due.map(async ([name, endpoint]) => {
    try { cached[name] = { data: await api(`/v1/matches/${match.id}/${endpoint}`) }; changed = true; }
    catch (error) {
      if (error instanceof Unavailable) { cached[name] = { unavailable: true, checkedAt: new Date().toISOString() }; changed = true; }
      else if (error instanceof BudgetSpent) budget = error;
      else log(`warning: ${error.message}`); // transient: leave missing, retry next run
    }
  }));
  if (budget) { if (changed) await writeJson(file, cached); throw budget; }
  if (changed) { cached.fetchedAt = new Date().toISOString(); await writeJson(file, cached); }
  return changed;
}

const round = value => value === null ? null : Math.round(value * 1e4) / 1e4;
const team = t => ({ id: t.id, name: t.name, image_url: t.image_url });

async function buildSeason(league, season) {
  const dir = path.join(CACHE, slug(season));
  const index = await readJson(path.join(dir, 'index.json'));
  if (!index) return null;
  const finished = [...new Map(index.matches.filter(m => m.status === 'finished').map(m => [m.id, m])).values()].sort((a, b) => (a.time_utc ?? a.date).localeCompare(b.time_utc ?? b.date));
  const rows = [], matchIndex = [], outDir = path.join(OUT, slug(season));
  await rm(path.join(outDir, 'matches'), { recursive: true, force: true });
  for (const match of finished) {
    const raw = await readJson(path.join(dir, `${match.id}.json`));
    const data = name => raw?.[name]?.data ?? null;
    const summary = { id: match.id, date: match.date, time_utc: match.time_utc, home_team: team(match.home_team), away_team: team(match.away_team), score_home: match.score_home ?? null, score_away: match.score_away ?? null,
      has: Object.fromEntries(Object.keys(ENDPOINTS).map(k => [k, data(k) !== null])) };
    matchIndex.push(summary);
    if (!data('players')) continue;
    try { rows.push(matchPlayers(match, data('players'), data('advanced'), data('lineups'), data('shots'))); }
    catch (error) { log(`warning: skipped ${match.id} (${error.message})`); }
    // Phase 2 (Match Centre) bundle: everything needed to draw one match without an API call.
    if (data('shots') || data('momentum') || data('network') || data('lineups'))
      await writeJson(path.join(outDir, 'matches', `${match.id}.json`), { match: summary, shots: data('shots'), momentum: data('momentum'), network: data('network'), lineups: data('lineups') });
  }
  const players = aggregatePlayers(rows).map(p => ({ ...p, metrics: Object.fromEntries(Object.entries(p.metrics).map(([k, v]) => [k, round(v)])) }))
    .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
  const updatedAt = index.fetchedAt ?? new Date().toISOString();
  const dataset = { version: 1, source: 'PitchAPI', season, updatedAt, matches: rows.length, players,
    matchList: finished.map(m => ({ id: m.id, date: m.date, status: m.status, home_team: { id: m.home_team.id, name: m.home_team.name }, away_team: { id: m.away_team.id, name: m.away_team.name } })),
    snapshot: { competition: league.name, seasonLabel: seasonLabel(season) } };
  await writeJson(path.join(outDir, 'players.json'), dataset);
  await writeJson(path.join(outDir, 'matches.json'), { season, updatedAt, matches: matchIndex });
  const coverage = METRICS.map(m => `${m.short} ${players.filter(p => p.metrics[m.key] !== null).length}`).join(', ');
  log(`${season}: ${players.length} players from ${rows.length}/${finished.length} finished matches. Non-null players per metric: ${coverage}`);
  return { dataset, entry: { season, label: seasonLabel(season), slug: slug(season), matches: rows.length, players: players.length, updatedAt } };
}

async function main() {
  await mkdir(CACHE, { recursive: true });
  let league = await readJson(path.join(CACHE, 'league.json'));
  const warn = message => console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : ''}[pl-stats] ${message}`);
  // A provider outage or a bad key must not block deploys: warn, then build from the cache.
  if (KEY) try {
    const { leagues } = await api('/v1/leagues');
    const found = leagues?.find(l => l.name === 'Premier League' && l.country_code === 'ENG');
    if (!found) throw new Error('Premier League (ENG) not found in /v1/leagues.');
    league = { id: found.id, name: found.name, country_code: found.country_code, seasons: [...found.seasons].sort() };
    await writeJson(path.join(CACHE, 'league.json'), league);
  } catch (error) { warn(`fetch skipped: ${error.message}`); }
  else log(league ? 'PITCHAPI_KEY not set: rebuilding the snapshot from the cache only.' : 'PITCHAPI_KEY not set and no cache: skipping. The site will fall back to demo data.');
  if (!league) return;
  const seasons = league.seasons.slice(-SEASON_COUNT);

  if (KEY) {
    try {
      for (const season of [...seasons].reverse()) { // newest first, so the current season wins any budget squeeze
        const dir = path.join(CACHE, slug(season)), indexFile = path.join(dir, 'index.json');
        let index = await readJson(indexFile);
        const complete = index && season !== seasons.at(-1) && index.matches.length >= 380 && index.matches.every(m => m.status === 'finished');
        if (!complete) {
          try {
            const data = await api(`/v1/leagues/${league.id}/matches?season=${encodeURIComponent(season)}`);
            if (!Array.isArray(data?.matches)) throw new Error('unexpected match-list format');
            index = { season, fetchedAt: new Date().toISOString(), matches: data.matches };
            await writeJson(indexFile, index);
          } catch (error) { if (error instanceof BudgetSpent) throw error; log(`warning: ${season} match list: ${error.message}${index ? ' (using cached list)' : ''}`); }
        }
        if (!index) continue;
        const finished = index.matches.filter(m => m.status === 'finished');
        let updated = 0;
        for (const match of finished) if (await refreshMatch(match, path.join(dir, `${match.id}.json`))) updated++;
        log(`${season}: ${finished.length} finished matches, ${updated} fetched or refreshed.`);
      }
    } catch (error) { if (error instanceof BudgetSpent) log(`${error.message}; the rest continues on the next run.`); else warn(`fetch stopped early: ${error.message}`); }
  }

  const built = [];
  for (const season of seasons) { const result = await buildSeason(league, season); if (result) built.push(result); }
  if (!built.length) { log('nothing cached yet: no snapshot written.'); return; }
  // Remove stale season folders that are no longer published.
  if (existsSync(OUT)) for (const name of await readdir(OUT)) if (/^\d{4}-\d{4}$/.test(name) && !built.some(b => b.entry.slug === name)) await rm(path.join(OUT, name), { recursive: true, force: true });
  const latest = built.at(-1);
  await writeJson(path.join(OUT, 'players.json'), latest.dataset);
  await writeJson(path.join(OUT, 'index.json'), { updatedAt: new Date().toISOString(), competition: league.name, latest: latest.entry.slug, seasons: built.map(b => b.entry).reverse(), attribution: 'Data: PitchAPI (pitchapi.dev)' });
  log(`done. ${requests} API requests this run. Snapshot written to ${path.relative(process.cwd(), OUT)}/`);
}

main().catch(error => {
  // Messages never include the key: only paths, status codes and provider error codes.
  console.error('[pl-stats] failed:', error.message);
  process.exit(1);
});
