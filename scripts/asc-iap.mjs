#!/usr/bin/env node
// Creates (or updates) the two in-app purchases of Freeciv 1 in App Store Connect: names and
// descriptions in English and Russian, the review screenshot from docs/store/review, the US price
// (other countries follow Apple's equalisation) and availability everywhere.
//   node scripts/asc-iap.mjs
import path from 'node:path';
import { api, all, upload } from './asc.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const NOTE = 'Unlocked on the new-game and nation screens (locked items show a padlock) or in Settings → Purchases; "Restore" is on the same screen.';
const ITEMS = [
  { productId: 'app.freeciv1.premium', name: 'Full version', price: '4.99', shot: 'iap-premium.jpg',
    loc: { 'en-US': ['Full Version', 'All nations, 8 rivals, the huge map, no ads.'], ru: ['Полная версия', 'Все страны, 8 соперников, огромная карта, без рекламы'] } },
  { productId: 'app.freeciv1.noads', name: 'No ads', price: '2.99', shot: 'iap-noads.jpg',
    loc: { 'en-US': ['No Ads', 'No ads between turns.'], ru: ['Без рекламы', 'Без рекламы между ходами.'] } },
];

const app = (await api('GET', '/v1/apps?filter[bundleId]=app.freeciv1')).data[0];
const existing = await all(`/v1/apps/${app.id}/inAppPurchasesV2?limit=200`);
const territories = (await all('/v1/territories?limit=200')).map(t => ({ type: 'territories', id: t.id }));

for (const it of ITEMS) {
  let iap = existing.find(x => x.attributes.productId === it.productId);
  const attrs = { name: it.name, reviewNote: NOTE, familySharable: false };
  if (iap) await api('PATCH', `/v2/inAppPurchases/${iap.id}`, { data: { type: 'inAppPurchases', id: iap.id, attributes: attrs } });
  else iap = (await api('POST', '/v2/inAppPurchases', { data: { type: 'inAppPurchases', attributes: { ...attrs, productId: it.productId, inAppPurchaseType: 'NON_CONSUMABLE' },
    relationships: { app: { data: { type: 'apps', id: app.id } } } } })).data;
  console.log(it.productId, iap.id);

  const locs = await all(`/v2/inAppPurchases/${iap.id}/inAppPurchaseLocalizations`);
  for (const [locale, [name, description]] of Object.entries(it.loc)) {
    const l = locs.find(x => x.attributes.locale === locale);
    if (l) await api('PATCH', `/v1/inAppPurchaseLocalizations/${l.id}`, { data: { type: 'inAppPurchaseLocalizations', id: l.id, attributes: { name, description } } });
    else await api('POST', '/v1/inAppPurchaseLocalizations', { data: { type: 'inAppPurchaseLocalizations', attributes: { locale, name, description },
      relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: iap.id } } } } });
  }

  // The price in the US; App Store Connect fills the other countries from it
  const points = await all(`/v2/inAppPurchases/${iap.id}/pricePoints?filter[territory]=USA&limit=200`);
  const point = points.find(p => p.attributes.customerPrice === it.price);
  if (!point) throw new Error(`no US price point ${it.price}`);
  await api('POST', '/v1/inAppPurchasePriceSchedules', { data: { type: 'inAppPurchasePriceSchedules', relationships: {
    inAppPurchase: { data: { type: 'inAppPurchases', id: iap.id } }, baseTerritory: { data: { type: 'territories', id: 'USA' } },
    manualPrices: { data: [{ type: 'inAppPurchasePrices', id: '${price}' }] } } },
    included: [{ type: 'inAppPurchasePrices', id: '${price}', attributes: { startDate: null },
      relationships: { inAppPurchasePricePoint: { data: { type: 'inAppPurchasePricePoints', id: point.id } } } }] });

  try {
    await api('POST', '/v1/inAppPurchaseAvailabilities', { data: { type: 'inAppPurchaseAvailabilities', attributes: { availableInNewTerritories: true },
      relationships: { inAppPurchase: { data: { type: 'inAppPurchases', id: iap.id } }, availableTerritories: { data: territories } } } });
  } catch (e) { if (e.status !== 409) throw e; }

  const shot = await api('GET', `/v2/inAppPurchases/${iap.id}/appStoreReviewScreenshot`).catch(() => ({ data: null }));
  if (shot.data) await api('DELETE', `/v1/inAppPurchaseAppStoreReviewScreenshots/${shot.data.id}`);
  await upload('inAppPurchaseAppStoreReviewScreenshots', {}, { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: iap.id } } }, path.join(ROOT, 'docs/store/review', it.shot));
  const state = (await api('GET', `/v2/inAppPurchases/${iap.id}`)).data.attributes.state;
  console.log(`  ${it.price} USD, ${territories.length} countries, screenshot uploaded, state ${state}`);
}
