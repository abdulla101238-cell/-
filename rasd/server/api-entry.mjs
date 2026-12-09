// Hosted API for كنترول الحد: /api/call, /api/version, /api/ping
// Bundled into netlify/functions/api.mjs by scripts/build-api.mjs (one self-contained file).
import { getStore } from '@netlify/blobs';
import wasm from 'sql.js/dist/sql-wasm.wasm';
import cloud from '../electron/lib/cloud.js';

globalThis.__SQL_WASM__ = wasm;

export default async (req) => cloud.handle(req, { getStore });

export const config = { path: ['/api/*'] };
