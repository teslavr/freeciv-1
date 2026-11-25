// Interface language. Russian is the source: every string in the code is written in Russian and is its own key.
// A language file design/lang/<code>.js fills I18N.dict with { 'русский текст': 'translation' }.
// Placeholders: L`У ${n} юнитов` has the key 'У {0} юнитов'; the translation may move {0} anywhere.
// Plural words: plural(n, 'ход', 'хода', 'ходов') has the key 'ход|хода|ходов' and the translation is
// { one: 'turn', other: 'turns' } with the categories of Intl.PluralRules for that language.
'use strict';
const LANGS = [
  ['ru', 'Русский'], ['en', 'English'], ['de', 'Deutsch'], ['fr', 'Français'], ['es', 'Español'], ['pt', 'Português (Brasil)'],
  ['it', 'Italiano'], ['pl', 'Polski'], ['uk', 'Українська'], ['tr', 'Türkçe'], ['id', 'Bahasa Indonesia'],
  ['ja', '日本語'], ['ko', '한국어'], ['zh', '简体中文']
];
// Locale for numbers and dates, and the code Freeciv's own translations use
const LOCALES = { ru: 'ru-RU', en: 'en-US', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', pt: 'pt-BR', it: 'it-IT', pl: 'pl-PL', uk: 'uk-UA', tr: 'tr-TR', id: 'id-ID', ja: 'ja-JP', ko: 'ko-KR', zh: 'zh-CN' };
const I18N = { lang: 'ru', dict: {}, missing: new Set() };
(() => {
  let pick = null;
  try { pick = new URLSearchParams(location.search).get('lang'); } catch (e) {}
  if (!pick) try { pick = localStorage.getItem('lang'); } catch (e) {}
  if (!pick) {
    // The system language, or English when the game does not speak it
    const sys = (navigator.languages && navigator.languages[0] || navigator.language || 'en').toLowerCase();
    pick = LANGS.some(l => l[0] === sys.slice(0, 2)) ? sys.slice(0, 2) : 'en';
  }
  if (!LOCALES[pick]) pick = 'en';
  I18N.lang = pick;
  document.documentElement.lang = pick;
  if (pick !== 'ru') document.write(`<script src="lang/${pick}.js"><\/script>`);
})();
const LOCALE = LOCALES[I18N.lang];

function tr(key) {
  if (I18N.lang === 'ru') return key;
  const t = I18N.dict[key];
  if (t === undefined) { I18N.missing.add(key); return key; }
  return t;
}
const fill = (s, args) => args.length ? s.replace(/\{(\d+)\}/g, (m, i) => args[+i] !== undefined ? args[+i] : m) : s;
// L('Текст') or L('Ходов {0} из {1}', a, b) or L`Ходов ${a} из ${b}`
function L(s, ...args) {
  if (Array.isArray(s) && s.raw) {
    const key = s.reduce((k, part, i) => k + (i ? `{${i - 1}}` : '') + part, '');
    return fill(tr(key), args);
  }
  return fill(tr(s), args);
}
const ruPlural = (n, a, b, c) => { const m = n % 10, h = n % 100; return (m === 1 && h !== 11) ? a : (m >= 2 && m <= 4 && (h < 12 || h > 14)) ? b : c; };
let pluralRules = null;
function plural(n, a, b, c) {
  if (I18N.lang === 'ru') return ruPlural(n, a, b, c);
  if (I18N.lang === 'uk') { const t = I18N.dict[`${a}|${b}|${c}`]; if (Array.isArray(t)) return ruPlural(n, t[0], t[1], t[2]); }
  const t = I18N.dict[`${a}|${b}|${c}`];
  if (t === undefined) { I18N.missing.add(`${a}|${b}|${c}`); return ruPlural(n, a, b, c); }
  if (typeof t === 'string') return t;
  pluralRules = pluralRules || new Intl.PluralRules(LOCALE);
  return t[pluralRules.select(n)] || t.other;
}
// Marks a Russian string that is kept as data (compared, stored, sent) and translated only where it is shown with L(value)
const N_ = s => s;
