// Більше місця під переписку: гортаєш угору — відмітки й кнопки дзвінка ховаються, донизу — вертаються.
// Стрічка завжди вища на --room і зрізана згори (clip-path): відкрити верх — не перерахунок, повідомлення не стрибають
const AWAY = '.chat-head, .env-hint-slot';
let off = null;

// Гортання: міряти раз одразу після кадру — розкладка вже свіжа; посеред кадру кожен замір перераховує сторінку.
// now() — не чекаючи (якщо щось заплановано)
export function afterFrame(run) {
  let wait = false;
  const now = () => { if (!wait) return; wait = false; run(); };
  const later = () => { if (wait) return; wait = true; requestAnimationFrame(() => setTimeout(now)); };
  return Object.assign(later, { now });
}

// Поки гортають пальцем, безкінечні прикраси фону й шапки завмирають: інакше кожен кадр перераховує стилі їм усім.
// Лише безкінечні: разові (зайчик, упряжка) йдуть за таймером, і завмерлі не дійшли б до кінця
let held = null;
let touched = 0;
let letGo = 0;
function hold() {
  if (!held) {
    if (Date.now() - touched > 1000) return;
    held = document.getAnimations()
      .filter((a) => a instanceof CSSAnimation && a.playState === 'running' && !a.effect.pseudoElement && a.effect.getTiming().iterations === Infinity)
      .map((a) => a.effect.target)
      .filter((el) => el?.closest('.depth-root, header.top') && !el.closest('[class*="hare"]'));
    held.forEach((el) => { el.style.animationPlayState = 'paused'; });
  }
  clearTimeout(letGo);
  letGo = setTimeout(release, 350);
}
function release() {
  clearTimeout(letGo);
  held?.forEach((el) => { el.style.animationPlayState = ''; });
  held = null;
}

// Скільки місця суцільно над стрічкою можна звільнити. SOS, місце, прохання про сповіщення не ховаємо — на них і зупиняємось
function measure(feed) {
  const parts = [];
  let el = feed.previousElementSibling;
  for (; el; el = el.previousElementSibling) {
    if (!el.offsetHeight) continue;
    if (!el.matches(AWAY)) break;
    parts.push(el);
  }
  const status = document.getElementById('top-status');
  if (!el && status?.offsetHeight && ![...status.parentElement.children].some((x) => x !== status && x.offsetHeight && x.offsetTop >= status.offsetTop + status.offsetHeight)) parts.push(status);
  const top = parts.length ? parts.at(-1).getBoundingClientRect().top : 0;
  return { parts, room: parts.length ? Math.max(0, Math.round(feed.getBoundingClientRect().top - top)) : 0 };
}

export function roomy(feed, box) {
  off?.();
  let parts = [];
  let room = 0;
  let reading = false;
  // Мітки — на самих елементах, не на html: інакше кожне перемикання перераховує стилі всієї сторінки
  const show = (on) => {
    if (reading === on) return;
    reading = on;
    box.classList.toggle('is-feed-up', on);
    mark();
  };
  const mark = () => parts.forEach((x) => x.setAttribute('data-feed-up', reading ? 'away' : ''));
  const place = () => {
    if (!box.isConnected) { stop(); return; }
    const m = measure(feed);
    if (m.room === room && m.parts.length === parts.length && m.parts.every((x, i) => x === parts[i])) return;
    parts.forEach((x) => x.removeAttribute('data-feed-up'));
    ({ parts, room } = m);
    mark();
    box.style.setProperty('--room', `${room}px`);
    look();
  };
  // На самому початку переписки верх порожній — відмітки й дзвінок знову на місці
  const look = () => {
    const low = box.scrollHeight - box.scrollTop - box.clientHeight;
    show(room > 0 && (reading ? low > 60 && box.scrollTop > 8 : low > 140 && box.scrollTop > 24));
  };
  const onScroll = afterFrame(() => { if (off !== stop) return; look(); hold(); });
  const onTouch = () => { touched = Date.now(); };
  const ro = new ResizeObserver(place);
  const mo = new MutationObserver(() => { if (!box.isConnected) stop(); else watch(); });
  const watch = () => { [...feed.parentElement.children].forEach((x) => { if (x !== feed) ro.observe(x); }); place(); };
  const stop = () => {
    ro.disconnect(); mo.disconnect(); show(false);
    parts.forEach((x) => x.removeAttribute('data-feed-up'));
    box.removeEventListener('scroll', onScroll);
    box.removeEventListener('touchmove', onTouch);
    release();
    if (off === stop) off = null;
  };
  off = stop;
  box.addEventListener('scroll', onScroll, { passive: true });
  box.addEventListener('touchmove', onTouch, { passive: true });
  // Секцію вставляють у сторінку вже після створення
  requestAnimationFrame(() => {
    if (off !== stop) return;
    if (!box.isConnected) { stop(); return; }
    mo.observe(feed.parentElement, { childList: true });
    if (feed.parentElement.parentElement) ro.observe(feed.parentElement);
    const top = document.querySelector('header.top');
    if (top) ro.observe(top);
    watch();
  });
}
