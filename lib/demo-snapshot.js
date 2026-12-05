/**
 * Shared DEMO snapshot loader for Vercel serverless handlers.
 * Tries several on-disk layouts (local + includeFiles), then optionally
 * fetches the public static /demo/snapshot.json via VERCEL_URL.
 * Never invents prices; returns null when nothing usable is found.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SNAPSHOT_TTL_MS = 300_000;
const REMOTE_TTL_MS = 300_000;

/** @type {{ snap: object|null, loadedAt: number, pathTried: string[], source: string|null } | null} */
let snapshotCache = null;
/** @type {Promise<object|null> | null} */
let remoteInflight = null;

function snapshotCandidates(cwd) {
  const root = cwd || process.cwd();
  const here = typeof __dirname === 'string' ? __dirname : root;
  const task = typeof process?.cwd === 'function' ? process.cwd() : root;
  return [
    path.join(root, 'site', 'demo', 'snapshot.json'),
    path.join(here, '..', 'site', 'demo', 'snapshot.json'),
    path.join(here, 'site', 'demo', 'snapshot.json'),
    path.join(root, 'demo', 'snapshot.json'),
    path.join(task, 'site', 'demo', 'snapshot.json'),
    path.join(task, 'demo', 'snapshot.json'),
    // Vercel includeFiles sometimes nests relative to the function entry.
    path.join(task, 'api', 'site', 'demo', 'snapshot.json'),
    path.join(here, '..', 'api', 'site', 'demo', 'snapshot.json'),
    path.join(here, '..', '..', 'site', 'demo', 'snapshot.json'),
  ];
}

function readSnapshotFile(candidate) {
  const text = fs.readFileSync(candidate, 'utf8');
  const snap = JSON.parse(text);
  if (!snap || typeof snap !== 'object') return null;
  return snap;
}

function loadSnapshot(cwd) {
  const now = Date.now();
  if (snapshotCache && now - snapshotCache.loadedAt < SNAPSHOT_TTL_MS) return snapshotCache.snap;
  const tried = [];
  let snap = null;
  let source = null;
  for (const candidate of snapshotCandidates(cwd)) {
    tried.push(candidate);
    try {
      if (!fs.existsSync(candidate)) continue;
      snap = readSnapshotFile(candidate);
      if (snap) {
        source = candidate;
        break;
      }
    } catch {
      /* try next path — Vercel serverless cwd often differs from local */
    }
  }
  snapshotCache = { snap, loadedAt: now, pathTried: tried, source };
  return snap;
}

function publicSnapshotUrl(env = process.env) {
  const raw =
    (typeof env.DEMO_SNAPSHOT_URL === 'string' && env.DEMO_SNAPSHOT_URL.trim()) ||
    (typeof env.VERCEL_PROJECT_PRODUCTION_URL === 'string' && env.VERCEL_PROJECT_PRODUCTION_URL.trim()) ||
    (typeof env.VERCEL_URL === 'string' && env.VERCEL_URL.trim()) ||
    '';
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) && /snapshot\.json/i.test(raw)) return raw;
  const host = raw.replace(/^https?:\/\//i, '').replace(/\/$/, '');
  if (!host || /[^\w.-]/.test(host)) return '';
  return `https://${host}/demo/snapshot.json`;
}

async function fetchRemoteSnapshot(env = process.env, fetchImpl = globalThis.fetch) {
  const url = publicSnapshotUrl(env);
  if (!url || typeof fetchImpl !== 'function') return null;
  const res = await fetchImpl(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'MarketDesk-Reborn/demo-snapshot (+https://github.com/wj82011/sixth-form-stocks)',
    },
  });
  if (!res || !res.ok) return null;
  const snap = await res.json();
  if (!snap || typeof snap !== 'object' || (!snap.quotes && !snap.intelligence && !snap.dailyBars)) {
    return null;
  }
  return snap;
}

/**
 * Prefer disk; if missing on this lambda FS, pull the same static snapshot the browser loads.
 * @param {{ cwd?: string, env?: NodeJS.ProcessEnv, fetchImpl?: typeof fetch, forceRemote?: boolean }} [opts]
 */
async function loadSnapshotAsync(opts = {}) {
  const cwd = opts.cwd || process.cwd();
  const env = opts.env || process.env;
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const now = Date.now();
  if (!opts.forceRemote && snapshotCache && snapshotCache.snap && now - snapshotCache.loadedAt < SNAPSHOT_TTL_MS) {
    return snapshotCache.snap;
  }
  // forceRemote skips on-disk candidates so callers can refresh from the public static pack
  // when the lambda only has a thin embedded fallback (Vercel includeFiles miss).
  const local = opts.forceRemote ? null : loadSnapshot(cwd);
  if (local) return local;
  if (remoteInflight) return remoteInflight;
  remoteInflight = (async () => {
    try {
      const remote = await fetchRemoteSnapshot(env, fetchImpl);
      snapshotCache = {
        snap: remote,
        loadedAt: Date.now(),
        pathTried: snapshotCache?.pathTried || [],
        source: remote ? publicSnapshotUrl(env) || 'remote' : null,
      };
      return remote;
    } catch {
      snapshotCache = {
        snap: null,
        loadedAt: Date.now(),
        pathTried: snapshotCache?.pathTried || [],
        source: null,
      };
      return null;
    } finally {
      remoteInflight = null;
    }
  })();
  // Bound how long callers wait for a remote DEMO pack.
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), Math.min(REMOTE_TTL_MS, 4_000)));
  const winner = await Promise.race([remoteInflight, timeout]);
  return winner;
}

function resetDemoSnapshotState() {
  snapshotCache = null;
  remoteInflight = null;
}

function snapshotMeta() {
  return snapshotCache
    ? { source: snapshotCache.source, pathTried: snapshotCache.pathTried?.slice() || [] }
    : { source: null, pathTried: [] };
}

module.exports = {
  SNAPSHOT_TTL_MS,
  snapshotCandidates,
  loadSnapshot,
  loadSnapshotAsync,
  publicSnapshotUrl,
  resetDemoSnapshotState,
  snapshotMeta,
};
