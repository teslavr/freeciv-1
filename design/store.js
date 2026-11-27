/* Purchases, ads and the rating request. Only the iOS app sells anything: there FreecivBridge.store()
   reaches StoreKit and AdMob (ios/App/Sources/Store.swift, Ads.swift). Elsewhere (Android, the browser
   prototype) nothing is locked and no ads are shown; ?store=fake in the browser plays the iOS store.

   Two purchases, each bought once:
   - premium, the full version: today's countries (Freeciv's group Modern), 7 and 8 rivals, the huge map, no ads
   - noads: no ads, nothing else
   Native code answers through window.__fcStore({ t: 'ent' | 'products' | 'bought' | 'failed' | 'ad', ... }). */
'use strict';
const STORE = (() => {
  const B = window.FreecivBridge || {};
  const native = typeof B.store === 'function';
  const fake = !native && /[?&]store=fake/.test(location.search);
  const sells = native || fake;
  const st = { premium: false, noads: false, prices: {}, busy: '' };
  const get = (k, d) => { try { const v = localStorage.getItem('store.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const put = (k, v) => { try { localStorage.setItem('store.' + k, JSON.stringify(v)); } catch (e) {} };
  // The last known purchases, until the store confirms them
  Object.assign(st, get('ent', {}));
  // Ad and rating bookkeeping
  const AD_EVERY = 8, AD_FROM_TURN = 10, AD_GAP_MS = 4 * 60 * 1000, OFFER_EVERY = 3, OFFER_GAP_MS = 24 * 3600 * 1000;
  let lastAdTurn = 0, adOpen = false, adsPrepared = false, privacyRequired = false;
  const launches = get('launches', 0) + 1; put('launches', launches);

  function call(cmd, arg = '') {
    if (native) { B.store(cmd, String(arg)); return; }
    if (!fake) return;
    // The browser stand-in for StoreKit and AdMob
    setTimeout(() => {
      if (cmd === 'hello') receive({ t: 'products', prices: { premium: '$4.99', noads: '$2.99' } }), receive({ t: 'ent', premium: st.premium, noads: st.noads });
      else if (cmd === 'buy') { receive({ t: 'bought', id: arg }); receive({ t: 'ent', premium: st.premium || arg === 'premium', noads: st.noads || arg === 'noads' }); }
      else if (cmd === 'restore') receive({ t: 'ent', premium: st.premium, noads: st.noads, restored: 1 });
      else if (cmd === 'showAd') { toast(L('Реклама (проверка)')); receive({ t: 'ad', state: 'shown' }); setTimeout(() => receive({ t: 'ad', state: 'closed' }), 1500); }
      else if (cmd === 'review') toast(L('Окно оценки (проверка)'));
    }, 200);
  }

  function receive(m) {
    if (m.t === 'ent') {
      const was = st.premium || st.noads;
      st.premium = !!m.premium; st.noads = !!m.noads; put('ent', { premium: st.premium, noads: st.noads });
      if (m.restored) toast(st.premium || st.noads ? L('Покупки восстановлены.') : L('Покупок не найдено.'));
      if (!was && (st.premium || st.noads)) closeModal();
      refresh();
    } else if (m.t === 'products') {
      Object.assign(st.prices, m.prices || {}); refresh();
    } else if (m.t === 'bought') {
      st.busy = '';
      toast(m.id === 'premium' ? L('Полная версия открыта. Спасибо!') : L('Реклама отключена. Спасибо!'));
    } else if (m.t === 'failed') {
      st.busy = ''; refresh();
      // Cancelled by the player: nothing to say
      if (m.why && m.why !== 'cancelled') toast(m.why === 'unavailable' ? L('Магазин сейчас недоступен. Попробуй позже.') : L('Покупка не прошла.'));
    } else if (m.t === 'privacy') {
      privacyRequired = !!m.required; if (ui.screen === 'settings') render();
    } else if (m.t === 'ad') {
      if (m.state === 'shown') { adOpen = true; put('lastAdAt', Date.now()); put('adsShown', get('adsShown', 0) + 1); }
      if (m.state === 'closed' || m.state === 'none') { adOpen = false; if (m.state === 'closed') afterAd(); }
    }
  }
  window.__fcStore = receive;

  // Redraw whatever shows prices or locks
  function refresh() {
    if (!$('#modal').hidden && $('#paywall')) $('#paywall').outerHTML = paywallBody(ui.paywallWhy);
    if (!$('#modal').hidden && $('#noads')) $('#noads').outerHTML = noAdsBody();
    if (['newgame', 'nations', 'menu', 'settings'].includes(ui.screen)) render();
  }

  const lock = '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path></svg>';
  const price = id => st.prices[id] || '';
  const buyBtn = (id, name, main) => `<button class="btn tall wide ${main ? 'main' : ''} ${st.busy ? 'off' : ''}" data-act="storeBuy" data-arg="${id}">${price(id) ? L`${name} · ${price(id)}` : name}</button>`;

  /* ----- The full version ----- */
  function paywallBody(why) {
    const line = t => `<div class="item" style="background:var(--raised);min-height:0;padding:10px 14px"><span style="color:var(--gold);font-weight:700;margin-right:10px">✓</span><span class="t"><b>${t}</b></span></div>`;
    const head = why === 'nation' ? L('Современные страны входят в полную версию') : why === 'rivals' ? L('7 и 8 соперников входят в полную версию') : why === 'size' ? L('Огромная карта входит в полную версию') : L('Полная версия');
    return `<div id="paywall"><h2>${head}</h2><p class="sub" style="font-size:14px">${L('Одна покупка навсегда, без подписки.')}</p>
      <div class="row" style="gap:6px;margin:10px 0">${line(`${STORE.modernCount() || 209} ${plural(STORE.modernCount() || 209, 'современная страна', 'современные страны', 'современных стран')}`)}${line(L('7 и 8 соперников'))}${line(L('Огромная карта'))}${line(L('Без рекламы'))}</div>
      ${st.premium ? `<p class="sub">${L('Полная версия уже открыта.')}</p>` : buyBtn('premium', L('Купить'), true)}
      <div class="row c2" style="margin-top:8px"><button class="btn tall" data-act="storeRestore">${L('Восстановить')}</button><button class="btn tall" data-act="closeModal">${L('Не сейчас')}</button></div></div>`;
  }
  function paywall(why) { ui.paywallWhy = why || ''; modal(paywallBody(ui.paywallWhy)); call('hello'); }

  /* ----- No ads ----- */
  function noAdsBody() {
    return `<div id="noads"><h2>${L('Играть без рекламы')}</h2><p class="sub" style="font-size:14px">${L('Реклама между ходами исчезнет навсегда. Полная версия тоже убирает рекламу и открывает современные страны, 7 и 8 соперников и огромную карту.')}</p>
      <div class="row" style="margin-top:10px">${buyBtn('noads', L('Без рекламы'), true)}${buyBtn('premium', L('Полная версия'), false)}</div>
      <div class="row c2" style="margin-top:8px"><button class="btn tall" data-act="storeRestore">${L('Восстановить')}</button><button class="btn tall" data-act="closeModal">${L('Не сейчас')}</button></div></div>`;
  }
  function noAds() { modal(noAdsBody()); call('hello'); }

  /* ----- Ads between turns ----- */
  const adsOn = () => sells && !st.premium && !st.noads;
  // Called right after the turn is handed over: the rivals move while the ad plays, so nobody waits twice
  function afterEndTurn() {
    if (!adsOn() || !G || adOpen) return;
    // Consent and the first ad are prepared at the first turn of the session, well before an ad is due
    if (!adsPrepared) { adsPrepared = true; call('prepareAds'); }
    if (G.turn < lastAdTurn) lastAdTurn = 0;  // a new or another game
    // The first ad of a session comes two turns in, and never before turn 10
    if (!lastAdTurn) lastAdTurn = G.turn - AD_EVERY + 2;
    if (G.turn < AD_FROM_TURN || G.turn - lastAdTurn < AD_EVERY) return;
    if (Date.now() - get('lastAdAt', 0) < AD_GAP_MS) return;
    lastAdTurn = G.turn;
    call('showAd');
  }
  // After every third ad, at most once a day, the offer to play without them
  function afterAd() {
    const n = get('adsShown', 0);
    if (n % OFFER_EVERY || Date.now() - get('offerAt', 0) < OFFER_GAP_MS) return;
    put('offerAt', Date.now());
    setTimeout(() => { if ($('#modal').hidden && ui.screen === 'game') noAds(); }, 600);
  }

  /* ----- Rating ----- */
  // Asked at good moments only: the third and the sixth town, and a won game. Never on the first launch,
  // right after an ad, or twice within a month; Apple shows its window at most three times a year anyway.
  function rateMoment(key) {
    if (!native && !fake) return;
    if (get('rate.' + key, false)) return;
    put('rate.' + key, true);
    if (launches < 2 || Date.now() - get('lastAdAt', 0) < 60 * 1000 || Date.now() - get('rateAt', 0) < 30 * 24 * 3600 * 1000) return;
    put('rateAt', Date.now());
    setTimeout(() => call('review'), 1200);
  }
  function onTurn() {
    if (!G) return;
    const n = G.cities.length;
    if (n >= 6) rateMoment('city6'); else if (n >= 3) rateMoment('city3');
  }

  /* ----- What the screens ask ----- */
  const optLocked = (key, i) => sells && !st.premium && ((key === 'size' && i === 3) || (key === 'rivals' && i >= 6));
  const nationLocked = n => sells && !st.premium && !!(n && n[11]);
  function settingsRows() {
    if (!sells) return '';
    const row = (act, name, note) => `<button class="item" data-act="${act}"><span class="t"><b>${name}</b><span class="sub">${note}</span></span></button>`;
    return `<div class="label" style="margin-top:8px">${L('Покупки')}</div>
      ${st.premium ? row('storeFull', L('Полная версия'), L('Открыта. Спасибо!')) : row('storeFull', L('Полная версия'), L('Современные страны, 7 и 8 соперников, огромная карта, без рекламы'))}
      ${adsOn() ? row('storeNoAds', L('Убрать рекламу'), L('Навсегда, одной покупкой')) : ''}
      ${row('storeRestore', L('Восстановить покупки'), L('Если игра стоит на новом телефоне'))}
      ${row('storeRate', L('Оценить игру'), L('Отзыв в App Store помогает игре'))}
      ${privacyRequired ? row('storePrivacy', L('Конфиденциальность рекламы'), L('Согласие на персональную рекламу')) : ''}`;
  }
  const menuButton = () => adsOn() ? `<button class="btn tall wide" style="color:var(--gold)" data-act="storeNoAds">${L('Без рекламы')}</button>` : '';

  Object.assign(ACT, {
    storeBuy(id) { if (st.busy) return; st.busy = id; refresh(); call('buy', id); if (fake) st.busy = ''; },
    storeRestore() { call('restore'); toast(L('Проверяем покупки…')); },
    storeFull() { paywall(''); },
    storeNoAds() { noAds(); },
    storeRate() { call('rate'); },
    storePrivacy() { call('privacy'); }
  });
  call('hello');
  return {
    sells, adsOn, optLocked, nationLocked, paywall, noAds, afterEndTurn, onTurn, settingsRows, menuButton, lock,
    won() { rateMoment('won'); },
    modernCount: () => (typeof NATIONS !== 'undefined' ? NATIONS.filter(n => n[11]).length : 0),
    get premium() { return st.premium; }, get noads() { return st.noads; }, _st: st
  };
})();
window.STORE = STORE;
