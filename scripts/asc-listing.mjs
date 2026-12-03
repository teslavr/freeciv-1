#!/usr/bin/env node
// Puts the App Store listing of Freeciv 1 from docs/store into App Store Connect, for the version
// being prepared: names, subtitles, privacy URL, description, keywords, promo text, support and
// marketing URLs for every locale in docs/store/metadata, then copyright, category and age rating.
// Safe to run again: it updates what is there and creates what is missing.
//   node scripts/asc-listing.mjs
import fs from 'node:fs';
import path from 'node:path';
import { api, all } from './asc.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const META = path.join(ROOT, 'docs/store/metadata');
const read = (loc, f) => { const p = path.join(META, loc, f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').trim() : undefined; };

const app = (await api('GET', '/v1/apps?filter[bundleId]=app.freeciv1')).data[0];
const infos = await all(`/v1/apps/${app.id}/appInfos`);
const info = infos.find(i => i.attributes.state !== 'READY_FOR_DISTRIBUTION') || infos[0];
const versions = await all(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS`);
const version = versions.find(v => ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED'].includes(v.attributes.appStoreState));
if (!version) throw new Error('no version in preparation');
console.log('app', app.id, 'info', info.id, 'version', version.attributes.versionString);

const infoLocs = await all(`/v1/appInfos/${info.id}/appInfoLocalizations`);
const verLocs = await all(`/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`);
for (const loc of fs.readdirSync(META).filter(d => fs.statSync(path.join(META, d)).isDirectory())) {
  const infoAttrs = { name: read(loc, 'name.txt'), subtitle: read(loc, 'subtitle.txt'), privacyPolicyUrl: read(loc, 'privacy_url.txt') };
  const verAttrs = { description: read(loc, 'description.txt'), keywords: read(loc, 'keywords.txt'), promotionalText: read(loc, 'promotional_text.txt'),
    supportUrl: read(loc, 'support_url.txt'), marketingUrl: read(loc, 'marketing_url.txt') };
  // "What's New" exists only from the second version on; the API refuses it for 1.0
  if (version.attributes.versionString !== '1.0') verAttrs.whatsNew = read(loc, 'release_notes.txt');
  const il = infoLocs.find(x => x.attributes.locale === loc);
  if (il) await api('PATCH', `/v1/appInfoLocalizations/${il.id}`, { data: { type: 'appInfoLocalizations', id: il.id, attributes: infoAttrs } });
  else await api('POST', '/v1/appInfoLocalizations', { data: { type: 'appInfoLocalizations', attributes: { locale: loc, ...infoAttrs }, relationships: { appInfo: { data: { type: 'appInfos', id: info.id } } } } });
  // A new app-info locale makes App Store Connect add the version locale too, so it is looked up again
  const vl = (await all(`/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`)).find(x => x.attributes.locale === loc);
  if (vl) await api('PATCH', `/v1/appStoreVersionLocalizations/${vl.id}`, { data: { type: 'appStoreVersionLocalizations', id: vl.id, attributes: verAttrs } });
  else await api('POST', '/v1/appStoreVersionLocalizations', { data: { type: 'appStoreVersionLocalizations', attributes: { locale: loc, ...verAttrs }, relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: version.id } } } } });
  console.log('listing', loc, infoAttrs.name, '·', infoAttrs.subtitle);
}

await api('PATCH', `/v1/appStoreVersions/${version.id}`, { data: { type: 'appStoreVersions', id: version.id, attributes: { copyright: '2026 Sergei Lavrinenko; Freeciv © the Freeciv authors' } } });
await api('PATCH', `/v1/appInfos/${info.id}`, { data: { type: 'appInfos', id: info.id, relationships: {
  primaryCategory: { data: { type: 'appCategories', id: 'GAMES' } },
  primarySubcategoryOne: { data: { type: 'appCategories', id: 'GAMES_STRATEGY' } },
  primarySubcategoryTwo: { data: { type: 'appCategories', id: 'GAMES_BOARD' } } } } });
console.log('copyright and category: Games → Strategy, Board');

// Age rating: a strategy game with cartoon armies and weapons, ads and in-app purchases, nothing else
const rating = (await api('GET', `/v1/appInfos/${info.id}/ageRatingDeclaration`)).data;
const none = ['alcoholTobaccoOrDrugUseOrReferences', 'contests', 'gamblingSimulated', 'horrorOrFearThemes', 'matureOrSuggestiveThemes', 'medicalOrTreatmentInformation',
  'profanityOrCrudeHumor', 'sexualContentGraphicAndNudity', 'sexualContentOrNudity', 'violenceRealistic', 'violenceRealisticProlongedGraphicOrSadistic'];
const no = ['gambling', 'lootBox', 'messagingAndChat', 'parentalControls', 'unrestrictedWebAccess', 'userGeneratedContent', 'healthOrWellnessTopics', 'ageAssurance',
  'socialMedia', 'socialMediaAgeRestricted', 'sharedLocation', 'datingAndRelationships'];
const attrs = { violenceCartoonOrFantasy: 'INFREQUENT_OR_MILD', gunsOrOtherWeapons: 'INFREQUENT_OR_MILD', advertising: true };
none.forEach(k => { if (k in rating.attributes) attrs[k] = 'NONE'; });
no.forEach(k => { if (k in rating.attributes) attrs[k] = false; });
try {
  await api('PATCH', `/v1/ageRatingDeclarations/${rating.id}`, { data: { type: 'ageRatingDeclarations', id: rating.id, attributes: attrs } });
} catch (e) {
  // Fields whose type the API reads differently are reported one by one; retry without them
  const bad = new Set((e.json?.errors || []).map(x => (x.source?.pointer || '').split('/').pop()).filter(Boolean));
  if (!bad.size) throw e;
  console.log('age rating: leaving out', [...bad].join(', '), '—', (e.json.errors[0] || {}).detail);
  bad.forEach(k => delete attrs[k]);
  await api('PATCH', `/v1/ageRatingDeclarations/${rating.id}`, { data: { type: 'ageRatingDeclarations', id: rating.id, attributes: attrs } });
}
const after = (await api('GET', `/v1/appInfos/${info.id}`)).data.attributes;
console.log('age rating set; App Store rating:', after.appStoreAgeRating);
