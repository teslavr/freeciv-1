#!/usr/bin/env node
// Uploads docs/store/screenshots/<locale>/{iphone,ipad}-N.jpg to the version being prepared in
// App Store Connect, replacing what each set held, in the order of N.
//   node scripts/asc-shots.mjs
import fs from 'node:fs';
import path from 'node:path';
import { api, all, upload } from './asc.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIR = path.join(ROOT, 'docs/store/screenshots');
// iPhone 6.9" pictures (1320×2868) go into the 6.7"/6.9" set, iPad 13" (2064×2752) into the 12.9"/13" set
const TYPES = { iphone: 'APP_IPHONE_67', ipad: 'APP_IPAD_PRO_3GEN_129' };

const app = (await api('GET', '/v1/apps?filter[bundleId]=app.freeciv1')).data[0];
const version = (await all(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS`)).find(v => v.attributes.appStoreState === 'PREPARE_FOR_SUBMISSION');
const locs = await all(`/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`);

for (const loc of fs.readdirSync(DIR).filter(d => fs.statSync(path.join(DIR, d)).isDirectory())) {
  const vl = locs.find(x => x.attributes.locale === loc);
  if (!vl) { console.log('no listing for', loc); continue; }
  const sets = await all(`/v1/appStoreVersionLocalizations/${vl.id}/appScreenshotSets`);
  for (const [dev, type] of Object.entries(TYPES)) {
    const files = fs.readdirSync(path.join(DIR, loc)).filter(f => f.startsWith(dev + '-') && f.endsWith('.jpg'))
      .sort((a, b) => parseInt(a.split('-')[1]) - parseInt(b.split('-')[1]));
    if (!files.length) continue;
    let set = sets.find(s => s.attributes.screenshotDisplayType === type);
    if (!set) set = (await api('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: type },
      relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: vl.id } } } } })).data;
    for (const old of await all(`/v1/appScreenshotSets/${set.id}/appScreenshots`)) await api('DELETE', `/v1/appScreenshots/${old.id}`);
    for (const f of files) await upload('appScreenshots', {}, { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } } }, path.join(DIR, loc, f));
    console.log(loc, type, files.length, 'screenshots');
  }
}
