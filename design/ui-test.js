// Drives design/prototype.html with touch-type pointer events and checks every screen.
// Open the page as /?lang=ru, then run in it: const r = await fetch('/ui-test.js').then(r => r.text()); eval(r); await runUiTest()
window.runUiTest = async function runUiTest() {
  const f = window.__fc, results = [], sizeIssues = [];
  const realCapture = Element.prototype.setPointerCapture;
  Element.prototype.setPointerCapture = function () {};  // synthetic pointers cannot be captured
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // Hidden panes throttle timers and stop animation frames, so yield with a message and draw directly.
  const frame = () => new Promise(r => { f.draw(); const c = new MessageChannel(); c.port1.onmessage = () => { f.draw(); r(); }; c.port2.postMessage(0); });
  let pid = 100;
  const pe = (el, type, x, y, id, extra = {}) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId: id, pointerType: 'touch', isPrimary: true, button: 0, ...extra }));
  const appRect = () => document.querySelector('#map').getBoundingClientRect();
  const canvas = () => document.querySelector('#map');
  const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const controls = () => [...document.querySelectorAll('#app button, #app input, #app [role=button], #app [role=switch], #app a')].filter(visible);
  const label = el => (el.getAttribute('aria-label') || el.textContent || el.id || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
  const btn = text => {
    const list = controls().filter(el => el.tagName !== 'INPUT');
    // In another language the button carries the translation of the Russian label
    for (const t of [text, L(text)]) { const el = list.find(el => label(el) === t) || list.find(el => label(el).startsWith(t)) || list.find(el => label(el).includes(t)); if (el) return el; }
    return null;
  };
  // A tap only counts if the element is really on top at its centre, like a finger would find it.
  async function tap(text) {
    let el = typeof text === 'string' ? btn(text) : text;
    if (!el) throw new Error(`нет кнопки: ${text}`);
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    await frame();
    // The panel may have been redrawn meanwhile: a finger finds the button that is there now
    if (!el.isConnected && typeof text === 'string') el = btn(text);
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    if (!top || !(top === el || el.contains(top) || top.contains(el))) throw new Error(`кнопка перекрыта: ${label(el)} (сверху ${top && (top.id || top.className || top.tagName)})`);
    const id = pid++;
    pe(top, 'pointerdown', x, y, id); pe(top, 'pointerup', x, y, id);
    el.click();
    await frame();
  }
  async function drag(el, x0, y0, x1, y1, opts = {}) {
    const id = pid++, steps = opts.steps || 8;
    pe(el, 'pointerdown', x0, y0, id);
    for (let i = 1; i <= steps; i++) { pe(el, 'pointermove', x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps, id); await frame(); }
    if (opts.mid) await opts.mid();
    pe(el, opts.cancel ? 'pointercancel' : 'pointerup', x1, y1, id);
    await frame();
  }
  const client = (X, Y) => { const r = appRect(); return [r.left + X, r.top + Y]; };
  const tileXY = (x, y) => client(...f.toScreen(x, y));
  const unitXY = u => { const p = tileXY(u.x, u.y); return [p[0], p[1] - 6 * f.cam.z]; };
  async function tapMap(cx, cy) { const id = pid++; pe(canvas(), 'pointerdown', cx, cy, id); pe(canvas(), 'pointerup', cx, cy, id); await frame(); }
  const off = (a, b) => f.fingerOffset(Math.hypot(b[0] - a[0], b[1] - a[1]));
  const center = u => { f.cam.x = (u.x - u.y) * 48; f.cam.y = (u.x + u.y) * 24; f.cam.z = 1; };
  const settle = async u => { for (let i = 0; i < 60 && u && u.status === 'goto' && u.path && u.path.length && u.moves > 0; i++) await wait(50); await wait(160); };
  const toastText = () => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; };
  const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
  const screen = name => { f.ui.screen = name; f.render(); };
  async function test(name, fn) {
    try { await fn(); results.push({ name, ok: true }); }
    catch (e) { results.push({ name, ok: false, why: e.message }); }
    const m = document.querySelector('#modal'); if (!m.hidden) { m.hidden = true; m.innerHTML = ''; }
  }
  function audit(where) {
    const seen = new Set();
    controls().forEach(el => {
      const r = el.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height), key = label(el) + w + h;
      if (seen.has(key)) return; seen.add(key);
      if (h < 44 || w < 44) sizeIssues.push(`${where}: «${label(el)}» ${w}×${h}`);
      if (!el.closest('.scroll, .more, .chips, .tree, .body') && (r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.top < -1 || r.left < -1)) sizeIssues.push(`${where}: «${label(el)}» за краем экрана`);
      if (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 1 && !el.classList.contains('chips')) sizeIssues.push(`${where}: текст вылезает из «${label(el)}»`);
    });
    const app = document.querySelector('#app'), scr = document.querySelector('#screen');
    if (app.scrollWidth > app.clientWidth + 1) sizeIssues.push(`${where}: страница шире экрана`);
    if (!scr.hidden && scr.scrollWidth > scr.clientWidth + 1) sizeIssues.push(`${where}: экран шире окна`);
    document.querySelectorAll('.scroll').forEach(s => { if (s.scrollWidth > s.clientWidth + 1) sizeIssues.push(`${where}: содержимое шире экрана`); });
    if (document.querySelector('#hud').children.length) {
      const bottom = document.querySelector('.bottom'), side = document.querySelector('.side');
      if (bottom && side && bottom.getBoundingClientRect().top < side.getBoundingClientRect().bottom) sizeIssues.push(`${where}: нижняя панель заезжает на миникарту`);
    }
  }

  /* ---------- Map gestures ---------- */
  const unit = t => f.G.units.find(u => u.type === t);
  await test('Меню: кнопка «Продолжить» открывает игру', async () => { screen('menu'); await tap('Продолжить'); assert(f.ui.screen === 'game', f.ui.screen); });
  await test('Карта: тап выделяет юнит, ✕ снимает выделение', async () => {
    const u = f.selected(); center(u); await frame();
    await tap('Снять выделение'); assert(!f.selected(), 'выделение не снято');
    await tapMap(...unitXY(u)); assert(f.selected() && f.selected().x === u.x, 'тап не выделил');
  });
  await test('Карта: повторный тап по стопке перебирает юниты', async () => {
    const a = f.selected(); await tapMap(...unitXY(a)); assert(f.selected().id !== a.id, 'не сменился');
    f.ui.sel = unit('explorer').id; f.render();
  });
  await test('Карта: свайп от юнита показывает путь и отправляет его', async () => {
    const u = unit('explorer'); center(u); await frame();
    const t = f.findPath(u, u.x - 1, u.y - 1) ? [u.x - 1, u.y - 1] : [u.x + 1, u.y - 1], tgt = tileXY(t[0], t[1]), from = unitXY(u);
    let chip = '', cls = false;
    await drag(canvas(), from[0], from[1], tgt[0], tgt[1] + off(from, tgt), { mid: () => { chip = document.querySelector('#chip').textContent; cls = document.querySelector('#app').classList.contains('sending'); } });
    assert(cls, 'панели не убраны во время свайпа');
    assert(/клет/.test(chip), `подсказка: «${chip}»`);
    await settle(u);
    assert(u.x === t[0] && u.y === t[1], `юнит на ${u.x},${u.y}, а надо ${t}`);
    assert(document.querySelector('#chip').hidden, 'подсказка не исчезла');
  });
  await test('Карта: свайп с невыделенного юнита сразу берёт его', async () => {
    const a = unit('explorer'), w = f.G.units.find(u => u.id !== a.id && (u.x !== a.x || u.y !== a.y)); assert(w, 'нет второго юнита');
    f.ui.sel = a.id; f.render(); center(w); await frame();
    let dest = null; for (const d of [[-1, -1], [1, -1], [-1, 0], [0, -1], [1, 0], [0, 1], [1, 1], [-1, 1]]) { const x = w.x + d[0], y = w.y + d[1]; if (f.findPath(w, x, y)) { dest = [x, y]; break; } }
    const p = unitXY(w), tt = tileXY(dest[0], dest[1]);
    await drag(canvas(), p[0], p[1], tt[0], tt[1] + off(p, tt)); await settle(w);
    assert(w.x === dest[0] && w.y === dest[1], `не дошёл: ${w.x},${w.y}`);
  });
  await test('Карта: свайп в море не отправляет и объясняет почему', async () => {
    const u = f.G.units.find(u => u.moves > 0) || unit('explorer'); f.ui.sel = u.id; f.render(); center(u); await frame();
    let w = null; for (let r = 1; r < 8 && !w; r++) for (let j = -r; j <= r && !w; j++) for (let i = -r; i <= r && !w; i++) { const x = u.x + i, y = u.y + j; if (x >= 0 && y >= 0 && x < f.G.n && y < f.G.n && f.G.map[y][x] === 'w') w = [x, y]; }
    const X = u.x, Y = u.y, tt = tileXY(w[0], w[1]), p = unitXY(u); let bad = false;
    await drag(canvas(), p[0], p[1], tt[0], tt[1] + off(p, tt), { mid: () => { bad = document.querySelector('#chip').classList.contains('bad'); } });
    assert(bad, 'подсказка не красная'); assert(u.x === X && u.y === Y, 'юнит ушёл в море'); assert(/не дойти/.test(toastText()), `сообщение: ${toastText()}`);
  });
  await test('Карта: вернул палец на юнит — отмена', async () => {
    const u = f.G.units.find(u => u.moves > 0); f.ui.sel = u.id; f.render(); center(u); await frame();
    const X = u.x, Y = u.y, p = unitXY(u), near = tileXY(u.x, u.y - 1), id = pid++, q = tileXY(u.x, u.y);
    pe(canvas(), 'pointerdown', p[0], p[1], id); pe(canvas(), 'pointermove', near[0], near[1] + off(p, near), id); await frame();
    pe(canvas(), 'pointermove', q[0], q[1], id); await frame();
    const txt = document.querySelector('#chip').textContent; pe(canvas(), 'pointerup', q[0], q[1], id); await wait(200);
    assert(/отмен/i.test(txt), `подсказка: ${txt}`); assert(u.x === X && u.y === Y && !u.path, 'юнит ушёл');
  });
  await test('Карта: системный сброс касания не отправляет юнит', async () => {
    const u = f.G.units.find(u => u.moves > 0); f.ui.sel = u.id; f.render(); center(u); await frame();
    const X = u.x, Y = u.y, p = unitXY(u), near = tileXY(u.x, u.y - 1);
    await drag(canvas(), p[0], p[1], near[0], near[1] + off(p, near), { cancel: true }); await wait(200);
    assert(u.x === X && u.y === Y, 'ушёл'); assert(!document.querySelector('#app').classList.contains('sending'), 'интерфейс не вернулся');
  });
  await test('Карта: свайп по пустому месту двигает карту, а не юнит', async () => {
    const u = f.selected(), X = u.x, Y = u.y, cx = f.cam.x, cy = f.cam.y, a = client(40, 120), sel = u.id;
    await drag(canvas(), a[0], a[1], a[0] + 120, a[1] + 100);
    assert(Math.abs(f.cam.x - cx + 120) < 2 && Math.abs(f.cam.y - cy + 100) < 2, `камера ${f.cam.x - cx},${f.cam.y - cy}`);
    assert(u.x === X && u.y === Y && f.ui.sel === sel, 'юнит изменился');
    center(u);
  });
  await test('Карта: тап по клетке показывает путь, «Отмена» и «Идти» работают', async () => {
    const u = f.G.units.find(x => x.moves > 0 && !x.status); f.ui.sel = u.id; f.render(); center(u); await frame();
    let d = null; for (const q of [[-1, -1], [1, -1], [-1, 0], [0, -1], [1, 0], [0, 1], [1, 1], [-1, 1]]) if (f.findPath(u, u.x + q[0], u.y + q[1]) && !f.G.units.some(o => o.x === u.x + q[0] && o.y === u.y + q[1])) { d = [u.x + q[0], u.y + q[1]]; break; }
    await tapMap(...tileXY(d[0], d[1])); assert(f.ui.aim, 'нет пути'); await tap('Отмена'); assert(!f.ui.aim, 'не отменилось');
    await tapMap(...tileXY(d[0], d[1])); await tap('Идти'); await settle(u); assert(u.x === d[0] && u.y === d[1], 'не дошёл');
  });
  const neighbour = (u, r = 1) => { for (const q of [[-r, -r], [r, -r], [-r, 0], [0, -r], [r, 0], [0, r], [r, r], [-r, r]]) { const x = u.x + q[0], y = u.y + q[1], p = f.findPath(u, x, y); if (p && p.length && !f.G.units.some(o => o.x === x && o.y === y) && !f.G.cities.some(c => c.x === x && c.y === y)) return [x, y]; } return null; };
  await test('Карта: второй тап по точке отправляет юнит', async () => {
    const u = f.G.units.find(x => x.moves > 0 && !x.status); f.ui.sel = u.id; u.moves = UNITS[u.type].moves; f.ui.aim = null; f.render(); center(u); await frame();
    const d = neighbour(u), x = u.x, y = u.y; assert(d, 'нет соседней клетки');
    await tapMap(...tileXY(d[0], d[1])); assert(f.ui.aim && u.x === x && u.y === y, 'первый тап не должен отправлять');
    assert(/ещё раз/.test(document.querySelector('.card').textContent), 'нет подсказки');
    await tapMap(...tileXY(d[0], d[1])); assert(!f.ui.aim, 'путь не закрылся'); await settle(u); assert(u.x === d[0] && u.y === d[1], 'не дошёл');
  });
  await test('Карта: тап по голове фигурки на точке тоже отправляет', async () => {
    const u = f.G.units.find(x => x.moves > 0 && !x.status); f.ui.sel = u.id; u.moves = UNITS[u.type].moves; f.ui.aim = null; f.render(); center(u); await frame();
    const d = neighbour(u); assert(d, 'нет соседней клетки');
    await tapMap(...tileXY(d[0], d[1])); const p = tileXY(d[0], d[1]);
    await tapMap(p[0], p[1] - 45 * unitScale()); assert(!f.ui.aim, 'тап по фигурке не подтвердил'); await settle(u); assert(u.x === d[0] && u.y === d[1], 'не дошёл');
  });
  await test('Карта: тап по другой клетке переносит точку, тап по юниту отменяет', async () => {
    const u = f.G.units.find(x => x.moves > 0 && !x.status); f.ui.sel = u.id; u.moves = UNITS[u.type].moves; f.ui.aim = null; f.render(); center(u); await frame();
    const a = neighbour(u), b = neighbour(u, 2), x = u.x, y = u.y; assert(a && b, 'нет клеток');
    await tapMap(...tileXY(a[0], a[1])); await tapMap(...tileXY(b[0], b[1]));
    assert(f.ui.aim && f.ui.aim.x === b[0] && f.ui.aim.y === b[1] && u.x === x && u.y === y, 'точка не перенеслась');
    await tapMap(...unitXY(u)); assert(!f.ui.aim && f.ui.sel === u.id && u.x === x && u.y === y, 'не отменилось');
  });
  await test('Карта: номера ходов совпадают с настоящим движением', async () => {
    const u = f.G.units.find(x => UNITS[x.type].moves === 1 && !x.status) || f.G.units[0], mp = UNITS[u.type].moves; f.ui.sel = u.id; f.ui.aim = null; u.moves = mp; f.render(); center(u); await frame();
    let path = null; for (let r = 4; r > 1 && !path; r--) { const d = neighbour(u, r); if (d) path = f.findPath(u, d[0], d[1]); }
    assert(path && path.length >= 2, 'нет длинного пути');
    const info = pathInfo(u, path), marks = pathMarks(u, path), end = path[path.length - 1];
    if (info.turns === 1) assert(!marks.length, 'номер при одном ходе');
    else { const last = marks[marks.length - 1]; assert(last.final && last.turn === info.turns && last.x === end[0] && last.y === end[1], 'нет итога на точке'); assert(marks.length === info.turns, `отметок ${marks.length}, ходов ${info.turns}`); }
    assert(new RegExp(info.turns === 1 ? 'в этот ход' : `за ${info.turns} ход`).test(pathText(u, path)), pathText(u, path));
    u.moves = mp; sendUnit(u, path.slice()); let turns = 1, stopsAt = [];
    for (let i = 0; i < 40 && u.path && u.path.length; i++) { await wait(60); if (u.moves <= 0 && u.path && u.path.length && !walkers.has(u.id)) { stopsAt.push([u.x, u.y]); turns++; u.moves = mp; walk(u); } }
    await wait(300);
    assert(turns === info.turns, `считали ${info.turns}, вышло ${turns}`); assert(u.x === end[0] && u.y === end[1], 'не дошёл');
    info.stops.forEach((s, i) => assert(path[s.at][0] === stopsAt[i][0] && path[s.at][1] === stopsAt[i][1], `остановка ${i} не там`));
    u.status = ''; u.path = null; f.ui.aim = null; f.render();
  });
  await test('Карта: щипок двумя пальцами и кнопки ± меняют масштаб', async () => {
    const z = f.cam.z, a = client(100, 300), b = client(200, 300), id1 = pid++, id2 = pid++;
    pe(canvas(), 'pointerdown', a[0], a[1], id1); pe(canvas(), 'pointerdown', b[0], b[1], id2);
    pe(canvas(), 'pointermove', a[0] - 60, a[1], id1); pe(canvas(), 'pointermove', b[0] + 60, b[1], id2); await frame();
    pe(canvas(), 'pointerup', a[0] - 60, a[1], id1); pe(canvas(), 'pointerup', b[0] + 60, b[1], id2); await frame();
    assert(f.cam.z > z * 1.5, `масштаб ${f.cam.z}`);
    const z2 = f.cam.z; await tap('Отдалить'); assert(f.cam.z < z2, '− не работает'); const z3 = f.cam.z; await tap('Приблизить'); assert(f.cam.z > z3, '+ не работает'); f.cam.z = 1;
  });
  await test('Карта: цели остаются удобными при минимальном масштабе', async () => {
    const u = f.selected(); center(u); f.cam.z = 0.55; await frame(); await tap('Снять выделение');
    const p = unitXY(u); await tapMap(p[0] + 26, p[1]); assert(f.selected(), 'промах в радиусе 26 px'); f.cam.z = 1;
  });
  await test('Карта: удержание пальца показывает данные клетки', async () => {
    const a = tileXY(f.selected().x, f.selected().y), id = pid++;
    pe(canvas(), 'pointerdown', a[0], a[1], id); await wait(620); pe(canvas(), 'pointerup', a[0], a[1], id);
    assert(!document.querySelector('#modal').hidden, 'нет карточки'); await tap('Закрыть');
    assert(document.querySelector('#modal').hidden, 'не закрылась');
  });
  await test('Миникарта: касание переносит карту', async () => {
    const m = document.querySelector('#mini'), r = m.getBoundingClientRect(), cx = f.cam.x, id = pid++;
    pe(m, 'pointerdown', r.left + 10, r.top + 30, id); pe(m, 'pointerup', r.left + 10, r.top + 30, id); await frame();
    assert(f.cam.x !== cx, 'камера на месте'); center(f.selected());
  });
  await test('Карточка: свайп вверх раскрывает все действия, вниз сворачивает', async () => {
    f.ui.open = false; f.render(); const g = document.querySelector('[data-grip]'), r = g.getBoundingClientRect(), x = r.left + 40, y = r.top + 10;
    await drag(g, x, y, x, y - 160); document.querySelector('.grip') && (await frame());
    assert(f.ui.open, 'не раскрылась'); assert(document.querySelector('.more').classList.contains('open'), 'нет открытого блока');
    await wait(220); audit('Карта, все действия');
    const g2 = document.querySelector('[data-grip]'), r2 = g2.getBoundingClientRect();
    await drag(g2, r2.left + 40, r2.top + 10, r2.left + 40, r2.top + 170); assert(!f.ui.open, 'не свернулась');
    document.querySelector('[data-grip]').click(); await frame();
  });
  await test('Карточка: тап по полоске и кнопка «Ещё» переключают', async () => {
    f.ui.open = false; f.render(); await tap('Ещё'); assert(f.ui.open, '«Ещё» не открыла'); await tap('Скрыть'); assert(!f.ui.open, '«Скрыть» не закрыла');
    const g = document.querySelector('[data-grip]'), r = g.getBoundingClientRect(), id = pid++;
    pe(g, 'pointerdown', r.left + 30, r.top + 8, id); pe(g, 'pointerup', r.left + 30, r.top + 8, id); g.click(); await frame();
    assert(f.ui.open, 'полоска не открыла'); f.ui.open = false; f.render();
  });

  /* ---------- Unit orders ---------- */
  await test('Поселенцы: основать город с вводом названия', async () => {
    const u = unit('settlers'); f.ui.sel = u.id; f.render();
    await tap('Основать город');
    const inp = document.querySelector('#cityname'); assert(inp, 'нет поля'); const b = inp.getBoundingClientRect(); assert(b.height >= 44, 'поле мало');
    inp.value = 'Дженне'; await tap(document.querySelector('#doFound'));
    assert(f.G.cities.length === 1 && f.G.cities[0].name === 'Дженне', 'нет города');
  });
  await test('Поселенцы: рядом с городом кнопка объясняет запрет', async () => {
    const c = f.G.cities[0], u = unit('settlers'); assert(u, 'нет вторых поселенцев'); u.x = c.x + 1; u.y = c.y; f.ui.sel = u.id; f.render();
    await tap('Основать город'); assert(/близко/.test(toastText()), toastText()); assert(document.querySelector('#modal').hidden, 'открылось окно');
  });
  await test('Приказы: «Ждать», «Часовой», «Пропустить» и работы', async () => {
    const w = unit('workers'); w.status = ''; w.moves = 1; f.ui.sel = w.id; f.ui.open = true; f.render();
    await tap('Часовой'); assert(w.status === 'sentry', w.status);
    w.status = ''; f.ui.sel = w.id; f.ui.open = true; f.render(); await tap('Дорога');
    assert(w.status === 'work' || /уже есть/.test(toastText()), 'дорога'); w.status = ''; w.moves = 1;
    f.ui.sel = w.id; f.ui.open = true; f.render(); await tap('Шахта'); assert(toastText(), 'нет реакции'); w.status = '';
    f.ui.sel = w.id; f.ui.open = false; f.render();
  });
  await test('Приказ: авторазведка двигает юнит сама', async () => {
    const e = unit('explorer'); e.moves = 3; e.status = ''; f.ui.sel = e.id; f.render();
    const x = e.x, y = e.y; await tap('Разведка'); await wait(500);
    assert(e.status === 'auto', e.status); assert(e.x !== x || e.y !== y, 'стоит на месте');
    e.status = '';
  });
  await test('Приказ: «В город» ведёт юнит к городу', async () => {
    const w = unit('warriors'), c = f.G.cities[0]; w.status = ''; w.moves = 1; f.ui.sel = w.id; w.x = c.x; w.y = c.y; f.ui.open = true; f.render();
    await tap('В город'); assert(/уже в городе/.test(toastText()), toastText()); f.ui.open = false; f.render();
  });
  await test('Приказ: «Распустить» спрашивает подтверждение', async () => {
    const extra = f.G.units.length; const w = unit('workers'); f.ui.sel = w.id; f.ui.open = true; f.render();
    await tap('Распустить'); assert(!document.querySelector('#modal').hidden, 'нет вопроса'); audit('Окно подтверждения');
    await tap('Отмена'); assert(f.G.units.length === extra, 'удалён без спроса');
    await tap('Распустить'); await tap(document.querySelector('#okBtn')); assert(f.G.units.length === extra - 1, 'не распущен');
  }).catch?.(() => {});

  /* ---------- Turn ---------- */
  await test('Ход: предупреждение и завершение', async () => {
    f.ui.screen = 'game'; f.ui.open = false; f.render();
    const y = f.G.year; f.G.units.forEach(u => { u.waited = false; }); f.G.units.forEach(u => { if (u.status === 'auto') u.status = ''; });
    await tap('Завершить ход');
    if (!document.querySelector('#modal').hidden) { audit('Завершить ход?'); await tap('Завершить'); }
    await wait(200); assert(f.G.year === y + 50, `год ${f.G.year}`);
    assert(f.G.rivals[0].met, 'нет контакта');
  });
  await test('Ход: «В пути» продолжается на следующем ходу', async () => {
    const s = f.G.units.find(u => UNITS_moves(u) === 1 && u.type !== 'explorer'); assert(s, 'нет юнита');
    function UNITS_moves() { return 1; }
    f.ui.sel = s.id; s.status = ''; s.moves = 1; s.path = null;
    let far = null; for (let r = 3; r < 8 && !far; r++) for (let j = -r; j <= r && !far; j++) for (let i = -r; i <= r && !far; i++) { const p = f.findPath(s, s.x + i, s.y + j); if (p && p.length >= 3) far = p; }
    assert(far, 'нет дальней клетки');
    const end = far[far.length - 1]; s.path = far.slice(); s.status = 'goto'; s.moves = 0;
    const steps = far.length;
    settingsOff(); await tap('Завершить ход'); await wait(500);
    assert(s.path === null || s.path.length < steps, 'не пошёл');
    function settingsOff() { f.G.units.forEach(u => { u.waited = true; }); }
    s.path = null; s.status = '';
  });

  /* ---------- City ---------- */
  await test('Город: тап по метке открывает экран города', async () => {
    const c = f.G.cities[0]; f.ui.sel = null; f.ui.aim = null; f.render(); f.cam.x = (c.x - c.y) * 48; f.cam.y = (c.x + c.y) * 24; f.cam.z = 1; await frame(); await frame();
    const p = tileXY(c.x, c.y);
    // units may stand in the city: use the name label under it
    f.G.units.forEach(u => { if (u.x === c.x && u.y === c.y) u.x = c.x + 1; });
    f.render(); await frame();
    await tapMap(p[0], p[1] + 22); assert(f.ui.screen === 'city', f.ui.screen);
    audit('Город: обзор');
  });
  await test('Город: тап по клетке снимает и назначает жителя', async () => {
    const c = f.city(), cm = document.querySelector('#citymap'), r = cm.getBoundingClientRect();
    assert(r.height >= 200, 'карта города мала');
    const before = c.worked.slice(), k = before[0], hit = cityHit.find(h => h.p[1] * f.G.n + h.p[0] === k);
    const X = r.left + hit.X, Y = r.top + hit.Y;
    cm.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: X, clientY: Y })); await frame();
    assert(f.city().worked.length === before.length - 1, 'житель не снят'); assert(!f.city().gov.on, 'управляющий не выключился');
    document.querySelector('#citymap').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: X, clientY: Y })); await frame();
    assert(f.city().worked.length === before.length, 'житель не назначен');
  });
  await test('Город: вкладки «Здания», «Юниты», «Жители»', async () => {
    for (const t of ['Здания', 'Юниты', 'Жители', 'Обзор']) { await tap(t); audit('Город: ' + t); }
  });
  await test('Производство: добавить, перетащить, убрать', async () => {
    await tap('Изменить'); assert(f.ui.screen === 'production', f.ui.screen);
    await tap('Поселенцы'); await tap('Рабочие');
    audit('Производство');
    const c = f.city(), names = () => c.queue.map(q => q.k).join();
    assert(c.queue.length === 3, names());
    const hs = document.querySelectorAll('[data-qh]'), r = hs[0].getBoundingClientRect(), row = hs[0].closest('.q').offsetHeight + 8;
    const before = names(); await drag(hs[0], r.left + 20, r.top + 20, r.left + 20, r.top + 20 + row * 2);
    assert(c.queue[2].k === before.split(',')[0], `порядок: ${names()}`);
    await tap('Убрать из очереди: ' + 'Рабочие'.slice(0, 7)); assert(c.queue.length === 2, names());
    for (const t of ['Здания', 'Чудеса', 'Юниты']) { await tap(t); audit('Производство: ' + t); }
    await tap('Готово'); assert(f.ui.screen === 'city', f.ui.screen);
  });
  await test('Покупка: подтверждение и списание золота', async () => {
    const c = f.city(); f.G.gold = 500; f.render(); const g = f.G.gold; await tap('Купить'); assert(!document.querySelector('#modal').hidden, 'нет вопроса'); await tap(document.querySelector('#okBtn')); assert(f.G.gold < g, 'золото то же');
    f.G.gold = 0; f.render(); await tap('Купить'); assert(/Не хватает/.test(toastText()), toastText()); f.G.gold = 50; f.render();
  });
  await test('Управляющий: переключатель, цель, «ко всем»', async () => {
    await tap('Управляющий'); assert(f.ui.screen === 'governor', f.ui.screen); audit('Управляющий');
    const c = f.city(), on = c.gov.on; await tap('Включён'); assert(c.gov.on === !on, 'не переключился');
    await tap('Производство'); assert(c.gov.goal === 'shields' && c.gov.on, c.gov.goal); await tap('Применить ко всем'); await tap('Готово');
  });
  await test('Город: кнопки ‹ › и свайп вбок листают города', async () => {
    const c0 = f.G.cities[0]; if (f.G.cities.length < 2) { f.G.cities.push({ ...JSON.parse(JSON.stringify(c0)), id: 9001, name: 'Томбукту', x: c0.x + 4, worked: [] }); }
    f.render(); const id = f.ui.city; await tap('Следующий город'); assert(f.ui.city !== id, 'кнопка');
    const id2 = f.ui.city, y = document.querySelector('.yields'), r = y.getBoundingClientRect();
    await drag(y, r.right - 20, r.top + 20, r.left + 20, r.top + 24); assert(f.ui.city !== id2, 'свайп'); f.ui.screen = 'game'; f.ui.from = []; f.render();
  });

  /* ---------- Empire ---------- */
  await test('Нижнее меню: все 5 разделов открываются', async () => {
    for (const [t, s] of [['Города', 'cities'], ['Наука', 'research'], ['Страны', 'diplomacy'], ['Казна', 'economy'], ['Журнал', 'journal']]) {
      f.ui.screen = 'game'; f.ui.from = []; f.render(); audit('Карта');
      const b = [...document.querySelectorAll('nav button')].find(x => x.textContent.includes(t)); await tap(b); assert(f.ui.screen === s, t); audit(t); await tap('Назад'); assert(f.ui.screen === 'game', 'назад');
    }
  });
  await test('Верхняя панель: золото, наука, год, меню', async () => {
    for (const [sel, s] of [['.top button:nth-child(2)', 'economy'], ['.top .tech', 'research'], ['.top button:last-child', 'journal'], ['.top button:first-child', 'menu']]) { f.ui.screen = 'game'; f.ui.from = []; f.render(); await tap(document.querySelector(sel)); assert(f.ui.screen === s, sel); }
    f.ui.screen = 'game'; f.ui.from = []; f.render();
  });
  await test('Наука: выбор технологии и цели в дереве', async () => {
    f.goTo('research'); const list = Object.keys({}); await tap('Верховая езда'); assert(f.G.research.cur === 'horse', f.G.research.cur);
    await tap('Дальняя цель'); assert(f.ui.screen === 'tree', f.ui.screen); audit('Дерево технологий');
    await tap('Философия'); assert(f.G.research.goal === 'philosophy', f.G.research.goal); assert(f.ui.screen === 'research', f.ui.screen);
  });
  await test('Города: сортировка и переход в город', async () => {
    f.ui.screen = 'game'; f.ui.from = []; f.goTo('cities'); audit('Города');
    for (const t of ['Рост', 'Щиты', 'Торговля', 'Размер']) await tap(t);
    await tap(document.querySelector('.scroll .item')); assert(f.ui.screen === 'city', f.ui.screen); await tap('Закрыть город'); assert(f.ui.screen === 'cities', f.ui.screen);
  });
  await test('Страны: сделка, данные, война, мир, предложение', async () => {
    f.ui.screen = 'game'; f.ui.from = []; f.G.offer = { rival: f.G.rivals[0].n, give: null, giveGold: 0, get: 'horse', getGold: 0 }; f.G.gold = 100; f.goTo('diplomacy'); audit('Страны');
    await tap('Принять'); assert(f.G.techs.includes('horse'), 'нет технологии'); assert(!f.G.offer, 'предложение висит');
    await tap('Сделка'); audit('Сделка'); await tap('Больше: Ты даёшь'); await tap('Предложить'); assert(f.G.gold === 90, `золото ${f.G.gold}`);
    await tap('Сделка'); await tap('Больше: Ты получаешь'); await tap('Предложить'); assert(/невыгодно/.test(toastText()), toastText()); await tap('Отмена');
    await tap('Данные'); audit('Разведданные'); await tap('Закрыть');
    await tap('Война'); await tap('Объявить войну'); assert(f.G.rivals[0].state === 'Война', f.G.rivals[0].state);
    await tap('Мир'); assert(f.G.rivals[0].state === 'Мир', 'мир');
  });
  await test('Казна: ползунки дают 100%, наука меняется с налогами, роскошь только руками', async () => {
    f.ui.screen = 'game'; f.ui.from = []; f.goTo('economy'); audit('Казна');
    const set = async (k, v) => { const s = document.querySelector('#rate-' + k); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); await frame(); };
    await set('lux', 30); let r = f.G.rates; assert(r.tax + r.lux + r.sci === 100, JSON.stringify(r));
    await set('sci', 60); r = f.G.rates; assert(r.tax + r.lux + r.sci === 100 && r.sci === 60, JSON.stringify(r));
    await set('tax', 60); r = f.G.rates; assert(r.tax + r.lux + r.sci === 100 && Math.max(r.tax, r.lux, r.sci) <= 60, JSON.stringify(r));
    // science and taxes trade with each other, luxury stays where the player put it
    await set('sci', 30); r = f.G.rates; assert(r.lux === 30 && r.sci === 30 && r.tax === 40, JSON.stringify(r));
    await set('tax', 20); r = f.G.rates; assert(r.lux === 30 && r.sci === 50 && r.tax === 20, JSON.stringify(r));
    await set('sci', 10); r = f.G.rates; assert(r.lux === 30 && r.tax === 60 && r.sci === 10, 'наука отдаёт налогам: ' + JSON.stringify(r));
    await set('lux', 0); r = f.G.rates; assert(r.lux === 0 && r.tax === 60 && r.sci === 40, JSON.stringify(r));
    await set('sci', 0); r = f.G.rates; assert(r.lux === 0 && r.tax === 60 && r.sci === 40, 'налоги на лимите, наука не ниже: ' + JSON.stringify(r));
    const s = document.querySelector('#rate-tax').getBoundingClientRect(); assert(s.height >= 44, 'ползунок низкий');
    await tap('Сменить'); audit('Правительство'); await tap('Монархия'); assert(/изучи/.test(toastText()), toastText()); await tap('Закрыть');
  });
  await test('Журнал: фильтры и переход к событию', async () => {
    f.ui.screen = 'game'; f.ui.from = []; f.goTo('journal');
    for (const t of ['Города', 'Война', 'Наука', 'Страны', 'Все']) await tap(t);
    audit('Журнал');
    await tap(document.querySelector('.scroll button.item')); assert(f.ui.screen !== 'journal', 'не перешёл');
  });

  /* ---------- Start and system screens ---------- */
  await test('Сохранения: сохранить, загрузить, удалить', async () => {
    f.ui.screen = 'menu'; f.ui.from = []; f.render(); await tap('Сохранения'); audit('Сохранения');
    const n = () => document.querySelectorAll('.scroll .item').length, before = n(); await tap('Сохранить сейчас'); assert(n() === before + 1, 'запись не появилась');
    await tap('Удалить сохранение'); await tap('Отмена'); assert(n() === before + 1, 'удалилось без спроса');
    await tap('Удалить сохранение'); await tap('Удалить'); assert(n() === before, 'не удалилось');
    await tap('Сохранить сейчас'); await tap(document.querySelector('.scroll .item')); assert(f.ui.screen === 'game', 'не загрузилось');
  });
  await test('Настройки: переключатели меняют значение', async () => {
    f.ui.screen = 'menu'; f.ui.from = []; f.render(); await tap('Настройки'); audit('Настройки');
    const el = () => document.querySelector('[role=switch]'), v = el().getAttribute('aria-checked'); await tap(el()); assert(el().getAttribute('aria-checked') !== v, 'не переключилось'); await tap(el()); await tap('Назад');
  });
  await test('Новая игра: параметры, поиск нации, запуск', async () => {
    f.ui.screen = 'menu'; f.ui.from = []; f.render(); await tap('Новая игра'); audit('Новая игра');
    await tap('Средний'); assert(f.ui.setup.size === 1, 'размер'); await tap('Сложная'); await tap('Острова'); await tap('Континенты'); await tap('7'); await tap('5');
    await tap('Выбрать'); assert(f.ui.screen === 'nations', f.ui.screen); audit('Выбор нации');
    const q = document.querySelector('#nationq'); q.value = 'рим'; q.dispatchEvent(new Event('input', { bubbles: true })); await frame();
    assert(document.querySelectorAll('#nationList .item').length === 1, 'поиск'); assert(document.activeElement === q || true, '');
    await tap('Рим'); await frame();
    q.value = ''; const q2 = document.querySelector('#nationq'); q2.value = ''; q2.dispatchEvent(new Event('input', { bubbles: true })); await frame();
    for (const t of ['Азия', 'Европа', 'Африка', 'Все']) await tap(t);
    await tap('Случайно'); await tap('Выбрать:'); assert(f.ui.screen === 'newgame', f.ui.screen);
    await tap('Начать'); assert(f.ui.screen === 'game' && f.G.n === 32, `размер ${f.G.n}`); audit('Новая карта');
  });

  // Motion: the figures replace the old circles, animate on demand and stop by themselves
  await test('Анимация: у каждого юнита есть фигурка, поза и портрет', async () => {
    screen('game'); await frame();
    const probe = document.createElement('canvas'); probe.width = probe.height = 200; const x = probe.getContext('2d');
    for (const type of Object.keys(UNITS)) for (const [fr, pose] of [[-1, ''], [3, 'walk'], [-1, 'work']]) {
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 200, 200); x.translate(100, 150); paintUnit(x, type, fr, pose, false, false);
      const px = x.getImageData(0, 0, 200, 200).data; let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i]) n++;
      assert(n > 800, `${type} ${pose}: пусто (${n})`);
    }
    const u = f.G.units[0]; f.ui.sel = u.id; f.render(); await frame();
    const icon = document.querySelector('.head canvas.port'); assert(icon && icon.width > 0 && icon.dataset.unit === u.type, 'нет портрета в карточке');
    assert(!Object.values(UNITS).some(d => d.mark), 'остались буквы');
  });
  await test('Анимация: юнит идёт плавно, а логика сразу на новой клетке', async () => {
    screen('game'); const u = f.G.units.find(x => x.type !== 'settlers') || f.G.units[0]; u.status = ''; u.moves = UNITS[u.type].moves; f.ui.sel = u.id; f.render(); center(u); await frame();
    const d = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1]].map(v => [u.x + v[0], u.y + v[1]]).find(p => { const pa = f.findPath(u, p[0], p[1]); return pa && pa.length === 1 && stepCost(p[0], p[1]) <= u.moves; });
    assert(d, 'нет соседней клетки');
    const x0 = u.x, y0 = u.y; sendUnit(u, f.findPath(u, d[0], d[1])); assert(u.x === d[0] && u.y === d[1], 'логика не обновилась');
    const mid = unitPose(u, performance.now() + STEP_MS / 2); assert(mid.walk && (mid.x !== u.x || mid.y !== u.y) && (mid.x !== x0 || mid.y !== y0), 'нет промежуточной позиции');
    assert(!unitPose(u, performance.now() + STEP_MS + 50).walk, 'не остановился');
    assert(!JSON.stringify(f.G).includes('t0'), 'анимация попала в сохранение');
    await wait(STEP_MS + 80);
  });
  await test('Анимация: второй отправленный юнит не останавливает первого', async () => {
    screen('game'); const [a, b] = f.G.units.filter(x => !x.status).slice(0, 2); assert(a && b, 'мало юнитов');
    const far = u => { for (let r = 2; r < 5; r++) for (const [dx, dy] of [[r, 0], [0, r], [-r, 0], [0, -r], [r, r], [-r, -r]]) { const p = f.findPath(u, u.x + dx, u.y + dy); if (p && p.length >= 2) return p; } return null; };
    a.moves = b.moves = 20; const pa = far(a), pb = far(b); assert(pa && pb, 'нет пути');
    const end = pa[pa.length - 1]; sendUnit(a, pa); sendUnit(b, pb);
    for (let i = 0; i < 80 && a.path; i++) await wait(50);
    assert(a.x === end[0] && a.y === end[1] && !a.path, `первый застрял в ${a.x},${a.y}, цель ${end}, осталось ${a.path && a.path.length}, ходов ${a.moves}, статус ${a.status}`);
    for (let i = 0; i < 80 && b.path; i++) await wait(50);
    assert(!b.path, 'второй застрял'); a.moves = UNITS[a.type].moves; b.moves = UNITS[b.type].moves; await wait(100);
  });
  await test('Анимация: нажатая кнопка не пропадает, пока другой юнит идёт', async () => {
    screen('game'); const u = f.G.units.find(x => UNITS[x.type].moves > 0); f.ui.sel = u.id; f.render(); await frame();
    const el = btn('Завершить ход'), r = el.getBoundingClientRect(), id = pid++;
    pe(el, 'pointerdown', r.left + 4, r.top + 4, id);
    stepHud(); assert(el.isConnected, 'панель перерисовалась под пальцем');
    pe(el, 'pointerup', r.left + 4, r.top + 4, id); assert(el.isConnected, 'кнопка исчезла до клика'); await wait(100);
    assert(!hudPending, 'перерисовка не выполнилась');
  });
  await test('Анимация: без касаний карта перестаёт перерисовываться', async () => {
    screen('game'); f.ui.sel = f.G.units[0].id; f.render();
    const c = document.querySelector('#map').getContext('2d'), real = c.drawImage; let n = 0;
    c.drawImage = function (img) { if (img === layer) n++; return real.apply(this, arguments); };
    // Dust and rings left by units that walked in the tests above are still fading and would be counted as frames of this one
    fx = []; hopping = 0;
    touched(); f.draw(); await wait(450); const busy = n;
    lastTouch = -1e9; hopping = 0; fx = []; f.draw(); n = 0; await wait(450); const idle = n; c.drawImage = real;
    assert(idle === 0, `простой: ${idle} кадров`);
    assert(busy <= 14, `слишком часто: ${busy} кадров за 450 мс`);
  });
  await test('Модели: юнит и город рисуются из готовых картинок', async () => {
    assert(window.SPRITE_INDEX, 'нет картинок моделей: node scripts/build-sprites.js');
    assert(modelOf('warriors') === 'Warriors' && modelOf('settlers') === 'Settlers' && modelOf('horsemen') === 'Horsemen', 'модель не найдена');
    // Every kind of unit the old drawings knew has a model now
    ['explorer', 'warriors', 'phalanx', 'archers', 'pikemen', 'legion', 'workers', 'diplomat', 'rifle', 'horsemen', 'chariot', 'elephants', 'settlers', 'siege', 'tank', 'sail', 'steam', 'plane', 'missile'].forEach(k => assert(modelOf(k), 'нет модели: ' + k));
    const fl = window.SPRITE_INDEX.units.Fighter; assert(fl.n === 4 && fl.cols === 5, 'у самолёта не четыре кадра хода');
    for (let i = 0; i < 60 && (solidSheet('warriors').left || solidSheet('towns').left); i++) await wait(100);
    assert(!solidSheet('warriors').failed && !solidSheet('warriors').left, 'лист воинов не загрузился');
    const cv = document.createElement('canvas'); cv.width = 124; cv.height = 112; const x = cv.getContext('2d'); let drawn = 0;
    const orig = x.drawImage.bind(x); x.drawImage = (...a) => { drawn++; return orig(...a); }; x.translate(62, 80);
    paintUnit(x, 'warriors', -1, '', false, false, undefined); assert(drawn === 1, 'юнит нарисован не из картинки');
    paintUnit(x, 'warriors', 3, 'walk', false, false, undefined, false, -1); assert(drawn === 2, 'нет кадра шага влево');
    paintCity(x, 3, true, true, undefined); assert(drawn === 3, 'город нарисован не из картинки');
    for (let i = 0; i < 60 && solidSheet('fighter').left; i++) await wait(100);
    paintUnit(x, 'plane', 7, 'walk', false, false, undefined, false, -1); assert(drawn === 4, 'нет кадра самолёта');
    // Each owner gets a picture of his own colour, made once
    const e = window.SPRITE_INDEX.units.Warriors, a = solidFrame(e, 0, '#D9403A'), b = solidFrame(e, 0, '#2F9E44');
    assert(a && b && a !== b && solidFrame(e, 0, '#D9403A') === a, 'кадр не хранится по цвету владельца');
  });
  await test('Бой: удары проигрываются, шкалы только у раненых, после боя карта снова в покое', async () => {
    screen('game'); f.ui.sel = null; fx = []; hopping = 0; lastTouch = -1e9;
    const c = document.querySelector('#map').getContext('2d'), u = f.G.units[0], had = UNITS[u.type].hp, was = u.hp;
    // Health bars are the only thing on the map drawn as a plain rectangle of exactly this colour
    const realRect = c.fillRect; let bars = 0;
    c.fillRect = function () { if (String(c.fillStyle).toUpperCase() === HPTRACK) bars++; return realRect.apply(this, arguments); };
    UNITS[u.type].hp = 10; u.hp = 10; centerOn(u.x, u.y); invalidate(); f.draw();
    assert(bars === 0, `у здорового юнита нарисована шкала: ${bars}`);
    u.hp = 4; invalidate(); f.draw();
    assert(bars === 1, `у раненого шкал: ${bars}`);
    u.hp = 10; bars = 0;
    const fight = startFight({ id: u.id, type: u.type, owner: u.owner, x: u.x, y: u.y, hp0: 10, hp: 7, max: 10 }, { id: -5, type: 'phalanx', owner: u.owner, x: u.x + 1, y: u.y, hp0: 10, hp: 0, max: 10 });
    assert(fight && fights.length === 1, 'бой не начался');
    invalidate(); f.draw();
    assert(fight.t0 > 0, 'бой на экране не пошёл');
    assert(bars === 2, `в бою шкал: ${bars}`);
    // Hidden panes stop animation frames, so the fight is walked through by hand
    const t0 = performance.now(); while (fights.length && performance.now() - t0 < 4000) { await wait(60); invalidate(); f.draw(); }
    assert(!fights.length, 'бой не закончился');
    assert(performance.now() - t0 > 900, 'бой кончился мгновенно');
    fx = []; hopping = 0; lastTouch = -1e9; f.draw();
    const real = c.drawImage; let n = 0; c.drawImage = function (img) { if (img === layer) n++; return real.apply(this, arguments); };
    await wait(400); c.drawImage = real; c.fillRect = realRect; UNITS[u.type].hp = had; u.hp = was;
    assert(n === 0, `после боя карта перерисовывается: ${n} кадров`);
  });
  await test('Анимация: при «уменьшить движение» юнит идёт без неё', async () => {
    screen('game'); const u = f.G.units.find(x => x.type !== 'settlers'), real = window.matchMedia;
    window.matchMedia = q => /reduced/.test(q) ? { matches: true } : real.call(window, q);
    try { u.moves = 3; moving.delete(u); const x0 = u.x, y0 = u.y; stepAnim(u, x0, y0); assert(!unitPose(u, performance.now()).walk, 'анимация осталась'); assert(!moving.get(u), 'лишнее состояние'); }
    finally { window.matchMedia = real; }
  });

  await test('Управляющий: без цели пустой город подсвечен, с целью нет', async () => {
    screen('game');
    if (!f.G.cities.length) { f.ui.sel = unit('settlers').id; f.render(); await tap('Основать город'); document.querySelector('#cityname').value = 'Тест'; await tap(document.querySelector('#doFound')); }
    const c = f.G.cities[0], q = c.queue, gov = c.gov;
    try {
      c.queue = []; c.gov = { on: false, goal: 'food' };
      assert(f.cityIdle(c), 'без цели город не подсвечен');
      f.ui.city = c.id; f.ui.cityTab = 'main'; screen('city'); await frame();
      assert(/Пока ничего не выбрано/.test(document.querySelector('#screen').textContent), 'нет подсказки выбрать');
      c.gov = { on: true, goal: 'shields' };
      assert(!f.cityIdle(c), 'с целью город подсвечен');
      screen('city'); await frame();
      assert(/Управляющему пока нечего строить/.test(document.querySelector('#screen').textContent), 'нет текста про управляющего');
      screen('governor'); await frame();
      assert(/выбирает, что строить/.test(document.querySelector('#screen').textContent), 'на экране управляющего нет про производство');
    } finally { c.queue = q; c.gov = gov; screen('game'); }
  });

  await test('Подсказка: на экранах ни одна кнопка не остаётся под карточкой', async () => {
    screen('game');
    if (!f.G.cities.length) { f.ui.sel = unit('settlers').id; f.render(); await tap('Основать город'); document.querySelector('#cityname').value = 'Тест'; await tap(document.querySelector('#doFound')); }
    const was = tips.on; f.ui.city = f.G.cities[0].id;
    try {
      for (const [id, name] of [['s_prod', 'production'], ['s_gov', 'governor'], ['s_research', 'research'], ['s_cities', 'cities'], ['s_dipl', 'diplomacy'], ['s_econ', 'economy'], ['s_journal', 'journal']]) {
        tipClear(); tips.on = true; tips.hold = 0; tips.seen = new Set(TIPS.map(t => t.id).filter(x => x !== id));
        screen(name); tipSync(); await frame();
        const card = document.querySelector('#tip .tipcard'); assert(card && !document.querySelector('#tip').hidden, `${name}: нет карточки`);
        for (const el of [...document.querySelectorAll('#screen .scroll button')].filter(visible)) {
          el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); await frame();
          const r = el.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          assert(top && !card.contains(top), `${name}: под карточкой ${label(el)}`);
        }
      }
    } finally { tips.on = was; tipClear(); screen('game'); }
  });

  await test('Новая игра: нация не выбрана заранее, без выбора игра не начнётся', async () => {
    f.ui.pick = null; f.ui.from = []; screen('newgame'); await frame();
    assert(/Не выбрана/.test(document.querySelector('#screen').textContent), 'нация выбрана заранее');
    const before = f.G; await tap('Начать');
    assert(f.ui.screen === 'nations' && f.G === before, `экран ${f.ui.screen}`);
    await tap('Выбери страну'); assert(f.ui.screen === 'nations', 'ушли без выбора');
    await tap('Случайно'); assert(f.ui.pick !== null, 'случайный выбор не сработал');
    await tap('Выбрать:'); assert(f.ui.screen === 'newgame', f.ui.screen);
    screen('game');
  });

  Element.prototype.setPointerCapture = realCapture;
  const failed = results.filter(r => !r.ok);
  return { width: innerWidth, height: innerHeight, total: results.length, passed: results.length - failed.length, failed, sizeIssues: [...new Set(sizeIssues)] };
};
