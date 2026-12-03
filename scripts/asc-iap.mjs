#!/usr/bin/env node
// The one in-app purchase of Freeciv 1 in App Store Connect, the full version: name and description in
// every locale of docs/store/metadata (iap_name.txt, iap_description.txt).
//   node scripts/asc-iap.mjs
// Price ($4.99), availability and the review screenshot were set for 1.0 and stay as they are.
//   node scripts/asc-iap.mjs retire-noads   takes "No Ads" (sold in 1.0) off sale in every country. Only
//   after 1.0.1 is live: 1.0 still offers it. Those who own it keep it.
import fs from 'node:fs';
import path from 'node:path';
import { api, all } from './asc.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const META = path.join(ROOT, 'docs/store/metadata');
const app = (await api('GET', '/v1/apps?filter[bundleId]=app.freeciv1')).data[0];
const existing = await all(`/v1/apps/${app.id}/inAppPurchasesV2?limit=200`);
const find = id => existing.find(x => x.attributes.productId === id);

if (process.argv[2] === 'retire-noads') {
  const iap = find('app.freeciv1.noads');
  await api('POST', '/v1/inAppPurchaseAvailabilities', { data: { type: 'inAppPurchaseAvailabilities', attributes: { availableInNewTerritories: false },
    relationships: { inAppPurchase: { data: { type: 'inAppPurchases', id: iap.id } }, availableTerritories: { data: [] } } } });
  console.log('app.freeciv1.noads: off sale everywhere');
} else {
  const iap = find('app.freeciv1.premium');
  const locs = await all(`/v2/inAppPurchases/${iap.id}/inAppPurchaseLocalizations`);
  for (const locale of fs.readdirSync(META).filter(d => fs.existsSync(path.join(META, d, 'iap_name.txt')))) {
    const read = f => fs.readFileSync(path.join(META, locale, f), 'utf8').trim();
    const name = read('iap_name.txt'), description = read('iap_description.txt');
    const l = locs.find(x => x.attributes.locale === locale);
    // An unchanged text is left alone: touching it would send it to review again
    if (l && l.attributes.name === name && l.attributes.description === description) { console.log(locale, 'unchanged'); continue; }
    if (l) await api('PATCH', `/v1/inAppPurchaseLocalizations/${l.id}`, { data: { type: 'inAppPurchaseLocalizations', id: l.id, attributes: { name, description } } });
    else await api('POST', '/v1/inAppPurchaseLocalizations', { data: { type: 'inAppPurchaseLocalizations', attributes: { locale, name, description },
      relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: iap.id } } } } });
    console.log(locale, name, '·', description);
  }
  console.log('state', (await api('GET', `/v2/inAppPurchases/${iap.id}`)).data.attributes.state);
}
