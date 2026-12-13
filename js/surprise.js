// Фото-сюрприз від другого: пазл (перетягнути шматочки на місця) чи стирашка (золотий шар стерти пальцем).
// Вантажиться лише з тапу по закритому фото в чаті; onSolved(секунди, удвох) — щойно відкрито.
// Пазл можна зібрати вдвох: «👫 Позвать» — другий бачить ту саму дошку; ходи йдуть через сервер, опитування раз на секунду.
// Удвох збирають і будь-яке фото з чату, і картину Радовалки (togetherPuzzle) — одразу крупнішою дошкою
import { h, reduceMotion, toast } from './ui.js';
import { sfx } from './sound.js';
import { get, send } from './api.js';
import { DATA } from './data.js';
import { memeUrl } from './memes.js';

const took = (s) => (s < 60 ? `${s} с` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
const rnd = (a, b) => a + Math.random() * (b - a);

// Рамка на весь екран: заголовок, час, ✕; stage — місце під фото потрібного розміру
function shell(title, img, qx = 12, qy = 12) {
  const W = Math.min(innerWidth - 24, 720);
  const H = innerHeight - 170;
  const k = Math.min(W / img.naturalWidth, H / img.naturalHeight);
  // Кратно стовпцям і рядкам: шматочки пазла рівно в пікселях, без швів після збирання
  const w = Math.floor((img.naturalWidth * k) / qx) * qx;
  const hh = Math.floor((img.naturalHeight * k) / qy) * qy;
  const clock = h('span', { class: 'sp-clock' }, '0:00');
  const tools = h('span', { class: 'sp-tools' }, clock);
  const head = h('b', {}, title);
  const stage = h('div', { class: 'sp-stage' });
  stage.style.cssText = `width:${w}px;height:${hh}px`;
  const note = h('p', { class: 'sp-note' });
  const view = h('div', { class: 'photo-view sp-view', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'sp-top' }, head, tools),
    stage, note,
    h('button', { type: 'button', class: 'photo-view-close', 'aria-label': 'Закрыть', onclick: () => close() }, '✕'));
  let t0 = Date.now();
  const show = () => { const t = Math.round((Date.now() - t0) / 1000); clock.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  const tick = setInterval(show, 1000);
  let bye = null;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { clearInterval(tick); document.removeEventListener('keydown', onKey); view.remove(); bye?.(); bye = null; };
  document.addEventListener('keydown', onKey);
  document.body.append(view);
  // Закрити — наступним дотиком, не тим, що ще триває (палець, що стер останнє чи поставив шматочок)
  const closeOnTap = () => view.addEventListener('pointerdown', (e) => { if (!e.target.closest('.photo-view-close')) close(); }, { once: true });
  return {
    view, stage, note, tools, head, closeOnTap, w, h: hh, close,
    secs: () => Math.max(1, Math.round((Date.now() - t0) / 1000)),
    stop: () => clearInterval(tick),
    // Удвох відлік спільний — від першого погляду на пазл
    since: (sec) => { t0 = Date.now() - sec * 1000; show(); },
    onClose: (f) => { bye = f; },
  };
}

// Іскри-конфеті з точки (координати екрана); після — прибираються
function burst(x, y, n = 28, colors = ['#FFD86B', '#FF8FB4', '#B9A4FF', '#7FE0C0', '#FFFFFF']) {
  if (reduceMotion) return;
  const box = h('div', { class: 'sp-burst', 'aria-hidden': 'true' });
  for (let i = 0; i < n; i += 1) {
    const a = rnd(0, Math.PI * 2); const r = rnd(70, 170);
    const s = h('b');
    s.style.background = colors[i % colors.length];
    s.animate([{ transform: `translate(${x}px, ${y}px) scale(.6)`, opacity: 1 }, { transform: `translate(${x + Math.cos(a) * r}px, ${y + Math.sin(a) * r}px) rotate(${rnd(90, 400)}deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${x + Math.cos(a) * r * 1.1}px, ${y + Math.sin(a) * r + 90}px) rotate(${rnd(400, 700)}deg)`, opacity: 0 }], { duration: rnd(1100, 1600), easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'both' });
    box.append(s);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 1700);
}

// Пазл: шматочки перемішано; тягнеш на місце іншого — міняються місцями; той, що став на своє, світиться й тримається.
// id — дошка вдвох (`wrap:<фото>`, `photo:<фото>`, `art:<картина>`); board — дошка з сервера (зайшли до спільної);
// invite — можна покликати другого; big — дошка вдвох (size шматочків, без нього — запамʼятований вибір); call — покликати, щойно відкрилось;
// fresh — обрали інший розмір, ніж у недозібраної дошки: сервер замінить її новою
function puzzle(img, onSolved, { id = null, board = null, invite = false, big = false, call = false, size = 0, fresh = false } = {}) {
  const ratio = img.naturalWidth / img.naturalHeight;
  const grid = big ? jigGrid(JIG_SIZES.includes(size) ? size : jigSize(), ratio) : null;
  const cols = board?.cols || (grid ? grid[0] : ratio > 1.15 ? 4 : 3);
  const rows = board?.rows || (grid ? grid[1] : ratio < 0.87 ? 4 : 3);
  const n = cols * rows;
  // Коротко: у шапці ще «👫» і годинник, на 360 довша назва обрізається
  const ui = shell('Пазл 🧩', img, cols, rows);
  const tw = ui.w / cols; const th = ui.h / rows;
  ui.note.textContent = 'Перетаскивай кусочки — или тапни два, чтобы поменять местами';
  // slot → номер шматочка; перемішуємо так, щоб на своєму місці лишився щонайбільше один
  const at = board ? [...board.at] : [...Array(n).keys()];
  if (!board) do { for (let i = n - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [at[i], at[j]] = [at[j], at[i]]; } } while (at.filter((p, i) => p === i).length > 1);
  if (board) ui.since(board.el || 0);
  const tiles = [...Array(n).keys()].map((p) => {
    const t = h('i', { class: 'sp-tile' });
    t.style.cssText = `width:${tw}px;height:${th}px;background-image:url("${img.src}");background-size:${ui.w}px ${ui.h}px;background-position:${-(p % cols) * tw}px ${-Math.floor(p / cols) * th}px`;
    ui.stage.append(t);
    return t;
  });
  const place = (slot, ms = 0) => {
    const t = tiles[at[slot]];
    const to = `translate(${(slot % cols) * tw}px, ${Math.floor(slot / cols) * th}px)`;
    if (ms && !reduceMotion) t.animate([{ transform: t.style.transform || to }, { transform: to }], { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)' });
    t.style.transform = to;
    t.classList.toggle('is-right', at[slot] === slot);
  };
  at.forEach((_, s) => place(s));
  let done = false;
  let picked = -1;
  const slotOf = (t) => at.indexOf(tiles.indexOf(t));
  const swap = (a, b) => {
    const p = at[a]; const q = at[b];
    [at[a], at[b]] = [at[b], at[a]];
    place(a, 220); place(b, 220);
    const good = [a, b].some((s) => at[s] === s);
    sfx(good ? 'pair' : 'place');
    if (good && navigator.vibrate) navigator.vibrate(12);
    // Удвох «зібрано» каже сервер — останній хід міг бути й чужий
    if (room) move(p, q);
    else if (at.every((x, i) => x === i)) win();
  };
  const win = (s = ui.secs(), together = false) => {
    if (done) return;
    done = true;
    stopRoom();
    tiles.forEach((x) => x.classList.remove('is-their', 'is-pick'));
    ui.stop();
    if (together) ui.since(s);
    ui.stage.classList.add('is-done');
    // Зібране — цілим фото поверх шматочків: без жодного шва
    const whole = h('img', { class: 'sp-pic sp-whole', src: img.src, alt: 'Фото' });
    ui.stage.append(whole);
    if (!reduceMotion) whole.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, delay: 200, fill: 'backwards' });
    const r = ui.stage.getBoundingClientRect();
    setTimeout(() => { burst(r.left + r.width / 2, r.top + r.height / 2, 40); sfx('pair'); }, 260);
    ui.note.textContent = `${together ? 'Собрали вместе' : 'Собрано'} за ${took(s)}! 🎉 Тапни, чтобы закрыть`;
    ui.closeOnTap();
    onSolved(s, together);
  };

  // ── Удвох. Дошку тримає сервер; тут — опитування раз на секунду, свої ходи одразу на екрані, чужі — анімацією
  const she = DATA.side === 'vin';
  const them = she ? 'Она' : 'Он';
  let room = null;
  let mine = -1;
  const chip = invite || board ? h('button', { type: 'button', class: 'sp-duo' }) : null;
  const chipTo = (state) => {
    if (!chip) return;
    const text = { call: '👫 Позвать', wait: '👫 Ждём…', here: '👫 Вдвоём', gone: invite ? '👫 Ещё раз' : `👤 ${she ? 'Вышла' : 'Вышел'}` };
    chip.textContent = text[state];
    chip.dataset.state = state;
    chip.disabled = !invite || state === 'wait' || state === 'here';
    chip.setAttribute('aria-label', { call: 'Позвать собирать вместе', wait: 'Ждём, пока подключится', here: 'Собираете вдвоём', gone: invite ? 'Позвать ещё раз' : `${them} ${she ? 'вышла' : 'вышел'} из пазла` }[state]);
  };
  if (chip) { ui.tools.prepend(chip); chipTo(board ? 'wait' : 'call'); }
  // «👁 Образец»: поки палець на кнопці — ціла картинка замість шматочків. Лише фото й картини — у сюрпризі фото і є сюрприз.
  // Стоїть на місці назви: на 360 у шапці третій кнопці місця нема
  if (id && !id.startsWith('wrap:')) {
    const pic = h('img', { class: 'sp-pic sp-whole sp-peek', src: img.src, alt: 'Как должно получиться' });
    const show = (on) => { if (on && !done) ui.stage.append(pic); else pic.remove(); peek.classList.toggle('is-on', on && !done); };
    const peek = h('button', { type: 'button', class: 'sp-peek-btn', 'aria-label': 'Подсмотреть, как должно получиться (держи)' }, '👁 Образец');
    peek.addEventListener('pointerdown', (e) => { e.preventDefault(); peek.setPointerCapture(e.pointerId); show(true); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) peek.addEventListener(ev, () => show(false));
    peek.addEventListener('contextmenu', (e) => e.preventDefault());
    // З клавіатури (Enter, пробіл) — на дві секунди
    peek.addEventListener('click', (e) => { if (e.detail === 0) { show(true); setTimeout(() => show(false), 2000); } });
    ui.head.replaceWith(peek);
  }
  const pickTo = (p) => {
    if (!room || p === mine) return;
    mine = p;
    send('duo/pick', 'POST', { id, p }).catch(() => { /* не страшно: побачить хід */ });
  };
  // Чужий хід: міняємо лише місця, що змінились; шматочок під моїм пальцем чи вибраний — відпускаємо
  const applyBoard = (b, force = false) => {
    if (!room || done || !b?.at || (!force && b.n <= room.n)) return;
    // Дошка іншого розміру: другий почав заново (хід) чи вже збирає свою (поклик) — ця вже не та, закриваємо
    if (b.cols && (b.cols !== cols || b.rows !== rows)) {
      stopRoom();
      toast(force ? `Этот пазл уже собирают вдвоём — ${b.cols * b.rows} кусочков. Зайди по приглашению` : 'Пазл начали заново с другим числом кусочков');
      ui.close();
      return;
    }
    room.n = Math.max(room.n, b.n);
    const moved = [];
    b.at.forEach((p, slot) => { if (at[slot] !== p) moved.push(slot); });
    if (!moved.length) return;
    if (drag && moved.includes(drag.from)) { drag.t.classList.remove('is-drag'); drag = null; }
    if (picked >= 0 && moved.includes(picked)) { picked = -1; tiles.forEach((x) => x.classList.remove('is-pick')); }
    moved.forEach((slot) => { at[slot] = b.at[slot]; });
    moved.forEach((slot) => place(slot, 320));
    if (!force) sfx(moved.some((slot) => at[slot] === slot) ? 'pair' : 'place', 0, 'them');
  };
  const seeThem = (t) => {
    if (!room || done || !t) return;
    tiles.forEach((x, p) => x.classList.toggle('is-their', t.here && p === t.pick && !x.classList.contains('is-right')));
    if (t.here && !room.met) { room.met = true; toast(`👫 ${them} тут — собираем вместе`); navigator.vibrate?.([30, 60, 30]); }
    chipTo(t.here ? 'here' : room.met || !invite ? 'gone' : 'wait');
  };
  const take = (r) => {
    if (!room) return;
    if (!r?.duo) {
      if (r?.solved) { at.forEach((_, slot) => { at[slot] = slot; place(slot, 260); }); win(r.solved, !!r.together); return; }
      // Дошки нема й не зібрано: другий пазл замінив цей — далі сама (тому, хто зайшов, — лише закрити)
      stopRoom();
      chip?.remove();
      toast('Совместная сборка закончилась');
      if (!invite) ui.close();
      return;
    }
    applyBoard(r.duo);
    seeThem(r.them);
  };
  const move = (p, q) => {
    room.busy += 1;
    mine = -1;
    send('duo/move', 'POST', { id, p, q })
      .then((r) => {
        if (!room) return;
        if (!r.duo) { take(r); return; }
        if (!room.last || r.duo.n >= room.last.n) room.last = r.duo;
        seeThem(r.them);
      })
      .catch(() => { if (room) { toast('Ход не дошёл — нет связи'); room.n = 0; } })
      .finally(() => {
        if (!room) return;
        room.busy -= 1;
        // Відповіді на кілька ходів підряд — накладаємо лише останню, щоб дошка не смикалась назад
        if (!room.busy && room.last) { applyBoard(room.last, true); room.last = null; }
      });
  };
  const poll = async () => {
    if (!room) return;
    room.timer = 0;
    if (!document.hidden && !room.busy) {
      try {
        const r = await get(`duo?id=${encodeURIComponent(id)}&n=${room.n}`);
        if (room && !room.busy) take(r);
      } catch { /* нема зв'язку — наступного разу */ }
    }
    if (room) room.timer = setTimeout(poll, 1000);
  };
  function stopRoom() {
    if (!room) return;
    clearTimeout(room.timer);
    room = null;
  }
  const startRoom = (b) => {
    room = { n: 0, busy: 0, timer: 0, met: false, last: null };
    applyBoard(b, true);
    room.timer = setTimeout(poll, 300);
    ui.onClose(() => {
      if (!room) return;
      stopRoom();
      send('duo/leave', 'POST', { id }, { keepalive: true }).catch(() => {});
    });
  };
  if (chip) {
    chip.addEventListener('click', async () => {
      if (done || chip.disabled) return;
      chipTo('wait');
      try {
        const r = await send('duo', 'POST', { id, at, cols, rows, s: ui.secs(), ...(fresh ? { fresh: 1 } : {}) });
        if (!r.duo) { room = room || { n: 0, busy: 0, timer: 0 }; take(r); return; }
        if (room) applyBoard(r.duo, true); else startRoom(r.duo);
        seeThem(r.them);
        if (!r.them?.here) toast(DATA.partnerPush ? `👫 Позвали — ${she ? 'ей' : 'ему'} придёт уведомление` : '👫 Позвали — увидит, когда откроет Радовалку');
      } catch {
        chipTo(room?.met ? 'gone' : 'call');
        toast('Не получилось позвать — нет связи');
      }
    });
  }
  // Тягнемо: шматочок їде за пальцем; відпустили над іншим — міняються. Короткий тап — вибір двох
  let drag = null;
  ui.stage.addEventListener('pointerdown', (e) => {
    const t = e.target.closest('.sp-tile');
    if (done || !t || t.classList.contains('is-right')) return;
    e.preventDefault();
    t.setPointerCapture(e.pointerId);
    drag = { t, x: e.clientX, y: e.clientY, from: slotOf(t), moved: false, base: t.style.transform };
    t.classList.add('is-drag');
    pickTo(tiles.indexOf(t));
  });
  ui.stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
    if (drag.moved) drag.t.style.transform = `${drag.base} translate(${dx}px, ${dy}px) scale(1.06)`;
  });
  const drop = (e) => {
    if (!drag) return;
    const { t, from, moved } = drag;
    drag = null;
    t.classList.remove('is-drag');
    if (!moved) {
      // Тап: перший — вибрали, другий — поміняли
      if (picked < 0) { picked = from; t.classList.add('is-pick'); return; }
      tiles.forEach((x) => x.classList.remove('is-pick'));
      const a = picked; picked = -1;
      if (a !== from && !tiles[at[from]].classList.contains('is-right')) swap(a, from);
      else pickTo(-1);
      return;
    }
    tiles.forEach((x) => x.classList.remove('is-pick'));
    picked = -1;
    const r = ui.stage.getBoundingClientRect();
    const c = Math.floor((e.clientX - r.left) / tw); const rr = Math.floor((e.clientY - r.top) / th);
    const to = rr * cols + c;
    if (c < 0 || c >= cols || rr < 0 || rr >= rows || to === from || at[to] === to) { place(from, 200); pickTo(-1); return; }
    swap(from, to);
  };
  ui.stage.addEventListener('pointerup', drop);
  ui.stage.addEventListener('pointercancel', drop);
  if (board) startRoom(board);
  else if (call && chip) chip.click();
}

