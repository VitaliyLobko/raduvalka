// Назва пісні з самого файла: ID3v2 (MP3), ID3v1 (кінець MP3), атоми ilst (M4A). Читаємо лише початок і кінець.
// «Исполнитель — Название», лише назва — назва; реклама з адресою сайту в тегах (zaycev.net тощо) — відкидаємо

const HEAD = 512 * 1024;
const junk = (s) => !s || /https?:|www\.|\.(net|com|ru|ua|org|info|me|fm|cc|io|biz|su)\b/i.test(s);
const clean = (s) => String(s || '').replace(/\0/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);

// Латиниця в ID3 часто насправді cp1251 (старі російські MP3): самі байти ≥ 0x80 без UTF-8 — читаємо як 1251
function decodeLatin(bytes) {
  const hi = bytes.some((b) => b >= 0x80);
  if (!hi) return new TextDecoder('latin1').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1251').decode(bytes); }
}
function id3Text(b) {
  const enc = b[0];
  const body = b.subarray(1);
  if (enc === 1 || enc === 2) {
    const be = enc === 2 || (body[0] === 0xfe && body[1] === 0xff);
    const bom = (body[0] === 0xff && body[1] === 0xfe) || (body[0] === 0xfe && body[1] === 0xff) ? 2 : 0;
    return new TextDecoder(be ? 'utf-16be' : 'utf-16le').decode(body.subarray(bom));
  }
  if (enc === 3) return new TextDecoder('utf-8').decode(body);
  return decodeLatin(body);
}
function id3v2(u) {
  if (u[0] !== 0x49 || u[1] !== 0x44 || u[2] !== 0x33) return null; // «ID3»
  const ver = u[3];
  const size = ((u[6] & 127) << 21) | ((u[7] & 127) << 14) | ((u[8] & 127) << 7) | (u[9] & 127);
  const end = Math.min(u.length, 10 + size);
  let p = 10;
  if (u[5] & 0x40) p += ver === 4 ? ((u[10] & 127) << 21) | ((u[11] & 127) << 14) | ((u[12] & 127) << 7) | (u[13] & 127) : 4 + ((u[10] << 24) | (u[11] << 16) | (u[12] << 8) | u[13]);
  const out = {};
  while (p + 10 <= end) {
    const id = String.fromCharCode(u[p], u[p + 1], u[p + 2], u[p + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const len = ver === 4 ? ((u[p + 4] & 127) << 21) | ((u[p + 5] & 127) << 14) | ((u[p + 6] & 127) << 7) | (u[p + 7] & 127)
      : (u[p + 4] << 24) | (u[p + 5] << 16) | (u[p + 6] << 8) | u[p + 7];
    if (len <= 0 || p + 10 + len > end) break;
    if (id === 'TIT2' || id === 'TPE1') out[id] = clean(id3Text(u.subarray(p + 10, p + 10 + len)));
    p += 10 + len;
  }
  return out.TIT2 || out.TPE1 ? { title: out.TIT2, artist: out.TPE1 } : null;
}
function id3v1(u) {
  if (u.length < 128) return null;
  const t = u.subarray(u.length - 128);
  if (t[0] !== 0x54 || t[1] !== 0x41 || t[2] !== 0x47) return null; // «TAG»
  const field = (a, b) => clean(decodeLatin(t.subarray(a, b).filter((x) => x)));
  const title = field(3, 33);
  const artist = field(33, 63);
  return title || artist ? { title, artist } : null;
}
// M4A: moov → udta → meta (4 байти версії) → ilst → ©nam / ©ART → data (8 байт типу й мови) → текст UTF-8
function m4a(u) {
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  const find = (from, to, path) => {
    for (let p = from; p + 8 <= to;) {
      const len = dv.getUint32(p);
      const type = String.fromCharCode(u[p + 4], u[p + 5], u[p + 6], u[p + 7]);
      if (len < 8 || p + len > to) return null;
      if (type === path[0]) {
        if (path.length === 1) return [p + 8, p + len];
        return find(p + 8 + (type === 'meta' ? 4 : 0), p + len, path.slice(1));
      }
      p += len;
    }
    return null;
  };
  const ilst = find(0, u.length, ['moov', 'udta', 'meta', 'ilst']);
  if (!ilst) return null;
  const text = (tag) => {
    const r = find(ilst[0], ilst[1], [tag, 'data']);
    return r ? clean(new TextDecoder('utf-8').decode(u.subarray(r[0] + 8, r[1]))) : '';
  };
  const title = text('©nam');
  const artist = text('©ART');
  return title || artist ? { title, artist } : null;
}

// Хвіст сайту, звідки качали: «Desert Rose (Sefon.me)» → «Desert Rose»
const site = (s) => String(s || '').replace(/\s*[([][^)\]]*\.[a-z]{2,}[)\]]/gi, '').trim();
// Підпис для програвача або '' — тоді лишається «Песня для тебя»
export async function songTitle(blob) {
  const t = await songTag(blob);
  if (!t) return '';
  return t.title && t.artist ? `${t.artist} — ${t.title}` : t.title;
}
// { title, artist } з тегів файла (порожні — ''), або null
export async function songTag(blob) {
  try {
    const head = new Uint8Array(await blob.slice(0, HEAD).arrayBuffer());
    let tag = id3v2(head);
    if (!tag && blob.size > 128) tag = id3v1(new Uint8Array(await blob.slice(blob.size - 128).arrayBuffer()));
    // У M4A moov часто в кінці файла — тоді читаємо весь (пісні до 25 МБ, раз на відкриття)
    if (!tag && head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70) tag = m4a(new Uint8Array(await blob.arrayBuffer()));
    if (!tag) return null;
    const title = junk(site(tag.title)) ? '' : site(tag.title);
    const artist = junk(site(tag.artist)) ? '' : site(tag.artist);
    return title || artist ? { title, artist } : null;
  } catch { return null; }
}
