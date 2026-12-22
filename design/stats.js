/* Anonymous statistics: how far players get and in what state of the game they leave.

   Nothing is recorded or sent until the player agrees (asked once in the menu, changed in the settings).
   Switching it off deletes what this device sent. What leaves the device: a random id made on agreeing,
   the turn, the screen, the setup of the game, a few numbers about its state, times, the interface
   language, the app version. Never names (cities, players, saves), never the advertising id.
   docs/privacy.html promises exactly this list: a new field here means a change there.

   The game is played offline, so events wait in localStorage until the network takes them; every event
   has its own id, and the server stores a repeat once. The main event is session_end: the state of the
   game at the moment the app went to the background. The last one of a device that never came back says
   where and how that player left. The server side is the worker behind STATS_URL. */
'use strict';
const STATS = (() => {
  const URL_ = 'https://yggdra-analytics.yggdra.workers.dev';
  const get = (k, d) => { try { const v = localStorage.getItem('stats.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const put = (k, v) => { try { if (v === null) localStorage.removeItem('stats.' + k); else localStorage.setItem('stats.' + k, JSON.stringify(v)); } catch (e) {} };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''));
  // "ios|1.0.3|store": platform, version and where the app came from. Debug builds stay silent unless
  // stats.url in localStorage names a server to test against.
  const B = window.FreecivBridge || {};
  const [os, version, from] = (typeof B.app === 'function' ? String(B.app()) : 'none|0|debug').split('|');
  const base = get('url', null) || (from === 'debug' ? null : URL_);
  const platform = from === 'testflight' ? 'testflight' : os;

  // null: not asked yet, true, false. Until the answer, events wait in memory only.
  let ok = get('ok', null), queue = ok ? get('queue', []) : [], sending = false, retryAt = 0;
  const QUEUE_MAX = 300, BREAK_MS = 5 * 60 * 1000, GAME_TURNS = [1, 2, 3, 5, 10, 15, 20, 30, 40, 50, 75];
  const now = () => performance.now();
  const ago = t => (t === null ? undefined : Math.round((now() - t) / 1000));

  /* ----- What is going on ----- */
  const t = { page: now(), tap: now(), load: null, endTurn: null, ad: null, paywall: null };
  const seen = { screen: '', last: '', turn: null, wait: undefined, turns: 0, ads: 0, war: null, lost: null, setup: false, over: false, fresh: false, ready: false, world: false, errors: 0, keep: 0, restart: false };
  // One session is one stretch of play; a break shorter than BREAK_MS does not end it
  const session = { id: uid(), sec: 0, since: document.visibilityState === 'visible' ? now() : null, hiddenAt: null };
  const seconds = () => Math.round(session.sec + (session.since === null ? 0 : (now() - session.since) / 1000));
  // The game being played: its random id and the choices of its setup
  let game = get('game', null);

  const live = () => !!G && S.game.state === 3;
  function state() {
    const c = { modal: !$('#modal').hidden, last: seen.last || undefined, since_tap: ago(t.tap), since_ad: ago(t.ad), since_paywall: ago(t.paywall), ads: seen.ads, turns: seen.turns, wait_s: seen.wait,
      launches: get('launches', 1), premium: !!(window.STORE && STORE.premium) };
    if (!live()) return c;
    const me = S.players.get(S.game.me), known = [...S.players.values()].filter(p => !p.barb && p.alive && (p.id === S.game.me || (p.ds !== undefined && p.ds !== 5)));
    Object.assign(c, { cities: G.cities.length, units: G.units.filter(u => u.mine).length, idle_units: idleUnits().length, techs: (G.techs || []).length, gold: G.gold,
      waiting: !!G.waiting, disorder: G.cities.filter(x => x.disorder).length, wars: known.filter(p => p.ds === 1).length, players: known.length,
      rank: me ? 1 + known.filter(p => p.score > me.score).length : undefined,
      war_ago: seen.war === null ? undefined : G.turn - seen.war, lost_ago: seen.lost === null ? undefined : G.turn - seen.lost, tip: tips.cur || undefined });
    if (game) Object.assign(c, game.setup);
    return c;
  }

  /* ----- Events ----- */
  function event(type, more = {}) {
    if (!base || ok === false) return;
    const e = { id: uid(), type, at: new Date().toISOString(), screen: ui.screen, turn: live() ? G.turn : null, game: live() && game ? game.id : null, ctx: state(), ...more };
    // The end of a session that goes on after a short break is replaced by its later end
    queue = queue.filter(q => q.id !== e.id).concat(e).slice(-QUEUE_MAX);
    if (ok) { put('queue', queue); if (type !== 'turn' || queue.length > 5) flush(); }
  }
  function flush() {
    if (!ok || !base || sending || !queue.length || Date.now() < retryAt || navigator.onLine === false) return;
    const batch = queue.slice(0, 40), sent = new Map(batch.map(e => [e.id, e.at]));
    sending = true;
    // text/plain keeps the request simple for a page that has no origin; keepalive lets it outlive the page
    fetch(base + '/game-events', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, keepalive: true,
      body: JSON.stringify({ device: get('device', ''), platform, version, locale: I18N.lang, events: batch }) })
      .then(r => { if (!r.ok) throw new Error(r.status); sending = false; if (!ok) return; queue = queue.filter(e => sent.get(e.id) !== e.at); put('queue', queue); flush(); })
      .catch(() => { sending = false; retryAt = Date.now() + 60 * 1000; });
  }

  /* ----- Sessions ----- */
  function hide() {
    if (session.since === null) return;
    session.sec += (now() - session.since) / 1000; session.since = null; session.hiddenAt = Date.now();
    put('live', null);
    retryAt = 0;
    event('session_end', { id: session.id, seconds: seconds() });
  }
  function show() {
    if (session.since !== null) return;
    if (session.hiddenAt && Date.now() - session.hiddenAt > BREAK_MS) { session.id = uid(); session.sec = 0; seen.turns = 0; seen.ads = 0; }
    session.since = now(); t.tap = now();
    remember(true); flush();
  }
  // While the game is on screen its state is kept on the device. If the app starts and finds it there,
  // the last session never reached the background: the app crashed or the system killed it.
  function remember(always) {
    if (!base || !ok || session.since === null || seen.restart || (!always && now() - seen.keep < 10000)) return;
    seen.keep = now();
    put('live', { id: session.id, type: 'session_end', detail: 'crash', at: new Date().toISOString(), screen: ui.screen, turn: live() ? G.turn : null, game: live() && game ? game.id : null, seconds: seconds(), ctx: state() });
  }

  /* ----- Agreeing ----- */
  function answer(yes) {
    const was = ok;
    ok = yes; put('ok', yes);
    if (yes) {
      if (!get('device', null)) put('device', uid());
      put('queue', queue); flush(); remember(true);
    } else {
      const device = get('device', null);
      queue = []; ['queue', 'live', 'device'].forEach(k => put(k, null));
      if (was && device && base) fetch(base + '/game-forget', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ device }) }).catch(() => put('forget', device));
    }
  }
  // Asked in the menu once the engine is up, at most on three launches if the player closes it unanswered
  let asked = false;
  function ask() {
    if (!base || ok !== null || asked || !R.ready || ui.screen !== 'menu' || !$('#modal').hidden || get('asked', 0) >= 3) return;
    asked = true; put('asked', get('asked', 0) + 1);
    modal(`<h2>${L('Помочь сделать игру лучше?')}</h2><p class="sub" style="font-size:15px">${L('Игра может отправлять анонимную статистику: до какого хода дошла партия, её настройки и на каком экране ты вышел. Так видно, где игра скучная или непонятная.')}</p>
      <p class="sub" style="font-size:14px">${L('Без имён и рекламных идентификаторов. Передумать можно в настройках.')}</p>
      <div class="row c2"><button class="btn tall" data-act="statsNo">${L('Не отправлять')}</button><button class="btn tall" data-act="statsYes">${L('Отправлять')}</button></div>`);
  }
  ACT.statsYes = () => { closeModal(); answer(true); toast(L('Спасибо!')); };
  ACT.statsNo = () => { closeModal(); answer(false); };
  ACT.statsToggle = () => { answer(!ok); render(); };
  const settingsRow = () => (!base ? '' : `<button class="item" id="statsRow" style="flex:none" role="switch" aria-checked="${!!ok}" data-act="statsToggle"><span class="t"><b>${L('Анонимная статистика')}</b><span class="sub">${L('Помогает понять, где игру бросают. Если выключить, отправленное удалится')}</span></span><span class="switch ${ok ? 'on' : ''}"><i></i></span></button>`);

  if (!base) return { event() {}, settingsRow };

  /* ----- What the game tells ----- */
  const after = (o, k, fn) => { const f = o[k]; o[k] = (...a) => { const r = f(...a); try { fn(...a); } catch (e) { console.error('stats', e); } return r; }; };
  const before = (o, k, fn) => { const f = o[k]; o[k] = (...a) => { try { fn(...a); } catch (e) { console.error('stats', e); } return f(...a); }; };

  after(HANDLERS, 'rules', () => { if (!seen.ready) { seen.ready = true; event('ready', { seconds: ago(t.page) }); setTimeout(ask, 600); } });
  // A loaded save says "running" before its map comes, so the first units or towns also mean the world is there
  function arrived() {
    if (seen.world || !live() || !(G.units.length || G.cities.length)) return;
    seen.world = true; seen.turn = G.turn; event('world', { seconds: ago(t.load) }); remember(true);
  }
  after(HANDLERS, 'units', arrived);
  after(HANDLERS, 'cities', arrived);
  after(HANDLERS, 'game', () => {
    if (!live() || !seen.world || G.turn === seen.turn) return;
    seen.turn = G.turn; seen.turns++;
    if (t.endTurn !== null) { seen.wait = ago(t.endTurn); t.endTurn = null; }
    remember(true);
    if (GAME_TURNS.includes(G.turn) || G.turn % 50 === 0) event('turn');
  });
  after(HANDLERS, 'cities', () => { if (seen.fresh && live() && G.cities.length) { seen.fresh = false; event('first_city', { seconds: ago(t.load) }); } });
  after(HANDLERS, 'event', m => { if (m.ev === 'E_CITY_LOST' && live() && m.turn >= G.turn - 1 && now() - S.started > 2500) { seen.lost = G.turn; event('city_lost'); } });
  before(HANDLERS, 'page', m => { if (m.page === 0 && G && ui.screen !== 'loading') event('server_lost'); });
  before(HANDLERS, 'error', m => event('error', { detail: String(m.what).slice(0, 80) }));
  const baseWar = warDeclared; warDeclared = list => { if (G) seen.war = G.turn; event('war'); baseWar(list); };
  const baseOver = showGameOver;
  showGameOver = () => {
    baseOver();
    if (seen.over) return;
    seen.over = true;
    // The final scores, which name the winner, come just after
    setTimeout(() => {
      const me = S.players.get(S.game.me), winners = (S.final || []).filter(e => e.winner).map(e => e.id);
      event('gameover', { detail: winners.includes(S.game.me) ? 'won' : me && !me.alive ? 'destroyed' : winners.length ? 'rival won' : 'ended' });
    }, 1500);
  };
  // A started or loaded game: from here until the map is there, the player waits
  function begin(type, id, setup) {
    game = { id, setup }; put('game', game);
    t.load = now(); t.endTurn = null; Object.assign(seen, { world: false, over: false, fresh: type === 'game_start', war: null, lost: null, wait: undefined, turn: null });
    event(type, { game: id, turn: null, ctx: { ...state(), ...setup } });
  }
  const baseStart = startNewGame;
  startNewGame = () => { const s = ui.setup; baseStart(); begin('game_start', uid(), { level: s.hard, size: s.size, rivals: s.rivals + 1, land: s.land, tips: !!s.tips }); };
  let loading = null;
  before(ACT, 'loadName', name => { loading = name; });
  const baseRender = render;
  render = () => {
    baseRender();
    if (ui.screen === seen.screen) return;
    const was = seen.screen; seen.screen = ui.screen;
    if (ui.screen === 'newgame' && !seen.setup) { seen.setup = true; event('setup'); }
    // The newest save goes on with the game played last; an older one may be any game, so it counts as another
    if (ui.screen === 'loading' && loading) { const same = game && S.saves[0] && S.saves[0].name === loading; loading = null; begin('game_load', same ? game.id : uid(), same ? game.setup : {}); }
    if (ui.screen === 'menu' && was) setTimeout(ask, 600);
    remember(true);
  };
  before(ACT, 'tipOff', () => event('tips_off', { detail: tips.cur }));
  // The app restarts for a new language: that is not a crash
  before(ACT, 'setLang', () => { put('live', null); seen.restart = true; });
  if (window.STORE) {
    after(STORE, 'afterEndTurn', () => { t.endTurn = now(); });
    const baseStore = window.__fcStore;
    window.__fcStore = m => {
      if (m.t === 'ad' && m.state === 'shown') { t.ad = now(); seen.ads++; event('ad'); }
      if (m.t === 'ad' && m.state === 'closed') t.ad = now();
      if (m.t === 'bought') event('bought', { detail: m.id });
      if (m.t === 'failed') event('buy_failed', { detail: m.why || 'unknown' });
      baseStore(m);
    };
  }
  $('#app').addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el) seen.last = el.dataset.act; }, true);
  addEventListener('pointerdown', () => { t.tap = now(); remember(); }, true);
  addEventListener('error', e => { if (seen.errors++ < 3) event('js_error', { detail: `${e.message} :${e.lineno}`.slice(0, 120) }); });
  addEventListener('online', flush);
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? hide() : show()));
  addEventListener('pagehide', hide);

  /* ----- Start ----- */
  put('launches', get('launches', 0) + 1);
  const crashed = get('live', null); put('live', null);
  if (crashed && ok) queue.push(crashed);
  const forget = get('forget', null);
  if (forget) fetch(base + '/game-forget', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ device: forget }) }).then(r => { if (r.ok) put('forget', null); }).catch(() => {});
  seen.screen = ui.screen;
  if (R.ready) { seen.ready = true; setTimeout(ask, 600); }
  event('open');
  return {
    event, settingsRow,
    paywall(why) { t.paywall = now(); event('paywall', { detail: why || 'menu' }); },
    _: { state, flush, hide, show, seen, session, get queue() { return queue; }, get ok() { return ok; } }
  };
})();
window.STATS = STATS;
