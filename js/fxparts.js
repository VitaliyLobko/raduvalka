// Спільне для сценок із частин (captain.js, champagne.js): частина в коробці й рух за кадрами від початку сценки
export function parts(box) {
  const part = (cls, l, t, w, hh, html = '', to = box) => {
    const s = document.createElement('span');
    s.className = cls;
    Object.assign(s.style, { left: `${l}px`, top: `${t}px`, width: `${w}px`, height: `${hh}px` });
    s.innerHTML = html;
    to.append(s);
    return s;
  };
  // from — мс від початку; кадри [мс, transform, opacity?, easing?] — easing до наступного кадру
  const move = (s, frames, easing = 'ease-in-out') => {
    const a = frames[0][0];
    const len = frames.at(-1)[0] - a;
    s.animate(frames.map(([t, transform, opacity, ease = easing]) => ({ offset: (t - a) / len, transform, easing: ease, ...(opacity === undefined ? {} : { opacity }) })), { delay: a, duration: len, fill: 'both' });
  };
  return { part, move };
}
