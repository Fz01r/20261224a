#!/usr/bin/env node
/**
 * hltv_session.mjs
 * -----------------
 * Connect to a running Microsoft Edge instance with remote debugging enabled,
 * open the public HLTV players page (letting the visible browser window pass
 * Cloudflare's challenge), and save the resulting cookies + user agent for the
 * Python scraper.
 *
 * No third-party Node packages are required. Node.js 22+ is recommended for
 * the built-in WebSocket client.
 *
 * Usage:
 *   node scripts/hltv_session.mjs --port 9333 --out .cache/hltv_session.json
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

function parseArgs(argv) {
  const args = { port: 9333, out: '.cache/hltv_session.json', timeout: 180 };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (key === '--port') args.port = Number(argv[++i]);
    else if (key === '--out') args.out = argv[++i];
    else if (key === '--timeout') args.timeout = Number(argv[++i]);
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const deadline = Date.now() + args.timeout * 1000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function httpJson(method, pathname) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: args.port, path: pathname, method },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            reject(new Error(`Unexpected response from Edge DevTools: ${data.slice(0, 300)}`));
          }
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

async function waitForDevTools() {
  let lastError;
  while (Date.now() < deadline) {
    try {
      return await httpJson('GET', '/json/version');
    } catch (error) {
      lastError = error;
      await sleep(500);
    }
  }
  throw new Error(
    `Could not reach Edge's remote debugging port ${args.port}. ` +
      `Start Edge with --remote-debugging-port=${args.port}. ${lastError ? lastError.message : ''}`,
  );
}

const version = await waitForDevTools();
const target = await httpJson('PUT', '/json/new?' + encodeURIComponent('about:blank'));
const ws = new WebSocket(target.webSocketDebuggerUrl);
let nextId = 0;
const pending = new Map();

ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
});

await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', () => reject(new Error('WebSocket connection to the Edge target failed.')), { once: true });
});

function send(method, params = {}) {
  return new Promise((resolve) => {
    const id = ++nextId;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (result.result?.exceptionDetails) {
    throw new Error(result.result.exceptionDetails.text || 'Browser evaluation failed.');
  }
  return result.result?.result?.value;
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Storage.enable');
  await send('Page.navigate', { url: 'https://www.hltv.org/players/archive/active' });

  let cookies = [];
  let ua = '';
  let title = '';
  let solved = false;

  while (Date.now() < deadline) {
    await sleep(2000);
    title = await evaluate('document.title').catch(() => '');
    const href = await evaluate('location.href').catch(() => '');
    const cookieResult = await send('Storage.getCookies', {});
    cookies = (cookieResult.result?.cookies || []).filter((cookie) => cookie.domain.includes('hltv.org'));
    const hasClearance = cookies.some((cookie) => cookie.name === 'cf_clearance');
    const looksLikeChallenge =
      /just a moment|请稍候|checking your browser|正在进行安全验证/i.test(title) ||
      /cdn-cgi\/challenge-platform|challenges\.cloudflare\.com/i.test(href || '');
    if (hasClearance && title && !looksLikeChallenge) {
      solved = true;
      ua = await evaluate('navigator.userAgent');
      break;
    }
  }

  if (!solved) {
    throw new Error(
      `HLTV did not finish its verification within ${args.timeout}s (title: "${title || 'unknown'}"). ` +
        'Make sure the Edge window is visible, then run the update again.',
    );
  }

  const outPath = path.resolve(args.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        sourceUrl: 'https://www.hltv.org/players/archive/active',
        userAgent: ua || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0',
        browser: version.Browser || 'Microsoft Edge',
        savedAt: new Date().toISOString(),
        cookies,
      },
      null,
      2,
    ),
    'utf8',
  );
  console.log(`Saved ${cookies.length} HLTV cookies (cf_clearance included) to ${outPath}`);
  console.log(`Browser: ${version.Browser}`);
} finally {
  try {
    await httpJson('GET', `/json/close/${target.id}`);
  } catch {
    // The browser may already be closing; this is not fatal.
  }
  ws.close();
}
