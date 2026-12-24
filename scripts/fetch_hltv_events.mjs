#!/usr/bin/env node
/**
 * fetch_hltv_events.mjs
 * ---------------------
 * Extract the current list of players with at least one map in HLTV's
 * "Majors" or "Big events" statistics filters (the gold/silver event tiers).
 * The result is saved to `.cache/hltv_event_participants.json` for
 * `fetch_hltv_event_players.py` and `build_data.py`.
 *
 * Usage:
 *   node scripts/fetch_hltv_events.mjs --port 9337 --out .cache/hltv_event_participants.json
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

function parseArgs(argv) {
  const args = {
    port: 9333,
    out: '.cache/hltv_event_participants.json',
    startDate: '2012-01-01',
    endDate: new Date().toISOString().slice(0, 10),
    timeout: 180,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (key === '--port') args.port = Number(argv[++i]);
    else if (key === '--out') args.out = argv[++i];
    else if (key === '--start-date') args.startDate = argv[++i];
    else if (key === '--end-date') args.endDate = argv[++i];
    else if (key === '--timeout') args.timeout = Number(argv[++i]);
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const deadline = Date.now() + args.timeout * 1000;

function httpJson(method, pathname) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: args.port, path: pathname, method }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch { reject(new Error(data.slice(0, 200))); }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function waitForDevTools() {
  let lastError;
  while (Date.now() < deadline) {
    try { return await httpJson('GET', '/json/version'); } catch (error) { lastError = error; await sleep(500); }
  }
  throw new Error(`Could not reach Edge debugging port ${args.port}. ${lastError ? lastError.message : ''}`);
}

const version = await waitForDevTools();
const target = await httpJson('PUT', '/json/new?' + encodeURIComponent('about:blank'));
const ws = new WebSocket(target.webSocketDebuggerUrl);
let nextId = 0;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
});
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', () => reject(new Error('WebSocket connection to the Edge target failed.')), { once: true });
});
function send(method, params = {}) {
  return new Promise((resolve) => { const id = ++nextId; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
}
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (response.result?.exceptionDetails) throw new Error(response.result.exceptionDetails.text || 'Browser evaluation failed.');
  return response.result?.result?.value;
}

const base = `https://www.hltv.org/stats/players?startDate=${args.startDate}&endDate=${args.endDate}`;
const sources = [
  { countKey: 'majors', entryKey: 'majorEvent', url: `${base}&matchType=Majors&minMapCount=0` },
  { countKey: 'bigEvents', entryKey: 'bigEvent', url: `${base}&matchType=BigEvents&minMapCount=0` },
];
const mapping = {
  source: {
    majors: `${base}&matchType=Majors&minMapCount=0`,
    bigEvents: `${base}&matchType=BigEvents&minMapCount=0`,
  },
  filters: {
    startDate: args.startDate,
    endDate: args.endDate,
    versions: 'Both',
    minMapCount: 0,
  },
  fetchedAt: new Date().toISOString(),
  counts: {},
  players: {},
};

function metric(cells, index) {
  const value = String(cells[index] ?? '').replace(/,/g, '').replace(/\+/g, '').trim();
  if (!value) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : value;
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  for (const source of sources) {
    await send('Page.navigate', { url: source.url });
    let title = '';
    for (let i = 0; i < 30; i += 1) {
      await sleep(1500);
      title = await evaluate('document.title').catch(() => '');
      if (title && !/just a moment|请稍候|checking/i.test(title)) break;
    }
    if (!title || /just a moment|请稍候|checking/i.test(title)) {
      throw new Error(`HLTV verification did not complete for ${source.url}.`);
    }
    const raw = await evaluate(`(() => {
      const rows = [...document.querySelectorAll('table.player-ratings-table tbody tr')];
      const players = rows.map((row) => {
        const link = row.querySelector('a[href*="/stats/players/"]');
        const href = link ? (link.getAttribute('href') || '') : '';
        const m = href.match(/\\/stats\\/players\\/(\\d+)\\//);
        const cells = [...row.children].map((cell) => cell.textContent.replace(/\\s+/g, ' ').trim());
        return { id: m ? m[1] : null, name: link ? link.textContent.replace(/\\s+/g, ' ').trim() : '', cells };
      }).filter((player) => player.id);
      return JSON.stringify({ title: document.title, rows: rows.length, players });
    })()`);
    const page = JSON.parse(raw);
    if (!page.players || page.players.length === 0) {
      throw new Error(`No ${source.countKey} players were parsed from HLTV.`);
    }
    let added = 0;
    for (const player of page.players) {
      const cells = player.cells || [];
      const entry = mapping.players[player.id] || { name: player.name };
      entry.name = player.name || entry.name;
      entry[source.entryKey] = {
        maps: metric(cells, 2),
        rounds: metric(cells, 3),
        kdDiff: metric(cells, 4),
        kd: metric(cells, 5),
        rating: metric(cells, 6),
      };
      mapping.players[player.id] = entry;
      added += 1;
    }
    mapping.counts[source.countKey] = added;
    console.log(`${source.countKey}: ${added} players (page rows ${page.rows})`);
  }
  mapping.counts.union = Object.keys(mapping.players).length;
  const outPath = path.resolve(args.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(mapping, null, 2) + '\n', 'utf8');
  console.log(`Event participants: ${mapping.counts.union} (Majors ${mapping.counts.majors}, Big events ${mapping.counts.bigEvents})`);
  console.log(`Wrote ${outPath}`);
} finally {
  try { await httpJson('GET', `/json/close/${target.id}`); } catch { /* target may already be closed */ }
  ws.close();
}
