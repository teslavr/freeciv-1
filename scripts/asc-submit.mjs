#!/usr/bin/env node
// Sends the version being prepared in App Store Connect to App Review, with the in-app purchases
// that are ready to submit (the first purchases of an app can only go together with a version).
// Sets the content-rights declaration first: the game is built on Freeciv (GPL v2+).
//   node scripts/asc-submit.mjs
import { api, all } from './asc.mjs';

const app = (await api('GET', '/v1/apps?filter[bundleId]=app.freeciv1')).data[0];
const version = (await all(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS`))
  .find(v => ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED'].includes(v.attributes.appStoreState));
if (!version) throw new Error('no version in preparation');
const build = (await api('GET', `/v1/appStoreVersions/${version.id}/build`)).data;
if (!build) throw new Error('no build attached to the version');
console.log('version', version.attributes.versionString, 'build', build.attributes.version);

if (app.attributes.contentRightsDeclaration !== 'USES_THIRD_PARTY_CONTENT')
  await api('PATCH', `/v1/apps/${app.id}`, { data: { type: 'apps', id: app.id, attributes: { contentRightsDeclaration: 'USES_THIRD_PARTY_CONTENT' } } });

// An open submission (from an earlier failed run) is reused
let sub = (await all(`/v1/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS`)).find(s => s.attributes.state === 'READY_FOR_REVIEW');
if (!sub) sub = (await api('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' },
  relationships: { app: { data: { type: 'apps', id: app.id } } } } })).data;
const items = await all(`/v1/reviewSubmissions/${sub.id}/items`);
if (!items.length) await api('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems',
  relationships: { reviewSubmission: { data: { type: 'reviewSubmissions', id: sub.id } }, appStoreVersion: { data: { type: 'appStoreVersions', id: version.id } } } } });

// The API refuses the app's first non-consumables (FIRST_NON_CONSUMABLE_MUST_BE_SUBMITTED_ON_VERSION):
// those go in by hand — each purchase's page → "Add for Review" → the iOS draft — then Submit there.
for (const iap of await all(`/v1/apps/${app.id}/inAppPurchasesV2?limit=200`)) {
  // An approved purchase goes again only when it has new texts (a language added or changed)
  const fresh = iap.attributes.state === 'APPROVED'
    && (await all(`/v2/inAppPurchases/${iap.id}/inAppPurchaseLocalizations`)).some(l => l.attributes.state === 'PREPARE_FOR_SUBMISSION');
  if (iap.attributes.state !== 'READY_TO_SUBMIT' && !fresh) continue;
  try {
    await api('POST', '/v1/inAppPurchaseSubmissions', { data: { type: 'inAppPurchaseSubmissions',
      relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: iap.id } } } } });
    console.log('purchase', iap.attributes.productId, 'goes with the version');
  } catch (e) {
    if (!JSON.stringify(e.json || '').includes('MUST_BE_SUBMITTED_ON_VERSION')) throw e;
    console.log(`purchase ${iap.attributes.productId}: add it to the draft on its page in App Store Connect, then submit there`);
    process.exit(2);
  }
}

await api('PATCH', `/v1/reviewSubmissions/${sub.id}`, { data: { type: 'reviewSubmissions', id: sub.id, attributes: { submitted: true } } });
const v = (await api('GET', `/v1/appStoreVersions/${version.id}`)).data.attributes;
console.log('submitted; version state', v.appStoreState, '· release', v.releaseType);
for (const iap of await all(`/v1/apps/${app.id}/inAppPurchasesV2?limit=200`)) console.log(' ', iap.attributes.productId, iap.attributes.state);
