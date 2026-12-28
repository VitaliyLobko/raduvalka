// «📊 Наш <рік>»: підсумки року історіями — слайд за слайдом, тап праворуч — далі, ліворуч — назад, утримання — пауза.
// Кількості рахує сервер (GET recap), тут лише подача: «хто більше» з жартівливим титулом, конверти й подарунки — без переможця
import { DATA, who } from './data.js';
import { get } from './api.js';
import { h, toast, reduceMotion, cap } from './ui.js';
import { sfx } from './sound.js';
import { petSrc, petName, firstPose, petsReady } from './icons.js';
import { faceEl, arcName } from './tarotart.js';
import { RECAP_SEEN } from './newyear.js';
import { nyTree } from './nytree.js';
import { avatarsReady, avatarOf } from './usphoto.js';

// Аватарка половини (або перша літера, якщо фото нема); фото улюбленця — поза «радий», не докачана — головна
const face = (sd, cls = '') => {
  const url = avatarOf(sd);
  return url ? h('img', { class: `rc-ava ${cls}`.trim(), src: url, alt: '' })
    : h('span', { class: `rc-ava is-letter ${cls}`.trim(), 'aria-hidden': 'true' }, sd === DATA.side ? 'Я' : cap(who().partner)[0]);
};
const petPic = (k, cls = '') => {
  const src = petSrc(k, firstPose(k, 'happy', 'festive', 'party')) || petSrc(k);
  return src ? h('img', { class: `rc-pet ${cls}`.trim(), src, alt: '' }) : '';
};

