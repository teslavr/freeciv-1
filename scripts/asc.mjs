#!/usr/bin/env node
// A small App Store Connect API client. The key comes from ~/.appstoreconnect/freeciv1.json
// ({ keyId, issuerId, keyPath }), which stays outside git.
//   node scripts/asc.mjs GET '/v1/apps?filter[bundleId]=app.freeciv1'
//   node scripts/asc.mjs PATCH /v1/appInfoLocalizations/<id> '{"data": …}'
// As a module: import { api, upload } from './asc.mjs'
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const conf = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.appstoreconnect', 'freeciv1.json'), 'utf8'));
const key = crypto.createPrivateKey(fs.readFileSync(conf.keyPath));
const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
let token = null, tokenUntil = 0;

function jwt() {
  const now = Math.floor(Date.now() / 1000);
  if (token && now < tokenUntil - 60) return token;
  const head = { alg: 'ES256', kid: conf.keyId, typ: 'JWT' }, body = { iss: conf.issuerId, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' };
  const data = `${b64(head)}.${b64(body)}`;
  const sig = crypto.sign('sha256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' });
  token = `${data}.${sig.toString('base64url')}`; tokenUntil = now + 15 * 60;
  return token;
}

export async function api(method, url, body) {
  const full = url.startsWith('http') ? url : `https://api.appstoreconnect.apple.com${url}`;
  for (let tries = 0; ; tries++) {
    const res = await fetch(full, { method, headers: { Authorization: `Bearer ${jwt()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 429 && tries < 5) { await new Promise(r => setTimeout(r, 2000 * (tries + 1))); continue; }
    const text = await res.text();
    const json = text ? JSON.parse(text) : {};
    if (!res.ok) { const e = new Error(`${method} ${url}: ${res.status} ${JSON.stringify(json.errors || json).slice(0, 800)}`); e.status = res.status; e.json = json; throw e; }
    return json;
  }
}

// Every page of a list
export async function all(url) {
  const out = []; let next = url;
  while (next) { const r = await api('GET', next); out.push(...r.data); next = r.links && r.links.next; }
  return out;
}

// Uploads a file to a reserved asset (screenshots, review screenshots): the API hands out upload operations
export async function upload(kind, attrs, rel, file) {
  const bytes = fs.readFileSync(file);
  const made = await api('POST', `/v1/${kind}`, { data: { type: kind, attributes: { fileName: path.basename(file), fileSize: bytes.length, ...attrs }, relationships: rel } });
  for (const op of made.data.attributes.uploadOperations) {
    const part = bytes.subarray(op.offset, op.offset + op.length);
    const headers = Object.fromEntries(op.requestHeaders.map(h => [h.name, h.value]));
    const res = await fetch(op.url, { method: op.method, headers, body: part });
    if (!res.ok) throw new Error(`upload part of ${file}: ${res.status}`);
  }
  const md5 = crypto.createHash('md5').update(bytes).digest('hex');
  return api('PATCH', `/v1/${kind}/${made.data.id}`, { data: { type: kind, id: made.data.id, attributes: { uploaded: true, sourceFileChecksum: md5 } } });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [method, url, body] = process.argv.slice(2);
  api(method, url, body ? JSON.parse(body) : undefined).then(r => console.log(JSON.stringify(r, null, 1)), e => { console.error(e.message); process.exit(1); });
}
