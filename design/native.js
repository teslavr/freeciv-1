/* Connects the interface to the real Freeciv client on the phone. In a plain browser this file
   is absent and prototype.html keeps its own small simulated game, used by ui-test.js. */
'use strict';
const send = (...f) => window.FreecivBridge.send(f.join('\t'));
const TKEY = { Grassland: 'g', Plains: 'p', Forest: 'f', Hills: 'h', Mountains: 'm', Desert: 's', Ocean: 'w', 'Deep Ocean': 'D', Lake: 'L', Glacier: 'I', Swamp: 'W', Jungle: 'J', Tundra: 'U', Inaccessible: 'X' };
const R = { ready: false, frag: 1, ter: [], units: [], builds: [], techs: [], govs: [], extras: [], nations: [], natById: new Map(), spec: [] };
const S = { game: {}, focus: 0, players: new Map(), saves: [], pending: false, deal: null, can: new Map(), pickable: null, opts: new Map(), started: 0, centered: false, huts: [], hut: null, hutTech: -1 };
const COINAGE = 'Coinage';
// Kept in Russian as data; shown with L(DS[i])
const DS = [N_('Перемирие'), N_('Война'), N_('Прекращение огня'), N_('Мир'), N_('Союз'), N_('Нет контакта'), N_('Команда')];
const ALL_REGIONS = N_('Все');
const dsColor = { 1: 'var(--red)', 3: 'var(--green)', 4: 'var(--green)', 2: 'var(--gold)', 0: 'var(--gold)' };
const CLAUSE = { advance: 0, gold: 1, map: 2, seamap: 3, ceasefire: 5, peace: 6, alliance: 7, vision: 8, embassy: 9, cancel: 11 };
const ACTIVITY = { 1: 'work', 2: 'work', 3: 'work', 4: 'fortify', 5: 'sentry', 6: 'work', 9: 'work', 10: 'fortify', 11: 'work', 12: 'work', 13: 'work', 14: 'work', 15: 'work' };
statusText.work = L('Работает'); statusText.auto = L('Улучшает землю сам'); statusText.scout = L('Разведывает сам');

/* ---------- Rules ---------- */
// What a building does, in a sentence or two from the ruleset's help: enough to choose between a
// Marketplace and City Walls without opening the Civilopedia
function shortDesc(text) {
  const s = (text || '').replace(/\s+/g, ' ').trim(), parts = s.match(/[^.!?]+[.!?]+/g) || (s ? [s] : []);
  let out = '';
  for (const p of parts) { if (out.length >= 60) break; out += p; }
  return out.trim();
}
function applyRules(m) {
  R.ready = true; R.frag = m.frag; R.units = m.units; R.govs = m.govs; R.spec = m.specialists;
  const byId = list => { const o = []; list.forEach(x => { o[x.id] = x; }); return o; };
  R.ter = byId(m.terrains); R.builds = byId(m.buildings); R.techs = byId(m.techs); R.extras = byId(m.extras); R.units = byId(m.units);
  for (const o of [TERRAIN, UNITS, BUILDINGS, WONDERS, TECHS, GOVS]) Object.keys(o).forEach(k => delete o[k]);
  m.terrains.forEach(t => { const k = TKEY[t.rule] || 'X'; TERRAIN[k] = { name: t.name, c: GROUND[k] ? GROUND[k].base : '#555', cost: t.ocean ? Infinity : t.cost, y: t.y, ocean: !!t.ocean, id: t.id }; });
  const gives = new Map();
  const tech = list => list.length && R.techs[list[0]] ? R.techs[list[0]].rule : null;
  m.units.forEach(u => {
    UNITS[u.rule] = { name: u.name, moves: u.moves, cost: u.cost, mil: !!u.mil, settle: !!u.settle, work: !!u.work, att: u.att, def: u.def, hp: u.hp, fp: u.fp, cls: u.cls, id: u.id, tech: tech(u.tech),
      note: u.att || u.def ? L`Атака ${u.att} · Защита ${u.def} · Ход ${u.moves}` : L`Ход ${u.moves}` };
    if (u.tech.length) (gives.get(u.tech[0]) || gives.set(u.tech[0], []).get(u.tech[0])).push(u.name);
  });
  m.buildings.forEach(b => {
    const desc = shortDesc(b.desc), upkeep = b.upkeep ? L`Содержание ${b.upkeep}` : (b.wonder ? L('Чудо света') : L('Без содержания'));
    (b.wonder ? WONDERS : BUILDINGS)[b.rule] = { name: b.name, cost: b.cost, upkeep: b.upkeep, id: b.id, tech: tech(b.tech), desc, note: desc ? `${desc} ${upkeep}` : upkeep };
    if (b.tech.length) (gives.get(b.tech[0]) || gives.set(b.tech[0], []).get(b.tech[0])).push(b.name);
  });
  R.vets = m.vets || [];
  m.techs.forEach(t => { TECHS[t.rule] = { name: t.name, id: t.id, req: t.req.filter(i => R.techs[i]).map(i => R.techs[i].rule), gives: (gives.get(t.id) || []).slice(0, 4).join(', ') || L('Ведёт к новым открытиям') }; });
  m.govs.forEach(g => { GOVS[g.id] = { name: g.name, max: 60, id: g.id, note: '' }; });
  NATIONS.length = 0;
  // n[11]: one of today's countries (Freeciv's group Modern), which the iOS app offers with the full version
  m.nations.forEach(n => { NATIONS.push([n.name, n.leaders[0] || '', n.groups[0] || '', '#888', '#ccc', '#444', [], n.id, n.flag, n.groups, n.rule, !!n.modern]); });
  NATIONS.sort((a, b) => a[0].localeCompare(b[0], LOCALE));
  R.natById = new Map(NATIONS.map((n, i) => [n[7], n]));
  render();
}
nation = () => (G && R.natById.get(S.game.nation)) || NATIONS[ui.pick] || [L('Империя'), '', '', '#888', '#ccc', '#444', []];
// Portraits in lists have no owner: they are the player's own units
playerColor = o => { const p = S.players.get(o === undefined ? S.game.me : o); return p && p.rgb ? '#' + p.rgb.map(v => v.toString(16).padStart(2, '0')).join('') : '#8A8F98'; };
// The game data with the flags: unpacked by the Android app, inside the iOS app's bundle beside this page
const DATA_URL = (window.FreecivBridge.dataUrl && window.FreecivBridge.dataUrl()) || 'file:///data/user/0/org.freeciv.android/files/fcdata/freeciv';
flag = n => `<img class="flagimg" loading="lazy" alt="" aria-hidden="true" src="${DATA_URL}/flags/${n[8]}.png">`;
// The engine's own year text; the suffixes matched here are those of Freeciv's Russian catalog
yearText = y => String(y).replace(/^(-?\d+)\s*днэ$/, (m, n) => L`${n} до н. э.`).replace(/^(-?\d+)\s*нэ$/, (m, n) => L`${n} н. э.`);
artOf = rule => {
  const u = UNITS[rule]; if (!u) return 'phalanx';
  const by = { Settlers: 'settlers', Migrants: 'settlers', Workers: 'workers', Engineers: 'workers', Explorer: 'explorer', Warriors: 'warriors', Archers: 'archers', Phalanx: 'phalanx', Hoplites: 'phalanx', Pikemen: 'pikemen', Legion: 'legion', Horsemen: 'horsemen', Chariot: 'chariot', Elephants: 'elephants', Knights: 'horsemen', Crusaders: 'horsemen', Dragoons: 'horsemen', Cavalry: 'horsemen', Catapult: 'siege', Cannon: 'siege', Artillery: 'siege', Howitzer: 'siege', Musketeers: 'rifle', Riflemen: 'rifle', 'Alpine Troops': 'rifle', Marines: 'rifle', Partisan: 'rifle', Fanatics: 'rifle', Paratroopers: 'rifle', Armor: 'tank', 'Mech. Inf.': 'tank', Caravan: 'settlers', Freight: 'settlers', Diplomat: 'diplomat', Spy: 'diplomat', Trireme: 'sail', Longboat: 'sail', Caravel: 'sail', Galleon: 'sail', Frigate: 'sail', Ironclad: 'steam', Fighter: 'plane', Bomber: 'plane', 'Stealth Fighter': 'plane', 'Stealth Bomber': 'plane', Helicopter: 'plane', Cruise: 'missile', Nuclear: 'missile', 'Cruise Missile': 'missile' };
  if (by[rule]) return by[rule];
  if (/sea|trireme/i.test(u.cls)) return 'steam';
  if (/air|heli/i.test(u.cls)) return 'plane';
  if (/missile/i.test(u.cls)) return 'missile';
  if (/big/i.test(u.cls)) return 'tank';
  return 'rifle';
};

