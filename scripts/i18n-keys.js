#!/usr/bin/env node
// Lists every interface string to translate: L('…'), L`…`, N_('…') and plural(n, '…', '…', '…') in the page scripts.
// node scripts/i18n-keys.js            -> JSON { key: "file:line" } on stdout
// node scripts/i18n-keys.js --check de -> keys missing from design/lang/de.js and keys there that the code no longer has
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const FILES = ['design/prototype.html', 'design/native.js', 'design/store.js', 'design/stats.js'];

// Reads a JS string literal starting at s[i] (quote char); returns [value, endIndex] or null if it has ${} holes
function literal(s, i) {
  const q = s[i]; let out = '', j = i + 1, holes = 0;
  while (j < s.length && s[j] !== q) {
    if (s[j] === '\\') {
      const n = s[j + 1];
      if (n === 'u') { const h = s[j + 2] === '{' ? s.slice(j + 3, s.indexOf('}', j)) : s.slice(j + 2, j + 6); out += String.fromCodePoint(parseInt(h, 16)); j += s[j + 2] === '{' ? h.length + 4 : 6; continue; }
      if (n === 'x') { out += String.fromCharCode(parseInt(s.slice(j + 2, j + 4), 16)); j += 4; continue; }
      out += n === 'n' ? '\n' : n === 't' ? '\t' : n; j += 2; continue;
    }
    if (q === '`' && s[j] === '$' && s[j + 1] === '{') {
      // skip the hole, balancing braces and nested templates
      let depth = 1; j += 2;
      while (j < s.length && depth) {
        const c = s[j];
        if (c === '`' || c === '"' || c === "'") { const r = skip(s, j); j = r; continue; }
        if (c === '{') depth++; else if (c === '}') depth--;
        j++;
      }
      out += `{${holes++}}`; continue;
    }
    out += s[j++];
  }
  return [out, j, holes];
}
function skip(s, i) {
  const q = s[i]; let j = i + 1;
  while (j < s.length && s[j] !== q) {
    if (s[j] === '\\') { j += 2; continue; }
    if (q === '`' && s[j] === '$' && s[j + 1] === '{') {
      let depth = 1; j += 2;
      while (j < s.length && depth) { const c = s[j]; if (c === '`' || c === '"' || c === "'") { j = skip(s, j); continue; } if (c === '{') depth++; else if (c === '}') depth--; j++; }
      continue;
    }
    j++;
  }
  return j + 1;
}
const keys = {}, plurals = {};
for (const f of FILES) {
  const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const line = i => s.slice(0, i).split('\n').length;
  const re = /(?<![\w$.])(L|N_|plural)\s*(\(|`)/g;
  let m;
  while ((m = re.exec(s))) {
    const at = m.index, fn = m[1];
    if (m[2] === '`') { if (fn !== 'L') continue; const [v] = literal(s, re.lastIndex - 1); keys[v] = keys[v] || `${f}:${line(at)}`; continue; }
    let j = re.lastIndex; while (/\s/.test(s[j])) j++;
    if (fn === 'plural') {
      // skip the number argument up to the first top-level comma
      let depth = 0; while (j < s.length) { const c = s[j]; if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--; else if (c === ',' && !depth) break; if (c === '`' || c === '"' || c === "'") { j = skip(s, j); continue; } j++; }
      const words = [];
      for (let k = 0; k < 3; k++) { j++; while (/\s/.test(s[j])) j++; if (!/['"`]/.test(s[j])) break; const [v, e] = literal(s, j); words.push(v); j = e + 1; while (/\s/.test(s[j])) j++; }
      if (words.length === 3) plurals[words.join('|')] = plurals[words.join('|')] || `${f}:${line(at)}`;
      continue;
    }
    if (!/['"`]/.test(s[j])) continue;   // L(variable): its values are marked with N_ elsewhere
    const [v] = literal(s, j); keys[v] = keys[v] || `${f}:${line(at)}`;
  }
}
const all = { ...keys }; for (const k in plurals) all[k] = plurals[k];
if (process.argv[2] === '--check') {
  const lang = process.argv[3], file = path.join(ROOT, 'design/lang', lang + '.js');
  const I18N = { dict: {} }; new Function('I18N', fs.readFileSync(file, 'utf8'))(I18N);
  const missing = Object.keys(all).filter(k => !(k in I18N.dict)), extra = Object.keys(I18N.dict).filter(k => !(k in all));
  // a translation must keep every placeholder of its key
  const holes = Object.keys(all).filter(k => k in I18N.dict && typeof I18N.dict[k] === 'string' && (k.match(/\{\d+\}/g) || []).some(h => !I18N.dict[k].includes(h)));
  console.log(JSON.stringify({ lang, total: Object.keys(all).length, missing, extra, holes }, null, 1));
  process.exit(missing.length || holes.length ? 1 : 0);
}
console.log(JSON.stringify(all, null, 1));