const SLIDE_MS = 7000;
const plural = (n, [one, few, many]) => {
  const a = n % 100;
  const b = n % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many;
};
const num = (n, forms) => `${n.toLocaleString('ru-RU')} ${plural(n, forms)}`;
const MSG = ['сообщение', 'сообщения', 'сообщений'];
const dur = (s) => {
  const hh = Math.floor(s / 3600);
  const mm = Math.round((s % 3600) / 60);
  return hh ? `${hh} ч${mm ? ` ${mm} мин` : ''}` : `${Math.max(1, mm)} мин`;
};
const dayName = (d) => new Date(`${d}T12:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

// Слайди з погляду цього телефона: «Ты» і «Она/Он»; титул переможця — за його родом
function slides(r) {
  const me = DATA.side;
  const them = me === 'vin' ? 'vona' : 'vin';
  const Them = cap(who().partner);
  const fem = (sd) => sd === 'vona';
  const name = (sd) => (sd === me ? 'Ты' : Them);
  const wins = { [me]: 0, [them]: 0 };
  const out = [];
  // Двобій: дві смужки й рядок про переможця; майже порівну (різниця до 3 %) — нічия
  const duel = (icon, title, c, line, tie, extra = []) => {
    const a = c?.[me] || 0;
    const b = c?.[them] || 0;
    if (!a && !b) return;
    const top = Math.max(a, b);
    const even = a === b || Math.abs(a - b) / top < 0.03;
    const win = even ? null : a > b ? me : them;
    if (win) wins[win] += 1;
    out.push({
      icon, title, big: a + b,
      body: [
        h('div', { class: 'rc-bars' }, ...[[me, a], [them, b]].map(([sd, n]) => h('div', { class: `rc-bar${sd === win ? ' is-win' : ''}` },
          h('span', { class: 'rc-bar-name' }, face(sd), name(sd)),
          h('span', { class: 'rc-bar-track' }, h('i', { style: `--w:${top ? Math.max(4, (n / top) * 100) : 0}%` })),
          h('b', {}, n.toLocaleString('ru-RU'))))),
        h('p', { class: 'rc-line' }, win ? line(name(win), fem(win)) : tie),
        ...extra,
      ],
    });
  };
  // Обкладинка: скільки разом і скільки днів із Радовалкою
  const since = DATA.together?.since;
  const years = since ? r.year - Number(since.slice(0, 4)) : 0;
  const end = Math.min(Date.now(), Date.UTC(r.year + 1, 0, 1));
  const days = r.first ? Math.max(1, Math.round((end - r.first) / 86400000)) : 0;
  out.push({
    icon: nyTree, cover: true, title: `Наш ${r.year}`,
    body: [
      h('div', { class: 'rc-pair' }, face(them, 'is-big'), h('span', { 'aria-hidden': 'true' }, '❤️'), face(me, 'is-big')),
      years > 0 ? h('p', { class: 'rc-line' }, `Вместе уже ${num(years, ['год', 'года', 'лет'])}`) : '',
      days ? h('p', { class: 'rc-sub' }, `И ${num(days, ['день', 'дня', 'дней'])} с Радовалкой. Посмотрим, как ${days < 60 ? 'они прошли' : 'прошёл этот год'}`) : '',
    ],
  });
  duel('💬', 'Сообщения в чате', r.chat, (w, f) => `${w} — ${f ? 'болтушка' : 'болтун'} года`, 'Болтаете на равных');
  duel('📞', 'Звонки', { [me]: r.calls?.[me], [them]: r.calls?.[them] }, (w, f) => (w === 'Ты' ? `Чаще ${f ? 'звонила' : 'звонил'} ты` : `Чаще ${f ? 'звонила' : 'звонил'} ${w.toLowerCase()}`),
    'Звоните друг другу поровну', r.calls?.dur ? [h('p', { class: 'rc-sub' }, `Проговорили ${dur(r.calls.dur)}, самый долгий звонок — ${dur(r.calls.top)}`)] : []);
  duel('❤️', 'Сердечки', r.heart, (w, f) => `${w} — ${f ? 'сердцеедка' : 'сердцеед'} года`, 'Сердечек поровну');
  duel('👌', 'На связи', { [me]: (r.ok?.[me] || 0) + (r.ask?.[me] || 0), [them]: (r.ok?.[them] || 0) + (r.ask?.[them] || 0) },
    (w, f) => `${w} чаще ${f ? 'выходила' : 'выходил'} на связь`, 'На связи одинаково часто', [h('p', { class: 'rc-sub' }, '«👌 Я в порядке» и «Как ты?»')]);
  duel('📸', 'Фото и гифки', r.memes, (w, f) => `${w} — ${f ? 'главная' : 'главный'} по картинкам`, 'Картинок поровну');
  duel('🌙', 'После полуночи', r.night, (w, f) => `${w} — ${f ? 'полуночница' : 'полуночник'}`, 'Полуночничаете вместе');
  // Конверти — без «хто більше»: просто скільки їх було
  if (r.envelopes) out.push({ icon: '💌', title: 'Письма в конвертах', big: r.envelopes, body: [h('p', { class: 'rc-line' }, `${plural(r.envelopes, ['письмо', 'письма', 'писем'])} в конвертах за этот год`)] });
  // Улюбленці-листоноші: хто приніс найбільше листів і картинок
  const pets = (r.couriers || []).filter((x) => DATA.mascots?.[x.k]);
  if (pets.length) {
    const [k, n] = [pets[0].k, pets[0].n];
    out.push({
      icon: '🐾', title: 'Кто принёс больше писем',
      body: [
        petPic(k),
        h('p', { class: 'rc-line' }, `${petName(k)} — ${DATA.mascots[k].g === 'f' ? 'лучшая почтальонка' : 'лучший почтальон'} года`),
        h('p', { class: 'rc-sub' }, `${num(n, ['письмо', 'письма', 'писем'])} и картинок`),
        pets.length > 1 ? h('div', { class: 'rc-runners' }, ...pets.slice(1).map((x, j) => h('figure', {}, petPic(x.k, 'is-small'),
          h('figcaption', {}, `${j + 2}. ${petName(x.k)}`, h('small', {}, String(x.n)))))) : '',
      ],
    });
  }
  if (r.top) out.push({ icon: '🔥', title: 'Самый разговорчивый день', body: [h('p', { class: 'rc-big rc-date' }, dayName(r.top.date)), h('p', { class: 'rc-line' }, `${num(r.top.n, MSG)} за один день`)] });
  if (r.gifts) out.push({ icon: '🎁', title: 'Хотелки', big: r.gifts, body: [h('p', { class: 'rc-line' }, `${cap(plural(r.gifts, ['хотелка сбылась', 'хотелки сбылись', 'хотелок сбылось']))}`)] });
  // Карта дня, що випадала найчастіше: своя й другого
  const cards = [[me, 'Твоя'], [them, me === 'vin' ? 'Её' : 'Его']].filter(([sd]) => r.tday?.[sd]);
  if (cards.length) {
    out.push({
      icon: '🔮', title: 'Карта года',
      body: [
        h('div', { class: 'rc-cards' }, ...cards.map(([sd, whose]) => h('figure', {}, faceEl(r.tday[sd].arc, 'is-mini'),
          h('figcaption', {}, h('b', {}, face(sd, 'is-tiny'), whose), h('span', {}, arcName(r.tday[sd].arc)), h('small', {}, num(r.tday[sd].n, ['раз', 'раза', 'раз'])))))),
        h('p', { class: 'rc-sub' }, 'Чаще всего выпадала в «Карте дня»'),
      ],
    });
  }
  // Фінал: рахунок титулів і привітання
  const [a, b] = [wins[me], wins[them]];
  out.push({
    icon: '🥂', final: true, title: `С Новым ${r.year + 1}!`,
    body: [
      a + b ? h('div', { class: 'rc-score' }, face(me, 'is-big'), h('b', {}, `${a} : ${b}`), face(them, 'is-big')) : '',
      a + b ? h('p', { class: 'rc-line' }, `Счёт года: ты ${a}, ${who().partner} ${b}`) : '',
      h('p', { class: 'rc-sub' }, a === b ? 'Ничья, как и положено паре' : 'Посмотрим, кто отыграется в следующем году'),
    ],
  });
  return out;
}

// Відкрити історії; auto — сам 31.12: позначити рік переглянутим на цьому телефоні
export async function openRecap({ auto = false } = {}) {
  if (document.querySelector('.recap')) return;
  const box = h('div', { class: 'recap', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Итоги года', tabindex: '-1' });
  const bars = h('div', { class: 'rc-progress' });
  const stage = h('div', { class: 'rc-stage' }, h('p', { class: 'rc-sub' }, 'Считаю ваш год…'));
  const shut = h('button', { type: 'button', class: 'rc-close', 'aria-label': 'Закрыть', onclick: () => close() }, '✕');
  box.append(bars, shut, stage);
  document.body.append(box);
  box.focus();
  let r;
  // Фото улюбленців і аватарки — не довше 3 с: без них слайди однаково покажуться
  const soon = (pr) => Promise.race([pr.catch(() => {}), new Promise((ok) => { setTimeout(ok, 3000); })]);
  try { [r] = await Promise.all([get('recap'), soon(petsReady()), soon(avatarsReady())]); } catch { toast('Не получилось посчитать — нет связи'); close(); return; }
  if (!box.isConnected) return;
  if (auto) { try { localStorage.setItem(RECAP_SEEN, String(r.year)); } catch { /* приватне вікно */ } }
  const list = slides(r);
  bars.replaceChildren(...list.map(() => h('span', {}, h('i'))));
  let i = -1;
  let timer = 0;
  let left = SLIDE_MS;
  let started = 0;
  let held = false;
  const tick = () => { clearTimeout(timer); started = Date.now(); timer = setTimeout(() => go(i + 1), left); };
  function go(k) {
    // Фінал закривається лише кнопками чи ✕
    if (k >= list.length) return;
    i = Math.max(0, k);
    left = SLIDE_MS;
    const s = list[i];
    // Смужка поточного слайда — анімація з нуля навіть для того самого слайда (назад з першого)
    [...bars.children].forEach((b, j) => { b.className = j < i ? 'is-done' : ''; });
    void bars.offsetWidth;
    bars.children[i].className = 'is-now';
    bars.style.setProperty('--rc-ms', `${SLIDE_MS}ms`);
    box.dataset.n = String(i % 6);
    const big = s.big != null ? h('p', { class: 'rc-big' }, '0') : '';
    stage.replaceChildren(h('div', { class: `rc-slide${s.cover ? ' is-cover' : ''}${s.final ? ' is-final' : ''}` },
      typeof s.icon === 'function' ? s.icon() : h('span', { class: 'rc-icon', 'aria-hidden': 'true' }, s.icon), h('h2', { class: 'rc-title' }, s.title), big, ...s.body,
      s.final ? h('div', { class: 'rc-acts' },
        h('button', { type: 'button', class: 'btn', onclick: (e) => { e.stopPropagation(); go(0); } }, 'Ещё раз'),
        h('button', { type: 'button', class: 'btn btn-primary', onclick: (e) => { e.stopPropagation(); close(); } }, 'Нормально 👌')) : ''));
    if (big) countUp(big, s.big);
    if (s.final) { clearTimeout(timer); sfx('chime'); bars.lastChild.className = 'is-done'; } else tick();
  }
  function close() {
    clearTimeout(timer);
    document.removeEventListener('keydown', onKey);
    box.remove();
  }
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') go(i + 1);
    if (e.key === 'ArrowLeft') go(i - 1);
  };
  document.addEventListener('keydown', onKey);
  // Утримання — пауза (смужка теж стоїть); короткий тап: ліва третина — назад, решта — далі
  let down = 0;
  box.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    down = Date.now();
    held = false;
    if (!list[i]?.final) { clearTimeout(timer); left -= Date.now() - started; box.classList.add('is-paused'); }
  });
  box.addEventListener('pointerup', (e) => {
    if (!down || e.target.closest('button')) return;
    held = Date.now() - down > 350;
    down = 0;
    box.classList.remove('is-paused');
    if (held) { if (!list[i]?.final) tick(); return; }
    go(e.clientX < innerWidth / 3 ? i - 1 : i + 1);
  });
  go(0);
}

// Велике число набігає від нуля (без руху — одразу)
function countUp(el, n) {
  if (reduceMotion || n < 10) { el.textContent = n.toLocaleString('ru-RU'); return; }
  const t0 = performance.now();
  const step = (t) => {
    if (!el.isConnected) return;
    const k = Math.min(1, (t - t0) / 900);
    el.textContent = Math.round(n * (1 - (1 - k) ** 3)).toLocaleString('ru-RU');
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