/* ---------- Game state ---------- */
function freshGame(w, h) {
  S.final = [];
  G = { n: Math.max(w, h), w, h, map: Array.from({ length: Math.max(w, h) }, () => new Array(Math.max(w, h)).fill('X')), seen: new Array(Math.max(w, h) ** 2).fill(0), output: {}, owners: new Map(), imp: {}, ex: {}, units: [], cities: [], others: [], turn: S.game.turn || 1, year: S.game.year || '', gold: 0, rates: { tax: 40, lux: 0, sci: 60 }, gov: 0, techs: [], research: { cur: null, goal: null, bulbs: 0 }, journal: [], rivals: [], offer: null, nation: 0 };
  if (S.game.state) applyGame(S.game);
  if (S.research) applyResearch(S.research);
  S.started = performance.now(); S.centered = false; S.asks = []; S.huts = []; S.hut = null; S.hutTech = -1; S.learned = []; S.researchAsked = -1; battleMarks = []; fights = []; tourStop(); fades.clear(); fx = []; ui.sel = null; ui.aim = null; ui.open = false; pathCache.clear();
}
function applyTiles(d) {
  if (!G) return;
  if (!S.centered) homeSoon();
  const ok = performance.now() - S.started > 1500 && !calm();
  // A whole map at once repaints everything; a few tiles repaint only the pieces of the map that show them
  const few = d.length <= 400; if (!few) AT.reset();
  d.forEach(([x, y, ter, known, owner, extras, output]) => {
    const k = K(x, y), t = R.ter[ter];
    const was = few ? [G.map[y][x], G.seen[k], G.owners.get(k), G.imp[k], (G.ex[k] || []).join()] : null;
    G.map[y][x] = t ? (TKEY[t.rule] || 'X') : 'X';
    if (ok && !G.seen[k]) fades.set(k, performance.now());
    G.seen[k] = known;
    G.output[k] = output;
    miniTile(x, y);
    if (owner >= 0) G.owners.set(k, owner); else G.owners.delete(k);
    const rules = extras.map(i => R.extras[i].rule), parts = [];
    if (rules.includes('Road') || rules.includes('Railroad') || rules.includes('Maglev')) parts.push('road');
    if (rules.includes('Irrigation') || rules.includes('Farmland')) parts.push('irrigate');
    if (rules.includes('Mine') || rules.includes('Oil Well')) parts.push('mine');
    if (parts.length) G.imp[k] = parts.join(' '); else delete G.imp[k];
    if (rules.length) G.ex[k] = rules; else delete G.ex[k];
    if (was) { const ground = was[0] !== G.map[y][x] || !was[1] !== !known || was[2] !== G.owners.get(k) || was[3] !== G.imp[k] || was[4] !== (G.ex[k] || []).join(); if (ground || was[1] !== known) AT.touch(x, y, ground, was[1] !== known); }
  });
  layerDirty = true; ping();
}
function applyUnits(d) {
  if (!G) return;
  const me = S.game.me;
  d.forEach(n => {
    let u = G.units.find(x => x.id === n.id);
    const type = R.units[n.type].rule, moves = n.mf / R.frag;
    const status = n.ord ? 'goto' : n.ssa === 2 ? 'scout' : n.ssa ? 'auto' : ACTIVITY[n.act] || (n.done && n.mf > 0 ? 'skip' : '');
    if (!u) { u = { id: n.id, x: n.x, y: n.y, path: null }; G.units.push(u); }
    else if (u.x !== n.x || u.y !== n.y) {
      const ox = u.x, oy = u.y; u.x = n.x; u.y = n.y;
      if (Math.max(Math.abs(ox - n.x), Math.abs(oy - n.y)) === 1) stepAnim(u, ox, oy);
      watchMove(u);
    }
    Object.assign(u, { type, x: n.x, y: n.y, moves, status, owner: n.o, mine: n.o === me, hp: n.hp, vet: n.vet, inside: n.in });
  });
  if (!S.centered) tryCenter();
  if (!S.centered) homeSoon();
  ping();
}
// A saved game can hold towns and not a single unit. Then the view goes to a town, once the first
// rush of news is over and it is certain that no unit is coming.
let homeTimer = 0;
function homeSoon() {
  clearTimeout(homeTimer);
  homeTimer = setTimeout(() => {
    if (!G || S.centered || G.units.some(u => u.mine)) return;
    const c = G.cities.find(c => c.cap) || G.cities[0];
    if (c) { S.centered = true; centerOn(c.x, c.y, false); }
  }, 500);
}
function tryCenter() {
  const u = G.units.find(x => x.id === S.focus) || G.units.find(x => x.mine);
  if (u) { S.centered = true; ui.sel = S.focus || u.id; centerOn(u.x, u.y, false); }
}
function applyCities(d) {
  if (!G) return;
  if (!S.centered) homeSoon();
  const me = S.game.me;
  d.forEach(n => {
    const list = n.o === me ? G.cities : G.others, other = n.o === me ? G.others : G.cities;
    const i = other.findIndex(c => c.id === n.id); if (i >= 0) other.splice(i, 1);
    let c = list.find(x => x.id === n.id);
    if (!c) { c = { id: n.id, gov: { on: false, goal: 'food' }, worked: [], queue: [], buildings: [] }; list.push(c); if (n.o === me && performance.now() - S.started > 1500) { born.set(c, performance.now()); addFx('found', n.x, n.y, 760); } }
    Object.assign(c, { name: n.name, x: n.x, y: n.y, size: n.size, owner: n.o, walled: n.walled, cap: n.cap, occ: n.occ });
    if (n.o === me) {
      Object.assign(c, { food: n.food, shields: n.shields, yld: { food: n.prod[0], surplus: n.surplus[0], shields: n.surplus[1], trade: n.surplus[2], gold: n.gold, sci: n.sci, lux: n.lux }, growIn: n.grow, buy: n.buy, bought: n.bought, disorder: n.disorder, celebrate: n.celebrate, cost: n.cost, turnsLeft: n.turns, spec: n.spec, feel: [n.happy, n.content, n.unhappy, n.angry], radius: n.radius, pop: n.pop });
      // The goal stays until the player removes it: the citizen governor can let go by itself, and old saves don't have it on the server.
      c.gov.on = !!(n.cma || n.gov);
      if (n.gov || n.goal) c.gov.goal = n.gov || n.goal;
      if (!n.goal !== !n.gov && c.govTried !== G.turn) { c.govTried = G.turn; send('cma', c.id, n.gov || n.goal); }
      const key = q => (q.u ? R.units[q.k] : R.builds[q.k]).rule;
      // Coinage alone means nothing is ordered. Coinage ending the list twice was chosen by the player and shows once.
      const list = [n.production, ...n.queue].map(key);
      if (list.length === 1 && list[0] === COINAGE) list.pop();
      while (list.length > 1 && list[list.length - 1] === COINAGE && list[list.length - 2] === COINAGE) list.pop();
      c.queue = list.map(k => ({ k }));
      c.buildings = n.buildings.map(i => R.builds[i].rule).filter(r => r !== 'Palace');
      if (n.cap) c.buildings.push('palace');
      c.worked = n.worked.map(p => K(p[0], p[1]));
      S.opts.delete(c.id);
      if (ui.city === c.id && ['city', 'production'].includes(ui.screen)) send('cityopts', 0, c.id);
    }
  });
  ping();
}
function applyGone(m) {
  if (!G) return;
  if (m.kind === 'units') { G.units = G.units.filter(u => !m.ids.includes(u.id)); if (m.ids.includes(ui.sel)) { ui.sel = null; ui.aim = null; } }
  else { G.cities = G.cities.filter(c => !m.ids.includes(c.id)); G.others = G.others.filter(c => !m.ids.includes(c.id)); if (m.ids.includes(ui.city) && ['city', 'production', 'governor'].includes(ui.screen)) { ui.screen = 'game'; ui.from = []; render(); } }
  ping();
}
function applyPlayers(d) {
  const wars = [];
  d.forEach(p => {
    const old = S.players.get(p.id);
    // Somebody went to war with the player. Freeciv says so only in the log, and players learned of it
    // when the attack came. Not when the player broke the treaty, and not at first contact (5),
    // which starts at war in these rules.
    if (G && old && p.id !== S.game.me && !p.barb && old.ds !== undefined && old.ds !== 1 && old.ds !== 5 && p.ds === 1 && !(S.iCancelled && S.iCancelled.has(p.id))) wars.push(p);
    // The player's own break counts once: a later war with the same nation is announced again
    if (p.ds === 1 && S.iCancelled) S.iCancelled.delete(p.id);
    if (!S.players.has(p.id)) sprites.clear(); S.players.set(p.id, p);
  });
  if (wars.length) setTimeout(() => warDeclared(wars), 300);
  if (G) {
    G.rivals = [...S.players.values()].filter(p => p.id !== S.game.me && !p.barb);
    // The rivals play on after the player's people are gone; for the player the game is over
    const me = S.players.get(S.game.me);
    if (me && !me.alive && !S.game.over && !G.fallen) { G.fallen = true; showGameOver(); }
  }
  ping();
}
function warDeclared(list) {
  const names = list.map(p => { const n = R.natById.get(p.nation); return n ? n[0] : p.name; }).join(', ');
  const text = L`${names}: война с тобой! Их войска могут напасть уже на этом ходу. Проверь гарнизоны у границы.`;
  G.journal.unshift({ kind: 'war', text, turn: G.turn, go: null });
  if (!$('#modal').hidden) { toast(text); return; }
  modal(`<h2 style="color:var(--red)">${L('Тебе объявили войну')}</h2><p class="sub" style="font-size:15px">${esc(text)}</p>
    <div class="row c2"><button class="btn tall" data-act="closeModal">${L('Понятно')}</button><button class="btn tall danger" data-act="warSeeNations">${L('К странам')}</button></div>`);
}
ACT.warSeeNations = () => { closeModal(); goTo('diplomacy'); };
function applyGame(m) {
  const prev = S.game; S.game = m;
  if (G) {
    const turnChanged = m.turn !== G.turn;
    G.turn = m.turn; G.year = m.year;
    if (turnChanged) send('cmagrow');
    if (m.gold !== undefined) { G.gold = m.gold; G.gov = m.gov; G.rates = { tax: m.tax, lux: m.lux, sci: m.sci }; G.incomeNow = m.income; if (GOVS[m.gov]) GOVS[m.gov].max = m.maxrate; G.revolution = m.revolution; G.target = m.target; }
    if (turnChanged) { Tour.turnAt = performance.now(); battleMarks = battleMarks.filter(b => m.turn - b.turn < 2); toast(L`Ход ${m.turn}, ${yearText(m.year)}`); touched(); idleUnits().forEach((u, i) => hop(u, i * 50)); autosaveList(); }
    G.waiting = !!m.done;
  }
  if (m.state === 3 && ui.screen === 'loading') { ui.screen = 'game'; ui.from = []; render(); }
  if (m.over && !prev.over && G) showGameOver();
  ping();
}
function applyResearch(m) {
  S.research = m;
  if (!G) return;
  const rule = i => R.techs[i] && R.techs[i].rule;
  G.techs = m.known.map(rule); G.research = { cur: m.cur >= 0 && rule(m.cur) || null, goal: m.goal >= 0 && rule(m.goal) || null, bulbs: m.bulbs, cost: m.cost, perturn: m.perturn, steps: m.steps };
  G.canLearn = new Set(m.can.map(rule)); G.govsOk = new Set(m.govs);
  showLearned();
  setTimeout(askResearch, 1600);
  ping();
}
function applyEvent(m) {
  if (!G || /^player: '/.test(m.text) || m.ev === 'E_NEXT_YEAR' || m.ev === 'E_TURN_BELL') return;
  if (/^E_HUT_/.test(m.ev)) hutFound(m);
  if (G.journal.some(j => j.turn === m.turn && j.text === m.text)) return;
  const e = m.ev || '';
  const kind = /TECH|LEARNED|HUT_TECH|REVOLT/.test(e) ? 'sci' : /CITY/.test(e) && !/LOST|CONQ|FAMINE|DISORDER/.test(e) ? 'city' : /DIPL|TREATY|DIPLOMACY|DESTROYED|FIRST_CONTACT/.test(e) ? 'dipl' : /UNIT_|CIVIL|CITY_LOST|WAR|NUKE/.test(e) ? 'war' : 'main';
  G.journal.unshift({ kind, text: m.text, turn: m.turn, go: m.x >= 0 ? { tile: [m.x, m.y] } : null });
  if (/^E_(IMP_BUILD|WONDER_BUILD|UNIT_BUILT|UNIT_BUILT_POP_COST)$/.test(e) && m.x >= 0) builtInCity(m.x, m.y, m.text);
  if (G.journal.length > 200) G.journal.pop();
  ping();
}

/* A new technology gets its own window, waiting its turn if another one is open. It also waits for the
   research update that says what is studied next: until then the finished technology still shows as current. */
function showLearned() {
  if (!G || !S.learned || !S.learned.length || !$('#modal').hidden) return;
  if (!S.learned.every(r => G.techs.includes(r)) || (G.research.cur && G.techs.includes(G.research.cur))) return;
  const list = S.learned; S.learned = [];
  techWindow(list);
}
// Nobody chooses research for the player: while nothing is studied, the choice opens on the map once a turn
function askResearch() {
  if (!G || S.game.state !== 3 || ui.screen !== 'game' || !$('#modal').hidden || G.research.cur || !G.canLearn || !G.canLearn.size) return;
  if (S.researchAsked === G.turn || (S.learned && S.learned.length) || performance.now() - S.started < 1500) return;
  techWindow([]);
}
function techWindow(list) {
  const fromHut = list.length && S.hutTech >= G.turn; S.hutTech = -1;
  const cur = G.research.cur, options = [...G.canLearn].slice(0, 6);
  S.techWindow = true; S.researchAsked = G.turn;
  const head = fromHut ? HUT_TECH.title : !list.length ? L('Что изучать?') : list.length > 1 ? L('Открыты технологии') : L('Открыта технология');
  const note = fromHut ? HUT_TECH.text : !list.length ? L('Учёные ждут твоего решения. Пока наука не выбрана, очки исследований копятся и не пропадают.') : '';
  modal(`<h2 id="techHead">${head}</h2>${note ? `<p class="sub" style="font-size:14px">${note}</p>` : ''}
    ${list.map(t => `<div class="box" style="background:var(--raised)"><b style="font-size:17px">${esc(TECHS[t].name)}</b><div class="sub">${L`Открывает: ${esc(TECHS[t].gives)}`}</div></div>`).join('')}
    ${cur ? `<p class="sub" style="font-size:14px;margin-top:10px">${L`Дальше изучаем: <b>${esc(TECHS[cur].name)}</b>`}</p><div class="row c2" style="margin-top:8px"><button class="btn tall" data-act="techMore">${L('Выбрать другое')}</button><button class="btn tall main" id="techOk" data-act="techClose">${L('Понятно')}</button></div>`
    : `<div class="label" style="margin-top:10px">${list.length ? L('Что изучать дальше?') : L('Можно изучать')}</div><div class="row">${options.map(t => `<button class="item" style="background:var(--raised)" data-act="techPick" data-arg="${esc(t)}"><span class="t"><b>${esc(TECHS[t].name)}</b><span class="sub">${esc(TECHS[t].gives)}</span></span></button>`).join('')}</div><button class="btn tall" style="margin-top:8px" data-act="techMore">${L('Все технологии')}</button>`}`);
}
ACT.techClose = () => { S.techWindow = false; closeModal(); };
ACT.techMore = () => { S.techWindow = false; closeModal(); goTo('research'); };
ACT.techPick = a => { S.techWindow = false; closeModal(); send('research', TECHS[a].id); };

/* ---------- Villages: what a unit found waits for a free moment on the map, and the camera shows the place ---------- */
const HUT_TECH = { title: L('Находка в деревне'), text: L('Жители деревни показали древние свитки.') };
const HUT_ICON = '<svg viewBox="-13 -13 26 24" width="44" height="40" style="flex:none" aria-hidden="true"><ellipse cx="2" cy="8" rx="11" ry="3" fill="rgba(0,0,0,.28)"/><rect x="-7" y="-2" width="14" height="9" fill="#B98D54"/><path d="M-10 -2L0 -11L10 -2z" fill="#7A5A30"/><rect x="-2" y="2" width="4" height="5" fill="#3B2A17"/></svg>';
function hutNews(m) {
  // The server's message is in the engine's language; outside Russian and English the first number is the gold
  const gold = /(\d+)\s*(?:золот|gold)/i.exec(m.text) || (I18N.lang !== 'ru' && /(\d+)/.exec(m.text));
  switch (m.ev) {
    case 'E_HUT_GOLD': return gold ? { title: L`${gold[1]} золота`, text: L('Жители деревни поделились запасами.') } : null;
    case 'E_HUT_MERC': return { title: L('Наёмники'), text: L('Отряд наёмников из деревни перешёл к тебе на службу.') };
    case 'E_HUT_SETTLER': return { title: L('Кочевники'), text: L('Кочевники из деревни присоединились к тебе. Это новый поселенец.') };
    case 'E_HUT_CITY': return { title: L('Новый город'), text: L('Жители деревни признали твою власть. Теперь это твой город.'), city: true };
    case 'E_HUT_MAP': return { title: L('Старая карта'), text: L('В деревне нашлась карта. Большая область вокруг теперь открыта.') };
    case 'E_HUT_BARB_CITY_NEAR': return { title: L('Пустая деревня'), text: L('Жители давно ушли. Здесь ничего не нашлось.') };
    case 'E_HUT_BARB_KILLED': return { title: L('Засада варваров'), text: L('Варвары из деревни уничтожили твой юнит.') };
    case 'E_HUT_BARB': return /overflight|пролёт/i.test(m.text) ? { title: L('Деревня опустела'), text: L('Увидев самолёт, жители разбежались. Награды нет.') } : { title: L('Варвары!'), text: L('Из деревни вышла орда варваров. Твой юнит уцелел, но враг совсем рядом.') };
    default: return null;
  }
}
function hutFound(m) {
  // A loaded game repeats the last messages, and those villages were opened long ago
  if (performance.now() - S.started < 2500 || m.turn < G.turn) return;
  if (m.ev === 'E_HUT_TECH') { hutTech(m); return; }
  const news = hutNews(m) || { title: L('Находка в деревне'), text: m.text };
  S.huts.push({ ...news, x: m.x, y: m.y });
  showHut();
}
/* The technology has its own window, and the research update may come before or after this message */
function hutTech(m) {
  const head = $('#techHead');
  if (S.techWindow && head) {
    if (head.textContent !== HUT_TECH.title) { head.textContent = HUT_TECH.title; head.insertAdjacentHTML('afterend', `<p class="sub" style="font-size:14px">${HUT_TECH.text}</p>`); }
    return;
  }
  S.hutTech = m.turn;
}
function showHut() {
  if (!G || !S.huts.length || !$('#modal').hidden || ui.screen !== 'game') return;
  const h = S.huts.shift();
  S.hut = h;
  if (tourOn() && h.x >= 0 && !inSight(h.x, h.y)) { tourStop(); centerOn(h.x, h.y, true); }
  modal(`<div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">${HUT_ICON}<h2 style="margin:0">${esc(h.title)}</h2></div><p class="sub" style="font-size:15px;margin:0 0 12px">${esc(h.text)}</p>
    ${h.city ? `<div class="row c2"><button class="btn tall" data-act="closeModal">${L('Понятно')}</button><button class="btn tall main" data-act="hutCity">${L('В город')}</button></div>` : `<button class="btn tall main" data-act="closeModal">${L('Понятно')}</button>`}`);
}
ACT.hutCity = () => { const h = S.hut, c = h && G.cities.find(o => o.x === h.x && o.y === h.y); closeModal(); if (c) openCity(c.id); };
// However the window is closed, the next find follows; after the last one the camera goes back to the unit waiting for orders
const baseCloseModal = closeModal;
closeModal = () => {
  baseCloseModal();
  if (!S.hut) return;
  const h = S.hut; S.hut = null;
  setTimeout(() => { if (S.huts.length) showHut(); else if (h.x >= 0) tourAdd({ x: h.x, y: h.y, hold: 400 }); }, 0);
};
ACT.closeModal = closeModal;
// A find made while another screen was open shows when the player returns to the map
const baseRenderForHuts = render;
render = () => { baseRenderForHuts(); if (S.huts.length && ui.screen === 'game') setTimeout(showHut, 300); };

/* A city finished something and has nothing planned after it: the player decides what comes next.
   The city's new queue arrives just after the message, so the check waits a moment. */
function builtInCity(x, y, text) {
  if (!settings.askBuild) return;
  const c = G.cities.find(o => o.x === x && o.y === y); if (!c) return;
  setTimeout(() => {
    if (!G || !G.cities.includes(c) || c.queue.length || c.gov.on) return;
    S.asks = (S.asks || []).filter(a => a.id !== c.id).concat({ id: c.id, text });
    showBuildAsk();
  }, 900);
}
function showBuildAsk() {
  if (!G || !S.asks || !S.asks.length || !$('#modal').hidden || ui.screen !== 'game') return;
  const a = S.asks.shift(), c = G.cities.find(o => o.id === a.id); if (!c) { showBuildAsk(); return; }
  if (c.queue.length || c.gov.on) { showBuildAsk(); return; }
  modal(`<h2>${L`${esc(c.name)}: что строить?`}</h2><p class="sub" style="font-size:14px">${esc(a.text)}</p>
    <p class="sub" style="font-size:14px">${L('Пока ничего не выбрано, щиты идут в казну.')}</p>
    <div class="row c2"><button class="btn tall" data-act="closeModal">${L('Позже')}</button><button class="btn tall main" id="askBuild" data-act="askBuild" data-arg="${c.id}">${L('Выбрать')}</button></div>`);
}
ACT.askBuild = a => { closeModal(); S.asks = []; openCity(+a); goTo('production'); };

/* ---------- Camera: shows what moved during the turn, then comes back to the unit waiting for orders ---------- */
const Tour = { queue: [], timer: 0, busy: false, userAt: -1e9, turnAt: 0 };
const tourOn = () => settings.follow && G && S.centered && ui.screen === 'game' && !ui.aim && gesture.mode === null;
// The panel at the bottom covers the lower part of the screen
function inSight(x, y) { const [X, Y] = toScreen(x, y); return X > W * 0.16 && X < W * 0.84 && Y > H * 0.12 && Y < H * (isWide() ? 0.75 : 0.6); }
function tourStop() { clearTimeout(Tour.timer); Tour.timer = 0; Tour.queue.length = 0; Tour.busy = false; }
function tourAdd(item, first) {
  if (!tourOn()) return;
  const i = Tour.queue.findIndex(q => q.id && q.id === item.id);
  if (i >= 0) { Tour.queue[i] = item; return; }
  if (first) Tour.queue.unshift(item); else if (Tour.queue.length < 6) Tour.queue.push(item);
  if (!Tour.busy) { Tour.busy = true; Tour.timer = setTimeout(tourStep, 60); }
}
function tourStep() {
  Tour.timer = 0;
  if (!tourOn()) { tourStop(); return; }
  if (!$('#modal').hidden) { Tour.timer = setTimeout(tourStep, 400); return; }
  const n = Tour.queue.shift();
  if (!n) {
    // Back to whoever waits for orders
    Tour.busy = false;
    const u = selected(); if (u && !inSight(u.x, u.y)) centerOn(u.x, u.y, true);
    return;
  }
  const u = n.id && G.units.find(o => o.id === n.id), x = u ? u.x : n.x, y = u ? u.y : n.y;
  // The unit may have died or walked out of sight while it waited in the queue
  if (x === undefined || !G.seen[K(x, y)]) { tourStep(); return; }
  if (inSight(x, y)) { Tour.timer = setTimeout(tourStep, n.hold ? 500 : 120); return; }
  centerOn(x, y, true);
  Tour.timer = setTimeout(tourStep, n.hold || 800);
}
function watchMove(u) {
  if (!tourOn() || performance.now() - S.started < 1500) return;
  if (u.mine && u.id === ui.sel) { if (!inSight(u.x, u.y)) centerOn(u.x, u.y, true); return; }
  // Orders the player has just given are not a reason to pull the map from under their fingers
  if (Tour.userAt > Tour.turnAt && performance.now() - Tour.userAt < 1500) return;
  tourAdd({ id: u.id });
}
$('#app').addEventListener('pointerdown', () => { Tour.userAt = performance.now(); }, true);
canvas.addEventListener('pointerdown', tourStop, true);

/* ---------- Fights: a mark at the place, details only if the player wants them ---------- */
function applyCombat(m) {
  if (!G) return;
  const me = S.game.me, mine = m.a.o === me || m.d.o === me;
  const iWon = (m.a.o === me && m.a.hp > 0) || (m.d.o === me && m.d.hp > 0);
  const mark = { x: m.d.x, y: m.d.y, turn: G.turn, mine, won: mine && iWon, m, open: null };
  mark.open = () => showBattle(mark);
  battleMarks = battleMarks.filter(b => b.x !== mark.x || b.y !== mark.y).concat(mark);
  if (battleMarks.length > 24) battleMarks.shift();
  // The blows are played out on the map; the mark waits for them to end
  const side = q => { const rule = (R.units[q.type] || {}).rule; return { id: q.id, type: rule, owner: q.o, x: q.x, y: q.y, hp0: q.hp0, hp: q.hp, max: (UNITS[rule] || {}).hp || q.hp0 }; };
  mark.fight = side(m.a).type && side(m.d).type ? startFight(side(m.a), side(m.d)) : null;
  if (!mark.fight) addFx('clash', m.d.x, m.d.y, 700);
  touched();
  if (mine) tourAdd({ x: m.d.x, y: m.d.y, hold: 1300 }, true);
  invalidate();
}
function battleSide(s, won, vet) {
  const p = S.players.get(s.o), n = p && R.natById.get(p.nation), t = R.units[s.type];
  const whose = s.o === S.game.me ? L('Твой юнит') : p && p.barb === 3 ? L('Дикие звери') : p && p.barb ? L('Варвары') : n ? n[0] : '';
  return `<div class="box" style="background:var(--raised)"><b style="font-size:17px">${esc(t ? t.name : '')}</b><div class="sub">${esc(whose)}<br>${won ? (vet ? L`Здоровье: ${s.hp0} → ${s.hp}, получил опыт` : L`Здоровье: ${s.hp0} → ${s.hp}`) : L`Погиб, здоровья было ${s.hp0}`}</div></div>`;
}
function showBattle(b) {
  const m = b.m, aWon = m.a.hp > 0;
  modal(`<h2>${b.mine ? (b.won ? L('Победа') : L('Поражение')) : L('Бой')}</h2><div class="label">${L('Нападал')}</div>${battleSide(m.a, aWon, m.avet)}<div class="label" style="margin-top:8px">${L('Защищался')}</div>${battleSide(m.d, !aWon, m.dvet)}<button class="btn tall" style="margin-top:8px" data-act="closeModal">${L('Закрыть')}</button>`);
}

/* Redraws the open panel at most a few times a second */
let uiTimer = 0;
function ping() {
  invalidateMotion();
  if (uiTimer) return;
  uiTimer = setTimeout(() => {
    uiTimer = 0;
    showLearned();
    showHut();
    askResearch();
    showBuildAsk();
    if (ui.screen === 'game') stepHud();
    else if (['research', 'tree', 'cities', 'diplomacy', 'economy', 'journal', 'city', 'production', 'governor'].includes(ui.screen)) {
      const a = document.activeElement;
      if (!(a && a.type === 'range') && !hudPressed) render();
    }
  }, 180);
}
function invalidateMotion() { dirty = true; if (!frame) frame = requestAnimationFrame(draw); }
function notice(title, text) { modal(`<h2>${esc(title)}</h2><p class="sub" style="font-size:14px;white-space:pre-wrap">${esc(text)}</p><button class="btn tall" data-act="closeModal">${L('Закрыть')}</button>`); }

/* ---------- Incoming ---------- */
const HANDLERS = {
  ready() { send('server'); send('saves'); },
  rules: applyRules,
  map(m) { freshGame(m.w, m.h); },
  tiles(m) { applyTiles(m.d); },
  units(m) { applyUnits(m.d); },
  cities(m) { applyCities(m.d); },
  players(m) { applyPlayers(m.d); },
  gone: applyGone,
  game: applyGame,
  research: applyResearch,
  event: applyEvent,
  combat: applyCombat,
  pillage(m) { showPillage(m); },
  can(m) { S.can.set(m.id, m.list); ping(); },
  focus(m) {
    S.focus = m.id;
    if (!G || !S.centered) return;
    const u = G.units.find(x => x.id === m.id);
    if (u && m.id !== ui.sel) { ui.sel = m.id; ui.open = false; ui.aim = null; touched(); hop(u); if (ui.screen === 'game' && !Tour.busy) centerOn(u.x, u.y, true); }
    else if (!m.id) { ui.sel = null; ui.open = false; }
    ping();
  },
  path(m) { pathArrived(m); },
  cityopts(m) { S.opts.set(m.id, m); if (ui.city === m.id && ['city', 'production'].includes(ui.screen)) render(); },
  cityname(m) {
    ACT._foundFor = m.uid;
    modal(`<h2>${L('Новый город')}</h2><label class="label" for="cityname">${L('Название')}</label><input id="cityname" type="text" value="${esc(m.name)}" maxlength="24" autocomplete="off"><div class="row c3"><button class="btn" data-act="foundCancel">${L('Отмена')}</button><button class="btn main span2" id="doFound" data-act="foundCity">${L('Основать')}</button></div>`);
  },
  actions(m) { showActions(m); },
  actionsclosed() { if (ACT._actor) { ACT._actor = 0; closeModal(); } },
  treaty(m) { S.deal = m; renderTreaty(); },
  treatyclosed(m) { if (S.deal && S.deal.pid === m.pid) { S.deal = null; closeModal(); toast(L('Переговоры окончены.')); } },
  notify(m) { notice(m.head || L('Сообщение'), m.text || ''); },
  // The client reports each technology as it is gained. Comparing lists missed the first technology of a
  // game (the list starts empty, which also means "not loaded yet"). A loaded game repeats nothing here.
  techgained(m) {
    const t = R.techs[m.id]; if (!t || !G || performance.now() - S.started < 2500) return;
    S.learned = (S.learned || []).concat(t.rule); ping();
  },
  saves(m) { S.saves = m.d; if (ui.screen === 'saves' || ui.screen === 'menu') render(); },
  msg(m) { if (/^\/load:/.test(m.text) && ui.screen === 'loading') toast(L('Сохранение не загрузилось.')); window.FClog.push(m.text); if (window.FClog.length > 300) window.FClog.shift(); if (/saved as/i.test(m.text) || /сохранена/i.test(m.text)) send('saves'); },
  page(m) {
    // Back on the main page without asking for it: the server is gone, for example killed by the system in the background
    if (m.page !== 0 || !G || ui.screen === 'loading') return;
    G = null; S.game = {}; S.centered = false; ui.sel = null; ui.aim = null; ui.screen = 'menu'; ui.from = []; closeModal(); render();
    send('server'); send('saves');
    toast(L('Связь с игрой прервалась. Продолжи с последнего сохранения.'));
  },
  endgame(m) { S.final = (S.final || []).filter(e => e.id !== m.id).concat(m); if (ui.screen === 'gameover') render(); },
  pickable(m) { S.pickable = new Set(m.ids); if (ui.screen === 'nations') render(); },
  error(m) { notice(L('Ошибка'), m.what === 'server' ? L('Не удалось запустить игровой сервер.') : m.what); if (ui.screen === 'loading') { ui.screen = 'menu'; render(); } }
};
window.FClog = [];
window.FCpump = () => {
  window.FreecivBridge.take().split('\n').forEach(l => {
    if (!l) return;
    try { const m = JSON.parse(l), h = HANDLERS[m.t]; if (h) h(m); } catch (e) { console.error('bridge', e, l.slice(0, 200)); }
  });
};
window.FCback = () => {
  if (!$('#modal').hidden) { closeModal(); return true; }
  if (ui.screen === 'game') { goTo('menu'); return true; }
  if (ui.screen === 'menu') { if (G && S.game.state === 3) { ACT.resume(); return true; } return false; }
  if (ui.screen === 'loading') return true;
  if (ui.screen === 'gameover') { ACT.gameOverDone(); return true; }
  back(); return true;
};
function autosaveList() { setTimeout(() => send('saves'), 1500); }

/* ---------- Orders ---------- */
idleUnits = () => G ? G.units.filter(u => u.mine && u.moves > 0 && !u.status) : [];
cityAt = (x, y) => G.cities.find(c => c.x === x && c.y === y) || G.others.find(c => c.x === x && c.y === y);
allCities = () => G.cities.concat(G.others);
select = u => { touched(); if (u && !u.mine) u = null; if (u && u.id !== ui.sel) hop(u); ui.sel = u ? u.id : null; ui.aim = null; if (!u) ui.open = false; send('focus', u ? u.id : 0); renderHud(); invalidate(); };
// The interface picks the next unit itself. The client's own "advance" marks the unit it leaves as
// finished for the turn, so a unit passed over once could never be called back.
selectNext = (fromId, finished) => {
  ui.aim = null; ui.open = false; tourStop();
  const list = idleUnits().sort((a, b) => a.id - b.id), others = list.filter(u => u.id !== fromId);
  const u = others.find(x => x.id > fromId) || others[0] || (finished ? null : list[0]);
  touched(); ui.sel = u ? u.id : null; send('focus', u ? u.id : 0);
  if (u) { hop(u); if (ui.screen === 'game') centerOn(u.x, u.y, true); }
  renderHud(); invalidate();
};

const pathCache = new Map(), PENDING = () => { const p = []; p.pending = true; return p; };
let pathReq = 0;
findPath = (u, x, y) => {
  const key = `${u.id},${u.x},${u.y},${x},${y},${u.moves}`;
  if (pathCache.has(key)) return pathCache.get(key);
  if (!inMap(x, y)) return null;
  send('path', ++pathReq, u.id, x, y);
  return PENDING();
};
function pathArrived(m) {
  const u = G && G.units.find(x => x.id === m.uid); if (!u) return;
  const path = m.path && m.path.length ? m.path : null;
  pathCache.set(`${u.id},${u.x},${u.y},${m.x},${m.y},${u.moves}`, path);
  if (pathCache.size > 400) pathCache.clear();
  const g = gesture;
  if (g.mode === 'send' && g.aim && g.aim.uid === m.uid && g.aim.x === m.x && g.aim.y === m.y) {
    g.aim.path = path; refreshChip(u, g.aim); invalidateMotion();
  }
  if (ui.aim && ui.aim.uid === m.uid && ui.aim.x === m.x && ui.aim.y === m.y) {
    ui.aim.path = path;
    if (!path) { ui.aim = null; toast(G.seen[K(m.x, m.y)] ? L('Туда не дойти.') : L('Неизвестная земля: туда пока нет пути.')); }
    renderHud(); invalidate();
  }
}
pathInfo = (u, path) => {
  const stops = [];
  for (let i = 0; i + 1 < path.length; i++) if (path[i + 1][2] > path[i][2]) stops.push({ at: i, turn: path[i][2] });
  return { tiles: path.length, turns: path.length ? path[path.length - 1][2] : 1, stops };
};
sendUnit = (u, path, dest) => {
  const end = dest || { x: path[path.length - 1][0], y: path[path.length - 1][1] };
  ui.aim = null;
  const dx = end.x - u.x, dy = end.y - u.y, foreign = G.units.some(o => !o.mine && o.x === end.x && o.y === end.y) || (cityAt(end.x, end.y) && cityAt(end.x, end.y).owner !== S.game.me);
  if (foreign && Math.max(Math.abs(dx), Math.abs(dy)) === 1) send('move', u.id, [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].findIndex(d => d[0] === dx && d[1] === dy));
  else send('goto', u.id, end.x, end.y);
  renderHud(); invalidate();
};
const ORDER_NAMES = { road: L('Дорога'), irrigate: L('Орошение'), mine: L('Шахта'), fortress: L('Укрепление'), cleanup: L('Очистка'), cultivate: L('Расчистить'), plant: L('Посадить'), transform: L('Преобразить'), fortify: L('Укрепиться'), sentry: L('Часовой'), autowork: L('Автоулучшение'), autoexplore: L('Разведка'), pillage: L('Разграбить'), homecity: L('Сменить родной город'), upgrade: L('Улучшить'), home: L('В город'), join: L('Войти в город') };
// Changing the terrain is named by what happens to the tile: «Вырубить лес», not «Возделать»
const CLEAR_NAMES = { Forest: L('Вырубить лес'), Jungle: L('Вырубить джунгли'), Swamp: L('Осушить болото') }, PLANT_NAMES = { Forest: L('Посадить лес'), Jungle: L('Вырастить джунгли'), Swamp: L('Заболотить') };
const terrWork = (id, c) => !c || !c.toName ? null : id === 'cultivate' ? CLEAR_NAMES[c.from] || L`Расчистить → ${c.toName}` : id === 'plant' ? PLANT_NAMES[c.to] || L`Засадить → ${c.toName}` : id === 'transform' ? L`Преобразить → ${c.toName}` : null;
unitActions = u => {
  const can = S.can.get(u.id) || [], has = id => can.find(x => x.id === id), a = { main: [], move: [], work: [], orders: [] };
  const item = (id, src, extra) => ({ id, name: terrWork(id, src) || (src && src.name) || ORDER_NAMES[id] || id, ...extra });
  if (has('found')) a.main.push({ id: 'found', name: L('Основать город'), short: L('Основать'), primary: true });
  if (has('join')) a.main.push({ id: 'join', name: L('Войти в город'), short: L('В город') });
  a.move.push({ id: 'aim', name: L('Идти') });
  if (has('home')) a.move.push(item('home'));
  ['road', 'irrigate', 'mine', 'cultivate', 'plant', 'transform', 'fortress', 'cleanup'].forEach(id => { if (has(id)) a.work.push(item(id, has(id))); });
  // Two different orders with two different names: «Автоулучшение» builds roads, irrigation and mines
  // without being told, «Разведка» walks into the unknown. Workers get the first, soldiers the second,
  // Settlers both, and for Settlers neither goes to the quick row, where founding a city belongs
  const d = UNITS[u.type];
  if (d.work && has('auto')) a.orders.push({ id: 'autowork', name: L('Авто\u00ADулучшение'), short: L('Улучшать'), quiet: !!d.settle });
  if ((!d.work || d.settle) && has('explore')) a.orders.push({ id: 'autoexplore', name: L('Разведка'), short: L('Разведка'), quiet: !!d.settle });
  a.orders.push({ id: 'wait', name: L('Ждать') });
  if (has('fortify')) a.orders.push(item('fortify'));
  if (has('sentry')) a.orders.push(item('sentry'));
  a.orders.push({ id: 'skip', name: L('Пропустить') });
  if (u.status) a.orders.push({ id: 'wake', name: L('Отменить приказ') });
  a.orders.push({ id: 'actionlist', name: L('Другие действия') });
  ['pillage', 'homecity', 'upgrade'].forEach(id => { if (has(id)) a.orders.push(item(id)); });
  return a;
};
const orderOf = { autoexplore: 'explore', autowork: 'auto' };
['road', 'irrigate', 'mine', 'cultivate', 'plant', 'transform', 'fortress', 'cleanup', 'fortify', 'sentry', 'autoexplore', 'autowork', 'pillage', 'homecity', 'upgrade', 'home', 'skip', 'wait', 'wake', 'join'].forEach(id => {
  ORDER[id] = u => { send('order', u.id, orderOf[id] || id); if (id !== 'wake' && id !== 'homecity' && id !== 'upgrade') selectNext(u.id, id !== 'wait'); };
});
['cultivate', 'plant', 'transform'].forEach(id => {
  const plain = ORDER[id];
  ORDER[id] = u => { const c = (S.can.get(u.id) || []).find(x => x.id === id); if (c && c.toName) toast(L`${terrWork(id, c).split(' → ')[0]}: клетка станет «${c.toName}».`); plain(u); };
});
const AUTO_SAYS = { autowork: name => L`${name} сами строят дороги, орошение и шахты. Отменить: «Отменить приказ».`, autoexplore: name => L`${name} сами открывают карту. Отменить: «Отменить приказ».` };
['autowork', 'autoexplore'].forEach(id => { const plain = ORDER[id]; ORDER[id] = u => { toast(AUTO_SAYS[id](UNITS[u.type].name)); plain(u); }; });
ORDER.found = u => send('order', u.id, 'found');
ORDER.aim = () => { toast(L('Проведи пальцем от юнита до клетки. Или коснись нужной клетки на карте.')); ui.open = false; renderHud(); };
ORDER.actionlist = u => { send('focus', u.id); send('actionlist'); };
ACT.foundCity = () => { const name = $('#cityname').value.trim(), id = ACT._foundFor; closeModal(); if (id) send('cityname', id, name); };
ACT.foundCancel = () => { const id = ACT._foundFor; closeModal(); if (id) send('citynamecancel', id); };
ACT.disband = () => { const u = selected(); confirmBox(L`Распустить: ${UNITS[u.type].name}?`, L('Юнит исчезнет насовсем.'), L('Распустить'), () => { send('order', u.id, 'disband'); }, true); };
ACT.deselect = () => select(null);
ACT.pickUnit = a => select(G.units.find(u => u.id === +a));
// Freeciv lets one unit at a time choose an action, so the choice must always end in an action or a cancel.
// A dialog closed any other way (tap beside it, swipe, Back, another window on top) used to leave the
// choice open, and from then on every attack or other move onto a foreign unit did nothing.
const dropActions = () => { if (ACT._actor) { const id = ACT._actor; ACT._actor = 0; send('cancelaction', id); } };
const closeModalKeepChoice = closeModal, modalKeepChoice = modal;
// A closed window lets the next waiting one open (a new technology, a village, the choice of research)
closeModal = () => { dropActions(); closeModalKeepChoice(); setTimeout(ping, 0); };
modal = inner => { dropActions(); modalKeepChoice(inner); };
ACT.closeModal = closeModal;
function showActions(m) {
  if (!m.list.length) { dropActions(); send('cancelaction', m.actor); return; }
  modal(`<h2>${L('Что сделать?')}</h2><div class="row">${m.list.map((x, i) => `<button class="item" style="background:var(--raised)" data-act="doAction" data-arg="${i}"><span class="t"><b>${esc(x.name.replace(/&/g, ''))}</b><span class="sub">${esc(x.prob || '')}</span></span></button>`).join('')}</div><button class="btn tall" style="margin-top:8px" data-act="cancelAction">${L('Отмена')}</button>`);
  ACT._actor = m.actor; ACT._actionData = m;
}
function showPillage(m) {
  ACT._pillage = m;
  modal(`<h2>${L('Что разграбить?')}</h2><div class="row">${m.list.map(e => `<button class="item" style="background:var(--raised)" data-act="pillageDo" data-arg="${e.id}"><span class="t"><b>${esc(e.name)}</b></span></button>`).join('')}</div><button class="btn tall" style="margin-top:8px" data-act="closeModal">${L('Отмена')}</button>`);
}
ACT.pillageDo = a => { closeModal(); send('pillagedo', ACT._pillage.uid, a); };
ACT.doAction = a => { const m = ACT._actionData, x = m.list[+a]; ACT._actor = 0; closeModal(); send('doaction', x.id, m.actor, x.target, x.sub); };
ACT.cancelAction = () => { const m = ACT._actionData; ACT._actor = 0; closeModal(); send('cancelaction', m.actor); };

endTurn = () => {
  if (G.waiting) return;
  if (settings.warn && idleUnits().some(u => !u.waited) && !ui.forceEnd) {
    const n = idleUnits().length;
    modal(`<h2>${L('Завершить ход?')}</h2><p class="sub">${L`У ${n} ${plural(n, 'юнита', 'юнитов', 'юнитов')} ещё есть ходы.`}</p>
      <div class="row c2"><button class="btn tall" data-act="closeNext">${L('К юниту')}</button><button class="btn tall main" id="endAnyway" data-act="endAnyway">${L('Завершить')}</button></div>`);
    return;
  }
  ui.forceEnd = false; ui.aim = null; ui.open = false; G.waiting = true;
  send('endturn'); renderHud();
  if (window.STORE) { STORE.onTurn(); STORE.afterEndTurn(); }
};
ACT.endTurn = endTurn;
ACT.closeNext = () => { closeModal(); selectNext(); };
const baseRenderHud = renderHud;
renderHud = () => {
  baseRenderHud();
  const b = $('#endTurn');
  if (b && G && G.waiting) { b.textContent = L('Ходят соперники…'); b.classList.remove('main'); b.classList.add('off'); }
};

/* ---------- Cities ---------- */
cityYield = c => c.yld || { food: 0, surplus: 0, shields: 0, trade: 0, gold: 0, sci: 0 };
growTurns = c => (c.growIn > 0 && c.growIn < 1000 ? c.growIn : null);
catalogItem = q => UNITS[q.k] || BUILDINGS[q.k] || WONDERS[q.k];
buyPrice = c => c.buy || 0;
popText = c => L`Размер ${c.size}`;
cityTiles = c => {
  const o = S.opts.get(c.id);
  if (o) return o.tiles.filter(t => t[0] !== c.x || t[1] !== c.y).map(t => [t[0], t[1]]);
  return baseCityTiles(c);
};
tileYield = (x, y) => {
  const c = city(), o = c && S.opts.get(c.id), t = o && o.tiles.find(p => p[0] === x && p[1] === y);
  return t ? [t[2], t[3], t[4]] : G.output[K(x, y)] || (T(x, y) && T(x, y).y) || [0, 0, 0];
};
cityLook = ct => ({ band: ct.size >= 8 ? 3 : ct.size >= 4 ? 2 : 1, walls: !!ct.walled, cap: !!ct.cap });
const baseGoTo = goTo;
goTo = name => { if ((name === 'city' || name === 'production') && ui.city) send('cityopts', 0, ui.city); if (name === 'saves') send('saves'); baseGoTo(name); };
const baseOpenCity = openCity;
openCity = id => { const c = G.cities.find(x => x.id === id); if (!c) { const o = G.others.find(x => x.id === id); if (o) { const p = S.players.get(o.owner), who = p ? `${o.name}: ${p.name}` : o.name; toast(`${L`${who}, размер ${o.size}.`} ${o.occ ? L('В городе стоит гарнизон.') : L('Гарнизона нет.')}`); } return; } baseOpenCity(id); };
ACT.openCity = a => openCity(+a);
ACT.buy = () => { const c = city(), it = c.queue[0] && catalogItem(c.queue[0]); if (!it) { toast(L('Сначала выбери, что строить.')); return; } if (c.bought) { toast(L('В этом городе сегодня уже покупали.')); return; } const p = buyPrice(c); if (!p) { toast(L('Сейчас купить нельзя.')); return; } if (p > G.gold) { toast(L`Не хватает золота: нужно ${p}, есть ${G.gold}.`); return; } confirmBox(L`Купить: ${it.name}?`, L`Будет готово к следующему ходу. Цена ${p} золота.`, L`Купить за ${p}`, () => send('buy', c.id)); };
ACT.sellAsk = a => { const d = BUILDINGS[a] || WONDERS[a], c = city(); if (WONDERS[a]) { toast(L('Чудо света продать нельзя.')); return; } confirmBox(L`Продать: ${d.name}?`, L`Получишь ${d.cost} золота. Продавать можно одно здание в ход.`, L('Продать'), () => send('sell', c.id, d.id), true); };
const targetOf = k => (UNITS[k] ? ['1', UNITS[k].id] : ['0', (BUILDINGS[k] || WONDERS[k]).id]);
queueChanged = c => {
  if (!c.queue.length) { send('production', c.id, ...targetOf(COINAGE)); send('worklist', c.id, ''); return; }
  const [u, id] = targetOf(c.queue[0].k);
  send('production', c.id, u, id);
  // Coinage repeated at the end of the list tells the server the player wants it, also after the things before it
  const rest = c.queue.slice(1); if (c.queue[c.queue.length - 1].k === COINAGE) rest.push({ k: COINAGE });
  send('worklist', c.id, rest.map(q => targetOf(q.k).join(' ')).join(' '));
};
ACT.enqueue = a => { const c = city(); if (c.queue.length >= 16) { toast(L('В очереди максимум 16 пунктов.')); return; } c.queue.push({ k: a }); queueChanged(c); render(); };
ACT.unqueue = a => { const c = city(); c.queue.splice(+a, 1); queueChanged(c); render(); };
prodItems = (c, tab) => {
  const o = S.opts.get(c.id); if (!o) return [];
  if (tab === 'units') return o.units.map(([id, cost, turns]) => ({ k: R.units[id].rule, cost, turns }));
  return o.buildings.filter(([id]) => (tab === 'wonders') === !!R.builds[id].wonder).filter(([id]) => !c.queue.some(q => q.k === R.builds[id].rule)).map(([id, cost, turns]) => ({ k: R.builds[id].rule, cost, turns }));
};
cityWorkerTap = (c, x, y) => { if (c.gov.on) toast(L('Управляющий выключен: теперь жители и производство на тебе.')); send('cma', c.id, 'off'); send('worker', c.id, x, y); };
ACT.govToggle = () => { const c = city(); send('cma', c.id, c.gov.on ? 'off' : c.gov.goal); };
ACT.govGoal = a => { const c = city(); c.gov.goal = a; send('cma', c.id, a); };
ACT.govAll = () => { const c = city(); G.cities.forEach(o => { o.gov.goal = c.gov.goal; send('cma', o.id, c.gov.on ? c.gov.goal : 'off'); }); toast(L('Применено ко всем городам.')); };

/* ---------- Research and treasury ---------- */
canLearn = t => !!(G.canLearn && G.canLearn.has(t));
techCost = () => Math.max(1, G.research.cost || 1);
researchTurns = () => { const r = G.research; return Math.max(1, Math.ceil((techCost() - r.bulbs) / Math.max(1, r.perturn || 1))); };
income = () => G.incomeNow || 0;
ACT.setTech = a => { send('research', TECHS[a].id); };
ACT.setGoal = a => { if (G.techs.includes(a)) { toast(L('Эта технология уже изучена.')); return; } send('goal', TECHS[a].id); back(); };
let rateTimer = 0;
ratesChanged = () => { clearTimeout(rateTimer); rateTimer = setTimeout(() => send('rates', G.rates.tax, G.rates.lux, G.rates.sci), 250); };
ACT.govPick = () => {
  modal(`<h2>${L('Правительство')}</h2><div class="row">${R.govs.filter(g => g.rule !== 'Anarchy' || g.id === G.gov).map(g => { const ok = G.govsOk && G.govsOk.has(g.id); return `<button class="item ${G.gov === g.id ? 'on' : ''} ${ok ? '' : 'locked'}" style="background:var(--raised)" data-act="setGov" data-arg="${g.id}"><span class="t"><b>${esc(g.name)}</b><span class="sub">${ok ? L('Доступно') : L('Пока недоступно')}</span></span></button>`; }).join('')}</div><button class="btn tall" style="margin-top:8px" data-act="closeModal">${L('Закрыть')}</button>`);
};
ACT.setGov = a => {
  const id = +a; if (id === G.gov) { closeModal(); return; }
  if (!G.govsOk.has(id)) { toast(L('Сначала изучи нужную технологию.')); return; }
  confirmBox(L`Сменить правительство: ${GOVS[id].name}?`, L('Начнётся революция: на время страна окажется в анархии.'), L('Начать революцию'), () => send('gov', id), true);
};

/* ---------- Diplomacy ---------- */
SCREENS.diplomacy = () => {
  const list = G.rivals.filter(p => p.alive && p.ds !== undefined && p.ds !== 5);
  const me = S.players.get(S.game.me);
  return `${bar(L('Страны'), L`Встречено ${list.length} из ${G.rivals.length}`)}<div class="scroll">
    ${me && me.ss ? shipBox(me) : ''}
    ${list.length ? list.map(p => { const n = R.natById.get(p.nation); return `<div class="box"><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:17px">${n ? esc(n[0]) : esc(p.name)}</b><b style="font-size:13px;color:${dsColor[p.ds] || 'var(--muted)'}">${DS[p.ds] ? L(DS[p.ds]) : ''}</b></div>
      <div class="sub">${L`Лидер: ${esc(p.name)}`}${p.embassy ? ` · ${L`Посольство есть · Золото: ${p.gold}`}` : ''}<br>${L`Городов: ${p.cities}, очки: ${Math.max(0, p.score)}`}${rivalShip(p)}</div>
      <div class="row c2" style="margin-top:10px"><button class="btn" data-act="talk" data-arg="${p.id}">${L('Переговоры')}</button>
      ${p.ds === 1 ? '' : `<button class="btn danger" data-act="warAsk" data-arg="${p.id}">${p.ds === 3 || p.ds === 4 ? L('Разорвать договор') : L('Объявить войну')}</button>`}</div></div>`; }).join('') : `<div class="box"><b>${L('Пока никого не встретили')}</b><div class="sub">${L('Отправь разведчика исследовать карту.')}</div></div>`}
    </div>`;
};
ACT.talk = a => send('meet', a);
ACT.warAsk = a => { const p = S.players.get(+a), n = R.natById.get(p.nation); confirmBox(L`Разорвать договор: ${n ? n[0] : p.name}?`, L('Отношения ухудшатся, может начаться война.'), L('Разорвать'), () => { (S.iCancelled = S.iCancelled || new Set()).add(p.id); send('cancelpact', p.id, CLAUSE.cancel); }, true); };
function renderTreaty() {
  const d = S.deal; if (!d) return;
  const p = S.players.get(d.pid), n = p && R.natById.get(p.nation), me = S.game.me;
  const add = (giver, type, value, name) => `<button class="btn" data-act="clauseAdd" data-arg="${giver}:${type}:${value}">${esc(name)}</button>`;
  modal(`<h2>${L`Переговоры: ${n ? esc(n[0]) : ''}`}</h2>
    <div class="label">${L('В договоре')}</div>
    <div class="row">${d.clauses.length ? d.clauses.map(c => `<button class="item" style="background:var(--raised);min-height:48px" data-act="clauseDel" data-arg="${c.from}:${c.type}:${c.value}"><span class="t" style="font-size:14px">${esc(c.text)}</span><span class="sub">✕</span></button>`).join('') : `<div class="sub">${L('Пока пусто. Добавь условия ниже.')}</div>`}</div>
    <div class="sub" style="margin-top:6px">${d.okThey ? L('Соперник согласен.') : L('Соперник ещё не согласен.')}</div>
    <div class="label" style="margin-top:8px">${L('Договор')}</div><div class="row c2">${add(me, CLAUSE.ceasefire, 0, L('Прекращение огня'))}${add(me, CLAUSE.peace, 0, L('Мир'))}</div>
    <div class="label" style="margin-top:8px">${L('Ты даёшь')}</div><div class="row c2">${add(me, CLAUSE.gold, 50, L('Золото 50'))}${add(me, CLAUSE.embassy, 0, L('Посольство'))}${add(me, CLAUSE.seamap, 0, L('Морская карта'))}${add(me, CLAUSE.map, 0, L('Карта'))}${d.myTechs.slice(0, 8).map(i => add(me, CLAUSE.advance, i, R.techs[i].name)).join('')}</div>
    <div class="label" style="margin-top:8px">${L('Ты просишь')}</div><div class="row c2">${add(d.pid, CLAUSE.gold, 50, L('Золото 50'))}${add(d.pid, CLAUSE.embassy, 0, L('Посольство'))}${add(d.pid, CLAUSE.seamap, 0, L('Морская карта'))}${add(d.pid, CLAUSE.map, 0, L('Карта'))}${d.theirTechs.slice(0, 8).map(i => add(d.pid, CLAUSE.advance, i, R.techs[i].name)).join('')}</div>
    <div class="row c3" style="position:sticky;bottom:-1px;margin-top:12px;padding:8px 0 12px;background:var(--panel)"><button class="btn tall" data-act="treatyCancel">${L('Выйти')}</button><button class="btn tall main span2" data-act="treatyAccept">${d.okMe ? L('Вы согласны ✓') : L('Согласиться')}</button></div>`);
}
ACT.clauseAdd = a => { const [g, t, v] = a.split(':'); send('clause', S.deal.pid, g, t, v); };
ACT.clauseDel = a => { const [g, t, v] = a.split(':'); send('unclause', S.deal.pid, g, t, v); };
ACT.treatyAccept = () => send('accept', S.deal.pid);
ACT.treatyCancel = () => { const d = S.deal; S.deal = null; closeModal(); send('meetcancel', d.pid); };

/* ---------- Spaceship ---------- */
// Freeciv's space race: after the Apollo Program, cities build structurals, components and modules;
// the parts take their places as they are built (scripts/apply-patches.py) and the player launches.
const SS = { building: 1, flying: 2, arrived: 3 };
function shipBox(p) {
  const [state, structurals, components, modules, chance, years] = p.ss;
  const parts = L`Каркас: ${structurals} · двигатели и топливо: ${components} · модули: ${modules}`;
  if (state === SS.flying) return `<div class="box"><b style="font-size:17px">${L('Твой корабль в пути')}</b><div class="sub">${L`Прибудет к Альфе Центавра: ${esc(p.arrival || '')}`}<br>${L`Шанс долететь: ${chance}%`}</div></div>`;
  if (state === SS.arrived) return `<div class="box"><b style="font-size:17px">${L('Корабль долетел')}</b></div>`;
  return `<div class="box"><b style="font-size:17px">${L('Космический корабль')}</b><div class="sub">${parts}<br>${chance > 0 ? L`Шанс долететь: ${chance}% · полёт: ${years} ${plural(years, 'год', 'года', 'лет')}` : L('Чтобы лететь, нужны двигатель, топливо и по модулю каждого вида, и всё должно держаться на каркасе. Достраивай каркас, пока шанс не станет больше нуля.')}</div>
    <div class="sub" style="margin-top:4px">${L('Кто первым долетит до Альфы Центавра, тот победил. После запуска достраивать корабль нельзя.')}</div>
    <button class="btn tall main ${chance > 0 ? '' : 'off'}" style="margin-top:10px;width:100%" data-act="launchAsk">${L('Запустить корабль')}</button></div>`;
}
const rivalShip = p => !p.ss ? '' : p.ss[0] === SS.flying ? `<br><b style="color:var(--gold)">${L`Корабль в пути, прибудет: ${esc(p.arrival || '')}`}</b>` : p.ss[0] === SS.building ? `<br>${L('Строит космический корабль')}` : '';
ACT.launchAsk = () => {
  const me = S.players.get(S.game.me);
  if (!me || !me.ss || me.ss[4] <= 0) { toast(L('Корабль ещё не готов к полёту.')); return; }
  confirmBox(L('Запустить корабль?'), L`Шанс долететь: ${me.ss[4]}%, полёт: ${me.ss[5]} ${plural(me.ss[5], 'год', 'года', 'лет')}. Если враг захватит столицу, корабль погибнет.`, L('Запустить'), () => send('launch'));
};

/* ---------- End of the game ---------- */
function showGameOver() { closeModal(); ui.from = []; ui.screen = 'gameover'; render(); }
SCREENS.gameover = () => {
  const me = S.game.me, final = S.final || [], winners = final.filter(e => e.winner).map(e => S.players.get(e.id)).filter(Boolean);
  const natName = p => { const n = p && R.natById.get(p.nation); return n ? n[0] : p ? p.name : ''; };
  const mine = S.players.get(me), won = winners.some(p => p.id === me), byShip = winners.some(p => p.ss && p.ss[0] >= SS.flying);  // the server marks the ship arrived without sending it again
  let title, text;
  if (won) { if (window.STORE) setTimeout(STORE.won, 1500); title = L('Победа'); text = byShip ? L('Твой корабль первым долетел до Альфы Центавра.') : winners.length > 1 ? L('Все, кто остался, — твои союзники. Победа общая.') : L('Соперников не осталось. Мир твой.'); }
  else if (mine && !mine.alive) { title = L('Поражение'); text = L('Твоя цивилизация погибла.'); }
  else if (winners.length) { title = L('Поражение'); text = byShip ? L`Корабль: ${esc(winners.map(natName).join(', '))} первым долетел до Альфы Центавра.` : L`Победитель: ${esc(winners.map(natName).join(', '))}.`; }
  else { title = L('Игра окончена'); text = L('Партия завершена.'); }
  const score = p => { const e = final.find(x => x.id === p.id); return e ? e.score : Math.max(0, p.score); };
  const rows = [...S.players.values()].filter(p => !p.barb).sort((a, b) => score(b) - score(a));
  return `<div class="scroll" style="padding-top:calc(24px + env(safe-area-inset-top,0px))">
    <div class="box" style="text-align:center"><b style="font-size:28px;color:${won ? 'var(--gold)' : 'inherit'}">${title}</b><div class="sub" style="margin-top:6px;font-size:15px">${text}</div><div class="sub" style="margin-top:4px">${L`${esc(yearText(G ? G.year : ''))} · ход ${G ? G.turn : ''}`}</div></div>
    <div class="label" style="margin-top:8px">${L('Очки')}</div>
    ${rows.map(p => { const n = R.natById.get(p.nation); return `<div class="item" style="flex:none">${n ? flag(n) : ''}<span class="t"><b>${esc(natName(p))}${p.id === me ? ` · ${L('ты')}` : ''}</b><span class="sub">${p.alive ? esc(p.name) : L('Погибла')}</span></span><span class="v" style="color:${winners.includes(p) ? 'var(--gold)' : 'inherit'}">${score(p)}</span></div>`; }).join('')}
    </div><div class="foot"><button class="btn tall main" data-act="gameOverDone">${L('В меню')}</button></div>`;
};
ACT.gameOverDone = () => { ui.from = []; ui.screen = 'menu'; render(); };

/* ---------- Menu, new game, saves ---------- */
SCREENS.loading = () => `<div class="box" style="margin:auto 20px;text-align:center"><b style="font-size:19px">${L('Мир создаётся…')}</b><div class="sub" style="margin-top:6px">${L('Настоящий генератор Freeciv готовит карту и соперников.')}</div></div>`;
SCREENS.menu = () => {
  const live = G && S.game.state === 3, latest = S.saves[0];
  return `<div style="padding:0 20px calc(24px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:8px">
    <h1 style="font-size:40px;font-weight:700">Freeciv 1</h1><div class="sub" style="font-size:15px;margin-bottom:12px">${L('Пошаговая стратегия')}</div>
    ${live ? `<button class="btn main wide" style="min-height:72px;flex-direction:column;align-items:flex-start;padding:10px 16px;text-align:left" id="continue" data-act="resume"><span style="font-size:18px">${L('Продолжить')}</span><span style="font-weight:500;font-size:14px">${L`${esc(nation()[0])} · ${esc(yearText(G.year))} · ход ${G.turn}`}</span></button>`
    : latest ? `<button class="btn main wide" style="min-height:72px;flex-direction:column;align-items:flex-start;padding:10px 16px;text-align:left" data-act="loadName" data-arg="${esc(latest.name)}"><span style="font-size:18px">${L('Продолжить')}</span><span style="font-weight:500;font-size:14px">${esc(saveInfo(latest))}</span></button>` : ''}
    <button class="btn tall wide ${R.ready ? '' : 'off'}" data-act="newGameOpen">${R.ready ? L('Новая игра') : L('Запускаем сервер…')}</button>
    <button class="btn tall wide" data-act="go" data-arg="saves">${L('Сохранения')}</button>
    <button class="btn tall wide ${R.ready ? '' : 'off'}" data-act="pediaOpen" data-arg="">${L('Цивилопедия')}</button>
    <button class="btn tall wide" data-act="go" data-arg="settings">${L('Настройки')}</button>${window.STORE ? STORE.menuButton() : ''}</div>`;
};
ACT.newGameOpen = () => {
  if (!R.ready) { toast(L('Сервер ещё запускается.')); return; }
  // Choices of the full version left from before (or from a refunded purchase) fall back to the largest free ones
  if (window.STORE && STORE.optLocked('size', ui.setup.size)) ui.setup.size = 2;
  if (window.STORE && STORE.optLocked('rivals', ui.setup.rivals)) ui.setup.rivals = 5;  // index 5: six rivals
  if (window.STORE && ui.pick !== null && STORE.nationLocked(NATIONS[ui.pick])) ui.pick = null;
  goTo('newgame');
};
const baseResume = ACT.resume;
ACT.resume = () => { baseResume(); if (selected()) send('focus', selected().id); };
// The map grows with the number of players, so that everybody has room for about as many towns: a
// fixed 40 by 40 left each of six players land for three. Tiles of map for one player, by world size:
const ROOM = [670, 1150, 1800, 2700], LAND = [20, 30, 45];
const mapSide = (size, players) => Math.min(160, Math.round(Math.sqrt(ROOM[size] * players)));
// Freeciv's Easy, Normal and Hard play alike. The app takes Novice, Hard and Cheating, and the rules
// (default/ai_effects.ruleset, changed by scripts/apply-patches.py) set those three apart.
const LEVELS = ['/novice', '/hard', '/cheating'];
const isLive = () => !!G && S.game.state === 3;
function startNewGame() {
  const s = ui.setup, players = s.rivals + 2, size = mapSide(s.size, players);
  const n = NATIONS[ui.pick];
  // The ruleset goes first: choosing one resets the server settings to their defaults.
  // Classic keeps the first two Civilizations as the reference: Settlers cost 1 population, no Migrants.
  const cmds = [`/rulesetdir classic`, `/set mapsize XYSIZE`, `/set xsize ${size}`, `/set ysize ${size}`, `/set topology ""`, `/set wrap ""`, `/set aifill ${players}`, `/set landmass ${LAND[s.land]}`, `/set generator FRACTAL`, `/set startunits c`, `/set borders EXPAND`, `/set citymindist 4`, `/set nationset all`, LEVELS[s.hard]];
  tipsBegin(s.tips);
  G = null; S.game = {}; S.centered = false; ui.screen = 'loading'; ui.from = []; render();
  send('newgame', n ? n[7] : 0, cmds.join('|'));
}
ACT.startGame = () => {
  if (ui.pick === null || (S.pickable && !S.pickable.has(NATIONS[ui.pick][7]))) { ui.pick = null; toast(L('Сначала выбери страну.')); goTo('nations'); return; }
  if (window.STORE && STORE.nationLocked(NATIONS[ui.pick])) { STORE.paywall('nation'); return; }
  if (window.STORE && (STORE.optLocked('size', ui.setup.size) || STORE.optLocked('rivals', ui.setup.rivals))) { STORE.paywall(STORE.optLocked('size', ui.setup.size) ? 'size' : 'rivals'); return; }
  if (isLive()) confirmBox(L('Начать новую игру?'), L('Текущая партия закроется. Она сохраняется автоматически в начале каждого хода.'), L('Начать'), startNewGame); else startNewGame();
};
ACT.randomNation = () => { const list = NATIONS.map((n, i) => i).filter(i => (!S.pickable || S.pickable.has(NATIONS[i][7])) && !(window.STORE && STORE.nationLocked(NATIONS[i]))); ui.pick = list[Math.random() * list.length | 0]; render(); };
SCREENS.nations = () => {
  const counts = new Map(); NATIONS.forEach(n => n[9].forEach(g => counts.set(g, (counts.get(g) || 0) + 1)));
  const regions = [ALL_REGIONS, ...[...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(e => e[0])];
  return `${bar(L('Нация'))}<div style="flex:none;padding:0 16px 10px;display:flex;flex-direction:column;gap:10px">
    <label class="label" for="nationq">${L('Поиск')}</label><input id="nationq" type="search" placeholder="${L('Название страны')}" value="${esc(ui.nationQ)}" autocomplete="off" style="margin-top:-6px">
    <div class="chips">${regions.map(r => `<button class="chip ${ui.region === r ? 'on' : ''}" data-act="region" data-arg="${esc(r)}">${esc(r === ALL_REGIONS ? L(ALL_REGIONS) : r)}</button>`).join('')}</div></div>
    <div class="scroll" id="nationList">${nationList()}</div>
    <div class="foot" style="grid-template-columns:1fr 2fr"><button class="btn tall" data-act="randomNation">${L('Случайно')}</button>${pickDone()}</div>`;
};
nationList = () => {
  const q = ui.nationQ.trim().toLowerCase();
  const list = NATIONS.map((n, i) => [n, i]).filter(([n]) => (!S.pickable || S.pickable.has(n[7])) && (ui.region === ALL_REGIONS || n[9].includes(ui.region)) && (!q || n[0].toLowerCase().includes(q) || n[1].toLowerCase().includes(q)));
  // Today's countries come with the full version in the iOS app: they stay in the list with a lock
  const locked = n => window.STORE && STORE.nationLocked(n);
  return list.length ? list.map(([n, i]) => `<button class="item ${ui.pick === i ? 'on' : ''} ${locked(n) ? 'locked' : ''}" aria-pressed="${ui.pick === i}" data-act="pickNation" data-arg="${i}">${flag(n)}<span class="t"><b>${esc(n[0])}</b><span class="sub">${locked(n) ? L('Полная версия') : L`Лидер: ${esc(n[1])}`}</span></span>${locked(n) ? STORE.lock : ''}</button>`).join('') : `<div class="box"><b>${L('Ничего не найдено')}</b><div class="sub">${L('Попробуй другое название или выбери «Все».')}</div></div>`;
};
function saveInfo(r) { const m = r.name.match(/T(\d+)-Y(-?\d+)/); return m ? L`Ход ${+m[1]} · ${+m[2] < 0 ? L`${-m[2]} до н. э.` : L`${m[2]} н. э.`}` : r.name; }
allSaves = () => S.saves.map(r => ({ name: saveInfo(r), info: /-auto/.test(r.name) ? L('Автосохранение') : L('Своё сохранение'), at: r.at * 1000, auto: /-auto/.test(r.name), file: r.name }));
ACT.load = a => { const r = allSaves()[+a]; if (r) ACT.loadName(r.file); };
ACT.loadName = name => {
  const go = () => { G = null; S.game = {}; S.centered = false; ui.screen = 'loading'; ui.from = []; render(); send('load', name); };
  if (isLive()) confirmBox(L('Загрузить сохранение?'), L('Текущая партия закроется. Она сохраняется автоматически в начале каждого хода.'), L('Загрузить'), go); else go();
};
ACT.delSave = a => { const r = allSaves()[+a]; confirmBox(L('Удалить сохранение?'), L`${esc(r.name)}. Вернуть его будет нельзя.`, L('Удалить'), () => send('delsave', r.file), true); };
ACT.saveNow = () => { if (!G) { toast(L('Сейчас нечего сохранять.')); return; } send('save'); toast(L('Игра сохранена.')); setTimeout(() => send('saves'), 1500); };  // the server's own message is in the player's language, so do not wait for it
SCREENS.settings = () => {
  const row = (key, name, note) => `<button class="item" role="switch" aria-checked="${settings[key]}" data-act="toggleSetting" data-arg="${key}"><span class="t"><b>${name}</b><span class="sub">${note}</span></span><span class="switch ${settings[key] ? 'on' : ''}"><i></i></span></button>`;
  return `${bar(L('Настройки'))}<div class="scroll">${row('grid', L('Сетка на карте'), L('Видно границы клеток'))}${row('warn', L('Спрашивать перед концом хода'), L('Если у юнитов остались ходы'))}${row('follow', L('Камера следит за ходами'), L('Показывает, кто куда пошёл и где был бой'))}${row('askBuild', L('Спрашивать, что строить'), L('Когда город закончил стройку и очередь пуста'))}${tipsRow()}${langRow()}${window.STATS ? STATS.settingsRow() : ''}${window.STORE ? STORE.settingsRows() : ''}
    <div class="label" style="margin-top:8px">${L('Об игре')}</div><button class="item" data-act="go" data-arg="about"><span class="t"><b>${L('Freeciv, лицензия и исходный код')}</b><span class="sub">GNU GPL 2+</span></span></button></div>`;
};
// Freeciv is free software under the GPL: the app says so and where its whole source is.
// SOURCE_URL is the public repository of this project (android, ios, design and the Freeciv patches).
const SOURCE_URL = 'https://github.com/teslavr/freeciv-1';
SCREENS.about = () => {
  const link = SOURCE_URL ? `<button class="item" data-act="openUrl" data-arg="${esc(SOURCE_URL)}"><span class="t"><b>${L('Исходный код')}</b><span class="sub">${esc(SOURCE_URL.replace(/^https:\/\//, ''))}</span></span></button>` : '';
  return `${bar(L('Об игре'))}<div class="scroll">
    <div class="box"><b>${L('Построено на Freeciv')}</b><div class="sub" style="margin-top:6px">${L('Правила, искусственный интеллект, генератор карт и переводы — это Freeciv 3.2, свободная игра, которую с 1996 года делают сотни добровольцев.')}</div></div>
    <div class="box"><b>${L('Свободная лицензия')}</b><div class="sub" style="margin-top:6px">${L('Freeciv и эта игра распространяются по лицензии GNU General Public License версии 2 или более поздней. Исходный код игры открыт: его можно читать, менять и распространять на тех же условиях.')}</div></div>
    ${link}
    <button class="item" data-act="openUrl" data-arg="https://www.freeciv.org"><span class="t"><b>Freeciv</b><span class="sub">www.freeciv.org</span></span></button>
    <div class="box"><div class="sub">${L('Шрифт Golos Text — SIL Open Font License 1.1.')}</div></div></div>`;
};
// Links open in the system browser where the app can do that (iOS); elsewhere the address is shown
ACT.openUrl = url => { if (window.FreecivBridge.openUrl) window.FreecivBridge.openUrl(url); else toast(url); };
// The phone stores the language and starts the app again: the client and its catalog are chosen once per process.
// The game in progress goes back to its last autosave.
// The app restarts in the new language (the engine can start only once per process), so a running game is saved first
ACT.setLang = code => {
  if (!code || code === I18N.lang) { closeModal(); return; }
  const go = () => window.FreecivBridge.setLang(code);
  if (!G) { go(); return; }
  confirmBox(L('Сменить язык?'), L('Игра сохранится, приложение перезапустится. Продолжить можно из меню.'), L('Сменить язык'), () => { send('save'); setTimeout(go, 1500); });
};
ACT.jump = a => {
  const j = G.journal[+a], g = j && j.go; if (!g) return;
  ui.screen = 'game'; ui.from = [];
  const ct = g.tile && G.cities.find(c => c.x === g.tile[0] && c.y === g.tile[1]);
  if (ct) { openCity(ct.id); return; }
  if (g.tile) centerOn(g.tile[0], g.tile[1], true);
  render();
};
tileInfo = (X, Y) => {
  const [x, y] = tileAt(X, Y);
  if (!inMap(x, y) || !G.seen[K(x, y)]) { toast(L('Эта земля ещё не открыта.')); return; }
  // The page knows only what the terrain gives; the client knows what this player's government leaves of it
  ui.tileQ = { x, y, now: null, base: null };
  send('tile', x, y);
  showTileInfo();
};
function showTileInfo() {
  const q = ui.tileQ; if (!q) return;
  const { x, y } = q;
  const t = T(x, y), ex = (G.ex[K(x, y)] || []).map(r => (R.extras.filter(Boolean).find(e => e.rule === r) || {}).name).filter(Boolean), list = unitsAt(x, y), ct = cityAt(x, y), own = G.owners.get(K(x, y));
  const v = q.now || G.output[K(x, y)] || t.y;
  const names = [L('Еда'), L('Щиты'), L('Торговля')];
  const lost = q.now && q.base ? names.map((n, i) => q.now[i] < q.base[i] ? `${n} ${q.base[i]}` : '').filter(Boolean) : [];
  const gov = G.gov !== undefined && GOVS[G.gov] ? GOVS[G.gov].name : L('правительство');
  const whose = u => { const p = !u.mine && S.players.get(u.owner), name = UNITS[u.type].name; return !p ? name : p.barb === 3 ? L`${name} (дикие звери)` : p.barb ? L`${name} (варвары)` : `${name} (${(R.natById.get(p.nation) || [p.name])[0]})`; };
  modal(`<h2>${esc(t.name)}</h2><p class="sub">${L`Еда ${v[0]} · Щиты ${v[1]} · Торговля ${v[2]}`}${t.ocean ? '' : ' · ' + L`Стоимость хода ${t.cost}`}</p>
    ${lost.length ? `<p class="sub" style="color:var(--gold)">${L`Сейчас клетка даёт меньше: «${esc(gov)}» срезает её доход. Без этого было бы: ${esc(lost.join(', '))}.`}</p>` : ''}
    ${ex.length ? `<p>${L`На клетке: ${esc(ex.join(', '))}`}</p>` : ''}${own !== undefined && S.players.get(own) ? `<p>${L`Земля: ${esc(S.players.get(own).name)}`}</p>` : ''}
    ${ct ? `<p>${L`Город: ${esc(ct.name)}, размер ${ct.size}`}</p>` : ''}${list.length ? `<div class="label">${L('Юниты')}</div><div class="row">${list.map(u => `<button class="item" style="background:var(--raised)" data-act="pediaOpen" data-arg="units:${UNITS[u.type].id}">${unitIcon(u.type)}<span class="t"><b>${esc(whose(u))}</b>${unitStrength(u)}</span><span class="sub">?</span></button>`).join('')}</div>` : ''}
    <div class="row c2"><button class="btn tall" data-act="pediaOpen" data-arg="terrain:${t.id}">${L('Цивилопедия')}</button><button class="btn tall" data-act="closeModal">${L('Закрыть')}</button></div>`);
}
HANDLERS.tilef = m => {
  const q = ui.tileQ;
  if (!q || q.x !== m.x || q.y !== m.y || $('#modal').hidden) return;
  q.now = m.now; q.base = m.base; showTileInfo();
};

/* ---------- Civilopedia ----------
   Lists come from the rules the client already holds; the long text of each entry is the ruleset's own help,
   asked from the client one entry at a time. */
const PCLS = { Land: L('Сухопутный'), 'Small Land': L('Сухопутный'), 'Big Land': L('Сухопутный, тяжёлый'), Merchant: L('Торговый'), Sea: L('Морской'), Trireme: L('Прибрежный'), Air: L('Воздушный'), Helicopter: L('Воздушный'), Missile: L('Ракета') };
const PEDIA = [
  { id: 'units', title: L('Юниты'), kind: 'unit', note: L('Что умеют и сколько стоят'), items: () => R.units.filter(u => u && !/^(Leader|Barbarian Leader)$/.test(u.rule)) },
  { id: 'buildings', title: L('Здания'), kind: 'building', note: L('Что строить в городах'), items: () => R.builds.filter(b => b && !b.wonder) },
  { id: 'wonders', title: L('Чудеса света'), kind: 'building', note: L('Строятся один раз на весь мир'), items: () => R.builds.filter(b => b && b.wonder) },
  { id: 'techs', title: L('Технологии'), kind: 'tech', note: L('Что открывает каждая'), items: () => R.techs.filter(Boolean) },
  { id: 'govs', title: L('Правительства'), kind: 'gov', note: L('Как устроена власть'), items: () => R.govs.filter(Boolean) },
  { id: 'terrain', title: L('Местность'), kind: 'terrain', note: L('Что даёт каждая клетка'), items: () => R.ter.filter(t => t && t.rule !== 'Inaccessible') }
];
S.help = new Map(); S.helpAsked = new Set(); S.helpOpen = new Set();
ui.pedia = { cat: null, id: null }; ui.pediaNav = []; ui.pediaDirect = false;
const pediaCat = id => PEDIA.find(c => c.id === id);
const pediaItem = (cat, id) => { const c = pediaCat(cat); return c && c.items().find(x => x.id === +id); };
const pediaBar = (title, sub) => `<div class="bar"><button class="icon" aria-label="${L('Назад')}" data-act="pediaBack">‹</button><div class="t"><h1>${esc(title)}</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div></div>`;
const pediaRow = (cat, x, sub, icon) => `<button class="item" data-act="pediaGo" data-arg="${cat}:${x.id}">${icon || ''}<span class="t"><b>${esc(x.name)}</b>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</span><span class="v">›</span></button>`;
function pediaSub(cat, x) {
  if (cat === 'units') return [x.att || x.def ? L`Атака ${x.att} · Защита ${x.def}` : '', L`Ход ${x.moves}`, L`${x.cost} щитов`].filter(Boolean).join(' · ');
  if (cat === 'buildings' || cat === 'wonders') return L`${x.cost} щитов` + (x.upkeep ? ' · ' + L`содержание ${x.upkeep}` : '');
  if (cat === 'techs') return x.req.length ? L`Нужно: ${x.req.map(i => R.techs[i] ? R.techs[i].name : '').filter(Boolean).join(', ')}` : L('Начальная технология');
  if (cat === 'terrain') return x.ocean ? L`Еда ${x.y[0]} · Щиты ${x.y[1]} · Торговля ${x.y[2]}` : L`Еда ${x.y[0]} · Щиты ${x.y[1]} · Торговля ${x.y[2]} · ход ${x.cost}`;
  return '';
}
// The generated help is a long list of bullets; the ruleset's own prose, which says what the entry is for, comes first
function pediaText(key, text) {
  const sty = 'margin:6px 0 0;font-size:14px;line-height:1.5;user-select:text;-webkit-user-select:text';
  if (text === undefined) return `<p style="${sty}">${L('Загружаем…')}</p>`;
  if (!text) return `<p style="${sty}">${L('У этой записи нет описания.')}</p>`;
  const bullets = [], prose = [];
  text.split('\n').forEach(l => {
    if (/^\s*[•*]/.test(l)) bullets.push(l.replace(/^\s*[•*]\s*/, ''));
    else if (/^\s+\S/.test(l) && bullets.length) bullets[bullets.length - 1] += ' ' + l.trim();
    else prose.push(l);
  });
  const lead = prose.join('\n').trim(), open = S.helpOpen.has(key), shown = open ? bullets : bullets.slice(0, 6);
  return `${lead ? `<p style="${sty};white-space:pre-line">${esc(lead)}</p>` : ''}
    ${shown.length ? `<ul style="${sty};padding-left:20px">${shown.map(b => `<li style="margin-bottom:4px">${esc(b)}</li>`).join('')}</ul>` : ''}
    ${bullets.length > 6 ? `<button class="btn wide" style="margin-top:8px" data-act="pediaMore" data-arg="${key}">${open ? L('Свернуть') : L`Показать всё (${bullets.length})`}</button>` : ''}`;
}
ACT.pediaMore = a => { if (S.helpOpen.has(a)) S.helpOpen.delete(a); else S.helpOpen.add(a); render(); };
function pediaDetail() {
  const { cat, id } = ui.pedia, c = pediaCat(cat), it = pediaItem(cat, id);
  if (!it) return `${pediaBar(c.title)}<div class="scroll"><div class="box"><b>${L('Такой записи нет.')}</b></div></div>`;
  const stat = (name, val, color) => `<div><span class="label">${name}</span><b class="num"${color ? ` style="color:${color}"` : ''}>${val}</b></div>`;
  const link = (to, i, sub) => { const x = pediaItem(to, i); return x ? pediaRow(to, x, sub) : ''; };
  let head = '', stats = [], rel = '';
  if (cat === 'units') {
    head = `<div style="display:flex;align-items:center;gap:12px">${unitIcon(it.rule)}<div><b style="font-size:20px">${esc(it.name)}</b><div class="sub">${PCLS[it.cls] || ''}</div></div></div>`;
    if (it.att || it.def) stats.push(stat(L('Атака'), it.att, 'var(--red)'), stat(L('Защита'), it.def, 'var(--blue)'));
    stats.push(stat(L('Ход'), it.moves), stat(L('Здоровье'), it.hp), stat(L('Огонь'), it.fp), stat(L('Цена'), L`${it.cost} щ.`, 'var(--gold)'));
    if (it.pop) stats.push(stat(L('Жителей'), '−' + it.pop, 'var(--green)'));
    if (it.tech.length) rel = `<div class="label">${L('Нужна технология')}</div>${link('techs', it.tech[0])}`;
  } else if (cat === 'buildings' || cat === 'wonders') {
    head = `<b style="font-size:20px">${esc(it.name)}</b>`;
    stats.push(stat(L('Цена'), L`${it.cost} щ.`, 'var(--gold)'));
    if (cat === 'buildings') stats.push(stat(L('Содержание'), it.upkeep ? L`${it.upkeep} зол.` : L('нет')));
    if (it.tech.length) rel = `<div class="label">${L('Нужна технология')}</div>${link('techs', it.tech[0])}`;
  } else if (cat === 'techs') {
    head = `<b style="font-size:20px">${esc(it.name)}</b>`;
    const req = it.req.map(i => link('techs', i)).join('');
    const gives = [];
    R.units.forEach(u => { if (u && u.tech[0] === it.id && !/^(Leader|Barbarian Leader)$/.test(u.rule)) gives.push(link('units', u.id, L('Юнит'))); });
    R.builds.forEach(b => { if (b && b.tech[0] === it.id) gives.push(link(b.wonder ? 'wonders' : 'buildings', b.id, b.wonder ? L('Чудо света') : L('Здание'))); });
    R.techs.forEach(t => { if (t && t.req.includes(it.id)) gives.push(link('techs', t.id, L('Следующая технология'))); });
    if (G && G.techs && G.techs.includes(R.techs[it.id].rule)) head += `<div class="sub" style="color:var(--green)">${L('Уже изучена')}</div>`;
    rel = `${req ? `<div class="label">${L('Требует')}</div>${req}` : ''}${gives.length ? `<div class="label" style="margin-top:8px">${L('Открывает')}</div>${gives.join('')}` : ''}`;
  } else if (cat === 'govs') {
    head = `<b style="font-size:20px">${esc(it.name)}</b>${G && G.gov === it.id ? `<div class="sub" style="color:var(--green)">${L('Сейчас у вас это правительство')}</div>` : ''}`;
  } else if (cat === 'terrain') {
    head = `<b style="font-size:20px">${esc(it.name)}</b>`;
    stats.push(stat(L('Еда'), it.y[0], 'var(--green)'), stat(L('Щиты'), it.y[1], 'var(--blue)'), stat(L('Торговля'), it.y[2], 'var(--gold)'));
    if (!it.ocean) stats.push(stat(L('Стоимость хода'), it.cost));
  }
  const key = `${c.kind}:${it.id}`, text = S.help.get(key);
  if (text === undefined && !S.helpAsked.has(key)) { S.helpAsked.add(key); send('help', c.kind, it.id); }
  return `${pediaBar(c.title)}<div class="scroll">
    <div class="box">${head}</div>
    ${stats.length ? `<div class="yields" style="touch-action:auto">${stats.join('')}</div>` : ''}
    <div class="box"><div class="label">${L('Описание')}</div>${pediaText(key, text)}</div>
    ${rel}</div>`;
}
SCREENS.pedia = () => {
  const { cat, id } = ui.pedia;
  if (!R.ready) return `${pediaBar(L('Цивилопедия'))}<div class="scroll"><div class="box"><b>${L('Правила ещё загружаются')}</b><div class="sub">${L('Подождите несколько секунд и откройте раздел снова.')}</div></div></div>`;
  if (!cat) return `${pediaBar(L('Цивилопедия'), L('Всё об этой игре'))}<div class="scroll">${PEDIA.map(c => `<button class="item" data-act="pediaGo" data-arg="${c.id}:"><span class="t"><b>${c.title}</b><span class="sub">${c.note} · ${c.items().length}</span></span><span class="v">›</span></button>`).join('')}</div>`;
  if (id === null || id === undefined || Number.isNaN(id)) {
    const c = pediaCat(cat);
    return `${pediaBar(c.title)}<div class="scroll">${c.items().map(x => pediaRow(cat, x, pediaSub(cat, x), cat === 'units' ? unitIcon(x.rule) : '')).join('')}</div>`;
  }
  return pediaDetail();
};
const pediaTop = () => { const sc = document.querySelector('#screen .scroll'); if (sc) sc.scrollTop = 0; };
ACT.pediaOpen = a => {
  closeModal();
  const [cat, id] = String(a || '').split(':');
  ui.pediaNav = []; ui.pediaDirect = !!(cat && id);
  ui.pedia = cat ? { cat, id: id ? +id : null } : { cat: null, id: null };
  if (ui.screen === 'pedia') { render(); pediaTop(); } else goTo('pedia');
};
ACT.pediaGo = a => {
  const [cat, id] = a.split(':');
  ui.pediaNav.push(ui.pedia); ui.pedia = { cat, id: id ? +id : null };
  render(); pediaTop();
};
ACT.pediaBack = () => {
  const prev = ui.pediaNav.pop();
  if (prev) { ui.pedia = prev; render(); pediaTop(); return; }
  if (ui.pediaDirect) { ui.pediaDirect = false; back(); return; }
  if (ui.pedia.id !== null && ui.pedia.id !== undefined) { ui.pedia = { cat: ui.pedia.cat, id: null }; render(); pediaTop(); return; }
  if (ui.pedia.cat) { ui.pedia = { cat: null, id: null }; render(); pediaTop(); return; }
  back();
};
// Rank from the ruleset with its combat bonus, for example "ветеран, сила +50%"; the lowest rank is not shown
vetName = u => { const v = R.vets && R.vets[u.vet]; return u.vet && v ? L`${v.name[0].toUpperCase()}${v.name.slice(1)}, сила +${v.power - 100}%` : ''; };
ACT.pediaUnit = () => { const u = selected(); if (u && UNITS[u.type]) ACT.pediaOpen(`units:${UNITS[u.type].id}`); };
HANDLERS.help = m => {
  S.help.set(`${m.kind}:${m.id}`, m.text || '');
  if (ui.screen === 'pedia') render();
};

/* The sample game of the browser version has no place here */
// A world to explore is the reason to play: the biggest map comes first
ui.setup.size = 3;
G = null; ui.screen = 'menu'; render();
window.FCpump();
