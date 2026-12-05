// Ставки 18+-ігор (лотерея, сейф): рівні заготовок і два поля «що на кону» з заготовками під кожним.
// Заготовки — у секреті воркера (GET ticket/ideas), «Без запретов» — під замком, поки обоє не погодились
import { get } from './api.js';
import { h, toast } from './ui.js';

const LEVELS = [['soft', '💗', 'Нежно'], ['hot', '🔥', 'Горячо'], ['fire', '🌶️', 'Огонь'], ['xxx', '🔞', 'Без запретов']];
const ideasCache = {};

// Поле ставки: підпис, введення, стрічка заготовок зі стрілкою «ещё»
function field(kind, label, ph, onInput) {
  const input = h('input', { type: 'text', class: 'duel-own tk-input', maxlength: '80', placeholder: ph, 'aria-label': label });
  const chips = h('div', { class: 'tk-ideas' });
  input.addEventListener('input', onInput);
  // Стрілка й затухання справа — видно, що заготовки гортаються; в кінці стрічки зникають
  const more = h('button', { type: 'button', class: 'tk-more', 'aria-label': 'Ещё варианты', onclick: (e) => { e.preventDefault(); chips.scrollBy({ left: chips.clientWidth * 0.7, behavior: 'smooth' }); } }, '›');
  const edge = () => { const on = chips.scrollWidth - chips.clientWidth - chips.scrollLeft > 4; chips.classList.toggle('is-more', on); more.hidden = !on; };
  chips.addEventListener('scroll', edge, { passive: true });
  const wrap = h('div', { class: 'tk-ideas-wrap' }, chips, more);
  return { input, chips, edge, el: h('label', { class: `tk-field tk-block is-${kind}` }, h('span', { class: 'tk-field-label' }, label), input, wrap) };
}

// gift/owe — [підпис, підказка]; onInput — після кожної зміни поля (і вибору заготовки)
export function stakeEditor({ gift: [gLabel, gPh], owe: [oLabel, oPh], onInput = () => {}, alive = () => true }) {
  let level = 'hot';
  let both = false;
  const gift = field('g', gLabel, gPh, onInput);
  const owe = field('o', oLabel, oPh, onInput);
  const levels = h('div', { class: 'tk-levels', role: 'group', 'aria-label': 'Заготовки' });
  // Рівні: 🔞 — під замком, поки обоє не погодились (галочка в «Кубиках»)
  function paintLevels() {
    levels.replaceChildren(...LEVELS.map(([k, icon, name]) => h('button', {
      type: 'button', class: 'tk-level', 'aria-pressed': String(k === level), 'aria-label': name,
      onclick: () => {
        if (k === 'xxx' && !both) { toast('🔞 Откроется, когда согласитесь оба — галочка в «Кубиках»'); return; }
        if (k !== level) { level = k; paintLevels(); ideas(); }
      },
    }, k === 'xxx' && !both ? '🔒' : icon, h('span', {}, name))));
  }
  // Заготовки рівня — під обома полями; тап — вписати
  async function ideas() {
    const want = level;
    let list = ideasCache[want];
    if (!list) {
      try {
        const r = await get(`ticket/ideas?level=${want}`);
        both = !!(r.xxx?.me && r.xxx?.them);
        list = ideasCache[want] = r.ideas;
      } catch { list = []; }
    }
    if (want !== level || !alive()) return;
    const fill = (f, arr) => f.chips.replaceChildren(...arr.map((t) => h('button', { type: 'button', class: 'tk-idea', onclick: () => { f.input.value = t; onInput(); } }, t)));
    fill(gift, list);
    fill(owe, [...list].reverse());
    gift.chips.scrollLeft = 0; owe.chips.scrollLeft = 0;
    gift.edge(); owe.edge();
    paintLevels();
  }
  paintLevels();
  ideas();
  return { levels, gift, owe, ready: () => !!gift.input.value.trim() && !!owe.input.value.trim() };
}