// Стирашка: золотий шар із блиском і сердечками; стерли більше половини — решта тане
function scratch(img, onSolved) {
  const ui = shell('Сотри золото 🪙', img);
  ui.note.textContent = 'Три пальцем, как лотерейный билет';
  const dpr = Math.min(2, devicePixelRatio || 1);
  const pic = h('img', { class: 'sp-pic', src: img.src, alt: 'Фото' });
  const c = h('canvas', { class: 'sp-foil' });
  c.width = Math.round(ui.w * dpr); c.height = Math.round(ui.h * dpr);
  ui.stage.append(pic, c);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  const W = ui.w; const H = ui.h;
  const gold = g.createLinearGradient(0, 0, W, H);
  [[0, '#A8761E'], [0.22, '#F3CF6A'], [0.4, '#C8952C'], [0.62, '#FBE08A'], [0.8, '#B9852A'], [1, '#E9C15A']].forEach(([o, col]) => gold.addColorStop(o, col));
  g.fillStyle = gold;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < W * H / 60; i += 1) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,248,210,.35)' : 'rgba(110,70,10,.22)'; g.fillRect(Math.random() * W, Math.random() * H, 1.2, 1.2); }
  g.font = `${Math.round(Math.min(W, H) / 11)}px serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let y = 0; y < H + 40; y += 54) for (let x = (y / 54) % 2 ? 27 : 0; x < W + 40; x += 54) { g.fillStyle = 'rgba(140,92,20,.22)'; g.fillText('♥', x, y + 1); g.fillStyle = 'rgba(255,240,190,.25)'; g.fillText('♥', x - 1, y); }
  g.font = `600 ${Math.round(Math.min(W / 13, 26))}px system-ui, sans-serif`;
  g.fillStyle = 'rgba(95,58,6,.75)';
  g.fillText('Сотри меня ✨', W / 2, H / 2 + 1);
  g.fillStyle = 'rgba(255,245,205,.85)';
  g.fillText('Сотри меня ✨', W / 2 - 1, H / 2);
  g.globalCompositeOperation = 'destination-out';
  g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = Math.max(34, Math.min(W, H) / 8);
  // Скільки стерто: шар зменшуємо до 48×48 і рахуємо прозорі точки
  const probe = document.createElement('canvas'); probe.width = 48; probe.height = 48;
  const pg = probe.getContext('2d', { willReadFrequently: true });
  const cleared = () => { pg.clearRect(0, 0, 48, 48); pg.drawImage(c, 0, 0, 48, 48); const d = pg.getImageData(0, 0, 48, 48).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 40) k += 1; return k / 2304; };
  let last = null; let done = false; let noisy = 0; let dust = 0; let check = 0;
  const pt = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)]; };
  const rub = (e) => {
    const p = pt(e);
    g.beginPath(); g.moveTo(...(last || p)); g.lineTo(...p); g.stroke();
    last = p;
    const now = performance.now();
    if (now - noisy > 110) { noisy = now; sfx('line'); if (navigator.vibrate) navigator.vibrate(4); }
    if (!reduceMotion && now - dust > 70) {
      dust = now;
      const s = h('b', { class: 'sp-dust' });
      document.body.append(s);
      const a = s.animate([{ transform: `translate(${e.clientX}px, ${e.clientY}px)`, opacity: 1 }, { transform: `translate(${e.clientX + rnd(-24, 24)}px, ${e.clientY + rnd(30, 70)}px) scale(.3)`, opacity: 0 }], { duration: 700, easing: 'ease-in' });
      a.onfinish = () => s.remove();
    }
    if (now - check > 300) { check = now; if (cleared() > 0.55) reveal(); }
  };
  const reveal = () => {
    if (done) return;
    done = true;
    ui.stop();
    const s = ui.secs();
    const fade = reduceMotion ? null : c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, fill: 'forwards' });
    if (fade) fade.onfinish = () => c.remove(); else c.remove();
    const r = ui.stage.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, 36, ['#FFD86B', '#FFF1B0', '#F7B33B', '#FFFFFF']);
    sfx('pair');
    ui.note.textContent = 'Открыто ✨ Тапни, чтобы закрыть';
    ui.closeOnTap();
    onSolved(s);
  };
  c.addEventListener('pointerdown', (e) => { if (done) return; e.preventDefault(); c.setPointerCapture(e.pointerId); last = null; rub(e); });
  c.addEventListener('pointermove', (e) => { if (!done && c.hasPointerCapture(e.pointerId)) rub(e); });
  const up = () => { last = null; if (!done && cleared() > 0.55) reveal(); };
  c.addEventListener('pointerup', up);
  c.addEventListener('pointercancel', up);
}

const loadImg = async (src) => { const img = new Image(); img.src = src; await img.decode(); return img; };

// Дошка вдвох, що вже є на сервері для цього id (почали раніше) — або null
async function liveBoard(id) {
  if (DATA.duo?.id !== id) return null;
  try { return await get(`duo?id=${encodeURIComponent(id)}`); } catch { return null; }
}

export async function openSurprise(m, src, onSolved) {
  const img = await loadImg(src);
  if (m.wrap !== 'puzzle') { scratch(img, onSolved); return; }
  // Уже кликала другого до цього пазла — продовжуємо ту саму дошку
  const id = `wrap:${m.id}`;
  const r = await liveBoard(id);
  if (r?.solved) { onSolved(r.solved, !!r.together); return; }
  puzzle(img, onSolved, { id, board: r?.duo?.at ? r.duo : null, invite: !m.mine });
}

// Картини Радовалки для пазла вдвох: повні сцени (не однотонні — у морі й снігу всі шматочки однакові)
// Прев'ю для вибору — art/puzzle/<назва>.webp (180x240, та сама середина 3:4)
const ART = [['autumn-day', 'Осень днём'], ['sakura-day', 'Сакура'], ['lavender-night', 'Лаванда ночью'], ['his-aurora-a', 'Северное сияние'],
  ['newyear-night', 'Новогодняя ночь'], ['his-milky', 'Млечный путь'], ['love-b', 'Огненная луна'], ['autumn-night', 'Осень ночью'],
  ['sakura-night', 'Сакура ночью'], ['his-aurora-b', 'Сияние над горами'], ['lavender-day', 'Лаванда днём'], ['newyear-day', 'Новогодний день']];
// Картина дня — однакова в обох телефонах
export const artOfDay = (d = new Date()) => ART[Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5) % ART.length][0];
// Які картини вже збирали (на цьому телефоні) — у виборі з ✓
const DONE = 'radovalka:jig-done';
const doneArt = () => { try { return JSON.parse(localStorage.getItem(DONE)) || []; } catch { return []; } };
const markArt = (name) => {
  const d = doneArt();
  if (d.includes(name)) return;
  try { localStorage.setItem(DONE, JSON.stringify([...d, name])); } catch { /* приватне вікно */ }
};
// Скільки шматочків у пазлі вдвох: вибір у «Пазл вместе» і в «🧩 Пазл вдвоём» з чату, запамʼятовується.
// Сервер приймає сторону від 3 до 6 — більше 36 не буває
const JIG_SIZE = 'radovalka:jig-size';
const JIG_SIZES = [12, 16, 24, 30, 36];
const jigSize = () => { try { const n = Number(localStorage.getItem(JIG_SIZE)); return JIG_SIZES.includes(n) ? n : 24; } catch { return 24; } };
// [стовпці, рядки] під картинку: книжкова — вища, альбомна — ширша, квадратна — порівну (24 — це 5×5)
const JIG_GRIDS = { 12: [[3, 4], [4, 3], [4, 3]], 16: [[4, 4], [4, 4], [4, 4]], 24: [[4, 6], [6, 4], [5, 5]], 30: [[5, 6], [6, 5], [6, 5]], 36: [[6, 6], [6, 6], [6, 6]] };
const jigGrid = (n, ratio) => JIG_GRIDS[n][ratio < 0.87 ? 0 : ratio > 1.15 ? 1 : 2];
// «Кусочков: 12 · 16 · 24 · 30 · 36» — вибране запамʼятовується, onPick(n) — що робити далі
export function jigSizeRow(onPick = () => {}) {
  const chips = JIG_SIZES.map((n) => h('button', {
    type: 'button', class: 'mk-chip', role: 'radio', 'aria-checked': String(n === jigSize()),
    onclick: (e) => {
      e.stopPropagation();
      try { localStorage.setItem(JIG_SIZE, String(n)); } catch { /* приватне вікно — лише на цей раз не запамʼятає */ }
      chips.forEach((b, i) => b.setAttribute('aria-checked', String(JIG_SIZES[i] === n)));
      onPick(n);
    },
  }, String(n)));
  return h('div', { class: 'jig-size', role: 'radiogroup', 'aria-label': 'Сколько кусочков' }, h('span', { class: 'jig-size-label' }, 'Кусочков:'), ...chips);
}

// Сцена висока й вузька (екран телефона) — для пазла беремо середину 3:4
async function artImg(name) {
  const full = await loadImg(`art/season/${name}.webp`);
  const w = full.naturalWidth; const hh = Math.min(full.naturalHeight, Math.round(w * 4 / 3));
  const c = document.createElement('canvas'); c.width = w; c.height = hh;
  c.getContext('2d').drawImage(full, 0, (full.naturalHeight - hh) / 2, w, hh, 0, 0, w, hh);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
  return loadImg(URL.createObjectURL(blob));
}
const picFor = async (kind, ref) => (kind === 'art' ? artImg(ref) : loadImg(await memeUrl(ref)));

// Зібрати вдвох фото з чату (kind 'photo', ref — id фото) чи картину (kind 'art', ref — назва): дошка крупніша, кличемо одразу;
// почали раніше й не дозібрали — та сама дошка (тоді й size не діє); size — скільки шматочків
export async function togetherPuzzle(kind, ref, src = null, size = 0) {
  if (document.querySelector('.sp-view')) return;
  const id = `${kind}:${ref}`;
  let img; let r;
  try { [img, r] = await Promise.all([src ? loadImg(src) : picFor(kind, ref), liveBoard(id)]); } catch { toast('Не загрузилось — нет связи'); return; }
  let board = r?.duo?.at ? r.duo : null;
  // Почали раніше з іншим числом кусочків: другого на дошці нема — нова дошка з обраним, є — продовжуємо стару.
  // Обрали розмір явно — сервер просимо замінити й тоді, коли тут про дошку ще не знали (pulse не встиг)
  let fresh = !board && JIG_SIZES.includes(size);
  if (board && JIG_SIZES.includes(size)) {
    const [c, rw] = jigGrid(size, img.naturalWidth / img.naturalHeight);
    if (board.cols !== c || board.rows !== rw) {
      if (r.them?.here) toast(`Этот пазл уже собирают вдвоём — продолжаем, ${board.cols * board.rows} кусочков`);
      else { board = null; fresh = true; }
    }
  }
  puzzle(img, () => { if (kind === 'art') markArt(ref); }, { id, board, invite: true, big: true, call: !board, size, fresh });
}

// «Игры → Пазл вместе»: вибір картини (картина дня першою) чи свого фото з галереї — воно йде в чат звичайним фото
export async function openJigsaw() {
  const { gameSheet } = await import('./games.js');
  const sh = gameSheet({ icon: '🧩', title: 'Пазл вместе', cls: 'jig-sheet' });
  const today = artOfDay();
  const done = doneArt();
  const order = [...ART.filter(([n]) => n === today), ...ART.filter(([n]) => n !== today)];
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    sh.close();
    const r = await (await import('./memes.js')).sendPhotoFor(f);
    if (r) togetherPuzzle('photo', r.id, r.src, size);
  });
  let size = jigSize();
  sh.body.append(
    jigSizeRow((n) => { size = n; }),
    h('p', { class: 'jig-hint' }, 'Выбери картинку — второму придёт приглашение собирать вместе'),
    h('div', { class: 'jig-grid' }, ...order.map(([n, title]) => h('button', {
      type: 'button', class: 'jig-pic', 'aria-label': `${title}${n === today ? ', картина дня' : ''}${done.includes(n) ? ', уже собирали' : ''}`,
      onclick: () => { sh.close(); togetherPuzzle('art', n, null, size); },
    }, h('img', { src: `art/puzzle/${n}.webp`, alt: '', width: 180, height: 240, decoding: 'async' }),
    n === today ? h('span', { class: 'jig-tag', 'aria-hidden': 'true' }, 'Картина дня') : null,
    done.includes(n) ? h('span', { class: 'jig-done', 'aria-hidden': 'true' }, '✓') : null))),
    h('button', { type: 'button', class: 'btn jig-gallery', onclick: () => file.click() }, '📷 Своё фото из галереи'),
    file);
}

// Другий кличе: зайти до тієї самої дошки. duo — { id, kind, ref } із pulse
export async function joinDuo(duo, onSolved = () => {}) {
  if (document.querySelector('.sp-view')) return;
  let r; let img;
  try { [r, img] = await Promise.all([get(`duo?id=${encodeURIComponent(duo.id)}`), picFor(duo.kind, duo.ref)]); } catch { toast('Не загрузилось — нет связи'); return; }
  if (!r.duo?.at) { toast(r.solved ? 'Пазл уже собран 🧩' : 'Совместная сборка уже закончилась'); return; }
  // Фото чи картину може кликати й той, хто зайшов, — якщо другий вийде
  const solved = (s, together) => { if (duo.kind === 'art') markArt(duo.ref); onSolved(s, together); };
  puzzle(img, solved, { id: duo.id, board: r.duo, invite: duo.kind !== 'wrap' });
}
