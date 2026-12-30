// Сервер Радовалки (Cloudflare Worker + D1): два ключі — дві половини, без ключа — 401
// Ключі — секрети KEY_VONA і KEY_VIN; усе особисте (листи, дати, фото) живе тільки в базі
const ORIGINS = new Set([
  'https://vitaliylobko.github.io',
  'http://127.0.0.1:8102',
]);

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS docs (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated INTEGER NOT NULL)',
  // Пристрої (dev/docs/e2e-keys-plan.md): відкрита половина ECDH-ключа телефона; новий чекає (wait), доки привязаний
  // не підтвердить смайли й не покладе wrap — спільний секрет, зашифрований під ECDH цього пристрою (сервер його не прочитає)
  'CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, side TEXT NOT NULL, pub TEXT NOT NULL, name TEXT, state TEXT NOT NULL, '
    + 'created INTEGER NOT NULL, seen INTEGER, wrap TEXT, wpub TEXT, by TEXT)',
  'CREATE TABLE IF NOT EXISTS gif_cache (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS imgs (name TEXT PRIMARY KEY, type TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS memes (id TEXT PRIMARY KEY, src TEXT NOT NULL, dst TEXT NOT NULL, '
    + 'img TEXT NOT NULL, caption TEXT, created INTEGER NOT NULL, reaction TEXT)',
  // Листи, написані в застосунку: «зараз», «на ранок» (at — коли показати) і записки в конверт
  'CREATE TABLE IF NOT EXISTS letters (id TEXT PRIMARY KEY, src TEXT NOT NULL, dst TEXT NOT NULL, '
    + 'kind TEXT NOT NULL, env TEXT, mascot TEXT, text TEXT NOT NULL, at INTEGER NOT NULL, '
    + 'created INTEGER NOT NULL, opened INTEGER, liked INTEGER NOT NULL DEFAULT 0, reply TEXT)',
  // «Хотелки»: список бажань кожного; mark — позначка другого («присмотрел»/«куплено»), власнику не видно
  'CREATE TABLE IF NOT EXISTS wishes (id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, '
    + 'price INTEGER, link TEXT, note TEXT, hot INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, mark TEXT)',
  // «Планы»: ідеї «куди підемо»; vote_vona / vote_vin: 1 — ❤️, 0 — ⏳ «потом», -1 — ✕ «нет» насовсем, NULL — ще не дивився(лась).
  // Чужий голос назовні не віддаємо; matched — коли обоє ❤️
  'CREATE TABLE IF NOT EXISTS ideas (id TEXT PRIMARY KEY, author TEXT NOT NULL, cat TEXT NOT NULL, '
    + 'title TEXT NOT NULL, note TEXT, vote_vona INTEGER, vote_vin INTEGER, done INTEGER NOT NULL DEFAULT 0, '
    + 'matched INTEGER, ai INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)',
  // Push: одна підписка — один телефон; side перезаписується, коли телефон перемикає половину.
  // tz — пояс телефону, щоб уночі сповіщення приходили без звуку
  'CREATE TABLE IF NOT EXISTS push (endpoint TEXT PRIMARY KEY, side TEXT NOT NULL, p256dh TEXT NOT NULL, '
    + 'auth TEXT NOT NULL, tz TEXT, created INTEGER NOT NULL)',
  // Сповіщення, які пішли у «Звонилку»: взяла вона (app) чи показав Chrome (web); прибираємо, коли прочитали
  'CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, endpoint TEXT NOT NULL, side TEXT NOT NULL, tag TEXT, at INTEGER NOT NULL, by TEXT)',
  // Історія для чату: «Я в порядке» (kind ok, з настроєм) і «Как ты?» (ask) — маленькими рядками; doc checkin:* тримає лише останнє
  'CREATE TABLE IF NOT EXISTS marks (id TEXT PRIMARY KEY, side TEXT NOT NULL, kind TEXT NOT NULL, mood TEXT, at INTEGER NOT NULL)',
  // «✊ Спор»: кожен хід — свій рядок (гра, раунд, сторона); вставка без перезапису — одночасні ходи не губляться й не міняються
  'CREATE TABLE IF NOT EXISTS duel_moves (duel TEXT NOT NULL, round INTEGER NOT NULL, side TEXT NOT NULL, move TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (duel, round, side))',
];

const SIDES = ['vona', 'vin'];
// wishes більше не приймаємо: старий список «Куда пойдём» перенесено в «Планы» разово
const TOGETHER_FIELDS = ['since', 'apartFrom', 'meet', 'phrase', 'bdayVona', 'bdayVin'];
const DATE_FIELD = /^\d{4}-\d{2}-\d{2}$/;
// stockFrom — 'YYYY-MM-DD', з якого дня запас підстраховує; нема — запас на паузі
const MINE_FIELDS = ['letter', 'seen', 'seenAt', 'memesSeen', 'wishesSeen', 'repliesSeen', 'stockFrom', 'chatCleared', 'instrument', 'ring', 'ai'];
// Мелодія дзвінка (RINGS у js/sound.js): такі самі файли лежать у «Звонилке»
const RING_KEYS = ['marimba', 'bells', 'harp', 'musicbox', 'guitar', 'vibes'];
const AI_MODES = ['auto', 'qwen', 'llama', 'claude'];
// Інструмент звуків (js/sound.js INSTRUMENTS): свій — у mine, другий телефон грає ним те, що прийшло від тебе
const INSTRUMENT_KEYS = ['kalimba', 'harp', 'flute', 'violin', 'cello', 'bass', 'bells', 'musicbox', 'celesta', 'vibes',
  'marimba', 'piano', 'guitar', 'accordion', 'harmonica', 'ocarina', 'panflute', 'steeldrum', 'koto'];
const DOC_KEY = /^(?:(?:letter|envelopes):(?:vona|vin)|mascots|together|voice)$/;
const IMG_NAME = /^[a-z0-9-]{1,64}$/;
const MAX_JSON = 64 * 1024;
const MAX_IMG = 1.4 * 1024 * 1024;
// Мемчик приходить уже в base64 (кодує телефон — у Worker на безкоштовному плані ~10 мс CPU);
// рядок D1 — до 2 МБ, тож base64 до 1,9 млн символів (≈1,4 МБ картинки)
const MAX_B64 = 1_900_000;
const MEME_TYPES = /^image\/(webp|jpeg|png|gif)$/;
// Файл «як файл» — у R2 (FILES), не в D1: до 25 МБ (+ RAD1, iv і тег шифрування)
const MAX_FILE = 25 * 1024 * 1024 + 64;
// Сховище файлів: понад межу — найстаріші стираються (безкоштовно в R2 — 10 ГБ)
const FILES_LIMIT = 8 * 1024 ** 3;
// Жорстка межа: понад неї новий файл не приймаємо зовсім. R2, на відміну від Workers і D1, понад безкоштовне виставляє
// рахунок на картку, а вкладення невідкритих листів чистка не стирає — тож місце може й не звільнитись
const FILES_HARD = 9 * 1024 ** 3;
const MIME = /^[\w.+-]{1,60}\/[\w.+-]{1,80}$/;
// Захист від чужого, якщо ключ раптом витече: за добу з одного боку — не більше 60 файлів і 1 ГБ
// (рахунок R2 тоді не виросте: межа зберігання й операцій безкоштовного плану недосяжна)
const FILES_PER_DAY = 60;
// Голосові — свій лік за добу: ними перемовляються, як у месенджері, і файлам вони не заважають
const VOICE_PER_DAY = 200;
const FILES_BYTES_PER_DAY = 1024 ** 3;
const DAY_MS = 24 * 3600 * 1000;
// Реакції на лист і фото (ставить отримувач; старі 😂 і ❤️ мемчиків — серед них)
const REACTIONS = ['🥂', '❤️', '😍', '😂', '🥺', '🍓', '🫦', '🙏', '😎', '🫡', '🤯', '🤷', '🔥', '😴', '🤗', '😢', '🙃', '🍀', '💯', '😘', '🫶', '👏', '🎉', '💪', '🙈', '👀', '😱', '🤔', '🌹', '☕', '😇', '👍', '☀️', '🌙', '🍷', '🍕', '🥶', '🥵', '🤒', '🌈', '😏', '🪐', '🏹', '🐾', '🧸', '🤣', '🫣', '🌸', '⭐', '🎖️', '🛡️', '🚀', '🍿', '💊', '🤮', '🌌', '😉', '🍒', '🪖', '🎁', '👌', '✅', '❌', '👎', '🤝', '⏳', '🤞', '🙅', '🤪', '🌊', '🍾', '❄️', '😡', '😈'];
// Парні реакції: отримувач ставить, автор відповідає тапом по ній — у обох анімація (🥂🍷☕ чокнутися, 🤗 обійми)
const PAIRED = ['🥂', '🍷', '☕', '🤗'];
// stock — «в запас»: без дати; утром, коли листа на сьогодні нема, cron робить із найстарішого «На утро»
const LETTER_KINDS = ['now', 'morning', 'env', 'date', 'stock'];
// Ранок як у «На утро» на телефоні (js/write.js MORNING_HOUR); пояс — якщо отримувач ще не дав сповіщень
const MORNING_HOUR = 8;
const STOCK_TZ = 'Europe/Kyiv';
const MAX_LETTER = 4000;
// Наскрізне шифрування: телефон шле «e1.…» — такий рядок не ріжемо (обрізав відкритий текст ще телефон), лише межа зверху
const SEALED = /^e1\.[A-Za-z0-9_-]+$/;
const MAX_SEALED = 24000;
function clip(v, max) {
  const s = String(v || '').trim();
  if (!SEALED.test(s)) return s.slice(0, max);
  if (s.length > MAX_SEALED) throw fail(413, 'size');
  return s;
}
// id листа, придуманий телефоном (черга без зв'язку): лише малі латинські й цифри
const CID = /^[a-z0-9]{16,32}$/;
// «Я в порядке»: старіше доби не приймаємо; push — на кожну відмітку, не старшу 12 год (давню з черги — тихо)
const CHECKIN_MAX_AGE = 24 * 3600 * 1000;
const CHECKIN_PUSH_AGE = 12 * 3600 * 1000;
// «Нужна помощь»: живе добу, координати й голос стираються на «Отбой» і після доби (cron)
const SOS_MAX_AGE = 24 * 3600 * 1000;
const SOS_AUDIO = /^audio\/(webm|ogg|mp4|mpeg|aac)(;[a-z0-9=.,\s-]*)?$/i;
const MAX_AUDIO_B64 = 900_000;
const EVERY_MINUTE = '* * * * *';
const MAX_DATE_AHEAD = 400 * 24 * 3600 * 1000;
const EDIT_MS = 24 * 3600 * 1000; // виправити лист у чаті — до доби після відправки // «К дате» — до року вперед

// Колонки, додані пізніше: ALTER на вже існуючій таблиці (помилка «вже є» — норма)
const MIGRATIONS = [
  // Телефон підписки: «Android 12.0.0 SM-…» — Chrome, «app SM-…» — «Звонилка» (щоб не дублювати)
  'ALTER TABLE push ADD COLUMN dev TEXT',
  // «Звонилка», що підтверджує сповіщення й уміє їх прибирати
  'ALTER TABLE push ADD COLUMN ack INTEGER',
  'ALTER TABLE memes ADD COLUMN url TEXT',
  // «Подарок на выбор»: варіанти JSON [{ emoji, title, inside }] і номер обраного
  'ALTER TABLE letters ADD COLUMN gift TEXT',
  'ALTER TABLE letters ADD COLUMN chosen INTEGER',
  // Фото хотілки — назва в imgs
  'ALTER TABLE wishes ADD COLUMN img TEXT',
  // Підпис мемчика поверх картинки: 'top' | 'bottom'; null — під картинкою, як раніше
  'ALTER TABLE memes ADD COLUMN style TEXT',
  // Коли надіслано push про лист: NULL — ще ні (cron підбере «На утро» і «К дате»), 0 — не слати
  'ALTER TABLE letters ADD COLUMN pushed INTEGER',
  // Хотілка «к дате»: 'YYYY-MM-DD' або NULL
  'ALTER TABLE wishes ADD COLUMN due TEXT',
  // Нагадування другому про хотілку «к дате»: '<due>:7' чи '<due>:2' — що вже надіслано; нова дата — заново
  'ALTER TABLE wishes ADD COLUMN reminded TEXT',
  // «Сбылось»: коли другий натиснув «Подарено»; автор бачить хотілку в «Сбылось ✨»
  'ALTER TABLE wishes ADD COLUMN gifted INTEGER',
  // Стрічка «Письма»: відповідь на мемчик і час відповіді (щоб відправник побачив «новое»)
  'ALTER TABLE memes ADD COLUMN reply TEXT',
  'ALTER TABLE memes ADD COLUMN replied INTEGER',
  'ALTER TABLE letters ADD COLUMN replied INTEGER',
  // Коли лист поклали в запас (лишається й після видачі — відправник бачить «из запаса»)
  'ALTER TABLE letters ADD COLUMN stocked INTEGER',
  // Відповідь — нове повідомлення з цитатою того, на що відповідають (до 300 знаків)
  'ALTER TABLE letters ADD COLUMN quote TEXT',
  'ALTER TABLE memes ADD COLUMN quote TEXT',
  // Коли фото мемчика стерто, щоб звільнити місце в базі (сам мемчик із підписом лишається)
  'ALTER TABLE memes ADD COLUMN gone INTEGER',
  // Реакція отримувача на лист (з REACTIONS) — відправник бачить її значком на своєму повідомленні
  'ALTER TABLE letters ADD COLUMN reaction TEXT',
  // Парна реакція (PAIRED): автор відповів тією ж — коли; знята чи змінена реакція скидає
  'ALTER TABLE letters ADD COLUMN paired INTEGER',
  'ALTER TABLE memes ADD COLUMN paired INTEGER',
  // Файл «як файл» (R2): JSON { n — назва (e1.), t — тип, s — розмір }
  'ALTER TABLE memes ADD COLUMN file TEXT',
  // Вкладення листа в конверт (JSON): k — photo | voice | song (байти в R2 l-<id>: t — тип, s — розмір, d — секунди голосу,
  // n — назва пісні e1., cap — підпис фото e1.), gif (gif — посилання GIPHY, cap, style), link (url — посилання на пісню, e1.);
  // gone — коли байти стерто, щоб звільнити місце
  'ALTER TABLE letters ADD COLUMN media TEXT',
  // Наклейки-улюбленці поверх гифки (код STICK)
  'ALTER TABLE memes ADD COLUMN stick TEXT',
  // Хто з улюбленців несе фото, гифку, файл чи наклейку (ключ із mascots), як у листа
  'ALTER TABLE memes ADD COLUMN mascot TEXT',
  // «🤫 Тихо» (утримання «Отправить»): push без звуку й вібрації — і зараз, і коли лист прийде на свій час
  'ALTER TABLE letters ADD COLUMN quiet INTEGER',
  // Індекси. Безкоштовний D1 рахує прочитані рядки (5 млн на добу), а без індексу кожен запит читає всю таблицю:
  // cron щохвилини, стрічка, конверти — з роками переписки це впирається в ліміт. Під кожен частий запит — свій
  // push «На утро» / «Ко времени» (cron щохвилини)
  'CREATE INDEX IF NOT EXISTS letters_push ON letters (pushed, at)',
  // Отримані: стрічка, «Мне», конверти
  'CREATE INDEX IF NOT EXISTS letters_dst ON letters (dst, at)',
  // Надіслані: letters/sent і запас
  'CREATE INDEX IF NOT EXISTS letters_src ON letters (src, created)',
  // Надіслані у стрічці — за тим самим виразом часу, що й у запиті feedPage
  "CREATE INDEX IF NOT EXISTS letters_sent ON letters (src, (CASE WHEN kind = 'env' THEN created ELSE at END))",
  // Вкладення листів (чистка R2) і файли переписки — лише рядки, де вони є
  'CREATE INDEX IF NOT EXISTS letters_media ON letters (created) WHERE media IS NOT NULL',
  'CREATE INDEX IF NOT EXISTS memes_created ON memes (created)',
  'CREATE INDEX IF NOT EXISTS memes_file ON memes (created) WHERE file IS NOT NULL',
  'CREATE INDEX IF NOT EXISTS marks_at ON marks (at)',
  // Запас (cron щодесять хвилин) і листи в конверти — свої
  'CREATE INDEX IF NOT EXISTS letters_kind ON letters (kind, src, dst)',
  'CREATE INDEX IF NOT EXISTS letters_env ON letters (dst, kind, created)',
  // Фото-сюрприз: 'puzzle' — прийде пазлом, 'scratch' — під золотим шаром; solved — за скільки секунд отримувач відкрив
  'ALTER TABLE memes ADD COLUMN wrap TEXT',
  'ALTER TABLE memes ADD COLUMN solved INTEGER',
  // Пазл зібрали вдвох (запрошення «Позвать»): 1
  'ALTER TABLE memes ADD COLUMN duo INTEGER',
  // Стирашка в тексті листа (||код||): коли отримувач уперше стер — відправник бачить «🪙 стёрла», а на іншому
  // пристрої отримувача стерте вже відкрите
  'ALTER TABLE letters ADD COLUMN scratched INTEGER',
  // Відправник виправив текст листа в чаті (до доби після відправки): коли — обидва бачать «изменено»
  'ALTER TABLE letters ADD COLUMN edited INTEGER',
  // Пристрої (крок 3 e2e-keys-plan): відбиток токена, яким привязаний пристрій ходить замість ключа з посилання
  'ALTER TABLE devices ADD COLUMN th TEXT',
  // «💭 Намекнуть»: коли автор востаннє намекнув на свою хотілку (бачить лише він)
  'ALTER TABLE wishes ADD COLUMN hinted INTEGER',
  // Захист купленого: автор прибрав куплену другим хотілку (у нього картка лишається з позначкою), відмітив
  // «Уже есть», змінив після покупки — was: якою хотілка була до першої такої зміни (JSON)
  'ALTER TABLE wishes ADD COLUMN gone INTEGER',
  'ALTER TABLE wishes ADD COLUMN had INTEGER',
  'ALTER TABLE wishes ADD COLUMN was TEXT',
];

// Текстовий ИИ (листи, мемчики, плани, бажання). Qwen 3.8 обрано порівнянням 24.11: природніша російська й 1–4 с;
// не відповіла — Llama 3.3, як було раніше. З ключем Claude — спершу він (див. aiRun)
const AI_MODEL = '@cf/qwen/qwen3.8-27b';
const AI_FALLBACK_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const GIF_URL = /^https:\/\/(?:media\d*\.giphy\.com|static\.klipy\.com)\/[\w./?=&-]+$/;
// Підпис поверх гифки, як у фото: 'вигляд.колір.x.y.розмір.поворот' (сам текст — у caption, зашифрований);
// колір — номер готового (0–4) або свій hex без «#»; шрифт і колір тексту на плашці (i_rrggbb) — необовʼязкові хвости
const MEME_FREE = /^(meme|hand|plate|bubble|tape|neon|note|cut)\.(?:[0-4]|[0-9a-f]{6})\.\d{1,4}\.\d{1,4}\.\d{1,3}\.-?\d{1,3}(?:\.(?:lobster|marck|bubbles|comfortaa|russo|playfair|press))?(?:\.i_[0-9a-f]{6})?$/;

// Наклейки-улюбленці поверх гифки: 'ключ.поза.x.y.розмір.поворот.дзеркало' через «~», до 8 (x, y, розмір — тисячні кадру).
// Фото улюбленців однакові на обох телефонах, тож досить ключа й номера пози
const STICK = /^[a-z0-9_-]{1,24}\.\d{1,2}\.\d{1,4}\.\d{1,4}\.\d{1,4}\.-?\d{1,3}\.[01](?:~[a-z0-9_-]{1,24}\.\d{1,2}\.\d{1,4}\.\d{1,4}\.\d{1,4}\.-?\d{1,3}\.[01]){0,7}$/;
const stickOf = (v) => (STICK.test(String(v ?? '')) ? String(v) : null);

let schemaReady = false;
// Підпис схеми: змінились CREATE чи міграції — інший підпис, і схема прокрутиться ще раз
const SCHEMA_SIG = [...SCHEMA, ...MIGRATIONS].join(';').split('')
  .reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 0).toString(36);

export default {
  async fetch(req, env, ctx) {
    const cors = corsHeaders(req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const info = {};
      const t0 = Date.now();
      const res = await route(req, env, ctx, info);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      // Скільки воркер готував відповідь (час у Workers іде лише на очікуванні бази й мережі — саме це й цікаво);
      // телефон бачить це разом із timing-allow-origin — «⚙️ Техническое» → «Запуск этого телефона»
      res.headers.set('server-timing', `w;dur=${Date.now() - t0}`);
      if (info.side && res.status < 400 && req.method !== 'GET' && !QUIET.test(info.path)) {
        ctx?.waitUntil?.(bumpPulse(env.DB, SIDES));
      }
      return res;
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) {
        console.error(e);
        ctx?.waitUntil?.(noteError(env, new URL(req.url).pathname.split('/')[2] || '/', e));
      }
      return json({ error: status === 500 ? 'server' : e.message }, status, cors);
    }
  },
  // Cron: спершу видати лист із запасу (без нього push не потрібен), потім сповістити про «На утро» і «К дате».
  // scheduledTime — час запуску; локальний /__cron підставляє свій, щоб тест не залежав від годинника
  async scheduled(event, env, ctx) {
    // Cron щохвилини — заради push листів «Ко времени» точно в їхню хвилину; решта, як і раніше, раз на 10 хвилин
    // (прибирання сканують базу). Локальний сервер і ручний запуск — усе одразу
    const at = event.scheduledTime || Date.now();
    const all = event.cron !== EVERY_MINUTE || new Date(at).getUTCMinutes() % 10 === 0;
    ctx.waitUntil((async () => {
      await ensureSchema(env.DB);
      if (all) await releaseStock(env.DB, at);
      await cronPush(env);
      await sosRepeat(env, at);
      // Погода за вікном кожного — щочверть години: Open-Meteo частіше «зараз» і не оновлює
      if (event.cron !== EVERY_MINUTE || new Date(at).getUTCMinutes() % 15 === 0) {
        await weatherTick(env, at).catch((e) => console.error('weather', e));
      }
      // Новий рік: о 23:58 за Києвом — обом «загадуємо бажання», раз на рік
      await nyCall(env, at).catch((e) => console.error('ny-call', e));
      await planReminders(env, at).catch((e) => console.error('plan-date', e));
      if (!all) return;
      await wishReminders(env);
      await sosCleanup(env.DB);
      await env.DB.prepare('DELETE FROM notes WHERE at < ?').bind(at - 2 * DAY_MS).run().catch(() => {});
      // Найдовше живе видача Pixabay (доба за їхніми правилами); гифки старші 12 год cachedPage і так не бере
      await env.DB.prepare('DELETE FROM gif_cache WHERE at < ?').bind(at - GIF_CACHE_MS).run().catch(() => {});
      // «⚙️ Техническое»: коли розклад востаннє дійшов сюди (раз на 10 хвилин — один запис)
      await putDoc(env.DB, 'cron-at', { at: Date.now() }).catch(() => {});
      // Місце рахується підсумовуванням усієї бази (усі рядки — у ліміт прочитаних), тож щогодини, не щодесять хвилин:
      // за годину переповнитись не встигне (запас — 30 % бази й 2 ГБ R2, файлів за добу — до 1 ГБ на половину)
      const d = new Date(at);
      const local = event.cron !== EVERY_MINUTE;
      if (!local && d.getUTCMinutes() >= 10) return;
      // Магнітна буря для його «Гор» (сяйво від Kp 5): NOAA раз на годину; збій — лише в журнал, прибирання далі йде своїм ходом
      await geomag(env.DB, at).catch((e) => console.error('geomag', e));
      await openedAttachCleanup(env, at);
      await photoCleanup(env);
      await fileCleanup(env);
      if (local || d.getUTCHours() === 3) await orphanFiles(env, at);
    })().catch((e) => { console.error('cron', e); return noteError(env, 'cron', e); }));
  },
};

async function route(req, env, ctx, info = {}) {
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/api/')) return json({ ok: true, app: 'raduvalka' });

  // «👌 Я в порядке» просто з push «Как ты?»: service worker ключа не знає — замість ключа разовий токен із того push
  if (req.method === 'POST' && url.pathname === '/api/checkin-ok') {
    await ensureSchema(env.DB);
    return checkinOk(req, env, ctx, info);
  }

  let side = await whoIs(req, env);
  // Токен привязаного пристрою (dev-…): діє, поки його запис ok — відключили пристрій, і токен мертвий
  let dev = null;
  if (!side) {
    const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/, '').trim();
    if (DEV_TOKEN.test(tok)) {
      await ensureSchema(env.DB);
      const row = await env.DB.prepare("SELECT id, side, seen FROM devices WHERE th = ? AND state = 'ok'").bind(await hexDigest(tok)).first();
      if (row) { side = row.side; dev = row.id; }
      // «Був» — раз на годину: так видно, що Звонилка справді ходить токеном від Радовалки (до того seen порожній)
      if (row && (!row.seen || Date.now() - row.seen > 3600e3)) await env.DB.prepare('UPDATE devices SET seen = ? WHERE id = ?').bind(Date.now(), row.id).run();
    }
  }
  if (!side) throw fail(401, 'key');
  await ensureSchema(env.DB);
  // Вхід ключем із посилання, а не токеном пристрою — коли востаннє (по половинах): перед кроком 4 видно, хто ще без токена
  if (!dev && env.DEVICES === '1') noteLinkKey(env, ctx, side, req);

  const path = url.pathname.slice(5);
  const m = req.method;
  const notify = pusher(req, env, ctx);
  info.side = side;
  info.path = path;
  // Крок 4 (dev/docs/e2e-keys-plan.md, перемикач LINK_ONLY): ключ із посилання — лише привязка нового пристрою;
  // читати, писати, дзвонити, SOS — тільки токеном привязаного. side — новому телефону, щоб записатись за свою половину
  if (!dev && env.LINK_ONLY === '1' && !linkOnlyOk(m, path)) return json({ error: 'link-only', side }, 403);

  if (m === 'GET' && path === 'pulse') {
    // here=1 шле лише відкрита на екрані Радовалка (не push і не Звонилка)
    if (url.searchParams.get('here') === '1') await markHere(env.DB, side);
    const [v, partnerPush, sos, bell, swap, bellAns, arrow, call, free, duo, place, pop, moon, seenAt, clink, here, film] = await Promise.all([
      getDoc(env.DB, `pulse:${side}`),
      hasPush(env.DB, other(side)),
      // «Нужна помощь» — окрема мітка: телефон малює її одразу, навіть коли решта оновлення чекає
      env.DB.prepare("SELECT MAX(updated) u FROM docs WHERE k IN ('sos:vona', 'sos:vin')").first('u'),
      getDoc(env.DB, `bell:${side}`),
      getDoc(env.DB, 'swap'),
      // Відповідь на мій дзвінок: { at, a: 'go' | 'later' }
      getDoc(env.DB, `bellans:${side}`),
      // Стріла Стрільця від другого: мітка часу
      getDoc(env.DB, `arrow:${side}`),
      // Видеозвонок: дзвонить другий — телефон покаже вхідний
      liveCall(env, notify),
      freeOf(env.DB, side),
      getDoc(env.DB, 'duo'),
      // «Где я» — мітка змін роздачі місця будь-кого з двох (старт, точка, стоп)
      env.DB.prepare("SELECT MAX(updated) u FROM docs WHERE k IN ('place:vona', 'place:vin')").first('u'),
      // Шарики, які другий лопнув у мій день народження: { at, n, day }
      getDoc(env.DB, `pop:${side}`),
      // «Спокойной ночи» через Луну від другого: мітка часу
      getDoc(env.DB, `moon:${side}`),
      env.DB.prepare('SELECT updated FROM docs WHERE k = ?').bind(`seen:${side}`).first('updated'),
      // «Чокнуться» наживо: другий відкрив екран із келихами й чекає
      getDoc(env.DB, `clink:${other(side)}`),
      hereOf(env.DB, side),
      // «Смотрим вместе»: йде сеанс
      getDoc(env.DB, 'film'),
    ]);
    return json({ here, seenAt: seenAt || 0, v: v || 0, partnerPush, sos: sos || 0, bell: bell?.at || 0, swap: liveSwap(swap), bellAns: bellAns || null, arrow: arrow?.at || 0, arrowArt: arrow?.art || null,
      call: ringingFor(call, side), free, duo: duoBrief(duo), place: place || 0, pop: pop || null, moon: moon?.at || 0, clink: clinkCall(clink), film: filmBrief(film, side) });
  }

  if (path === 'push-key' || path === 'push' || path === 'push-test' || path === 'push-got' || path === 'push-seen') return pushRoute(req, env, side, path);

  if (m === 'GET' && path === 'boot') {
    // Усі прості записи — одним запитом, решта поруч із ним: послідовні await коштували запуску близько секунди
    const o = other(side);
    const docsP = getDocs(env.DB, [`pulse:${side}`, 'firstday', 'geomag', `wx:${side}`, `wx:${o}`, `envelopes:${o}`, 'together',
      `mine:${side}`, `mine:${o}`, 'mascots', `letter:${side}`, 'swap', `free:${side}`, `free:${o}`, `here:${o}`, `arrow:${side}`,
      `moon:${side}`, 'duo', 'signs', 'us-photo', 'her-photo', 'his-photo', 'avin-photo', 'avona-photo', `seen:${side}`]);
    const [docs, imgs, letter, envelopes, partnerPush, call, memes, checkins] = await Promise.all([
      docsP,
      docsP.then((d) => imgVersions(env.DB, d.mascots)),
      dayLetter(env.DB, side),
      myEnvelopes(env.DB, side),
      hasPush(env.DB, o),
      liveCall(env, notify),
      // Стрічку тягне feed сторінками; тут — лише свіжі, для крапки на марці до першого feed
      listMemes(env.DB, side, 60),
      checkinsOf(env.DB, side),
    ]);
    return json({
      side,
      pulse: docs[`pulse:${side}`] || 0,
      // Репетиція першого дня: мітка часу — пристрій, що бачив давнішу, сам забуває слід першого дня (ставиться в базі вручну)
      firstday: docs.firstday?.at || 0,
      checkins,
      // Магнітна буря зараз (його «Горы»: сяйво від Kp 5): { kp, at } чи null
      geomag: docs.geomag || null,
      // Своя погода за вікном (фон і градуси в шапці); погода другого з його містом — для перемикача в шторці погоди
      wx: docs[`wx:${side}`] || null,
      wx2: docs[`wx:${o}`] || null,
      letter,
      // Привітальний лист-заготовка — першим повідомленням чату назавжди, а не лише поки нема справжніх
      welcome: docs[`letter:${side}`],
      envelopes,
      // Для «В конверт»: лише назви її/його конвертів, без самих записок
      partnerEnvelopes: (docs[`envelopes:${o}`] || []).map(({ id, emoji, label }) => ({ id, emoji, label })),
      together: docs.together || {},
      mine: docs[`mine:${side}`] || {},
      mascots: docs.mascots || {},
      // Чи дійде до другого push — від цього залежить, чи обіцяти «узнает»
      partnerPush,
      // Розіграш «Поменяться темами»: { at, by } або null
      swap: liveSwap(docs.swap),
      // «Могу говорить»: до котрої вільні я й другий (0 — ні)
      free: freeFrom(docs, side),
      here: hereFrom(docs[`here:${o}`]),
      // Стріла Стрільця від другого (мітка часу) — телефон зіграє її, якщо ще не бачив
      arrow: docs[`arrow:${side}`]?.at || 0,
      arrowArt: docs[`arrow:${side}`]?.art || null,
      // «Спокойной ночи» через Луну від другого — телефон покаже, якщо ще не бачив
      moon: docs[`moon:${side}`]?.at || 0,
      // Видеозвонок, що дзвонить саме зараз (відкрили зі сповіщення) — { id, at } або null
      call: ringingFor(call, side),
      // Спільний пазл, куди кличуть (чи куди я вже кликала): { id, by, inv } або null
      duo: duoBrief(docs.duo),
      // Сховище файлів підключене — телефон показує «📎 Файл»
      files: !!env.FILES,
      // Вкладка «Картинки» у шторці «Гифка» є завжди; звідки картинки — 'pixabay' / 'brave' / 'openverse'
      // (Openverse шукає лише англійською — телефон перекладає запит)
      images: imageSource(env),
      // Ключ Pixabay — телефон шукає й качає з Pixabay сам (воркер туди не пускають); boot — лише привʼязаним
      pxKey: env.PIXABAY_KEY || null,
      // Набір питань «🔥 Совпадёт?» є в секретах — телефон показує плитку
      hot: !!hotBank(env),
      // Набір «🍓 Клубнички» є в секретах — плитка гри
      berry: !!berryBank(env),
      // Грані «🎲 Кубиков» є в секреті — плитка гри
      dice: !!diceBank(env),
      // Заготовки «🎫 Лотереи желаний» є в секреті — плитка в 18+
      ticket: !!ticketIdeas(env),
      // «🔐 Сейф» бере ті самі заготовки ставок, що й лотерея
      safe: !!ticketIdeas(env),
      // Тексти «🔮 Таро» є в секретах (поки лише на тестовому воркері) — плитка гри
      tarot: !!tarotBank(env),
      // Ключ Claude задано — у його виборі ИИ пункт «Claude» активний
      ...(side === 'vin' ? { claude: !!env.ANTHROPIC_KEY } : {}),
      // Підпис під листами другого (doc signs: { vona, vin }), без нього — звичайне «Твой/Твоя»
      partnerSign: docs.signs?.[o] || null,
      // Свій підпис — для «Как увидит» перед тим, як покласти лист у її конверт
      mySign: docs.signs?.[side] || null,
      // Інструмент другого — ним звучить те, що прийшло від нього; з його mine — лише це поле
      partnerInstrument: docs[`mine:${o}`]?.instrument || null,
      // Версії фото поз (час заливки): телефон бере їх зі свого кешу, поки версія та сама
      imgs,
      // «Наши фото» для 🌌 — час останньої зміни (null — не вибрали): та сама версія — з кешу телефону
      us: docs['us-photo']?.at || null,
      // Її фото для 🍓 — так само час останньої зміни
      her: docs['her-photo']?.at || null,
      his: docs['his-photo']?.at || null,
      avin: docs['avin-photo']?.at || null,
      avona: docs['avona-photo']?.at || null,
      memes,
      // «Уже видел» з інших пристроїв цієї половини (див. path === 'seen')
      seenmap: docs[`seen:${side}`] || {},
    });
  }

  // «Уже видел» спільне для всіх пристроїв половини: телефон і комп не показують двічі ті самі смайли, дзвоночок, стрілу…
  // Значення — рядки з localStorage; злиття: списки — обʼєднання, числа — більше
  if (path === 'seen') {
    const k = `seen:${side}`;
    const cur = (await getDoc(env.DB, k)) || {};
    if (m === 'GET') return json(cur);
    if (m === 'PUT') {
      const next = { ...cur };
      for (const [key, v] of Object.entries((await readJson(req)) || {})) {
        if (/^radovalka:[\w:-]{1,60}$/.test(key) && typeof v === 'string' && v.length <= 20000) next[key] = key in cur ? mergeSeen(v, cur[key]) : v;
      }
      await putDoc(env.DB, k, next);
      return json(next);
    }
  }

  if (m === 'GET' && path === 'letter') {
    const [letter, checkins, us, her, his, avin, avona, geo, wx, wx2] = await Promise.all([dayLetter(env.DB, side), checkinsOf(env.DB, side), getDoc(env.DB, 'us-photo'), getDoc(env.DB, 'her-photo'), getDoc(env.DB, 'his-photo'), getDoc(env.DB, 'avin-photo'), getDoc(env.DB, 'avona-photo'), getDoc(env.DB, 'geomag'), getDoc(env.DB, `wx:${side}`), getDoc(env.DB, `wx:${other(side)}`)]);
    // us / her / his — час останньої зміни альбомів: телефон, що повернувся з фону, дотягне нове без повного boot
    return json({ letter, checkins, us: us?.at || null, her: her?.at || null, his: his?.at || null, avin: avin?.at || null, avona: avona?.at || null, geomag: geo || null, wx: wx || null, wx2: wx2 || null });
  }
  if (path === 'seal/todo' || path === 'seal' || path === 'seal-img') return sealRoute(req, env.DB, side, path);
  if (m === 'POST' && path === 'checkin') return checkin(req, env.DB, side, notify);
  if (m === 'POST' && path === 'swap') return swapThemes(req, env.DB, side);
  if (m === 'POST' && path === 'arrow') return sendArrow(req, env.DB, side);
  if (m === 'POST' && path === 'moon') return sendMoon(env.DB, side);
  if (m === 'POST' && path === 'bday-pop') return sendPop(env.DB, side, (await readJson(req)).n);
  if (m === 'GET' && (path === 'fire18' || path.startsWith('fire18/'))) return fire18Route(env, path.slice(7));
  if (path === 'call' || path.startsWith('call/')) return callRoute(req, env, side, path, notify);
  if (m === 'POST' && path === 'checkin/seen') return checkinSeen(req, env.DB, side);
  if (m === 'POST' && path === 'checkin/note') return checkinLoveNote(req, env.DB, side, notify);
  if (path === 'wxplace' && (m === 'POST' || m === 'DELETE')) return setPlace(req, env, side, m);
  if (m === 'POST' && path === 'checkin/ask') return checkinAsk(req, env.DB, side, notify);
  if (m === 'POST' && path === 'checkin/umbrella') return holdUmbrella(env.DB, side);
  if (path === 'sos' || path.startsWith('sos/')) return sosRoute(req, env.DB, side, path, notify);
  if (path === 'place') return placeRoute(req, env.DB, side, notify);
  if (path === 'cycle') return cycleRoute(req, env.DB, side, notify);
  if (path === 'cycle/own') return cycleOwnRoute(req, env.DB, side);
  if (m === 'GET' && path === 'envelopes') return json(await myEnvelopes(env.DB, side));
  // own=1 — і його листи з «Написать» (0.4.192+); старий телефон їх не бачить: його кнопки адресують записку позицією
  if (m === 'GET' && path === 'envelopes/theirs') return json(await theirTemplates(env.DB, side, url.searchParams.get('own') === '1'));
  const tplDel = path.match(/^envelopes\/([\w-]{1,40})\/tpl\/(\d{1,3})$/);
  if (m === 'DELETE' && tplDel) return tplRemove(env.DB, side, env.FILES, tplDel[1], Number(tplDel[2]));
  const noteAt = path.match(/^envelopes\/([\w-]{1,40})\/note\/(\d{1,3})$/);
  if (m === 'PUT' && noteAt) return noteEdit(req, env.DB, side, noteAt[1], Number(noteAt[2]));
  if (m === 'DELETE' && noteAt) return noteDrop(env.DB, side, env.FILES, noteAt[1], Number(noteAt[2]));
  const envEvent = path.match(/^envelopes\/([\w-]{1,40})\/(empty|opened|last)$/);
  if (m === 'POST' && envEvent) return envelopeEvent(env.DB, side, envEvent[1], envEvent[2], notify);
  if (path === 'letters' || path.startsWith('letters/')) return lettersRoute(req, env.DB, side, path.slice(8), notify, env.FILES, env.FILES_HARD_BYTES);

  if (path === 'wishes' || path.startsWith('wishes/')) return wishesRoute(req, env.DB, side, path.slice(7), notify);
  if (path === 'plans' || path.startsWith('plans/')) return plansRoute(req, env.DB, side, path.slice(6), notify);
  if (path === 'film' || path.startsWith('film/')) return filmRoute(req, env, side, path.slice(5), notify, url);
  if (m === 'POST' && path === 'plan-ideas') return planIdeas(req, env, side);
  // Пристрої — поки лише там, де їх увімкнено (тестовий worker, локально): на бойовому перший доказ секрету не закріпити ключем із посилання
  if (path === 'devices' || path.startsWith('devices/')) {
    if (env.DEVICES !== '1') throw fail(404, 'path');
    return devicesRoute(req, env, side, path, notify, dev);
  }
  if (m === 'POST' && path === 'files') return postFile(req, env, side, notify);
  if (path === 'us-photo') return usPhotoRoute(req, env, side, 'us', null);
  const album = /^(us|her|his|avin|avona)-photos(?:\/(.*))?$/.exec(path);
  if (album) return usPhotoRoute(req, env, side, album[1], album[2] || '');
  if (path === 'duo' || path.startsWith('duo/')) return duoRoute(req, env.DB, side, path.slice(4), notify);
  if (path === 'memes' || path.startsWith('memes/')) return memesRoute(req, env.DB, side, path.slice(6), notify, env.FILES);
  if (m === 'POST' && path === 'meme-ideas') return memeIdeas(req, env, side);
  if (m === 'POST' && path === 'letter-ideas') return letterIdeas(req, env, side);
  if (m === 'POST' && path === 'wish-from-url') return wishFromUrl(req, env);
  if (m === 'POST' && path === 'transcribe') return transcribe(req, env);
  if (m === 'POST' && path === 'wish-image') return wishImage(req);
  if (m === 'GET' && path === 'gifs') return gifSearch(url, env);
  if (m === 'GET' && path === 'images') return imageSearch(url, env);
  if (path === 'gif-favs') return gifFavs(req, env.DB, side);
  if (m === 'GET' && path === 'feed') {
    // Купони до виконання — лише з найсвіжішою сторінкою
    // offers — окремо від due: стара версія на телефоні намалювала б пропозицію як предʼявлений купон
    const old = url.searchParams.get('before');
    const [page, due, offers, pin, tickets] = await Promise.all([feedPage(env.DB, side, url), ...(old ? [] : [dueCoupons(env.DB, side), hotOffers(env.DB, side), pinOf(env.DB, side), planTickets(env.DB, side)])]);
    return json(due ? { ...page, due, offers, pin, tickets } : page);
  }

  // «Вместе» окремо — щоб відкритий застосунок дотягував дату зустрічі без повного boot
  if (m === 'GET' && path === 'together') return json((await getDoc(env.DB, 'together')) || {});
  // Сердечко з листівки: донесли до планети другого — йому push, а в його листівці воно прилетить.
  // heart:<side> — останнє сердечко ДЛЯ цієї сторони; не частіше ніж раз на 30 с, щоб не засипати push.
  // quick — кнопка ❤️ у шапці: у push просто «Люблю тебя», тап веде в чат
  if (path === 'together/heart') {
    if (m === 'GET') return json((await getDoc(env.DB, `heart:${side}`)) || {});
    if (m === 'POST') {
      const { quick } = await readJson(req);
      const now = Date.now();
      const prev = await getDoc(env.DB, `heart:${other(side)}`);
      const reaches = await hasPush(env.DB, other(side));
      if (prev?.at && now - prev.at < 30000) return json({ reaches, sent: false, again: true });
      await putDoc(env.DB, `heart:${other(side)}`, { at: now, from: side });
      // І рядок у чаті в обох: «💞 Люблю тебя!»
      await addMark(env.DB, side, 'heart', now);
      if (reaches) notify.send(other(side), quick ? loveNote(side) : heartNote(side));
      return json({ reaches, sent: reaches && notify.on });
    }
  }
  // «🟢 Могу говорить»: free:<side> = { until } — до котрої я вільний для дзвінка. until ≤ зараз — зняти.
  // Другий бачить у pulse/boot (його кнопки дзвінка зеленіють) і отримує push, коли я став вільним
  if (m === 'POST' && path === 'free') {
    const b = await readJson(req);
    const now = Date.now();
    const until = Math.min(Number(b?.until) || 0, now + FREE_MAX_MS);
    if (until <= now) {
      await env.DB.prepare('DELETE FROM docs WHERE k = ?').bind(`free:${side}`).run();
      return json({ until: 0 });
    }
    const was = await getDoc(env.DB, `free:${side}`);
    await putDoc(env.DB, `free:${side}`, { until });
    // Лише коли щойно став вільним: подовжив чи змінив час — без нового push
    if (!(was?.until > now) && await hasPush(env.DB, other(side))) notify.send(other(side), freeNote(side, until));
    return json({ until });
  }
  // «Чокнуться» наживо: обоє тримають палець на келиху (js/clink.js)
  if (m === 'POST' && path === 'clink') return json(await clinkBeat(env.DB, side, await readJson(req)));
  // «🔔 Звоночек»: потрусив телефон — у другого відкрита Радовалка дзвенить (bell у pulse), закрита — push; рядок у чаті в обох.
  // bell:<side> — останній дзвінок ДЛЯ цієї сторони; не частіше ніж раз на хвилину
  if (m === 'POST' && path === 'bell') {
    const now = Date.now();
    const prev = await getDoc(env.DB, `bell:${other(side)}`);
    const reaches = await hasPush(env.DB, other(side));
    if (prev?.at && now - prev.at < BELL_EVERY) return json({ reaches, sent: false, again: true });
    await putDoc(env.DB, `bell:${other(side)}`, { at: now, from: side });
    await addMark(env.DB, side, 'bell', now);
    if (reaches) notify.send(other(side), bellNote(side));
    return json({ reaches, sent: reaches && notify.on });
  }
  // Відповідь на дзвоночок: «🏃 Иду!» чи «⏳ Чуть позже» — тому, хто кликав: у pulse і push
  if (m === 'POST' && path === 'bell/answer') {
    const b = await readJson(req);
    const a = b.a === 'go' || b.a === 'later' ? b.a : null;
    if (!a) throw fail(400, 'answer');
    const call = await getDoc(env.DB, `bell:${side}`);
    const now = Date.now();
    if (!call?.at || now - call.at > BELL_ANSWER_MS) throw fail(409, 'old');
    if (call.answered) return json({ ok: true, again: true });
    await putDoc(env.DB, `bell:${side}`, { ...call, answered: now });
    await putDoc(env.DB, `bellans:${other(side)}`, { at: now, a, call: call.at });
    if (await hasPush(env.DB, other(side))) notify.send(other(side), bellAnswerNote(side, a));
    return json({ ok: true });
  }
  // «🫡 Да, капитан!» у відповідь на повідомлення другого: рядок у чаті в обох (цитата — у mood) і push другому
  if (m === 'POST' && path === 'captain') {
    const b = await readJson(req);
    const q = String(b.quote || '').replace(/\s+/g, ' ').trim();
    const quote = q.length > 80 ? `${q.slice(0, 80)}…` : q;
    const now = Date.now();
    await addMark(env.DB, side, 'captain', now, quote || null);
    const reaches = await hasPush(env.DB, other(side));
    if (reaches) notify.send(other(side), captainNote(side, quote));
    return json({ reaches, sent: reaches && notify.on });
  }
  if (m === 'POST' && path === 'pin') return pinRoute(req, env.DB, side, notify);
  if (path === 'duel' || path.startsWith('duel/')) return duelRoute(req, env.DB, side, path.slice(4), notify);
  if (path === 'same' || path.startsWith('same/')) return sameRoute(req, env.DB, side, path.slice(4), notify);
  if (path === 'hot' || path.startsWith('hot/')) return hotRoute(req, env, side, path.slice(3), notify);
  if (path === 'berry' || path.startsWith('berry/')) return berryRoute(req, env, side, path.slice(5), notify);
  if (path === 'dice' || path.startsWith('dice/')) return diceRoute(req, env, side, path.slice(4), notify);
  if (m === 'POST' && path === 'coupon') return couponRoute(req, env, side, notify);
  if (path === 'ticket' || path.startsWith('ticket/')) return ticketRoute(req, env, side, path.slice(6), notify);
  if (path === 'safe' || path.startsWith('safe/')) return safeRoute(req, env, side, path.slice(4), notify);
  if (path === 'tarot' || path.startsWith('tarot/')) return tarotRoute(req, env, side, path.slice(5), notify);
  // Лотерея, сейф, таро, загадане бажання (і купон «Кубиков») — прибрати з чату в обох, як «Завершить» у дуелі. Без push
  if (m === 'POST' && path === 'games/drop') {
    const id = String((await readJson(req)).id || '');
    if (!/^(ticket|safe|tarot|gwish|tday)-\S{1,120}$/.test(id)) throw fail(400, 'id');
    // Предʼявлений купон той, хто виконує, з чату не прибере
    const row = await env.DB.prepare("SELECT side, kind, mood FROM marks WHERE id = ? AND kind IN ('ticket', 'safe', 'gwish')").bind(id).first();
    if (row && isDue(couponIn(row.kind, row.side, JSON.parse(row.mood)), side)) throw fail(409, 'coupon-due');
    await env.DB.prepare("DELETE FROM marks WHERE id = ? AND kind IN ('ticket', 'safe', 'tarot', 'gwish', 'tday')").bind(id).run();
    return json({ ok: true });
  }
  if (m === 'PUT' && path === 'together') {
    const patch = pick(await readJson(req), TOGETHER_FIELDS);
    // Дні народження — лише дата або null (стерли)
    for (const k of ['bdayVona', 'bdayVin']) if (k in patch && patch[k] !== null && !DATE_FIELD.test(String(patch[k]))) delete patch[k];
    const prev = (await getDoc(env.DB, 'together')) || {};
    const next = { ...prev, ...patch };
    await putDoc(env.DB, 'together', next);
    // Зустріч призначили, перенесли чи зняли — другому push. Стерли вже минулу («Снова врозь») — не «встреча снята»
    const wasPast = prev.meet && prev.meet < kyivDay();
    if ('meet' in patch && (prev.meet || null) !== (next.meet || null) && !(wasPast && !next.meet)) {
      notify.send(other(side), meetNote(side, wasPast ? null : prev.meet || null, next.meet || null));
    }
    return json(next);
  }

  if (m === 'PUT' && path === 'mine') {
    const patch = pick(await readJson(req), MINE_FIELDS);
    if ('ring' in patch && !RING_KEYS.includes(patch.ring)) throw fail(400, 'ring');
    if ('instrument' in patch && !INSTRUMENT_KEYS.includes(patch.instrument)) throw fail(400, 'instrument');
    // Вибір ИИ — лише на його половині
    if ('ai' in patch && (side !== 'vin' || !AI_MODES.includes(patch.ai))) throw fail(400, 'ai');
    const next = { ...((await getDoc(env.DB, `mine:${side}`)) || {}), ...patch };
    await putDoc(env.DB, `mine:${side}`, next);
    return json(next);
  }

  // Новорічне побажання другому: пишуть заздалегідь, другий отримує його лише 1 січня (за Києвом) — у новорічній печеньці.
  // Текст шифрує телефон (seal.js), тож сервер його не чистить, лише обмежує довжину шифротексту
  if (path === 'ny-wish') {
    if (m === 'PUT') {
      const text = String((await readJson(req)).text || '').trim().slice(0, 2000);
      await putDoc(env.DB, `ny-wish:${side}`, text ? { text, at: Date.now() } : null);
      return json({ ok: true });
    }
    if (m === 'GET') {
      const [mine, theirs] = await Promise.all([getDoc(env.DB, `ny-wish:${side}`), getDoc(env.DB, `ny-wish:${other(side)}`)]);
      // has — другий уже загадав (лише так/ні, без тексту): для підказки улюбленця «он уже загадал тебе пожелание»
      return json({ mine: mine?.text || null, theirs: nyWishOpen() ? theirs?.text || null : null, has: !!theirs?.text });
    }
  }

  if (path === 'capsule') return capsuleRoute(req, env, side, m, notify);
  if (path === 'recap' && req.method === 'GET') return json(await recapStats(env.DB));

  // Поки писати листи й конверти в застосунку не можна — їх кладе він своїм ключем
  // Увесь запас ідей «Планов» — лише для нього (перегляд у меню «Отладка»)
  if (m === 'GET' && path === 'plan-pool') {
    if (side !== 'vin') throw fail(403, 'forbidden');
    return json(IDEA_POOL);
  }

  // «⚙️ Техническое» — лише його половина: скільки зайнято проти лімітів і ручна чистка
  if (path === 'tech' || path.startsWith('tech/')) {
    if (side !== 'vin') throw fail(403, 'forbidden');
    return techRoute(req, env, path.slice(4), url);
  }

  if (m === 'PUT' && path.startsWith('doc/')) {
    const k = decodeURIComponent(path.slice(4));
    if (side !== 'vin') throw fail(403, 'forbidden');
    if (!DOC_KEY.test(k)) throw fail(404, 'not found');
    await putDoc(env.DB, k, await readJson(req));
    return json({ ok: true });
  }

  if (path.startsWith('img/')) {
    const name = path.slice(4);
    if (!IMG_NAME.test(name)) throw fail(404, 'not found');
    if (m === 'GET') return getImg(env.DB, name, url.searchParams.has('v'));
    if (m === 'PUT') {
      if (side !== 'vin') throw fail(403, 'forbidden');
      return putImg(env.DB, name, req);
    }
  }

  throw fail(404, 'not found');
}

function corsHeaders(req) {
  const origin = req.headers.get('origin');
  if (!ORIGINS.has(origin)) return { vary: 'Origin' };
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, PUT, POST, DELETE, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type, x-no-push, x-file-meta',
    'access-control-max-age': '86400',
    // Своїм сторінкам — подробиці часу запиту (зʼєднання, очікування, Server-Timing) для заміру запуску
    'timing-allow-origin': origin,
    vary: 'Origin',
  };
}

// Порівнюємо відбитки ключів, а не самі ключі, — щоб час відповіді не підказував символи
async function whoIs(req, env) {
  const auth = req.headers.get('authorization') || '';
  const key = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (key.length < 20) return null;
  const given = await digest(key);
  for (const side of SIDES) {
    const secret = env[`KEY_${side.toUpperCase()}`];
    if (secret && sameBytes(given, await digest(secret))) return side;
  }
  return null;
}

const DEV_TOKEN = /^(test-)?dev-[A-Za-z0-9_-]{40,64}$/;
// Що можна голим ключем при LINK_ONLY: спитати «чи є привязані» й записатись, опитувати й зняти свій запит
// Крок 5 (dev/docs/e2e-keys-plan.md, варіант A): стати привязаним одразу — лише з токеном привязаного пристрою; знаючий
// секрет без токена — лише запит і смайли. Лише разом із кроком 4; SECRET_ENROL — аварійно «по секрету, як раніше»
const strictEnrol = (env) => env.LINK_ONLY === '1' && env.SECRET_ENROL !== '1';
const linkOnlyOk = (m, path) => (path === 'devices' && (m === 'GET' || m === 'POST'))
  || (/^devices\/[a-f0-9]{12}$/.test(path) && (m === 'GET' || m === 'DELETE'));
// Не частіше разу на 10 хв на половину в межах одного isolate — щоб не писати в базу на кожен запит
const linkKeySeen = {};
function noteLinkKey(env, ctx, side, req) {
  const now = Date.now();
  if (now - (linkKeySeen[side] || 0) < 600000) return;
  linkKeySeen[side] = now;
  const ua = req.headers.get('user-agent') || '';
  const who = /Dalvik|okhttp/i.test(ua) ? 'dialer' : 'browser';
  ctx.waitUntil(putDoc(env.DB, `linkkey:${side}`, { at: now, who }).catch(() => {}));
}
const hexDigest = async (text) => Array.from(await digest(text), (x) => x.toString(16).padStart(2, '0')).join('');

async function digest(text) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

function sameBytes(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

// Свіжий ізолят: один запит, якщо схема вже ця; інакше — усі CREATE і міграції, і запамʼятати підпис
async function ensureSchema(db) {
  if (schemaReady) return;
  const done = await getDoc(db, 'schema').catch(() => null);
  if (done !== SCHEMA_SIG) {
    await db.batch(SCHEMA.map((q) => db.prepare(q)));
    let failed = false;
    for (const q of MIGRATIONS) {
      try {
        await db.prepare(q).run();
      } catch (e) {
        // Колонка вже є — це норма; інша помилка — підпис не пишемо, наступний ізолят спробує ще
        if (!/duplicate column|already exists/i.test(String(e?.message || e))) failed = true;
      }
    }
    if (!failed) await putDoc(db, 'schema', SCHEMA_SIG);
  }
  schemaReady = true;
}

async function imgVersions(db, mascots) {
  const names = [...new Set(Object.values(mascots || {}).flatMap((x) => Object.values(x.poses || {})))].slice(0, 90);
  if (!names.length) return {};
  const { results } = await db.prepare(`SELECT name, updated FROM imgs WHERE name IN (${names.map(() => '?').join(', ')})`)
    .bind(...names).all();
  return Object.fromEntries(results.map((r) => [r.name, r.updated]));
}

// Мітка змін для живого оновлення: відкрита Радовалка раз на 15 с питає її й дотягує свіже, коли змінилась.
// Ставиться після кожного запису й перед кожним push (так і cron). Підписка на push, ШІ-підказки й розбір
// посилань нічого спільного не міняють — інакше два відкриті телефони будили б один одного без кінця
const QUIET = /^(seen|seal|seal-img|seal\/todo|push|push-key|push-test|push-got|push-seen|letter-ideas|meme-ideas|plan-ideas|wish-from-url|wish-image|ny-wish|call\/beat|call\/offer|call\/restart|call\/reanswer|call\/kick|call\/game|call\/log|call\/usage|clink|film(\/(?!ticket)\w+)?|duo(\/(move|pick|leave))?)$/;
async function bumpPulse(db, sides) {
  const now = Date.now();
  await Promise.all(sides.map((s) => putDoc(db, `pulse:${s}`, now)));
}

// Той самий алгоритм — js/seensync.js
export function mergeSeen(a, b) {
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return String(Math.max(+a, +b));
  try {
    const x = JSON.parse(a);
    const y = JSON.parse(b);
    if (Array.isArray(x) && Array.isArray(y)) return JSON.stringify([...x, ...y.filter((i) => !x.includes(i))].slice(0, 500));
  } catch { /* не список */ }
  return a;
}

async function getDoc(db, k) {
  const v = await db.prepare('SELECT v FROM docs WHERE k = ?').bind(k).first('v');
  return v ? JSON.parse(v) : null;
}

// Кілька записів docs одним запитом: { ключ: значення або null }. Кожен getDoc — окрема поїздка до бази
async function getDocs(db, keys) {
  const { results } = await db.prepare(`SELECT k, v FROM docs WHERE k IN (${keys.map(() => '?').join(', ')})`).bind(...keys).all();
  const got = new Map(results.map((r) => [r.k, r.v]));
  return Object.fromEntries(keys.map((k) => [k, got.get(k) ? JSON.parse(got.get(k)) : null]));
}
async function putDoc(db, k, value) {
  await db.prepare('INSERT INTO docs (k, v, updated) VALUES (?, ?, ?) '
    + 'ON CONFLICT (k) DO UPDATE SET v = excluded.v, updated = excluded.updated')
    .bind(k, JSON.stringify(value), Date.now()).run();
}

// versioned — у запиті ?v= (час заливки): такий файл уже ніколи не зміниться
async function getImg(db, name, versioned) {
  const row = await db.prepare('SELECT type, data FROM imgs WHERE name = ?').bind(name).first();
  if (!row) throw fail(404, 'not found');
  const bin = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
  return new Response(bin, {
    headers: { 'content-type': row.type, 'cache-control': versioned ? 'private, max-age=31536000, immutable' : 'private, max-age=86400' },
  });
}

async function putImg(db, name, req) {
  const type = req.headers.get('content-type') || '';
  if (!/^image\/(webp|jpeg|png|gif)$/.test(type)) throw fail(415, 'type');
  const buf = new Uint8Array(await req.arrayBuffer());
  if (!buf.length || buf.length > MAX_IMG) throw fail(413, 'size');
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  await db.prepare('INSERT INTO imgs (name, type, data, updated) VALUES (?, ?, ?, ?) '
    + 'ON CONFLICT (name) DO UPDATE SET type = excluded.type, data = excluded.data, updated = excluded.updated')
    .bind(name, type, btoa(bin), Date.now()).run();
  return json({ ok: true, size: buf.length });
}

// Мемчики: картинку завантажують обоє, але тільки сюди — PUT img/* лишається за його ключем
async function memesRoute(req, db, side, rest, notify, files) {
  const m = req.method;
  if (m === 'GET' && !rest) return json(await listMemes(db, side));

  if (m === 'POST' && !rest) {
    const body = await readJson(req, MAX_B64 + 4096);
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const meme = {
      id,
      src: side,
      dst: side === 'vin' ? 'vona' : 'vin',
      img: '',
      url: null,
      caption: clip(body.caption, 300) || null,
      style: ['top', 'bottom'].includes(body.style) || MEME_FREE.test(String(body.style ?? '')) ? body.style : null,
      quote: quoteOf(body),
      created: Date.now(),
      reaction: null,
      stick: null,
      mascot: await mascotOf(db, body.mascot),
      wrap: null,
    };
    const insertMeme = () => db.prepare(
      'INSERT INTO memes (id, src, dst, img, url, caption, style, quote, created, reaction, stick, mascot, wrap) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(meme.id, meme.src, meme.dst, meme.img, meme.url, meme.caption, meme.caption ? meme.style : null, meme.quote, meme.created, null, meme.stick, meme.mascot, meme.wrap);

    // Наклейка-улюбленець окремим повідомленням: лише код однієї наклейки, без файла (фото улюбленців є на обох телефонах)
    if (body.sticker != null) {
      const st = stickOf(body.sticker);
      if (!st || st.includes('~')) throw fail(400, 'sticker');
      meme.stick = st;
      meme.caption = null;
      await insertMeme().run();
      notify.send(meme.dst, meme.quote ? replyNote(side, quoteOn(body), 'sticker') : stickerNote(side));
      return json(view(meme, side), 201);
    }

    // GIF із GIPHY — лише посилання, файл не зберігаємо
    if (body.gif) {
      const gifUrl = String(body.gif.url || '');
      if (!GIF_URL.test(gifUrl)) throw fail(400, 'gif');
      meme.url = gifUrl;
      meme.stick = stickOf(body.stick);
      await insertMeme().run();
      notify.send(meme.dst, meme.quote ? replyNote(side, quoteOn(body), 'gif') : memeNote(side, true));
      return json(view(meme, side), 201);
    }

    const type = String(body.type || '');
    const data = String(body.data || '');
    if (!MEME_TYPES.test(type)) throw fail(415, 'type');
    if (!data || data.length > MAX_B64 || !/^[A-Za-z0-9+/]+=*$/.test(data)) throw fail(413, 'size');
    meme.img = `m-${id}`;
    meme.wrap = WRAPS.includes(body.wrap) ? body.wrap : null;
    await db.batch([
      db.prepare('INSERT INTO imgs (name, type, data, updated) VALUES (?, ?, ?, ?)')
        .bind(meme.img, type, data, meme.created),
      insertMeme(),
    ]);
    notify.send(meme.dst, meme.wrap ? wrapNote(side, meme.wrap) : meme.quote ? replyNote(side, quoteOn(body), 'photo') : memeNote(side));
    return json(view(meme, side), 201);
  }

  const [id, sub] = rest.split('/');
  const meme = await db.prepare('SELECT * FROM memes WHERE id = ?').bind(id).first();
  if (!meme || (meme.src !== side && meme.dst !== side)) throw fail(404, 'not found');

  // Картинка base64-рядком: розкодовує телефон, не Worker
  if (m === 'GET' && sub === 'img') {
    const row = await db.prepare('SELECT type, data FROM imgs WHERE name = ?').bind(meme.img).first();
    if (!row) throw fail(404, 'not found');
    return new Response(JSON.stringify(row), {
      headers: { 'content-type': 'application/json', 'cache-control': 'private, max-age=31536000, immutable' },
    });
  }

  // Файл — байтами з R2 (зашифрований RAD1 — розшифровує телефон)
  if (m === 'GET' && sub === 'file') {
    if (!meme.file || meme.gone || !files) throw fail(404, 'not found');
    const obj = await files.get(`f-${id}`);
    if (!obj) throw fail(404, 'not found');
    return new Response(obj.body, {
      headers: { 'content-type': 'application/octet-stream', 'cache-control': 'private, max-age=31536000, immutable' },
    });
  }

  // Сюрприз відкрито: лише отримувач і лише раз; s — за скільки секунд зібрав пазл чи стер шар
  if (m === 'POST' && sub === 'solved') {
    if (meme.dst !== side || !meme.wrap) throw fail(403, 'forbidden');
    if (meme.solved) return json(view(meme, side));
    const s = Math.min(86400, Math.max(1, Math.round(Number((await readJson(req)).s) || 1)));
    await db.prepare('UPDATE memes SET solved = ? WHERE id = ? AND solved IS NULL').bind(s, id).run();
    await dropDuo(db, id);
    notify.send(meme.src, solvedNote(side, meme.wrap, s));
    return json(view({ ...meme, solved: s }, side));
  }

  // Реакцію й відповідь ставить лише отримувач; null — зняти. Лише поля із запиту:
  // відповідь без reaction не має стерти реакцію. Автор може лише відповісти на парну реакцію ({ pair: true })
  if (m === 'PUT' && !sub) {
    const b = await readJson(req);
    if (meme.src === side && b.pair) {
      const at = await pairUp(db, 'memes', meme, side, notify);
      return json(view({ ...meme, paired: at }, side));
    }
    if (meme.dst !== side) throw fail(403, 'forbidden');
    const next = { ...meme };
    if ('reaction' in b) {
      if (b.reaction !== null && !REACTIONS.includes(b.reaction)) throw fail(400, 'reaction');
      next.reaction = b.reaction;
    }
    if ('reply' in b) {
      next.reply = clip(b.reply, MAX_LETTER) || null;
      next.replied = next.reply ? Date.now() : null;
    }
    // Інша реакція — парність скидається; нова парна — автору запрошення
    if ((next.reaction ?? null) !== (meme.reaction ?? null)) {
      next.paired = null;
      if (PAIRED.includes(next.reaction)) notify.send(meme.src, pairAskNote(side, next.reaction));
    }
    await db.prepare('UPDATE memes SET reaction = ?, reply = ?, replied = ?, paired = ? WHERE id = ?')
      .bind(next.reaction ?? null, next.reply ?? null, next.replied ?? null, next.paired ?? null, id).run();
    if (next.reply && next.reply !== meme.reply) notify.send(meme.src, replyNote(side, meme.url ? 'gif' : meme.file ? 'file' : 'photo'));
    return json(view(next, side));
  }

  // Видаляє лише той, хто надіслав
  if (m === 'DELETE' && !sub) {
    if (meme.src !== side) throw fail(403, 'forbidden');
    await db.batch([
      db.prepare('DELETE FROM memes WHERE id = ?').bind(id),
      ...(meme.img ? [db.prepare('DELETE FROM imgs WHERE name = ?').bind(meme.img)] : []),
    ]);
    if (meme.file && files) await files.delete(`f-${id}`);
    await dropDuo(db, id);
    return json({ ok: true });
  }

  throw fail(404, 'not found');
}

// ── «🧩 Собрать вместе»: один кличе другого — обоє бачать одну дошку й міняють шматочки.
// Що збирають (id = `${kind}:${ref}`): wrap — фото-сюрприз (кличе лише отримувач, поки не зібрано; «зібрано» пишеться
// у фото); photo — будь-яке фото з чату; art — картина Радовалки (ref — назва файлу в art/season).
// Дошка — один doc 'duo' на двох (новий поклик замінює старий): { id, kind, ref, at, cols, rows, n, t0, inv, by }.
// at[slot] — номер шматочка; n — лічильник ходів (запис лише якщо n не змінилось — два ходи разом не губляться).
// Присутність і вибраний шматочок — окремо, duo-seen:<side> { id, at, pick }: їх пишуть частіше, дошку це не чіпає
const DUO_ID = /^(wrap|photo):([\w-]{1,40})$|^(art):([a-z0-9-]{1,40})$/;
const duoBrief = (d) => (d?.id && !d.done ? { id: d.id, kind: d.kind, ref: d.ref, by: d.by, inv: d.inv } : null);
const duoBoard = (d) => ({ id: d.id, kind: d.kind, ref: d.ref, at: d.at, cols: d.cols, rows: d.rows, n: d.n, el: Math.max(0, Math.round((Date.now() - d.t0) / 1000)), by: d.by });
async function dropDuo(db, memeId) {
  await db.prepare("DELETE FROM docs WHERE k = 'duo' AND json_extract(v, '$.ref') = ? AND json_extract(v, '$.kind') != 'art'").bind(memeId).run();
}
async function duoSeen(db, side, id, pick, force) {
  const k = `duo-seen:${side}`;
  const prev = await getDoc(db, k);
  const now = Date.now();
  const p = pick === undefined ? (prev?.id === id ? prev.pick : -1) : pick;
  if (force || prev?.id !== id || prev.pick !== p || now - (prev.at || 0) > 4000) await putDoc(db, k, { id, at: now, pick: p });
}
async function duoThem(db, side, id) {
  const t = await getDoc(db, `duo-seen:${other(side)}`);
  const here = t?.id === id && Date.now() - (t.at || 0) < DUO_HERE;
  return { here, pick: here && Number.isInteger(t.pick) ? t.pick : -1 };
}
const DUO_HERE = 9000;
// Що це за дошка: kind і ref із id; для фото — сам рядок чату (і чи можна його збирати цьому боку)
async function duoTarget(db, side, id) {
  const m = DUO_ID.exec(String(id || ''));
  if (!m) throw fail(400, 'id');
  const kind = m[1] || m[3];
  const ref = m[2] || m[4];
  if (kind === 'art') return { kind, ref, meme: null };
  const meme = await db.prepare('SELECT * FROM memes WHERE id = ?').bind(ref).first();
  if (!meme || (meme.src !== side && meme.dst !== side)) throw fail(404, 'not found');
  return { kind, ref, meme };
}
async function duoRoute(req, db, side, act, notify) {
  const m = req.method;
  const url = new URL(req.url);
  const b = m === 'POST' ? await readJson(req) : {};
  const id = m === 'GET' ? url.searchParams.get('id') : b.id;
  const { kind, ref, meme } = await duoTarget(db, side, id);
  const doc = await getDoc(db, 'duo');
  // Зібрана дошка лишається з done, поки новий поклик її не замінить: другий телефон дізнається, що зібрано, а не «пропало»
  const live = doc?.id === id && !doc.done ? doc : null;
  const done = doc?.id === id && doc.done ? doc : null;
  // Дошки вже нема: зібрали (вдвох чи сама) — телефон покаже «собрано», інакше просто вийде з режиму вдвох
  const gone = () => json(done ? { duo: null, solved: done.done, together: !!done.together }
    : { duo: null, solved: kind === 'wrap' ? meme.solved || null : null, together: kind === 'wrap' && !!meme.duo });

  if (m === 'GET' && !act) {
    if (!live) return gone();
    await duoSeen(db, side, id);
    const n = Number(url.searchParams.get('n'));
    const them = await duoThem(db, side, id);
    // Дошка не змінилась — лише присутність другого
    return json(live.n === n ? { duo: { n: live.n }, them } : { duo: duoBoard(live), them });
  }

  // Поклик; дошка — та, що зараз у мене на екрані (сюрприз почали збирати самі — від того місця)
  if (m === 'POST' && !act) {
    if (kind === 'wrap') {
      if (meme.dst !== side || meme.wrap !== 'puzzle') throw fail(403, 'forbidden');
      if (meme.solved) return gone();
    }
    // Фото з чату — лише звичайне: не гифка, не файл, не наклейка; закритий сюрприз — не раніше, ніж відкриють
    if (kind === 'photo' && (!meme.img || meme.gone || meme.url || meme.file || meme.stick || (meme.wrap && !meme.solved))) throw fail(403, 'forbidden');
    const cols = Number(b.cols); const rows = Number(b.rows);
    const at = Array.isArray(b.at) ? b.at.map(Number) : [];
    const ok = cols >= 3 && cols <= 6 && rows >= 3 && rows <= 6 && at.length === cols * rows
      && [...at].sort((x, y) => x - y).every((v, i) => v === i);
    if (!ok) throw fail(400, 'board');
    const now = Date.now();
    // Обрали інший розмір (fresh), а другого на старій дошці зараз нема — нова дошка замість недозібраної
    const old = live && b.fresh && (live.cols !== cols || live.rows !== rows) && !(await duoThem(db, side, id)).here ? null : live;
    // Кличе вдруге (та сама дошка) — дошку лишаємо, нагадування не частіше хвилини
    const next = old
      ? { ...old, inv: now - old.inv > 60e3 ? now : old.inv, by: side }
      : { id, kind, ref, at, cols, rows, n: 1, t0: now - Math.min(86400, Math.max(0, Number(b.s) || 0)) * 1000, inv: now, by: side };
    await putDoc(db, 'duo', next);
    await duoSeen(db, side, id, -1, true);
    if (!old || next.inv !== old.inv) notify.send(other(side), duoNote(side, kind));
    return json({ duo: duoBoard(next), them: await duoThem(db, side, id) });
  }

  if (m === 'POST' && act === 'pick') {
    if (!live) return gone();
    const p = Number(b.p);
    await duoSeen(db, side, id, Number.isInteger(p) && p >= 0 && p < live.at.length ? p : -1, true);
    return json({ ok: true });
  }

  if (m === 'POST' && act === 'leave') {
    await putDoc(db, `duo-seen:${side}`, { id, at: 0, pick: -1 });
    return json({ ok: true });
  }

  // Хід: поміняти місцями шматочки p і q (за номерами, не за місцями — хід другого між ними не збиває).
  // Шматочок, що вже на своєму місці, не рухається. Запис — лише якщо дошку тим часом не змінили, інакше ще раз
  if (m === 'POST' && act === 'move') {
    const p = Number(b.p); const q = Number(b.q);
    for (let tries = 0; tries < 4; tries += 1) {
      const cur = tries ? await getDoc(db, 'duo') : live;
      if (cur?.id !== id || cur.done) return tries ? json({ duo: null, solved: cur?.done || null, together: !!cur?.together }) : gone();
      const a = cur.at.indexOf(p); const c = cur.at.indexOf(q);
      if (!Number.isInteger(p) || !Number.isInteger(q) || p === q || a < 0 || c < 0 || a === p || c === q) {
        return json({ duo: duoBoard(cur), them: await duoThem(db, side, id), refused: true });
      }
      const at = [...cur.at];
      [at[a], at[c]] = [at[c], at[a]];
      const next = { ...cur, at, n: cur.n + 1 };
      // Цей хід збирає: час — від першого погляду; «вдвох» — лише якщо другий хоч раз заходив
      const s = Math.min(86400, Math.max(1, Math.round((Date.now() - cur.t0) / 1000)));
      const helper = other(cur.by);
      const solved = at.every((v, i) => v === i);
      if (solved) Object.assign(next, { done: s, together: side === helper || (await getDoc(db, `duo-seen:${helper}`))?.id === id });
      const res = await db.prepare("UPDATE docs SET v = ?, updated = ? WHERE k = 'duo' AND json_extract(v, '$.id') = ? AND json_extract(v, '$.n') = ?")
        .bind(JSON.stringify(next), Date.now(), id, cur.n).run();
      if (!res.meta?.changes) continue;
      await duoSeen(db, side, id, -1);
      if (solved) {
        const { together } = next;
        // Сюрприз — у фото «зібрано», стрічку будимо обом; не прийшов — йому звичайне «собрала твой пазл»
        if (kind === 'wrap') {
          await db.prepare('UPDATE memes SET solved = ?, duo = ? WHERE id = ? AND solved IS NULL').bind(s, together ? 1 : null, ref).run();
          await bumpPulse(db, SIDES);
          if (!together) notify.send(meme.src, solvedNote(cur.by, 'puzzle', s));
        }
        return json({ duo: null, solved: s, together, at });
      }
      return json({ duo: duoBoard(next), them: await duoThem(db, side, id) });
    }
    throw fail(409, 'busy');
  }

  throw fail(404, 'not found');
}

// Файл «як файл»: тіло — самі байти (телефон шифрує їх у RAD1), опис — у заголовку x-file-meta
// (base64url JSON: n — назва, вже «e1.», t — тип, s — розмір до шифрування, quote/on — відповідь)
// Лічильник доби окремим записом — видалення файлу його не зменшує, тож межу не обійти «завантажив — стер».
// len — заявлений розмір (content-length) для перевірки ще до читання тіла; take(b) — записати справжній
// Скільки зараз лежить у R2 (файли переписки й вкладення листів, крім стертих) — за частковими індексами, дешево
const storedFiles = async (db) => (await db.prepare(`SELECT IFNULL(SUM(json_extract(file, '$.s')), 0) AS n FROM memes WHERE file IS NOT NULL AND gone IS NULL`).first('n'))
  + (await db.prepare(`SELECT IFNULL(SUM(json_extract(media, '$.s')), 0) AS n ${LETTER_FILES}`).first('n'));
// hard — інша жорстка межа (тест)
async function fileQuota(db, side, len, hard, voice = false) {
  const key = `${voice ? 'voice' : 'files'}-day:${side}`;
  const cap = voice ? VOICE_PER_DAY : FILES_PER_DAY;
  const now = Date.now();
  const q0 = await getDoc(db, key);
  const q = q0 && now - q0.from < DAY_MS ? q0 : { from: now, n: 0, b: 0 };
  const fits = (b) => q.n < cap && q.b + (b || 0) <= FILES_BYTES_PER_DAY;
  if (!fits(len)) throw fail(429, 'files-day');
  const stored = await storedFiles(db);
  const room = (b) => stored + (b || 0) <= (Number(hard) || FILES_HARD);
  if (!room(len)) throw fail(507, 'storage-full');
  return {
    take: async (b) => {
      if (!fits(b)) throw fail(429, 'files-day');
      if (!room(b)) throw fail(507, 'storage-full');
      await putDoc(db, key, { from: q.from, n: q.n + 1, b: q.b + b });
    },
  };
}

// Альбоми для реакцій: us — «Наши фото» (🌌, правлять обоє), her — її фото (🍓, править лише він), his — його фото
// (🛡️, править лише вона); бачать обоє.
// До US_LIMIT фото, лише зашифровані (RAD1) — сервер їх не бачить і відкритих не прийме.
// R2 <album>-photo-<id> поза чисткою файлів: та стирає тільки f-/l- за рядками бази. Перше фото з 0.4.116 лежить як us-photo
// (у списку — id '0'). doc <album>-photo: { at — час останньої зміни (boot і letter віддають його телефонам), list: [{ id, at, by }] }
const US_MAX = 600 * 1024;
const US_LIMIT = 16;
const US_ID = /^(0|[0-9a-f]{12})$/;
// avin / avona — аватарки: свою веде кожен сам (бачать обоє)
const ALBUMS = { us: null, her: 'vin', his: 'vona', avin: 'vin', avona: 'vona' };
const usKey = (album, id) => (id === '0' ? `${album}-photo` : `${album}-photo-${id}`);
async function usList(db, album) {
  const d = await getDoc(db, `${album}-photo`);
  return { at: d?.at || null, list: d?.list || (d?.at ? [{ id: '0', at: d.at, by: d.by }] : []) };
}
async function usBody(req) {
  if (Number(req.headers.get('content-length')) > US_MAX) throw fail(413, 'size');
  const buf = new Uint8Array(await req.arrayBuffer());
  if (!buf.byteLength || buf.byteLength > US_MAX) throw fail(413, 'size');
  if (buf[0] !== 0x52 || buf[1] !== 0x41 || buf[2] !== 0x44 || buf[3] !== 0x31) throw fail(400, 'sealed');
  return buf;
}
async function usSave(db, album, list) {
  const v = { at: list.length ? Date.now() : null, list };
  if (list.length) await putDoc(db, `${album}-photo`, v);
  else await db.prepare('DELETE FROM docs WHERE k = ?').bind(`${album}-photo`).run();
  return json(v);
}
// sub: null — старий шлях us-photo (телефон 0.4.116: одне фото — перше зі списку); '' — список; інакше id фото
async function usPhotoRoute(req, env, side, album, sub) {
  if (!env.FILES) throw fail(503, 'files');
  const m = req.method;
  if (m !== 'GET' && ALBUMS[album] && ALBUMS[album] !== side) throw fail(403, 'album');
  const { list } = await usList(env.DB, album);
  const key = (id) => usKey(album, id);
  const bytes = async (id) => {
    const obj = id !== undefined && await env.FILES.get(key(id));
    if (!obj) throw fail(404, 'not found');
    return new Response(obj.body, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'private, no-store' } });
  };
  if (sub === null) {
    if (m === 'GET') return bytes(list[0]?.id);
    if (m === 'PUT') {
      const buf = await usBody(req);
      if (list.length) await env.FILES.delete(list.map((x) => key(x.id)));
      await env.FILES.put(key('0'), buf);
      return usSave(env.DB, album, [{ id: '0', at: Date.now(), by: side }]);
    }
    if (m === 'DELETE') {
      if (list.length) await env.FILES.delete(list.map((x) => key(x.id)));
      return usSave(env.DB, album, []);
    }
    throw fail(405, 'method');
  }
  if (!sub) {
    if (m === 'GET') return json(await usList(env.DB, album));
    if (m !== 'POST') throw fail(405, 'method');
    if (list.length >= US_LIMIT) throw fail(409, 'limit');
    const buf = await usBody(req);
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    await env.FILES.put(key(id), buf);
    return usSave(env.DB, album, [...list, { id, at: Date.now(), by: side }]);
  }
  if (!US_ID.test(sub) || !list.some((x) => x.id === sub)) throw fail(404, 'not found');
  if (m === 'GET') return bytes(sub);
  if (m === 'DELETE') {
    await env.FILES.delete(key(sub));
    return usSave(env.DB, album, list.filter((x) => x.id !== sub));
  }
  throw fail(405, 'method');
}

// Відверті вогняні пари (18+): малюнки й точки — лише в приватному сховищі (ключі fire18-…, кладе dev/fire18-upload.mjs),
// на сайті їх нема. id '' — список [{ id, w, h, heart, points, stars }], інакше — сам малюнок
const FIRE18_ID = /^[a-z0-9-]{1,24}$/;
async function fire18Route(env, id) {
  if (!env.FILES) return json([]);
  if (!id) {
    const obj = await env.FILES.get('fire18-list');
    return json(obj ? JSON.parse(await new Response(obj.body).text()) : []);
  }
  if (!FIRE18_ID.test(id) || id === 'list') throw fail(404, 'not found');
  const obj = await env.FILES.get(`fire18-${id}`);
  if (!obj) throw fail(404, 'not found');
  return new Response(obj.body, { headers: { 'content-type': 'image/webp', 'cache-control': 'private, no-store' } });
}

// Пристрої. pub — сирий P-256 (65 байт) у base64url; wrap — iv ‖ AES-GCM(секрет), wpub — відкритий ключ того, хто підтвердив.
// Крок 3 (dev/docs/e2e-keys-plan.md): пристрій сам придумує токен і дає серверу лише його відбиток (th); токен діє, поки
// запис ok. Стати ok без підтвердження (have) можна, лише довівши секрет: proof = HKDF(секрет, 'radovalka-verify-v1');
// перший такий пристрій пари записує відбиток доказу в doc seal-verify, далі він не міняється. Новий пристрій
// звіряє отриманий секрет із цим відбитком — підсунутий чужий секрет не візьме. Голому ключу з посилання —
// лише «чи є привязані» і свій запит; список із відкритими ключами й підтвердження — тільки з токеном
const PUB_RE = /^[A-Za-z0-9_-]{87}$/;
const TH_RE = /^[a-f0-9]{64}$/;
const PROOF_RE = /^[A-Za-z0-9_-]{43}$/;
const WAIT_MS = DAY_MS;
const devView = (d) => ({ id: d.id, side: d.side, name: d.name || '', state: d.state, created: d.created, seen: d.seen || null, pub: d.pub, by: d.by || null });
async function devicesRoute(req, env, side, path, notify, dev) {
  const m = req.method;
  const db = env.DB;
  const now = Date.now();
  // Непідтверджені за добу — геть
  await db.prepare("DELETE FROM devices WHERE state = 'wait' AND created < ?").bind(now - WAIT_MS).run();
  if (path === 'devices') {
    if (m === 'GET') {
      if (!dev) {
        const ok = await db.prepare("SELECT COUNT(*) AS n FROM devices WHERE state = 'ok' AND th IS NOT NULL").first('n');
        // sealed — пара вже шифрує (є відбиток доказу секрету): новому без привязаних є сенс чекати першого
        return json({ devices: [], hasOk: (ok || 0) > 0, sealed: !!(await getDoc(db, 'seal-verify')) });
      }
      const { results } = await db.prepare('SELECT * FROM devices ORDER BY created').all();
      const [lv, lw] = await Promise.all([getDoc(db, 'linkkey:vin'), getDoc(db, 'linkkey:vona')]);
      return json({ devices: results.map((d) => ({ ...devView(d), me: d.id === dev })), hasOk: true, me: dev, linkKey: { vin: lv || null, vona: lw || null }, strict: strictEnrol(env) });
    }
    if (m === 'POST') {
      const b = await readJson(req);
      if (!PUB_RE.test(String(b.pub || ''))) throw fail(400, 'pub');
      if (!TH_RE.test(String(b.th || ''))) throw fail(400, 'th');
      const have = b.have === true;
      if (have && !dev && strictEnrol(env)) throw fail(403, 'need-device');
      // Звонилка, яку завела Радовалка цього телефона (child) — її запис належить тій Радовалці: відключили ту — і цю
      const child = have && dev && b.child === true ? dev : null;
      if (have) {
        const proof = String(b.proof || '');
        if (!PROOF_RE.test(proof)) throw fail(400, 'proof');
        const ph = await hexDigest(proof);
        const v = await getDoc(db, 'seal-verify');
        if (!v) await putDoc(db, 'seal-verify', { h: ph, at: now });
        else if (v.h !== ph) throw fail(403, 'proof');
      }
      // Той самий пристрій (ключ той самий) — оновити запис, а не плодити: новий токен, ok
      const same = await db.prepare('SELECT id, state FROM devices WHERE side = ? AND pub = ?').bind(side, b.pub).first();
      if (same && (have || same.state === 'wait')) {
        await db.prepare('UPDATE devices SET th = ?, name = ?, state = ?, seen = ?, by = COALESCE(?, by) WHERE id = ?')
          .bind(b.th, clip(b.name, 60) || '', have ? 'ok' : same.state, child ? null : now, child, same.id).run();
        return json({ id: same.id, state: have ? 'ok' : same.state });
      }
      const mine = await db.prepare('SELECT COUNT(*) AS n, SUM(state = ?) AS w FROM devices WHERE side = ?').bind('wait', side).first();
      if ((mine?.n || 0) >= 20) throw fail(429, 'devices');
      if (!have && (mine?.w || 0) >= 3) throw fail(429, 'waiting');
      const id = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
      await db.prepare('INSERT INTO devices (id, side, pub, name, state, created, seen, th, by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, side, b.pub, clip(b.name, 60) || '', have ? 'ok' : 'wait', now, child ? null : now, b.th, child).run();
      // Новий просить доступ — сповістити обох (підтвердити може будь-хто з привязаних)
      if (!have) for (const s2 of SIDES) notify.send(s2, { title: '🔐 Новое устройство', body: 'Просит доступ к Радовалке — сверь смайлы и подтверди', tag: 'device' });
      return json({ id, state: have ? 'ok' : 'wait' }, 201);
    }
    throw fail(405, 'method');
  }
  const id = path.slice('devices/'.length);
  if (!/^[a-f0-9]{12}$/.test(id)) throw fail(404, 'device');
  const d = await db.prepare('SELECT * FROM devices WHERE id = ?').bind(id).first();
  if (!d) throw fail(404, 'device');
  // Сам пристрій опитує: чи підтвердили, і забирає wrap; vh — відбиток доказу секрету, з яким звіряє отримане
  if (m === 'GET') {
    if (d.side !== side) throw fail(404, 'device');
    await db.prepare('UPDATE devices SET seen = ? WHERE id = ?').bind(now, id).run();
    const v = await getDoc(db, 'seal-verify');
    return json({ ...devView(d), wrap: d.wrap || null, wpub: d.wpub || null, vh: v?.h || null });
  }
  // Підтвердити може лише привязаний пристрій (за токеном) будь-якої половини; wpub — його ж відкритий ключ
  if (m === 'PUT') {
    if (!dev) throw fail(403, 'by');
    const b = await readJson(req);
    if (d.state !== 'wait') throw fail(409, 'state');
    if (!PUB_RE.test(String(b.wpub || '')) || !/^[A-Za-z0-9_-]{40,120}$/.test(String(b.wrap || ''))) throw fail(400, 'wrap');
    const by = await db.prepare("SELECT id FROM devices WHERE id = ? AND state = 'ok' AND pub = ?").bind(dev, b.wpub).first();
    if (!by) throw fail(403, 'by');
    await db.prepare("UPDATE devices SET state = 'ok', wrap = ?, wpub = ?, by = ? WHERE id = ?").bind(b.wrap, b.wpub, by.id, id).run();
    // Той самий пристрій повернувся смайлами (токен загубив) — старий його запис уже нічим не відкрити
    await db.prepare("DELETE FROM devices WHERE side = ? AND pub = ? AND id != ? AND state = 'ok'").bind(d.side, d.pub, id).run();
    return json({ ok: true });
  }
  // Відмовити новому (будь-хто з привязаних чи сам новий) або відключити привязаний (лише з токеном)
  if (m === 'DELETE') {
    if (d.state === 'wait' ? !dev && d.side !== side : !dev) throw fail(403, 'device');
    await db.prepare('DELETE FROM devices WHERE id = ?').bind(id).run();
    // Разом із Звонилкою, яку цей пристрій завів (підтверджені ним мають wrap — їх не чіпаємо)
    await db.prepare('DELETE FROM devices WHERE by = ? AND wrap IS NULL').bind(id).run();
    // Крок 5: відключений по секрету сам уже не повернеться — сказати власнику (сам себе — не треба)
    if (d.state === 'ok' && dev !== id && strictEnrol(env)) {
      notify.send(d.side, { title: '🔐 Твоё устройство отключили', body: `«${clip(d.name, 60) || 'Устройство'}» больше не открывает Радовалку. Вернуть — подтверждением смайлами с подключённого`, tag: 'device' });
    }
    return json({ ok: true });
  }
  throw fail(405, 'method');
}

const POSTER_RE = /^(e1\.[A-Za-z0-9_-]+|data:image\/(webp|jpeg);base64,[A-Za-z0-9+/]+=*)$/;
async function postFile(req, env, side, notify) {
  if (!env.FILES) throw fail(503, 'files');
  const len = Number(req.headers.get('content-length'));
  if (len > MAX_FILE) throw fail(413, 'size');
  let meta;
  try {
    // Телефон кодує опис як UTF-8 — без TextDecoder відкрита кирилиця (назва, цитата без ключа) ставала «Ð¾Ð…»
    const bin = atob(String(req.headers.get('x-file-meta') || '').replace(/-/g, '+').replace(/_/g, '/'));
    meta = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch {
    throw fail(400, 'meta');
  }
  // Кружок (c: 1, відео) рахується разом із голосовими — ними так само перемовляються
  const talk = (meta?.v === 1 && /^audio\//.test(String(meta?.t || ''))) || (meta?.c === 1 && /^video\//.test(String(meta?.t || '')));
  const quota = await fileQuota(env.DB, side, len, env.FILES_HARD_BYTES, talk);
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_FILE) throw fail(413, 'size');
  const size = Math.round(Number(meta?.s));
  const file = {
    n: clip(meta?.n, 1200) || 'файл',
    t: MIME.test(String(meta?.t || '')) ? meta.t : 'application/octet-stream',
    s: size > 0 && size <= MAX_FILE ? size : buf.byteLength,
  };
  // Голосове: тривалість у секундах і хвиля (телефон шифрує її, як і назву)
  const secs = Math.round(Number(meta?.d));
  const voice = meta?.v === 1 && /^audio\//.test(file.t) && secs >= 1 && secs <= 600;
  if (voice) Object.assign(file, { v: 1, d: secs, w: clip(meta?.w, 400) || '' });
  // Відеокружок з фронталки — до хвилини
  const circle = meta?.c === 1 && /^video\//.test(file.t) && secs >= 1 && secs <= 60;
  // Обкладинка кружка — зашифрована (e1.) або, у пари без секрету, маленька картинка data:; будь-що інше відкидаємо
  if (circle) Object.assign(file, { c: 1, d: secs }, POSTER_RE.test(String(meta?.p || '')) && meta.p.length <= 24000 ? { p: meta.p } : {});
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  const meme = {
    id, src: side, dst: other(side), img: '', url: null, caption: null, style: null,
    quote: quoteOf(meta || {}), created: Date.now(), reaction: null, file: JSON.stringify(file),
    mascot: await mascotOf(env.DB, meta?.mascot),
  };
  await quota.take(buf.byteLength);
  await env.FILES.put(`f-${id}`, buf);
  await env.DB.prepare(
    'INSERT INTO memes (id, src, dst, img, url, caption, style, quote, created, reaction, file, mascot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).bind(meme.id, meme.src, meme.dst, '', null, null, null, meme.quote, meme.created, null, meme.file, meme.mascot).run();
  notify.send(meme.dst, meme.quote ? replyNote(side, quoteOn(meta), voice ? 'voice' : circle ? 'circle' : 'file') : voice ? voiceNote(side) : circle ? circleNote(side) : fileNote(side));
  return json(view(meme, side), 201);
}

const other = (side) => (side === 'vin' ? 'vona' : 'vin');
// Кур'єр — лише справжній улюбленець із mascots, інакше null (телефон візьме того, хто зазвичай приносить)
async function mascotOf(db, key) {
  if (typeof key !== 'string' || !key || key.length > 40) return null;
  const mascots = (await getDoc(db, 'mascots')) || {};
  return Object.hasOwn(mascots, key) ? key : null;
}

const WISH_MARKS = ['eye', 'bought'];

const wasOf = (s) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };

function wishFields(b) {
  const rawLink = String(b.link || '').trim();
  const link = rawLink.slice(0, 500);
  const price = Math.round(Number(b.price));
  return {
    title: clip(b.title, 120),
    price: Number.isFinite(price) && price > 0 ? Math.min(price, 10_000_000) : null,
    // Лише звичайні веб-посилання — щоб у списку не опинилось javascript: чи щось дивне.
    // Зашифроване (e1.…) перевірити не можна — телефон перевірив до шифрування і перевірить, коли відкриває
    link: SEALED.test(rawLink) ? clip(rawLink, 500) : /^https?:\/\/\S+$/i.test(link) ? link : null,
    note: clip(b.note, 500) || null,
    hot: b.hot ? 1 : 0,
    // Справжня календарна дата, інакше — без дати
    due: /^\d{4}-\d{2}-\d{2}$/.test(String(b.due || '')) && !Number.isNaN(Date.parse(b.due)) ? String(b.due) : null,
  };
}

// Фото хотілки { type, data base64 } → новий запис у imgs; телефон уже зменшив його
function wishImg(db, b) {
  if (!b || typeof b !== 'object') return null;
  const type = String(b.type || '');
  const data = String(b.data || '');
  if (!/^image\/(webp|jpeg|png)$/.test(type)) throw fail(415, 'type');
  if (!data || data.length > MAX_B64 || !/^[A-Za-z0-9+/]+=*$/.test(data)) throw fail(413, 'size');
  const name = `w-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  return { name, stmt: db.prepare('INSERT INTO imgs (name, type, data, updated) VALUES (?, ?, ?, ?)').bind(name, type, data, Date.now()) };
}

const dropImg = (db, name) => db.prepare('DELETE FROM imgs WHERE name = ?').bind(name);

// Свої — без позначок другого (сюрприз), чужі — з позначками
async function wishesRoute(req, db, side, rest, notify) {
  const m = req.method;
  if (m === 'GET' && !rest) {
    const { results } = await db.prepare('SELECT * FROM wishes ORDER BY hot DESC, created DESC').all();
    const view = (r, withMark) => ({
      id: r.id, title: r.title, price: r.price, link: r.link, note: r.note, hot: !!r.hot, due: r.due || null, img: r.img || null, created: r.created,
      gifted: r.gifted || null, had: r.had || null,
      ...(withMark ? { mark: r.mark, gone: r.gone || null, was: r.mark === 'bought' ? wasOf(r.was) : null } : { hinted: r.hinted || null }),
    });
    // Прибране автором і «Уже есть» другий бачить, лише поки воно в нього куплене — щоб знав, що з подарунком
    return json({
      mine: results.filter((r) => r.owner === side && (!r.gone || r.gifted)).map((r) => view(r, false)),
      theirs: results.filter((r) => r.owner === other(side) && (!(r.gone || r.had) || r.mark === 'bought' || r.gifted)).map((r) => view(r, true)),
    });
  }
  if (m === 'POST' && !rest) {
    const b = await readJson(req, MAX_B64 + 8192);
    const f = wishFields(b);
    if (!f.title) throw fail(400, 'title');
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const created = Date.now();
    const img = wishImg(db, b.img);
    await db.batch([
      ...(img ? [img.stmt] : []),
      db.prepare('INSERT INTO wishes (id, owner, title, price, link, note, hot, created, img, due) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, side, f.title, f.price, f.link, f.note, f.hot, created, img?.name ?? null, f.due),
    ]);
    notify.send(other(side), wishNote(side, f.title));
    return json({ id, ...f, hot: !!f.hot, img: img?.name ?? null, created }, 201);
  }
  // «💭 Намекнуть» на свою хотілку: другому push у вибраному тоні; що вона вже куплена, автор не дізнається
  if (m === 'POST' && rest.endsWith('/hint')) {
    const w = await db.prepare('SELECT * FROM wishes WHERE id = ?').bind(rest.slice(0, -5)).first();
    if (!w) throw fail(404, 'not found');
    if (w.owner !== side) throw fail(403, 'forbidden');
    if (w.gifted || w.had || w.gone) throw fail(409, 'gifted');
    const b = await readJson(req, 1024);
    const tone = HINT_TONES.includes(b.tone) ? b.tone : 'soft';
    const hinted = Date.now();
    await db.prepare('UPDATE wishes SET hinted = ? WHERE id = ?').bind(hinted, w.id).run();
    notify.send(other(side), hintNote(w, tone, (await getDoc(db, 'together')) || {}, kyivDay()));
    return json({ ok: true, hinted });
  }
  const r = await db.prepare('SELECT * FROM wishes WHERE id = ?').bind(rest).first();
  if (!r) throw fail(404, 'not found');
  const drop = () => db.batch([
    db.prepare('DELETE FROM wishes WHERE id = ?').bind(r.id),
    ...(r.img ? [dropImg(db, r.img)] : []),
  ]);
  // Куплене другим і ще не вручене: автор про покупку не знає, тож його зміни не мають мовчки зіпсувати подарунок
  const bought = r.mark === 'bought' && !r.gifted;
  if (m === 'PUT') {
    const b = await readJson(req, MAX_B64 + 8192);
    // Власник править свою хотілку; другий — лише ставить чи знімає позначку
    if (r.owner === side) {
      if (r.gone) throw fail(404, 'not found');
      // «Уже есть»: хотілка в «Сбылось» у автора; у другого зникає, а якщо він її купив — пометка і push
      if ('had' in b) {
        if (r.gifted) throw fail(409, 'gifted');
        const had = b.had ? (r.had || Date.now()) : null;
        await db.prepare('UPDATE wishes SET had = ? WHERE id = ?').bind(had, r.id).run();
        if (had && !r.had && bought) notify.send(other(side), hadNote(r));
        return json({ ok: true, had });
      }
      const f = wishFields({ ...r, hot: !!r.hot, ...b });
      if (!f.title) throw fail(400, 'title');
      // img: { type, data } — нове фото, null — прибрати, нема ключа — лишити як було
      const img = 'img' in b ? wishImg(db, b.img) : null;
      const imgName = 'img' in b ? (img?.name ?? null) : r.img;
      // Зашифровані поля телефон шле, лише коли їх змінили (шифр щоразу інший — порівняти тут не можна);
      // що саме змінилось, телефон другого покаже сам, розшифрувавши «було» і «стало»
      const changed = ['title', 'link', 'note'].some((k) => k in b) || f.price !== r.price || f.due !== (r.due || null) || imgName !== r.img;
      const was = bought && changed && !r.was
        ? JSON.stringify({ title: r.title, price: r.price, link: r.link, note: r.note, due: r.due || null, img: r.img || null })
        : r.was;
      await db.batch([
        ...(img ? [img.stmt] : []),
        db.prepare('UPDATE wishes SET title = ?, price = ?, link = ?, note = ?, hot = ?, img = ?, due = ?, was = ? WHERE id = ?')
          .bind(f.title, f.price, f.link, f.note, f.hot, imgName, f.due, was ?? null, r.id),
        ...(r.img && r.img !== imgName ? [dropImg(db, r.img)] : []),
      ]);
      return json({ ok: true, img: imgName });
    }
    // Другий прочитав пометку: прибрану автором — стерти зовсім, «Уже есть» — зняти «куплено» (зникне), зміни — забути
    if (b.ack) {
      if (r.gifted) return json({ ok: true });
      if (r.gone) await drop();
      else await db.prepare(`UPDATE wishes SET was = NULL${r.had ? ', mark = NULL' : ''} WHERE id = ?`).bind(r.id).run();
      return json({ ok: true });
    }
    // «Подарено» — бачить і автор: хотілка в нього переїжджає в «Сбылось», йому push; подароване — заодно й «куплено».
    // Подарував прибрану чи «Уже есть» — це все одно подарунок: у автора в «Сбылось». Пометки не стираємо —
    // зняв «Подарено» (помилився) — усе як було
    if ('gifted' in b) {
      const gifted = b.gifted ? (r.gifted || Date.now()) : null;
      await db.prepare("UPDATE wishes SET gifted = ?, mark = CASE WHEN ? IS NULL THEN mark ELSE 'bought' END WHERE id = ?")
        .bind(gifted, gifted, r.id).run();
      if (gifted && !r.gifted) notify.send(r.owner, giftedNote(side));
      return json({ ok: true, gifted });
    }
    const mark = WISH_MARKS.includes(b.mark) ? b.mark : null;
    // Прибрану автором уже не купить — зняв «куплено», картка зникає зовсім
    if (r.gone && !r.gifted && mark !== 'bought') { await drop(); return json({ ok: true }); }
    await db.prepare("UPDATE wishes SET mark = ?, was = CASE WHEN ? = 'bought' THEN was END WHERE id = ?").bind(mark, mark, r.id).run();
    return json({ ok: true });
  }
  if (m === 'DELETE') {
    if (r.owner !== side) throw fail(403, 'forbidden');
    // Куплене другим не зникає в нього: картка лишається з пометкою «убрала из списка», поки він її не прибере
    if (bought) {
      if (!r.gone) await db.prepare('UPDATE wishes SET gone = ? WHERE id = ?').bind(Date.now(), r.id).run();
      return json({ ok: true });
    }
    await drop();
    return json({ ok: true });
  }
  throw fail(405, 'method');
}

// ---------- Хотілка зі сторінки магазину ----------
// Телефон шле посилання (або вставлений текст, якщо сайт не віддає сторінку серверу); Worker бере сторінку,
// витягує розмітку товару (JSON-LD, og:) і текст, а ИИ складає коротку назву, ціну й подробиці.
// Людина все бачить у формі й править перед збереженням. Розбір сторінки — як у боті Fishing Log.
const SHOP_PAGE_MAX = 3_000_000;
const SHOP_IMAGE_MAX = 4_000_000;
const SHOP_TEXT_MAX = 20_000;
const SHOP_AI_TEXT = 6_000;
const SHOP_UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36';

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', ndash: '–', mdash: '—', deg: '°', times: '×', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
function unent(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}

const stripTags = (s) => unent(String(s).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// <meta property|name|itemprop=… content=…> → { ключ: значення }; перше значення перемагає
function metaTags(html) {
  const out = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const k = /(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i.exec(m[0])?.[1]?.toLowerCase();
    const v = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(m[0]);
    if (k && v && !(k in out)) out[k] = unent(v[1] ?? v[2] ?? '').trim();
  }
  return out;
}

// Перший Product із JSON-LD: назва, бренд, ціна з валютою, фото, опис
function ldProduct(html) {
  const found = [];
  const walk = (x, depth = 0) => {
    if (!x || typeof x !== 'object' || depth > 6) return;
    if (Array.isArray(x)) { x.forEach((y) => walk(y, depth + 1)); return; }
    if ([].concat(x['@type'] ?? []).some((t) => /product/i.test(String(t)))) found.push(x);
    if (x['@graph']) walk(x['@graph'], depth + 1);
  };
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { walk(JSON.parse(m[1].trim())); } catch { /* битий JSON-LD — пропускаємо */ }
  }
  const p = found[0];
  if (!p) return null;
  const offer = [].concat(p.offers ?? [])[0] ?? {};
  const inner = [].concat(offer.offers ?? [])[0] ?? {};
  const img = [].concat(p.image ?? [])[0];
  const brand = typeof p.brand === 'string' ? p.brand : p.brand?.name;
  return {
    name: p.name ? stripTags(p.name) : '',
    brand: brand ? stripTags(brand) : '',
    price: Number(offer.price ?? offer.lowPrice ?? inner.price) || 0,
    currency: String(offer.priceCurrency ?? inner.priceCurrency ?? '').toUpperCase(),
    image: typeof img === 'string' ? img : String(img?.url ?? img?.contentUrl ?? ''),
    description: p.description ? stripTags(p.description).slice(0, 1000) : '',
  };
}

// Видимий текст сторінки рядками: без скриптів, стилів і розмітки
function pageText(html) {
  const s = html.replace(/<(script|style|noscript|svg|template|iframe|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(td|th|dt)>/gi, ': ')
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d|\/dd|\/section|\/article)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return unent(s).replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim();
}

// Рядки, які варто лишити з довгої сторінки: розмір, колір, об'єм — те, що важить для подарунка
const SHOP_KEYS = /характеристик|розмір|размер|колір|цвет|об'єм|объем|объём|матеріал|материал|склад|состав|бренд|виробник|производитель|модель|ціна|цена|грн|₴/i;

// Картка товару від назви плюс рядки з ключовими словами — без меню й підвалу
function focusText(text, name, max) {
  if (text.length <= max) return text;
  const lines = text.split('\n').filter((l) => l.length > 1 && l.length < 400);
  const words = name.toLowerCase().split(/\s+/).filter((x) => x.length > 3).slice(0, 3);
  const start = Math.max(0, lines.findIndex((l) => words.length && words.every((x) => l.toLowerCase().includes(x))));
  const pick = new Set();
  for (let i = start; i < Math.min(lines.length, start + 40); i++) pick.add(i);
  lines.forEach((l, i) => { if (SHOP_KEYS.test(l)) for (let j = i - 1; j <= i + 1; j++) if (j >= 0 && j < lines.length) pick.add(j); });
  let out = '';
  for (const i of [...pick].sort((a, b) => a - b)) {
    if (out.length + lines[i].length + 1 > max) break;
    out += `${lines[i]}\n`;
  }
  return out.trim();
}

// Лише http(s) з нормальним хостом: адресу дає людина, але Worker не має ходити куди завгодно
function publicUrl(raw) {
  let u;
  try { u = new URL(String(raw ?? '').trim()); } catch { return null; }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes('.') || host === 'localhost' || host.endsWith('.local') || /^[\d.]+$/.test(host) || host.includes(':')) return null;
  return u;
}

// Тіло відповіді не більше max байт — велику сторінку чи фото обриваємо, а не тримаємо в пам'яті
async function readCapped(res, max) {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel(); return null; }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength; }
  return out;
}

async function fetchPage(u) {
  let res;
  try {
    res = await fetch(u.href, {
      headers: { 'user-agent': SHOP_UA, accept: 'text/html,application/xhtml+xml', 'accept-language': 'uk,ru;q=0.8,en;q=0.5' },
      redirect: 'follow', signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw fail(502, 'fetch');
  }
  if (!res.ok || !/html|xml|text/i.test(res.headers.get('content-type') || '')) throw fail(502, 'fetch');
  const bytes = await readCapped(res, SHOP_PAGE_MAX);
  if (!bytes) throw fail(502, 'fetch');
  // Кодування: з заголовка чи <meta charset>, інакше utf-8 (старі магазини бувають у windows-1251)
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 4096));
  const cs = (/charset=([\w-]+)/i.exec(res.headers.get('content-type') || '')?.[1]
    || /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1] || 'utf-8').toLowerCase();
  try { return new TextDecoder(cs).decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); }
}

const WISH_PROMPT = [
  'Ты заполняешь карточку в списке желаний (вишлисте) по странице интернет-магазина.',
  'Отвечай только JSON: {"title": "...", "price": число, "note": "..."}.',
  'title — коротко по-русски, как человек запишет себе в список: что это + бренд или модель, 2–6 слов.',
  'Без «купить», цены, артикула и названия магазина. Бренды и модели латиницей оставляй как есть.',
  'price — цена в гривнах целым числом; цены в гривнах на странице нет — 0.',
  'note — одной строкой то, что важно, чтобы подарить именно это: цвет, размер, объём, вариант.',
  'Бери только то, что написано на странице, ничего не выдумывай. Нечего сказать — пустая строка.',
  'Страница не про товар — title пустой.',
].join('\n');

// Голосове → текст лише на прохання людини (кнопка на голосовому): телефон сам розшифровує файл і шле звук сюди.
// Ні звук, ні текст тут не зберігаються — відповідь іде тільки тому, хто питав
const MAX_SPEECH = 8 * 1024 * 1024;
// Whisper учився на субтитрах із YouTube і на тиші чи шумі «досочиняє» їхні титри — у записі такого ніхто не казав
const PHANTOMS = [
  /субтитр[ыи]\s+(?:делал|сделал|создавал|создал|подготовил|подготовила|робив|зробив|от|by)(?=[\s.,!?…]|$)[^.!?\n]*[.!?…]*/giu,
  /(?:dima|дима)\s*torzo\S*[.!?…]*/giu,
  /редактор\s+субтитров(?:\s+[А-ЯЁA-Z]\.\s?[А-ЯЁ][а-яё]+)?[.!?…]*/giu,
  /корректор\s+[А-ЯЁA-Z]\.\s?[А-ЯЁ][а-яё]+[.!?…]*/giu,
  // Ці дві людина може сказати й сама — лише в самому кінці запису, де Whisper їх і досочиняє
  /продолжение\s+следует[.!?…]*(?=\s*$)/giu,
  /спасибо\s+за\s+просмотр[.!?…]*(?=\s*$)/giu,
  /amara\.org[^.!?\n]*[.!?…]*/giu,
  /thanks?\s+(?:you\s+)?for\s+watching[^.!?\n]*[.!?…]*/giu,
];
export const cleanSpeech = (t) => PHANTOMS.reduce((x, re) => x.replace(re, ' '), String(t || '')).replace(/\s{2,}/g, ' ').replace(/^\s*[.,!?…-]+\s*/, '').trim();
async function transcribe(req, env) {
  if (!env.AI) throw fail(503, 'ai');
  if (!/^audio\//.test(req.headers.get('content-type') || '')) throw fail(415, 'type');
  if (Number(req.headers.get('content-length')) > MAX_SPEECH) throw fail(413, 'size');
  const buf = new Uint8Array(await req.arrayBuffer());
  if (!buf.byteLength || buf.byteLength > MAX_SPEECH) throw fail(413, 'size');
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  let out;
  try {
    out = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: btoa(bin), vad_filter: true });
  } catch (e) {
    // Лише причина й розмір — ні звуку, ні тексту в журналі
    console.log('transcribe failed', buf.byteLength, String(e?.message || e).slice(0, 200));
    throw fail(502, 'ai');
  }
  return json({ text: cleanSpeech(out?.text), lang: out?.transcription_info?.language || '' });
}

/**
 * POST wish-from-url { url } або { text, url? } → { title, price, note, link, image }.
 * Помилки: fetch — сайт не віддав сторінку (застосунок просить вставити текст), empty — товару не видно, ai.
 */
async function wishFromUrl(req, env) {
  const b = await readJson(req);
  const pasted = String(b.text ?? '').trim();
  const u = b.url ? publicUrl(b.url) : null;
  if ((!u && !pasted) || pasted.length > SHOP_TEXT_MAX || (b.url && !u)) throw fail(400, 'url');
  if (!env.AI) throw fail(503, 'no-ai');
  let ld = null;
  let meta = {};
  let text;
  if (pasted) {
    text = `${u ? `Адрес: ${u.href}\n` : ''}Текст страницы (вставил человек):\n${pasted}`;
  } else {
    const html = await fetchPage(u);
    ld = ldProduct(html);
    meta = metaTags(html);
    const name = ld?.name || meta['og:title'] || '';
    const head = [
      `Адрес: ${u.href}`,
      name ? `Название товара: ${name}` : '',
      ld?.brand ? `Бренд: ${ld.brand}` : '',
      ld?.price ? `Цена: ${ld.price} ${ld.currency}` : '',
      ld?.description || meta['og:description'] ? `Описание: ${ld?.description || meta['og:description']}` : '',
    ].filter(Boolean).join('\n');
    const body = focusText(pageText(html), name, Math.max(1000, SHOP_AI_TEXT - head.length));
    if (!name && body.length < 200) throw fail(422, 'empty');
    text = `${head}\n\nТекст страницы:\n${body}`;
  }
  let r;
  try {
    r = await askAI(env, WISH_PROMPT, text.slice(0, SHOP_AI_TEXT), 300, 0.2);
  } catch {
    r = {};
  }
  const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  let title = clean(r.title, 120);
  let price = Math.round(Number(String(r.price ?? '').replace(/[^\d.,]/g, '').replace(',', '.'))) || 0;
  // Назва й ціна з розмітки товару надійніші; ціну беремо лише в гривнях
  if (ld?.price > 0 && (!ld.currency || ld.currency === 'UAH')) price = Math.round(ld.price);
  // og:title — лише коли ИИ не відповів; сказав «не товар» і розмітки товару нема — це не сторінка товару
  if (!title) title = clean(ld?.name || (r.title === undefined ? meta['og:title'] : ''), 120);
  if (!title) throw fail(r.title === undefined ? 502 : 422, r.title === undefined ? 'ai' : 'empty');
  const rawImage = ld?.image || meta['og:image'] || '';
  let image = '';
  try { if (rawImage && u) image = publicUrl(new URL(rawImage, u.href).href)?.href ?? ''; } catch { /* бита адреса фото */ }
  return json({
    title,
    price: price > 0 && price < 10_000_000 ? price : 0,
    note: clean(r.note, 300),
    link: u?.href ?? '',
    image,
  });
}

// POST wish-image { url } → саме фото товару: з магазину телефону його напряму не дадуть (CORS)
async function wishImage(req) {
  const u = publicUrl((await readJson(req)).url);
  if (!u) throw fail(400, 'url');
  let res;
  try {
    res = await fetch(u.href, { headers: { 'user-agent': SHOP_UA, accept: 'image/avif,image/webp,image/*' }, signal: AbortSignal.timeout(15000) });
  } catch {
    throw fail(502, 'fetch');
  }
  const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!res.ok || !/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) throw fail(502, 'fetch');
  const bytes = await readCapped(res, SHOP_IMAGE_MAX);
  if (!bytes) throw fail(413, 'size');
  return new Response(bytes, { headers: { 'content-type': type, 'cache-control': 'no-store' } });
}

// Лист дня: найновіший написаний у застосунку, чий час настав; «на ранок» до ранку не віддаємо.
// Нема жодного — лист із бази (заготовка)
// Лист до особливої дати цілу добу головніший за будь-який інший
async function dayLetter(db, side) {
  const now = Date.now();
  const special = await db.prepare(
    "SELECT * FROM letters WHERE dst = ? AND kind = 'date' AND at <= ? AND at > ? ORDER BY at DESC LIMIT 1",
  ).bind(side, now, now - 24 * 3600 * 1000).first();
  const r = special || await db.prepare(
    "SELECT * FROM letters WHERE dst = ? AND kind IN ('now', 'morning', 'date') AND at <= ? ORDER BY at DESC, created DESC LIMIT 1",
  ).bind(side, now).first();
  if (!r) return getDoc(db, `letter:${side}`);
  return { id: r.id, at: r.at, text: r.text, mascot: r.mascot, opened: !!r.opened, liked: !!r.liked, reply: r.reply, special: !!special, media: mediaOf(r) };
}

// Конверти: записки із заготовки, а за ними — дописані в застосунку (лише додаються в кінець,
// бо «прочитано» рахується позицією)
// Події конверта — другому push. empty: відкрила, а читати нічого (що прочитано — знає лише її телефон), — дописати;
// opened: відкрила конверт-сигнал («тяжёлый день», «скучаешь») — написати їй. Не частіше: порожній — раз на добу,
// сигнал — раз на 6 год на конверт. last: прочитала останній лист — конверт опустів, дописати; сервер сам перевіряє,
// що непрочитаного не лишилось, і на добу глушить «пустой» — щоб не прийшло вдруге про той самий конверт
const ENV_EVENT_GAP = { empty: 24 * 3600 * 1000, opened: 6 * 3600 * 1000, last: 3600 * 1000 };

const hasPush = async (db, side) => !!(await db.prepare('SELECT 1 FROM push WHERE side = ? LIMIT 1').bind(side).first());

async function envelopeEvent(db, side, id, what, notify) {
  const e = ((await getDoc(db, `envelopes:${side}`)) || []).find((x) => x.id === id);
  if (!e || (what === 'opened' && !e.signal)) throw fail(404, 'not found');
  // reaches — у другого є куди слати push; ні — застосунок не обіцяє «узнает»
  const reaches = await hasPush(db, other(side));
  // Нема підписки — і лік не заводимо: щойно підпишеться, наступне відкриття дійде
  if (!reaches) return json({ ok: true, sent: false, reaches });
  if (what === 'last') {
    // Прочитано все, що лежить, — і заготовки, і його листи (він міг якраз докласти новий)
    const notes = (await theirTemplates(db, other(side), true)).find((x) => x.id === id)?.notes || [];
    if (!notes.length || notes.some((n) => !n.read)) return json({ ok: true, sent: false, reaches });
  }
  const key = `env${what}:${side}:${id}`;
  const last = await getDoc(db, key);
  if (last && Date.now() - last < ENV_EVENT_GAP[what]) return json({ ok: true, sent: false, reaches });
  await putDoc(db, key, Date.now());
  if (what === 'last') await putDoc(db, `envempty:${side}:${id}`, Date.now());
  notify.send(other(side), what === 'empty' ? envEmptyNote(side, e) : what === 'last' ? envLastNote(side, e) : envOpenedNote(side, e));
  return json({ ok: true, sent: true, reaches });
}

async function myEnvelopes(db, side) {
  const [list, { results }, tpl] = await Promise.all([
    getDoc(db, `envelopes:${side}`),
    db.prepare("SELECT id, env, text, liked, media FROM letters WHERE dst = ? AND kind = 'env' ORDER BY created").bind(side).all(),
    tplRows(db, side),
  ]);
  return (list || []).map((e) => ({
    ...e,
    notes: [...(e.notes || []).map((n) => tplNote(n, tpl)), ...results.filter((r) => r.env === e.id)
      .map((r) => ({ id: r.id, text: r.text, liked: !!r.liked, media: mediaOf(r) }))],
  }));
}

// Вкладення до заготовленої записки: у заготовці на її місці { text, letter }, а фото/пісня — рядком kind 'tpl'.
// Позиція не зсувається («прочитано» рахується позицією). Рядка нема — лишається просто текст
async function tplRows(db, side) {
  const { results } = await db.prepare("SELECT id, liked, media FROM letters WHERE dst = ? AND kind = 'tpl'").bind(side).all();
  return new Map(results.map((r) => [r.id, r]));
}
function tplNote(n, rows) {
  if (typeof n === 'string' || !n) return n;
  const r = rows.get(n.letter);
  return r ? { id: r.id, text: n.text, liked: !!r.liked, media: mediaOf(r), tpl: true } : n.text;
}

// Його заготовлені записки в її конвертах — щоб докласти фото чи пісню: текст, вкладення, чи вже прочитано
async function theirTemplates(db, side, withOwn = false) {
  const list = (await getDoc(db, `envelopes:${other(side)}`)) || [];
  const theirMine = (await getDoc(db, `mine:${other(side)}`)) || {};
  const seen = theirMine.seen || {};
  // Коли відкрили записку: {конверт: {номер: мс}} — пише телефон того, хто відкрив (з 0.7.28); дописані — ще й letters.opened
  const at = (e, i) => Number(theirMine.seenAt?.[e]?.[i]) || null;
  const rows = await tplRows(db, other(side));
  // Його листи з «Написать» лежать після заготовок, за часом (як їх бачить вона в myEnvelopes)
  const own = !withOwn ? [] : (await db.prepare(
    "SELECT id, env, text, media, opened FROM letters WHERE src = ? AND kind = 'env' ORDER BY created",
  ).bind(side).all()).results;
  return list.map((e) => {
    const read = seen[e.id] || 0;
    const tpl = (e.notes || []).map((n, i) => {
      const v = tplNote(n, rows);
      return typeof v === 'string' ? { i, text: v, read: i < read, openedAt: i < read ? at(e.id, i) : null }
        : { i, row: v.id, text: v.text, media: v.media, read: i < read, openedAt: i < read ? at(e.id, i) : null };
    });
    const mine = own.filter((r) => r.env === e.id)
      .map((r, k) => ({ id: r.id, own: true, text: r.text, media: mediaOf(r), read: !!r.opened || tpl.length + k < read,
        openedAt: r.opened || at(e.id, tpl.length + k) }));
    return { id: e.id, notes: [...tpl, ...mine] };
  });
}

// Його лист у її конверті вже прочитано: позначка листа або місце в черзі конверта (після заготовок, за часом)
async function ownEnvRead(db, side, r) {
  if (r.opened) return true;
  const list = (await getDoc(db, `envelopes:${other(side)}`)) || [];
  const tpl = list.find((x) => x.id === r.env)?.notes?.length || 0;
  const read = (((await getDoc(db, `mine:${other(side)}`)) || {}).seen || {})[r.env] || 0;
  if (read <= tpl) return false;
  const before = await db.prepare("SELECT COUNT(*) AS n FROM letters WHERE src = ? AND kind = 'env' AND env = ? AND created < ?")
    .bind(side, r.env, r.created).first();
  return tpl + (before?.n || 0) < read;
}
// Його ще не прочитаний лист у її конверті — поправити текст, докласти чи прибрати вкладення
// Свій лист, який ще можна правити: у конверті (поки не прочитала) чи святковий (поки не відкрила)
async function ownTarget(db, side, id) {
  const row = await db.prepare("SELECT * FROM letters WHERE id = ? AND kind IN ('env', 'date') AND src = ?").bind(String(id || ''), side).first();
  if (!row) throw fail(404, 'not found');
  if (row.kind === 'date' ? row.opened : await ownEnvRead(db, side, row)) throw fail(409, 'opened');
  return { row };
}
// Докласти вкладення до вже наявного рядка (заготовка з вкладенням чи його лист у конверті)
async function appendMedia(db, row, add) {
  const old = mediaOf(row);
  if (old?.gone) throw fail(409, 'tpl');
  const list = [...mediaItems(old), ...add];
  if (list.length > MAX_ITEMS) throw fail(400, 'media');
  const media = packMedia(list);
  await db.prepare('UPDATE letters SET media = ? WHERE id = ?').bind(JSON.stringify(media), row.id).run();
  return { id: row.id, media };
}
// Прибрати одне вкладення: з його листа в конверті чи із заготовки; останнє із заготовки — записка знову просто текст
async function dropItem(db, side, files, r, k) {
  if (r.src !== side || !['env', 'tpl', 'date'].includes(r.kind)) throw fail(403, 'forbidden');
  const items = mediaItems(mediaOf(r));
  if (!Number.isInteger(k) || !items[k]) throw fail(404, 'not found');
  if (r.kind === 'tpl') {
    const list = (await getDoc(db, `envelopes:${other(side)}`)) || [];
    const i = (list.find((x) => x.id === r.env)?.notes || []).findIndex((n) => n?.letter === r.id);
    if (i < 0) throw fail(404, 'not found');
    if (items.length === 1) return tplRemove(db, side, files, r.env, i);
    await noteTarget(db, side, r.env, i);
  } else {
    await ownTarget(db, side, r.id);
    if (items.length === 1 && !r.text) throw fail(400, 'empty');
  }
  const [it] = items.splice(k, 1);
  const media = packMedia(items);
  await db.prepare('UPDATE letters SET media = ? WHERE id = ?').bind(media ? JSON.stringify(media) : null, r.id).run();
  if (it.s != null && files) await files.delete(lkey(r.id, it.f));
  return json({ ok: true, media });
}

// Куди докласти: записка ще не прочитана й без вкладення. Повертає, що записати в заготовку
async function tplTarget(db, side, envId, i) {
  const key = `envelopes:${other(side)}`;
  const list = (await getDoc(db, key)) || [];
  const e = list.find((x) => x.id === envId);
  const n = Number.isInteger(i) && i >= 0 ? e?.notes?.[i] : undefined;
  if (n == null) throw fail(400, 'tpl');
  const seen = ((await getDoc(db, `mine:${other(side)}`)) || {}).seen || {};
  if (i < (seen[envId] || 0)) throw fail(409, 'opened');
  if (typeof n === 'string') return { key, list, e, text: n, row: null };
  // Уже з вкладенням — докладаємо до того ж рядка
  const row = await db.prepare("SELECT id, media FROM letters WHERE id = ? AND kind = 'tpl' AND src = ?").bind(n.letter, side).first();
  if (!row) throw fail(409, 'tpl');
  return { key, list, e, text: n.text, row };
}
// Перший вільний номер файла в рядку (для нового — 0)
const nextF = (t) => mediaItems(t?.row ? mediaOf(t.row) : null).reduce((a, x) => (x.f != null ? Math.max(a, x.f + 1) : a), 0);
// Нові вкладення до заготовки: є рядок — доповнюємо його, нема — новий
async function tplAttach(db, side, t, i, id, add, mascot, now) {
  if (!t.row) {
    const media = packMedia(add);
    await tplInsert(db, side, t, i, id, media, mascot, now);
    return { id, media };
  }
  return appendMedia(db, t.row, add);
}
// Рядок вкладення й заготовка — одним batch: не лишиться ні рядка без записки, ні записки без рядка
async function tplInsert(db, side, t, i, id, media, mascot, now) {
  t.e.notes[i] = { text: t.text, letter: id };
  await db.batch([
    db.prepare('INSERT INTO letters (id, src, dst, kind, env, mascot, text, quote, at, created, pushed, stocked, media) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, side, other(side), 'tpl', t.e.id, mascot, '', null, now, now, 0, null, JSON.stringify(media)),
    db.prepare('UPDATE docs SET v = ?, updated = ? WHERE k = ?').bind(JSON.stringify(t.list), now, t.key),
  ]);
}
// Прибрати вкладення: записка знову просто текст; байти — з R2
async function tplRemove(db, side, files, envId, i) {
  const key = `envelopes:${other(side)}`;
  const list = (await getDoc(db, key)) || [];
  const e = list.find((x) => x.id === envId);
  const n = Number.isInteger(i) ? e?.notes?.[i] : undefined;
  if (!n || typeof n === 'string') throw fail(404, 'not found');
  const seen = ((await getDoc(db, `mine:${other(side)}`)) || {}).seen || {};
  if (i < (seen[envId] || 0)) throw fail(409, 'opened');
  const r = await db.prepare("SELECT id, media FROM letters WHERE id = ? AND kind = 'tpl' AND src = ?").bind(n.letter, side).first();
  e.notes[i] = n.text;
  await db.batch([
    db.prepare('UPDATE docs SET v = ?, updated = ? WHERE k = ?').bind(JSON.stringify(list), Date.now(), key),
    db.prepare("DELETE FROM letters WHERE id = ? AND kind = 'tpl'").bind(n.letter),
  ]);
  if (r && files && mediaOf(r)?.s != null) await files.delete(lkeys(r.id));
  return json({ ok: true });
}

// Заготовлена записка в її конверті, яку ще не прочитали (з вкладенням чи без)
async function noteTarget(db, side, envId, i) {
  const key = `envelopes:${other(side)}`;
  const list = (await getDoc(db, key)) || [];
  const e = list.find((x) => x.id === envId);
  if (!Number.isInteger(i) || i < 0 || e?.notes?.[i] == null) throw fail(404, 'not found');
  const seen = ((await getDoc(db, `mine:${other(side)}`)) || {}).seen || {};
  if (i < (seen[envId] || 0)) throw fail(409, 'opened');
  return { key, list, e };
}
// Новий текст записки; вкладення й місце в конверті лишаються
async function noteEdit(req, db, side, envId, i) {
  const text = clip((await readJson(req)).text, MAX_LETTER);
  if (!text) throw fail(400, 'text');
  const t = await noteTarget(db, side, envId, i);
  const n = t.e.notes[i];
  t.e.notes[i] = typeof n === 'string' ? text : { ...n, text };
  await db.prepare('UPDATE docs SET v = ?, updated = ? WHERE k = ?').bind(JSON.stringify(t.list), Date.now(), t.key).run();
  return json({ ok: true });
}
// Прибрати записку зовсім. Лише непрочитану: усе після неї теж не прочитане, тож «прочитано» (позиція) не збивається
async function noteDrop(db, side, files, envId, i) {
  const t = await noteTarget(db, side, envId, i);
  const [n] = t.e.notes.splice(i, 1);
  const r = typeof n === 'string' ? null
    : await db.prepare("SELECT id, media FROM letters WHERE id = ? AND kind = 'tpl' AND src = ?").bind(n.letter, side).first();
  await db.batch([
    db.prepare('UPDATE docs SET v = ?, updated = ? WHERE k = ?').bind(JSON.stringify(t.list), Date.now(), t.key),
    ...(r ? [db.prepare("DELETE FROM letters WHERE id = ? AND kind = 'tpl'").bind(r.id)] : []),
  ]);
  if (r && files && mediaOf(r)?.s != null) await files.delete(lkeys(r.id));
  return json({ ok: true });
}

// Вкладення листа: обʼєктом (не рядком JSON) — openDeep на телефоні дістане зашифроване всередині
function mediaOf(r) {
  if (!r.media) return null;
  try { return JSON.parse(r.media); } catch { return null; }
}
const MEDIA_BYTES = ['photo', 'voice', 'song'];
// Кілька вкладень: { k: 'multi', s (сума байтів, якщо є файли), items: [...] }; у файлового f — номер у R2 (0 → l-id, n → l-id-n).
// Одне вкладення лишається простим обʼєктом, як раніше
const MAX_ITEMS = 6;
const MAX_TOTAL = 60 * 1024 * 1024;
const mediaItems = (md) => (!md ? [] : md.k === 'multi' ? md.items || [] : [md.s != null ? { ...md, f: 0 } : md]);
const lkey = (id, f) => (f ? `l-${id}-${f}` : `l-${id}`);
// Усі можливі ключі листа — R2 мовчки пропускає відсутні
const lkeys = (id) => Array.from({ length: MAX_ITEMS }, (_, f) => lkey(id, f));
function packMedia(list) {
  if (!list.length) return null;
  if (list.length === 1 && !list[0].f) { const { f, ...one } = list[0]; return one; }
  const bytes = list.filter((x) => x.s != null);
  return { k: 'multi', ...(bytes.length ? { s: bytes.reduce((a, x) => a + x.s, 0) } : {}), items: list };
}
// Без байтів: одне чи список (гифки, посилання)
function linkList(m) {
  if (m == null) return null;
  const list = Array.isArray(m) ? m : [m];
  if (!list.length) return null;
  if (list.length > MAX_ITEMS) throw fail(400, 'media');
  return list.map(linkMedia);
}
const MEDIA_TYPES = { photo: /^image\/(webp|jpeg|png|gif)$/, voice: /^audio\/[\w.+-]{1,40}$/, song: /^audio\/[\w.+-]{1,40}$/ };
const VOICE_MAX_S = 75;
// Без байтів — гифка GIPHY чи посилання на пісню (зашифроване — перевіряє телефон, до шифрування й коли відкриває)
function linkMedia(m) {
  if (!m || typeof m !== 'object') return null;
  if (m.k === 'gif') {
    const gif = String(m.gif || '');
    if (!GIF_URL.test(gif)) throw fail(400, 'gif');
    const cap = clip(m.cap, 300) || null;
    return { k: 'gif', gif, cap, style: cap && MEME_FREE.test(String(m.style ?? '')) ? m.style : null, stick: stickOf(m.stick) };
  }
  if (m.k === 'link') {
    const raw = String(m.url || '').trim();
    const url = SEALED.test(raw) ? clip(raw, 500) : /^https?:\/\/\S+$/i.test(raw) ? raw.slice(0, 500) : '';
    if (!url) throw fail(400, 'link');
    return { k: 'link', url };
  }
  throw fail(400, 'media');
}
// Із байтами: опис від телефона → лише відомі поля; тип — без параметрів (audio/webm;codecs=opus → audio/webm)
function fileMedia(m, size) {
  const k = String(m?.k || '');
  const t = String(m?.t || '').split(';')[0].trim().toLowerCase();
  if (!MEDIA_BYTES.includes(k) || !MEDIA_TYPES[k].test(t)) throw fail(415, 'type');
  const out = { k, t, s: size };
  if (k === 'voice') out.d = Math.max(1, Math.min(VOICE_MAX_S, Math.round(Number(m.d)) || 1));
  if (k === 'song') out.n = clip(m.n, 1200) || null;
  if (k === 'photo') out.cap = clip(m.cap, 300) || null;
  return out;
}

async function lettersRoute(req, db, side, rest, notify, files, hard) {
  const m = req.method;

  // Лист у конверт із фото, голосом чи піснею — одним запитом, щоб байти в R2 не лишились без листа:
  // тіло — 4 байти довжини JSON (big-endian) ‖ JSON листа { env, text, mascot, cid, media { k, t, d, n, cap } } ‖ байти (RAD1)
  if (m === 'POST' && rest === 'attach') return attachLetter(req, db, side, files, hard, notify);

  // Надіслані мною — з тим, що вже сталося на тому боці
  if (m === 'GET' && rest === 'sent') {
    const { results } = await db.prepare(
      "SELECT id, kind, env, text, quote, at, created, opened, liked, reply, replied, stocked, scratched, edited, media FROM letters WHERE src = ? AND kind NOT IN ('stock', 'tpl') "
        + "AND NOT (env IS 'capsule' AND at > ?) ORDER BY created DESC LIMIT 60",
    ).bind(side, Date.now()).all();
    return json(results.map((r) => ({ ...r, opened: !!r.opened, liked: !!r.liked, media: mediaOf(r) })));
  }

  // «Наш плейлист»: пісні в листах обох. Свої — усі, отримані — лише вже відкриті (сюрприз у конверті не розкриваємо)
  if (m === 'GET' && rest === 'songs') {
    const { results } = await db.prepare(
      "SELECT id, src, kind, at, created, opened, liked, media FROM letters WHERE media IS NOT NULL "
        + "AND json_extract(media, '$.k') IN ('song', 'link', 'multi') AND kind IN ('now', 'morning', 'date', 'env', 'tpl') "
        + 'AND (src = ? OR (dst = ? AND opened IS NOT NULL)) ORDER BY created DESC LIMIT 200',
    ).bind(side, side).all();
    // Лист із кількома вкладеннями — окремий рядок на кожну пісню (у пісні-файла f каже, який файл брати)
    return json(results.flatMap((r) => {
      const md = mediaOf(r);
      return mediaItems(md).filter((x) => x.k === 'song' || x.k === 'link').map((x) => ({
        id: r.id, mine: r.src === side, kind: r.kind, at: r.kind === 'date' ? r.at : r.created,
        opened: !!r.opened, liked: !!r.liked, media: md?.gone ? { ...x, gone: md.gone } : x,
      }));
    }));
  }

  // Мій запас — лише відправнику, від найстарішого (його видадуть першим)
  if (m === 'GET' && rest === 'stock') {
    const { results } = await db.prepare(
      "SELECT id, text, mascot, created FROM letters WHERE src = ? AND kind = 'stock' ORDER BY created",
    ).bind(side).all();
    return json(results);
  }

  // «Мне»: усі отримані листи з застосунку, чий час настав
  if (m === 'GET' && rest === 'inbox') {
    const { results } = await db.prepare(
      "SELECT id, kind, text, quote, at, mascot, opened, liked, reply, scratched, edited, media FROM letters WHERE dst = ? AND at <= ? "
        + "AND kind IN ('now', 'morning', 'date') ORDER BY at DESC LIMIT 60",
    ).bind(side, Date.now()).all();
    return json(results.map((r) => ({
      id: r.id, kind: r.kind, text: r.text, quote: r.quote || null, at: r.at, mascot: r.mascot,
      opened: !!r.opened, liked: !!r.liked, reply: r.reply, reaction: r.reaction || null, scratched: r.scratched || null, edited: r.edited || null, media: mediaOf(r),
    })));
  }

  if (m === 'POST' && !rest) {
    const b = await readJson(req);
    const kind = String(b.kind || '');
    const text = clip(b.text, MAX_LETTER);
    // Вкладення (гифка, посилання) — лише в лист у конверт і святковий; з ним текст може бути порожнім
    const links = kind === 'env' || kind === 'date' ? linkList(b.media) : null;
    const media = links ? packMedia(links) : null;
    if (!LETTER_KINDS.includes(kind) || (!text && !media)) throw fail(400, 'letter');
    const now = Date.now();
    let at = now;
    // Час «на ранок» рахує телефон (його часовий пояс); сервер лише не пускає в минуле й далеко вперед
    // «Ко времени» — будь-який день наперед, як «К дате»
    if (kind === 'morning') at = Math.max(now, Math.min(now + MAX_DATE_AHEAD, Number(b.at) || now));
    if (kind === 'date') at = Math.max(now, Math.min(now + MAX_DATE_AHEAD, Number(b.at) || now));
    let envId = null;
    if (kind === 'env') {
      envId = String(b.env || '');
      const theirs = (await getDoc(db, `envelopes:${other(side)}`)) || [];
      if (!theirs.some((e) => e.id === envId)) throw fail(400, 'env');
    }
    const mascots = (await getDoc(db, 'mascots')) || {};
    const mascot = mascots[b.mascot] ? String(b.mascot) : null;
    // id від телефона (cid): повтор після втраченої відповіді віддає той самий лист — без другого листа й другого push
    const cid = typeof b.cid === 'string' && CID.test(b.cid) ? b.cid : null;
    if (cid) {
      const dup = await db.prepare('SELECT * FROM letters WHERE id = ?').bind(cid).first();
      if (dup) {
        if (dup.src !== side) throw fail(409, 'cid');
        return json({
          id: dup.id, kind: dup.kind, env: dup.env, text: dup.text, quote: dup.quote || null, at: dup.at, created: dup.created,
          opened: !!dup.opened, liked: !!dup.liked, reply: dup.reply, media: mediaOf(dup), again: true,
        });
      }
    }
    const id = cid || crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    // Гифка чи посилання до заготовленої записки в її конверті — на місце записки, без push
    if (kind === 'env' && b.tpl != null) {
      if (!media) throw fail(400, 'letter');
      const t = await tplTarget(db, side, envId, Number(b.tpl));
      const out = await tplAttach(db, side, t, Number(b.tpl), id, links, mascot, now);
      return json({ id: out.id, kind: 'tpl', env: envId, media: out.media }, 201);
    }
    if ((kind === 'env' || kind === 'date') && b.to != null) {
      if (!media) throw fail(400, 'letter');
      const { row } = await ownTarget(db, side, b.to);
      if (row.kind !== kind || (kind === 'env' && row.env !== envId)) throw fail(400, 'env');
      const out = await appendMedia(db, row, links);
      return json({ id: out.id, kind, env: row.env, media: out.media }, 201);
    }
    const stocked = kind === 'stock' ? now : null;
    // «Сейчас» — сповіщаємо одразу; «На утро» і святковий на свій час — cron, коли настане час; записки в конверт — ні.
    // Святковий «зараз» (час уже настав) — одразу, як звичайний
    const soon = kind === 'date' && at <= now + 60000;
    const later = (kind === 'morning' || (kind === 'date' && !soon)) && notify.on;
    const quote = quoteOf(b);
    // У другого гроза — «Сейчас» чекає її кінця, без push
    const held = kind === 'now' && !!await stormOf(db, other(side));
    if (held) at = HELD_AT;
    await db.prepare(
      'INSERT INTO letters (id, src, dst, kind, env, mascot, text, quote, at, created, pushed, stocked, media, quiet) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(id, side, other(side), kind, envId, mascot, text, quote, at, now, later ? null : 0, stocked, media ? JSON.stringify(media) : null, b.quiet ? 1 : null).run();
    // «🤫 Тихо» — без push зовсім: побачить у стрічці, коли сама відкриє
    if (!b.quiet && !held) {
      if (kind === 'now' && quote) notify.send(other(side), replyNote(side, quoteOn(b)));
      else if (kind === 'now' || soon) notify.send(other(side), letterNote(kind, mascots[mascot]));
    }
    return json({ id, kind, env: envId, text, quote, at, created: now, opened: false, liked: false, reply: null, media }, 201);
  }

  const [lid, sub, arg] = rest.split('/');
  const r = await db.prepare('SELECT * FROM letters WHERE id = ?').bind(lid).first();
  // Лист у запасі для отримувача ще не існує
  if (!r || (r.src !== side && r.dst !== side) || (r.kind === 'stock' && r.dst === side)) throw fail(404, 'not found');

  // Байти вкладення з R2 (зашифровані RAD1 — розшифровує телефон)
  if (m === 'GET' && sub === 'file') {
    const md = mediaOf(r);
    const f = Number(new URL(req.url).searchParams.get('f')) || 0;
    const it = mediaItems(md).find((x) => x.f === f);
    if (!md || md.gone || !it || !MEDIA_BYTES.includes(it.k) || !files) throw fail(404, 'not found');
    const obj = await files.get(lkey(r.id, f));
    if (!obj) throw fail(404, 'not found');
    return new Response(obj.body, {
      headers: { 'content-type': 'application/octet-stream', 'cache-control': 'private, max-age=31536000, immutable' },
    });
  }
  if (m === 'DELETE' && sub === 'media') return dropItem(db, side, files, r, Number(arg));
  if (sub) throw fail(404, 'not found');

  // Автор відповідає на парну реакцію другого (?pair=1) — раніше за правку тексту
  if (m === 'PUT' && r.src === side && new URL(req.url).searchParams.get('pair') === '1') {
    return json({ ok: true, paired: await pairUp(db, 'letters', r, side, notify) });
  }
  // Звичайний лист у чаті — виправити текст до доби після відправки, навіть прочитаний: у обох «изменено»
  // (ще не прийшов «Ко времени» — без позначки). Без push: виправлення — не нове повідомлення
  if (m === 'PUT' && r.src === side && (r.kind === 'now' || r.kind === 'morning')) {
    const b = await readJson(req);
    const now = Date.now();
    if (!('text' in b) || Object.keys(b).length !== 1) throw fail(400, 'edit');
    if (now - r.created > EDIT_MS) throw fail(409, 'late');
    const text = clip(b.text, MAX_LETTER);
    if (!text && !mediaOf(r)) throw fail(400, 'letter');
    const edited = r.at <= now ? now : null;
    await db.prepare('UPDATE letters SET text = ?, edited = ? WHERE id = ?').bind(text, edited, r.id).run();
    return json({ ok: true, edited });
  }
  // Відправник править текст свого листа в конверті чи святкового, поки його не відкрили; вкладення й місце лишаються.
  // at — новий час святкового, лише поки він ще не прийшов (уже в її чаті — 409 arrived)
  if (m === 'PUT' && r.src === side) {
    const { row } = await ownTarget(db, side, r.id);
    const b = await readJson(req);
    const now = Date.now();
    if ('at' in b) {
      if (row.kind !== 'date') throw fail(400, 'at');
      if (row.at <= now) throw fail(409, 'arrived');
    }
    if ('text' in b) {
      const text = clip(b.text, MAX_LETTER);
      if (!text && !mediaOf(row)) throw fail(400, 'letter');
      await db.prepare('UPDATE letters SET text = ? WHERE id = ?').bind(text, row.id).run();
    }
    if ('at' in b) {
      // Як у POST: «зараз» — push одразу, на свій час — cron (pushed NULL)
      const at = Math.max(now, Math.min(now + MAX_DATE_AHEAD, Number(b.at) || now));
      const soon = at <= now + 60000;
      const later = !soon && notify.on;
      await db.prepare('UPDATE letters SET at = ?, pushed = ? WHERE id = ?').bind(soon ? now : at, later ? null : 0, row.id).run();
      if (soon && !row.quiet) notify.send(other(side), letterNote('date', ((await getDoc(db, 'mascots')) || {})[row.mascot]));
      return json({ ok: true, at: soon ? now : at });
    }
    return json({ ok: true });
  }

  // Отримувач: відкрив, ❤️, відповідь. Автор — лише відповісти на парну реакцію ({ pair: true })
  if (m === 'PUT') {
    const b = await readJson(req);
    if (r.dst !== side) throw fail(403, 'forbidden');
    // Лише поля із запиту: «відкрив» і ❤️ можуть летіти одночасно, і старе прочитане не має затерти нове
    const sets = [];
    const args = [];
    if (b.opened) { sets.push('opened = COALESCE(opened, ?)'); args.push(Date.now()); }
    // Стерла стирашку — лише перший раз і без push (відправник побачить у чаті)
    if (b.scratched) { sets.push('scratched = COALESCE(scratched, ?)'); args.push(Date.now()); }
    if ('liked' in b) { sets.push('liked = ?'); args.push(b.liked ? 1 : 0); }
    if ('reaction' in b) {
      if (b.reaction !== null && !REACTIONS.includes(b.reaction)) throw fail(400, 'reaction');
      sets.push('reaction = ?');
      args.push(b.reaction);
      if (b.reaction !== (r.reaction ?? null)) {
        sets.push('paired = NULL');
        if (PAIRED.includes(b.reaction)) notify.send(r.src, pairAskNote(side, b.reaction));
      }
    }
    // ❤️ — відправнику push, але раз на лист: зняла й поставила знову — без повтору
    if (b.liked && !r.liked && !(await getDoc(db, `likepush:${r.id}`))) {
      await putDoc(db, `likepush:${r.id}`, Date.now());
      notify.send(r.src, likeNote(side, r.kind));
    }
    if ('reply' in b) {
      const reply = clip(b.reply, MAX_LETTER) || null;
      sets.push('reply = ?', 'replied = ?');
      args.push(reply, reply ? Date.now() : null);
      // Відповідь — значить, лист прочитано
      if (reply && !b.opened) { sets.push('opened = COALESCE(opened, ?)'); args.push(Date.now()); }
      if (reply && reply !== r.reply) notify.send(r.src, replyNote(side, 'letter'));
    }
    if (sets.length) await db.prepare(`UPDATE letters SET ${sets.join(', ')} WHERE id = ?`).bind(...args, r.id).run();
    return json({ ok: true });
  }

  // Відправник забирає лист, поки його не відкрили
  if (m === 'DELETE') {
    if (r.src !== side) throw fail(403, 'forbidden');
    if (r.opened || (r.kind === 'env' && await ownEnvRead(db, side, r))) throw fail(409, 'opened');
    await db.prepare('DELETE FROM letters WHERE id = ?').bind(r.id).run();
    if (files && mediaOf(r)?.s != null) await files.delete(lkeys(r.id));
    return json({ ok: true });
  }

  throw fail(405, 'method');
}

async function attachLetter(req, db, side, files, hard, notify) {
  if (!files) throw fail(503, 'files');
  const len = Number(req.headers.get('content-length'));
  if (len > MAX_TOTAL + MAX_JSON) throw fail(413, 'size');
  const buf = new Uint8Array(await req.arrayBuffer());
  const head = buf.byteLength >= 4 ? new DataView(buf.buffer, buf.byteOffset, 4).getUint32(0) : 0;
  if (!head || head > MAX_JSON || 4 + head >= buf.byteLength) throw fail(400, 'body');
  let b;
  try { b = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + head))); } catch { throw fail(400, 'body'); }
  const bytes = buf.subarray(4 + head);
  if (bytes.byteLength > MAX_TOTAL) throw fail(413, 'size');
  // Опис — список (новий телефон: у файлового len — скільки його байтів підряд у тілі) чи один обʼєкт (старий)
  const raw = Array.isArray(b.media) ? b.media : [b.media];
  if (!raw.length || raw.length > MAX_ITEMS) throw fail(400, 'media');
  const single = !Array.isArray(b.media);
  let pos = 0;
  const parts = [];
  const add = raw.map((m) => {
    if (!MEDIA_BYTES.includes(String(m?.k || ''))) return linkMedia(m);
    const n = single ? bytes.byteLength : Number(m.len);
    if (!Number.isInteger(n) || n <= 0 || n > MAX_FILE || pos + n > bytes.byteLength) throw fail(413, 'size');
    parts.push(bytes.subarray(pos, pos + n));
    pos += n;
    return fileMedia(m, n);
  });
  if (pos !== bytes.byteLength || !parts.length) throw fail(400, 'body');
  // Святковий (kind 'date') — без конверта, на свій час, як звичайний святковий; інакше — у конверт
  const festive = b.kind === 'date';
  const envId = festive ? null : String(b.env || '');
  if (!festive) {
    const theirs = (await getDoc(db, `envelopes:${other(side)}`)) || [];
    if (!theirs.some((e) => e.id === envId)) throw fail(400, 'env');
  }
  const cid = typeof b.cid === 'string' && CID.test(b.cid) ? b.cid : null;
  if (cid) {
    const dup = await db.prepare('SELECT * FROM letters WHERE id = ?').bind(cid).first();
    if (dup) {
      if (dup.src !== side) throw fail(409, 'cid');
      return json({ id: dup.id, kind: dup.kind, env: dup.env, text: dup.text, created: dup.created, opened: !!dup.opened, liked: !!dup.liked, media: mediaOf(dup), again: true });
    }
  }
  // До заготовленої записки в її конверті: ще не прочитана й без вкладення — перевіряємо до квоти й R2
  const tpl = !festive && b.tpl != null ? await tplTarget(db, side, envId, Number(b.tpl)) : null;
  const own = !tpl && b.to != null ? await ownTarget(db, side, b.to) : null;
  if (own && (own.row.kind !== (festive ? 'date' : 'env') || (!festive && own.row.env !== envId))) throw fail(400, 'env');
  const target = tpl || own;
  // Більше MAX_ITEMS — відмова ще до R2, щоб не лишити файлів без листа
  if (target?.row && mediaItems(mediaOf(target.row)).length + add.length > MAX_ITEMS) throw fail(400, 'media');
  // Квота доби й межа сховища — уже знаючи, що це не повтор
  const quota = await fileQuota(db, side, bytes.byteLength, hard);
  // Номери файлів у R2: до заготовки з вкладенням — після вже покладених
  let f = nextF(target);
  for (const m of add) if (m.s != null) m.f = f++;
  const mascots = (await getDoc(db, 'mascots')) || {};
  const mascot = mascots[b.mascot] ? String(b.mascot) : null;
  const text = clip(b.text, MAX_LETTER);
  const id = cid || crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  const now = Date.now();
  const kind = festive ? 'date' : 'env';
  const at = festive ? Math.max(now, Math.min(now + MAX_DATE_AHEAD, Number(b.at) || now)) : now;
  // Як у POST: святковий «зараз» — push одразу, на свій час — cron; у конверт — без push
  const soon = festive && at <= now + 60000;
  const later = festive && !soon && notify.on;
  await quota.take(bytes.byteLength);
  // Спершу байти, потім рядок: обірвалось між ними — лишиться файл без листа, але лише в цьому рідкісному разі
  // й під тим самим id (повтор із тим самим cid його перезапише)
  const rowId = target?.row ? target.row.id : id;
  const fs = add.filter((m) => m.s != null);
  await Promise.all(fs.map((m, k) => files.put(lkey(rowId, m.f), parts[k])));
  if (tpl) {
    const out = await tplAttach(db, side, tpl, Number(b.tpl), id, add, mascot, now);
    return json({ id: out.id, kind: 'tpl', env: envId, media: out.media }, 201);
  }
  if (own) {
    const out = await appendMedia(db, own.row, add);
    return json({ id: out.id, kind: own.row.kind, env: own.row.env, media: out.media }, 201);
  }
  const media = packMedia(add);
  await db.prepare(
    'INSERT INTO letters (id, src, dst, kind, env, mascot, text, quote, at, created, pushed, stocked, media, quiet) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).bind(id, side, other(side), kind, envId, mascot, text, null, at, now, later ? null : 0, null, JSON.stringify(media), b.quiet ? 1 : null).run();
  if (soon && !b.quiet) notify.send(other(side), letterNote(kind, mascots[mascot]));
  return json({ id, kind, env: envId, text, quote: null, at, created: now, opened: false, liked: false, reply: null, media }, 201);
}

// Мемчики другого, що прийшли під час моєї грози, не видно до її кінця: межа — початок грози
const stormCut = async (db, side) => (await stormOf(db, side)) || Number.MAX_SAFE_INTEGER;

async function listMemes(db, side, limit = 300) {
  const { results } = await db.prepare(
    'SELECT * FROM memes WHERE src = ? OR (dst = ? AND created < ?) ORDER BY created DESC LIMIT ?',
  ).bind(side, side, await stormCut(db, side), limit).all();
  return results.map((r) => view(r, side));
}

// Стрічка «Письма» сторінками: отримані листи, мої листи й мемчики одним зрізом за часом показу (як їх ставить чат).
// before — віддати старіше за цей час (нема — найсвіжіше). Межа сторінки — horizon: усе, що не старіше за неї,
// уже тут (і рівне їй теж), тож наступна сторінка — before=horizon без дублів і пропусків; more — чи є старіше
const FEED_PAGE = 40;
// Ідеї від ШІ, відмічені ❤️ одним заходом, — один рядок у чаті й один push: пачка, поки між сусідніми менше AI_BATCH
const AI_BATCH = 30 * 60000;
// «🔔 Звоночек» поспіль від того самого — один рядок із лічильником
const BELL_EVERY = 60000;
// Відповісти на дзвоночок можна пів години
const BELL_ANSWER_MS = 30 * 60000;
const BELL_BATCH = 10 * 60000;
function bellBatches(rows) {
  const out = [];
  const last = {};
  for (const r of rows) {
    if (r.kind !== 'bell') { out.push(r); continue; }
    const g = last[r.side];
    if (g && g.first - r.t < BELL_BATCH) {
      g.count += 1;
      g.first = r.t;
      continue;
    }
    last[r.side] = { ...r, count: 1, first: r.t };
    out.push(last[r.side]);
  }
  return out;
}
function aiBatches(rows) {
  const out = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (last && last.first - r.t < AI_BATCH) {
      last.titles.push(r.title);
      last.first = r.t;
    } else out.push({ kind: 'plans', id: r.id, titles: [r.title], first: r.t, t: r.t });
  }
  return out;
}
async function feedPage(db, side, url) {
  const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
  const n = Math.min(100, Math.max(10, Number(url.searchParams.get('limit')) || FEED_PAGE));
  const take = n + 1;
  const sentAt = "CASE WHEN kind = 'env' THEN created ELSE at END";
  const berryOk = url.searchParams.get('berry') === '1';
  // Стан ігор і барабана — одним запитом поруч із рядками, а не ланцюжком після них
  const docsP = getDocs(db, ['plan-invite', 'plan-spin', ...['same', 'hot', 'berry'].flatMap((k) => [k, ...SIDES.map((x) => `${k}:${x}`)])]);
  const [docs, spinIdea, duels, inbox, sent, memes, news, marks, gifted, aiIdeas] = await Promise.all([
    docsP,
    docsP.then(({ 'plan-spin': spin }) => (spin?.at && spin.at < before ? db.prepare('SELECT title FROM ideas WHERE id = ?').bind(spin.id).first() : null)),
    activeDuels(db).then((games) => Promise.all(Object.values(games).map(async (duel) => [duel, await duelMoves(db, duel.id)]))),
    db.prepare('SELECT id, kind, text, quote, at, mascot, opened, liked, reply, reaction, paired, scratched, edited, media, quiet, at AS t FROM letters '
      + "WHERE dst = ? AND at <= ? AND at < ? AND kind IN ('now', 'morning', 'date') "
      + 'ORDER BY at DESC LIMIT ?').bind(side, Date.now(), before, take).all(),
    db.prepare(`SELECT id, kind, env, text, quote, at, created, opened, liked, reply, replied, reaction, paired, stocked, scratched, edited, media, ${sentAt} AS t `
      + `FROM letters WHERE src = ? AND kind NOT IN ('stock', 'tpl') AND NOT (env IS 'capsule' AND at > ?) AND ${sentAt} < ? ORDER BY t DESC LIMIT ?`)
      .bind(side, Date.now(), before, take).all(),
    stormCut(db, side).then((cut) => db.prepare('SELECT *, created AS t FROM memes WHERE (src = ? OR (dst = ? AND created < ?)) AND created < ? ORDER BY created DESC LIMIT ?')
      .bind(side, side, cut, before, take).all()),
    // Новини в чаті: другий додав хотілку чи план (ідеї від ШІ — не новина)
    db.prepare("SELECT 'wish' AS kind, id, title, NULL AS cat, created AS t FROM wishes WHERE owner = ? AND gone IS NULL AND created < ? "
      + "UNION ALL SELECT 'plan' AS kind, id, title, cat, created AS t FROM ideas WHERE author = ? AND ai = 0 AND created < ? AND id NOT LIKE 'film%' "
      + 'ORDER BY t DESC LIMIT ?').bind(other(side), before, other(side), before, take).all(),
    // «Я в порядке» і «Как ты?» обох — рядками в чаті
    db.prepare('SELECT kind, id, side, mood, at AS t FROM marks WHERE at < ? ORDER BY at DESC LIMIT ?').bind(before, take).all(),
    // «Подарено»: обом — хто подарив і що
    db.prepare("SELECT 'gifted' AS kind, id, title, owner AS whose, gifted AS t FROM wishes WHERE gifted IS NOT NULL AND gifted < ? ORDER BY gifted DESC LIMIT ?")
      .bind(before, take).all(),
    db.prepare('SELECT id, title, created AS t FROM ideas WHERE author = ? AND ai = 1 AND created < ? ORDER BY created DESC LIMIT ?')
      .bind(other(side), before, take * 4).all(),
  ]);
  if (!berryOk) marks.results = marks.results.filter((r) => r.kind !== 'berry');
  // Рядки дзвінків — лише новій Радовалці (стара показала б їх як невідому новину)
  if (url.searchParams.get('call') !== '1') marks.results = marks.results.filter((r) => r.kind !== 'call');
  // Білети «🎫 Лотерея желаний» — лише новій Радовалці
  if (url.searchParams.get('ticket') !== '1') marks.results = marks.results.filter((r) => r.kind !== 'ticket');
  // «🔐 Сейф» — лише новій Радовалці
  if (url.searchParams.get('safe') !== '1') marks.results = marks.results.filter((r) => r.kind !== 'safe');
  // «☂️ Зонтик» — лише новій Радовалці
  if (url.searchParams.get('umb') !== '1') marks.results = marks.results.filter((r) => r.kind !== 'umbrella');
  // «🔮 Таро» — лише новій Радовалці
  const tarotV = Number(url.searchParams.get('tarot')) || 0;
  {
    const today = kyivDay();
    marks.results = marks.results.filter((r) => {
      if (r.kind !== 'tday') return true;
      if (tarotV < 4) return false;
      const m = JSON.parse(r.mood);
      return m.date === today && (r.side === side || !!m.opened);
    });
  }
  if (!tarotV) marks.results = marks.results.filter((r) => r.kind !== 'tarot');
  else if (tarotV < 3) {
    marks.results = marks.results.filter((r) => {
      if (r.kind !== 'tarot') return true;
      const t = JSON.parse(r.mood);
      return t.spread !== 'each' && (tarotV >= 2 || t.level !== 'classic');
    });
  }
  // Колесо в чаті: запрошення від другого (поки чекає) і останнє обертання — в обох
  const wheel = [];
  const inv = inviteToday(docs['plan-invite']);
  if (inv && inv.by === other(side) && inv.at < before) wheel.push({ kind: 'invite', id: `i${inv.at}`, title: '', t: inv.at });
  // Ігри, що тривають (по одній кожного виду), — рядок там, де був останній хід; дограна — рядок marks kind duel
  for (const [duel, moves] of duels) {
    const st = gameState(duel, moves);
    const t = Math.max(duel.at, st.last);
    if (t < before) wheel.push({ id: `d${duel.id}`, duel: gameView(duel, st, side), t });
  }
  // «💞 Совпадёт?», що триває, — рядок там, де була остання відповідь; дограний — рядок marks kind same
  const { same } = docs;
  if (same?.id) {
    const ans = answersIn(docs, 'same', same.id);
    const t = Math.max(same.at, ...Object.values(ans).map((a) => a.at));
    if (t < before) wheel.push({ id: `m${same.id}`, same: sameView(same, ans, side), t });
  }
  // «🔥 Совпадёт?» для двох: у стрічці лише стан, без текстів питань
  const { hot } = docs;
  if (hot?.id) {
    const ans = answersIn(docs, 'hot', hot.id);
    const t = Math.max(hot.at, ...Object.values(ans).map((a) => a.at));
    if (t < before) wheel.push({ id: `x${hot.id}`, hot: hotView(hot, ans, side), t });
  }
  // «🍓 Клубничка», що триває: лише чий поступ, без питань
  const berry = berryOk ? docs.berry : null;
  if (berry?.id) {
    const ans = answersIn(docs, 'berry', berry.id);
    const t = Math.max(berry.at, ...Object.values(ans).map((a) => a.at || 0));
    if (t < before) wheel.push({ id: `b${berry.id}`, berry: berryLive(berry, ans, side), t });
  }
  const spin = docs['plan-spin'];
  if (spinIdea) wheel.push({ kind: 'spin', id: `s${spin.at}`, title: spinIdea.title, t: spin.at });
  const wishes = marks.results.some((r) => r.kind === 'duel' || r.kind === 'gwish') ? await gwishes(db) : new Map();
  const parts = [['in', inbox.results], ['out', sent.results], ['meme', memes.results], ['news', [...news.results, ...aiBatches(aiIdeas.results), ...bellBatches(marks.results), ...gifted.results, ...wheel]]];
  const all = parts.flatMap(([s, rows]) => rows.map((r) => ({ s, r }))).sort((a, b) => b.r.t - a.r.t);
  let page = all;
  let horizon = 0;
  let more = false;
  if (all.length > n) {
    horizon = all[n - 1].r.t;
    page = all.filter((x) => x.r.t >= horizon);
    more = true;
  }
  const of = (s) => page.filter((x) => x.s === s).map((x) => x.r);
  return {
    inbox: of('in').map((r) => ({
      id: r.id, kind: r.kind, text: r.text, quote: r.quote || null, at: r.at, mascot: r.mascot,
      opened: !!r.opened, liked: !!r.liked, reply: r.reply, reaction: r.reaction || null, paired: r.paired || null, scratched: r.scratched || null, edited: r.edited || null, media: mediaOf(r),
      // «🤫 Тихо» — у неї і в застосунку без вібрації від смайла
      ...(r.quiet ? { quiet: true } : {}),
    })),
    sent: of('out').map(({ t, ...r }) => ({ ...r, opened: !!r.opened, liked: !!r.liked, media: mediaOf(r) })),
    memes: of('meme').map((r) => view(r, side)),
    news: of('news').map((r) => (r.duel ? { kind: 'duel', id: r.id, duel: r.duel, at: r.t }
      : r.same ? { kind: 'same', id: r.id, same: r.same, at: r.t }
      : r.hot ? { kind: 'hot', id: r.id, hot: r.hot, at: r.t }
      : r.berry ? { kind: 'berry', id: r.id, berry: r.berry, at: r.t }
      // Дограна «Клубничка» — лише рахунок (сирий mood з відповідями далі не йде)
      : r.kind === 'berry' ? { kind: 'berry', id: r.id, berry: berryEnd({ ...JSON.parse(r.mood), at: r.t }, side), at: r.t }
      // Дограна — лише збіги (mood рядка далі не йде: гілка нижче віддала б його сирим)
      : r.kind === 'hot' ? { kind: 'hot', id: r.id, hot: hotView({ ...JSON.parse(r.mood), at: r.t }, null, side), at: r.t }
      : r.kind === 'same' ? { kind: 'same', id: r.id, same: sameMarkView(r, side), at: r.t }
      : r.kind === 'duel' ? { kind: 'duel', id: r.id, duel: withGwish(duelMarkView({ ...r, at: r.t }, side), wishes, side), at: r.t }
      // Білет — без розкладу клітинок, яких той, хто стирає, ще не бачив
      : r.kind === 'ticket' ? { kind: 'ticket', id: r.id, ticket: ticketView(JSON.parse(r.mood), r.side, side), at: r.t }
      // Сейф — без коду, поки той, хто ламає, його не відкрив (mood рядка далі не йде)
      : r.kind === 'safe' ? { kind: 'safe', id: r.id, safe: safeView(JSON.parse(r.mood), r.side, side), at: r.t }
      // Таро — без колоди: лише відкриті карти (mood рядка далі не йде)
      : r.kind === 'tarot' ? { kind: 'tarot', id: r.id, tarot: tarotView(JSON.parse(r.mood), r.side, side), at: r.t }
      : r.kind === 'tday' ? { kind: 'tday', ...tdayView(JSON.parse(r.mood), r.side, side, r.id), at: r.t }
      : r.kind === 'gwish' ? { kind: 'gwish', id: r.id, game: JSON.parse(r.mood).game, wish: gwishView(wishes.get(JSON.parse(r.mood).game), side), at: r.t }
      : r.titles
      ? { kind: r.kind, id: r.id, titles: [...r.titles].reverse(), at: r.t }
      : r.side
      ? { kind: r.kind, id: r.id, mine: r.side === side, mood: r.mood || null, at: r.t, ...(r.count > 1 ? { count: r.count } : {}) }
      : r.whose ? { kind: r.kind, id: r.id, title: r.title, mine: r.whose !== side, at: r.t }
      : { kind: r.kind, id: r.id, title: r.title, at: r.t, ...(r.cat === 'love' ? { love: true } : {}) })),
    more,
    horizon,
  };
}

// Автор відповідає на парну реакцію: лише раз (повторний тап — те саме), другому — «Дзынь!»
async function pairUp(db, table, row, side, notify) {
  if (!PAIRED.includes(row.reaction)) throw fail(409, 'pair');
  if (row.paired) return row.paired;
  const at = Date.now();
  const res = await db.prepare(`UPDATE ${table} SET paired = ? WHERE id = ? AND paired IS NULL AND reaction = ?`).bind(at, row.id, row.reaction).run();
  if (!res.meta?.changes) throw fail(409, 'pair');
  notify.send(other(side), pairNote(side, row.reaction));
  return at;
}
// «Чокнуться» наживо: кожен телефон шле «я тут, тримаю» у свій clink:<side>; разом довше за HOLD — пара склалась.
// Час — лише серверний; hitIn — за скільки мс дзенькнути, щоб в обох збіглось. Push не треба: обоє на екрані
const CLINK = ['🥂', '🍷', '☕'];
const CLINK_FRESH = 3500;
const CLINK_HOLD = 1300;
const CLINK_LEAD = 900;
const clinkLive = (d, now, ms = CLINK_FRESH) => (d?.key && now - d.at < ms ? d : null);
const clinkCall = (d) => {
  const c = clinkLive(d, Date.now(), 6000);
  return c && c.here ? { key: c.key, glyph: c.glyph, at: c.since } : null;
};
async function clinkBeat(db, side, b) {
  const [, kind, id] = /^([lm]):([\w-]{1,64})$/.exec(String(b.key || '')) || [];
  if (!kind) throw fail(400, 'key');
  const table = kind === 'l' ? 'letters' : 'memes';
  const now = Date.now();
  const mineKey = `clink:${side}`;
  if (b.off) { await putDoc(db, mineKey, { at: 0 }); return { ok: true }; }
  const [row, prev, theirs] = await Promise.all([
    db.prepare(`SELECT id, reaction, paired FROM ${table} WHERE id = ?`).bind(id).first(),
    getDoc(db, mineKey),
    getDoc(db, `clink:${other(side)}`),
  ]);
  if (!row) throw fail(404, 'not found');
  if (!CLINK.includes(row.reaction)) throw fail(409, 'pair');
  if (row.paired) return { paired: row.paired, hitIn: Math.max(0, row.paired + CLINK_LEAD - now) };
  const was = prev?.key === b.key ? clinkLive(prev, now) : null;
  const me = { key: b.key, glyph: row.reaction, at: now, since: was?.since || now, here: !b.saw, on: b.on ? was?.on || now : 0 };
  await putDoc(db, mineKey, me);
  // Плашку побачив, але ще не відкрив — він не «бʼється», тож памʼятаємо довше
  const live = theirs?.key === b.key ? clinkLive(theirs, now, theirs.here ? CLINK_FRESH : 20000) : null;
  const them = { here: !!live?.here, saw: !!live, on: !!live?.on };
  if (!me.on || !live?.on || now - Math.max(me.on, live.on) < CLINK_HOLD) return { them };
  // Обидва телефони можуть прийти сюди водночас: час пари ставить перший, другий бере його ж
  await db.prepare(`UPDATE ${table} SET paired = ? WHERE id = ? AND paired IS NULL AND reaction = ?`).bind(now, id, row.reaction).run();
  const paired = await db.prepare(`SELECT paired FROM ${table} WHERE id = ?`).bind(id).first('paired');
  if (!paired) throw fail(409, 'pair');
  await bumpPulse(db, SIDES);
  return { them, paired, hitIn: Math.max(0, paired + CLINK_LEAD - now) };
}
// Для телефона: mine — «я надіслав», без внутрішніх src/dst/img
function view(r, side) {
  return {
    id: r.id, mine: r.src === side, url: r.url || null, caption: r.caption, style: r.style || null, quote: r.quote || null,
    created: r.created, reaction: r.reaction, paired: r.paired || null,
    reply: r.reply || null, replied: r.replied || null, gone: r.gone || null, stick: r.stick || null, mascot: r.mascot || null,
    wrap: r.wrap || null, solved: r.solved || null, duo: r.duo ? 1 : null,
    ...(r.file ? { file: JSON.parse(r.file) } : {}),
  };
}

// Мемчики: повод і повзунки → 8 підписів (bestCaptions лишає 5) або 6 англійських запитів для GIF
// Що на фото — коротко словами, щоб підпис був саме про нього; підписи далі пише AI_MODEL.
// Llama 4 Scout: із чотирьох (замір 18.11) точно бачить деталі, ~4,5 с; mistral швидша, але вигадує; gemma акаунту недоступна
const VISION_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const MAX_VISION_B64 = 400_000;
async function describePhoto(env, b64, type) {
  const ask = 'Опиши фото для автора подписи: кто или что на нём, что делает, выражение, одна смешная или трогательная деталь. '
    + '1–2 коротких предложения по-русски, без вступлений.';
  try {
    const out = await aiRun(env, VISION_MODEL, {
      messages: [{ role: 'user', content: [{ type: 'text', text: ask }, { type: 'image_url', image_url: { url: `data:${type};base64,${b64}` } }] }],
      max_tokens: 160,
    });
    return replyText(out).replace(/\s+/g, ' ').trim().slice(0, 300);
  } catch {
    // Не роздивилась — підписи однаково будуть, просто загальніші
    return '';
  }
}

// Рід автора й отримувача — останнім рядком запиту: на початку довгої інструкції Qwen його часом губила
// («Готова…» в його підписі). Без прикладів слів: приклад «я написал» модель вставляла дослівно
const genderRule = (he) => (he
  ? 'Род: пишет мужчина. О себе — только мужской род, к ней — только женский. Перед ответом проверь род каждого слова о себе.'
  : 'Род: пишет женщина. О себе — только женский род, к нему — только мужской. Перед ответом проверь род каждого слова о себе.');

// Пристрасть (флірт, «секси»): натяки й бажання, але без грубих і відвертих слів — інакше модель або відмовляє, або пошлить
const passionTone = (p) => (p < 10 ? ''
  : p < 70 ? 'Флирт — обязательно в каждом варианте: заигрывай, сделай комплимент, намекни на поцелуи и объятия, '
      + 'лёгкая провокация. Без грубых и откровенных слов. '
    : 'Страсть — обязательно в каждом варианте: желание, нетерпение, «хочу к тебе», поцелуи, чувственные намёки. '
      + 'Красиво, без грубых и откровенных слов и без анатомии. ');

async function memeIdeas(req, env, side) {
  if (!env.AI) throw fail(503, 'ai');
  // Зменшене фото для моделі із зором — 60–80 КБ base64, більше за звичайний ліміт JSON
  const b = await readJson(req, MAX_VISION_B64 + 8192);
  // Лише опис фото — телефон питає один раз, коли відкрився редактор, і далі шле його замість фото
  if (b.kind === 'photo-desc') {
    const img = String(b.image || '');
    const ok = img && img.length <= MAX_VISION_B64 && /^[A-Za-z0-9+/]+=*$/.test(img);
    return json({ desc: ok ? await describePhoto(env, img, MEME_TYPES.test(String(b.type || '')) ? String(b.type) : 'image/jpeg') : '' });
  }
  const level = (v) => Math.max(0, Math.min(100, Number(v) || 0));
  const situation = String(b.situation || '').trim().slice(0, 200) || 'просто так, порадовать';
  const funny = level(b.funny);
  const bold = level(b.bold);

  let system;
  let user;
  // Пошук гифки своїми словами: російською GIPHY шукає слабко — ті самі слова як 3 англійські запити
  if (b.kind === 'gif-words') {
    system = 'You turn a short Russian description of a GIF into GIPHY search queries. '
      + 'GIPHY works best with short, concrete, visual English queries: an emotion or action plus a subject. '
      + 'Keep the meaning of the words exactly; vary only the wording and the angle. '
      + 'Reply ONLY with JSON {"queries": [{"label": "...", "q": "..."}, …3 items]}: "q" — English, 2-4 words; '
      + '"label" — the same in Russian, 1-3 words. Nothing explicit.';
    user = `Words: ${situation}`;
  } else if (b.kind === 'gif') {
    system = 'You pick GIPHY search queries for a loving couple who live apart for a while and send each other GIFs. '
      + 'GIPHY works best with short, concrete, visual English queries: an emotion or action plus a subject '
      + '(e.g. "couple cuddle", "forehead kiss", "happy dance minions", "long distance love"). '
      + 'Reply ONLY with JSON {"queries": [{"label": "...", "q": "..."}, …6 items]}: '
      + '"q" — the English query, 2-4 words; "label" — the same idea in natural Russian, 1-3 words, for a button. '
      + 'Make the six different from each other: different emotions, subjects and angles of the situation. '
      + 'No politics, no war, no violence, nothing explicit.';
    user = `Situation (Russian): ${situation}. Mood: ${funny}% funny (0 = cute), ${bold}% cheeky (0 = tender). `
      + (level(b.passion) >= 70
        ? 'Passion: every query is romantic desire — kisses, "come here", longing to be together; people and cartoons are fine. '
        : level(b.passion) >= 10 ? 'Flirt: every query is playful flirting — winks, blown kisses, seductive looks. ' : '')
      + 'Subjects: mostly people — couples, movie and TV moments, cartoons and reaction memes; at most one may be an animal.';
  } else {
    // Фото — бачить модель із зором; її опис іде разом зі словами людини
    const img = String(b.image || '');
    const seen = img && img.length <= MAX_VISION_B64 && /^[A-Za-z0-9+/]+=*$/.test(img)
      ? await describePhoto(env, img, MEME_TYPES.test(String(b.type || '')) ? String(b.type) : 'image/jpeg')
      : '';
    const desc = [seen, String(b.desc || '').trim()].filter(Boolean).join('. ').slice(0, 400);
    // Підпис не переказує фото (його й так видно), а чіпляється за деталь; заборонені шаблони — ними модель
    // закривала все: «Пес тебя ждёт», «Шапка на собаке, мысль о тебе» (замір 18.11)
    system = 'Ты остроумный автор подписей к мемам и открыткам. Пара: муж надолго уехал далеко, жена ждёт дома. '
      + 'Один отправляет другому картинку, фото или гифку с подписью — её приносит их питомец. Подпись — от лица отправителя, '
      + 'обращение к любимому человеку на «ты». '
      + 'НЕ описывай картинку — получатель её видит. Зацепись за одну деталь и сделай из неё шутку, признание или намёк. '
      + 'Используй разные ходы: реплика того, кто на картинке; сравнение с собой или с вами двумя; неожиданный вывод из детали; '
      + 'что сделаешь при встрече; вопрос с подвохом. '
      + 'Запрещены шаблоны: «ждёт тебя», «скучает», «думаю о тебе», «шлёт привет», «приветствует», «люблю тебя» в лоб. '
      + 'Без политики, войны, хэштегов, грубых и откровенных слов. Никогда не используй слова «мама», «папа». '
      + 'Ответь ТОЛЬКО JSON {"captions": [8 разных подписей]}.';
    user = (side === 'vin' ? 'От мужа жене. ' : 'От жены мужу. ')
      + (desc ? `На картинке: ${desc}. ` : 'Что на картинке — неизвестно, подпись должна подходить к любой. ')
      + `Повод: ${situation}. `
      + `Тон: смешно на ${funny}% (0 — нежно-мило), дерзко на ${bold}% (0 — очень нежно). `
      + passionTone(level(b.passion))
      + 'Длина каждой подписи: 3–10 слов, чтобы влезла на картинку. Эмодзи: не больше одного на подпись, можно без. '
      + genderRule(side === 'vin');
  }

  const out = await aiRun(env, AI_MODEL, {
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    max_tokens: b.kind === 'gif' || b.kind === 'gif-words' ? 400 : 700,
    temperature: b.kind === 'gif-words' ? 0.4 : 0.9,
  });
  const parsed = parseJsonReply(out);
  const list = (a) => (Array.isArray(a) ? a : []).map((x) => String(x).trim()).filter(Boolean);
  // Запити GIF — { label російською, q англійською }; рядок замість об'єкта теж приймаємо
  const queries = (Array.isArray(parsed.queries) ? parsed.queries : [])
    .map((x) => (typeof x === 'string' ? { label: x, q: x } : { label: String(x?.label || x?.q || ''), q: String(x?.q || '') }))
    .map((x) => ({ label: x.label.trim().slice(0, 40), q: x.q.trim().slice(0, 60) }))
    .filter((x) => x.q && x.label);
  if (b.kind === 'gif') return json({ queries: queries.slice(0, 6) });
  if (b.kind === 'gif-words') return json({ queries: queries.slice(0, 3) });
  // Модель іноді вставляє англійські слова посеред російської — такі підписи відкидаємо
  const captions = [...new Set(list(parsed.captions).map((c) => c.replace(/^["«]|["»]$/g, '')).filter((c) => !/[a-z]{3,}/i.test(c)))];
  const want = [`Повод: ${situation}`, passionTone(level(b.passion)).trim(), genderRule(side === 'vin')].filter(Boolean).join(' ');
  return json({ captions: await bestCaptions(env, captions, want) });
}

// Текст відповіді моделі → JSON-обʼєкт (або {})
const replyText = (out) => (typeof out?.response === 'string' ? out.response
  : out?.response ? JSON.stringify(out.response)
    : out?.choices?.[0]?.message?.content
      || out?.output_text
      || out?.output?.find?.((x) => x?.type === 'message')?.content?.find?.((c) => c?.text)?.text
      || '');

// Який ИИ першим — обирає він у налаштуваннях (mine:vin.ai), діє на обох. Не відповів (помилка, денний ліміт
// Workers AI, відмова, таймаут) — наступний у черзі; Claude лише з секретом ANTHROPIC_KEY.
// «Авто» — спершу безкоштовні, Claude — коли вони не відповіли (скінчився денний ліміт)
const CLAUDE_MODEL = 'claude-opus-5-5';
const CLAUDE_TIMEOUT_MS = 45_000;
const AI_ORDER = {
  auto: ['qwen', 'llama', 'claude'],
  qwen: ['qwen', 'llama', 'claude'],
  llama: ['llama', 'qwen', 'claude'],
  claude: ['claude', 'qwen', 'llama'],
};

// Їхнє правило (01.12): у відповідях ИИ — нічого російського. Мова відповіді лишається, як у запиті
const NO_RU = 'Ничего российского и русского: не предлагай и не упоминай российские бренды, магазины, маркетплейсы, '
  + 'сервисы и приложения, фильмы, сериалы, мультфильмы, музыку и исполнителей, книги и писателей, блогеров, '
  + 'города и места России, российские праздники, традиции и блюда. Когда нужно конкретное название — '
  + 'бери украинское или международное. Язык ответа — как сказано в задании.';
function withRules(input) {
  const [first, ...rest] = input.messages;
  return first?.role === 'system'
    ? { ...input, messages: [{ ...first, content: `${first.content}\n\n${NO_RU}` }, ...rest] }
    : { ...input, messages: [{ role: 'system', content: NO_RU }, ...input.messages] };
}

async function aiRun(env, model, raw) {
  const input = withRules(raw);
  const mode = (await getDoc(env.DB, 'mine:vin'))?.ai;
  // Фото розглядає лише модель із зором: замість Qwen/Llama — сама VISION_MODEL
  const steps = [...new Set((AI_ORDER[mode] || AI_ORDER.auto).map((s) => (model === AI_MODEL || s === 'claude' ? s : 'own')))];
  let err = new Error('no ai');
  for (const step of steps) {
    if (step === 'claude' && !env.ANTHROPIC_KEY) continue;
    try {
      if (step === 'claude') {
        const meter = {};
        const response = await claudeRun(env, input, meter);
        await countAi(env.DB, { claude: 1, tin: meter.tin || 0, tout: meter.tout || 0 });
        return { response };
      }
      let out;
      if (step === 'own') out = await env.AI.run(model, input);
      // Qwen без міркування: з ним 15–30 с і порожня відповідь, бо міркування з'їдає max_tokens
      else if (step === 'qwen') out = await env.AI.run(AI_MODEL, { ...input, chat_template_kwargs: { enable_thinking: false } });
      else out = await env.AI.run(AI_FALLBACK_MODEL, input);
      await countAi(env.DB, { wa: 1 });
      return out;
    } catch (e) {
      err = e;
      console.log(`ai ${step} failed:`, String(e?.message || e).slice(0, 200));
      await countAi(env.DB, { fail: 1 });
    }
  }
  throw err;
}

// Запит у форматі Workers AI (system серед messages, фото як data:-URL) → Messages API.
// temperature не передаємо: Opus 5.5 її не приймає
async function claudeRun(env, { messages, max_tokens: maxTokens }, meter = {}) {
  const part = (c) => {
    if (c.type !== 'image_url') return { type: 'text', text: c.text };
    const [, type, data] = /^data:([^;]+);base64,(.+)$/s.exec(c.image_url?.url || '') || [];
    return { type: 'image', source: { type: 'base64', media_type: type, data } };
  };
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.ANTHROPIC_KEY,
      'anthropic-version': '2026-10-21',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      // Мислення в Opus 5.5 вимкнути не можна, і воно йде в max_tokens — тож запас; платиться лише написане
      max_tokens: maxTokens + 8000,
      output_config: { effort: 'low' },
      // Відмова класифікатора — сервер сам повторює запит на запасній моделі
      fallbacks: 'default',
      system: messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n'),
      messages: messages.filter((m) => m.role !== 'system')
        .map((m) => ({ role: m.role, content: typeof m.content === 'string' ? m.content : m.content.map(part) })),
    }),
    signal: AbortSignal.timeout(CLAUDE_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`claude ${res.status} ${(await res.text()).slice(0, 150)}`);
  const out = await res.json();
  // Токени — для «⚙️ Техническое» (платить за Claude доводиться саме за них)
  meter.tin = (out.usage?.input_tokens || 0) + (out.usage?.cache_read_input_tokens || 0) + (out.usage?.cache_creation_input_tokens || 0);
  meter.tout = out.usage?.output_tokens || 0;
  if (out.stop_reason === 'refusal') throw new Error('claude refusal');
  const text = (out.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  if (!text) throw new Error(`claude empty (${out.stop_reason})`);
  return text;
}

// Відповідь простим текстом (один лист): без JSON — абзаци-переноси всередині JSON-рядка ламали розбір
async function askText(env, system, user, maxTokens, temperature = 0.9) {
  const out = await aiRun(env, AI_MODEL, {
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    max_tokens: maxTokens,
    temperature,
  });
  return replyText(out).replace(/<think>[\s\S]*?<\/think>/g, '').trim()
    // Обгортки, які модель іноді додає: «Вот вариант:», лапки навколо всього тексту
    .replace(/^(вот|вариант)[^\n]{0,40}:\s*/i, '')
    .replace(/^["«]([\s\S]*)["»]$/, '$1')
    .trim();
}

function parseJsonReply(out) {
  const text = replyText(out);
  try {
    return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch {
    return {};
  }
}

// Другий прохід: модель-редактор обирає 5 найсмішніших і найтепліших із 8; не вийшло — перші 5
async function bestCaptions(env, captions, situation) {
  if (captions.length <= 5) return captions;
  try {
    const out = await aiRun(env, AI_MODEL, {
      messages: [
        {
          role: 'system',
          content: 'Ты строгий редактор мемов. Из пронумерованных подписей выбери 5 лучших: точно в заданном тоне, '
            + 'неожиданных, грамматически чистых, без банальностей, без пересказа картинки и без повторов друг друга. '
            + 'Подпись с ошибкой рода автора (правило — в запросе) не бери. Лучшую — первой. '
            + 'Ответь ТОЛЬКО JSON {"best": [номера]}.',
        },
        { role: 'user', content: `${situation}.\n${captions.map((c, i) => `${i + 1}. ${c}`).join('\n')}` },
      ],
      max_tokens: 60,
      temperature: 0.2,
    });
    const picked = [...new Set((parseJsonReply(out).best || []).map(Number))]
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= captions.length)
      .map((n) => captions[n - 1]);
    const rest = captions.filter((c) => !picked.includes(c));
    return [...picked, ...rest].slice(0, 5);
  } catch {
    return captions.slice(0, 5);
  }
}

// Відповідь моделі: текст із response або choices, з нього — JSON-обʼєкт
async function askAI(env, system, user, maxTokens, temperature = 0.9) {
  const out = await aiRun(env, AI_MODEL, {
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    max_tokens: maxTokens,
    temperature,
  });
  return parseJsonReply(out);
}

const LATIN_WORD = /[a-z]{3,}/i;

// Скільки своїх слів приймає помічник листа (стільки ж — maxlength у js/helper.js)
const MAX_WORDS = 1000;
// Помічник листа: лист зі слів автора (say), чернетки на привід (draft) або правка тексту (fix).
// Особисте (клички, їхня фраза) — лише з бази, не з коду
async function letterIdeas(req, env, side) {
  if (!env.AI) throw fail(503, 'ai');
  const b = await readJson(req);
  const level = (v) => Math.max(0, Math.min(100, Number(v) || 0));
  const [together, mascots, voice] = await Promise.all([
    getDoc(env.DB, 'together'), getDoc(env.DB, 'mascots'), getDoc(env.DB, 'voice'),
  ]);
  const he = side === 'vin';
  // Як вони кличуть одне одного — з бази (voice.names[сторона] — як ця сторона звертається до другої)
  const names = (voice?.names?.[side] || []).map((x) => `«${String(x).slice(0, 30)}»`).join(', ');
  const call = names
    ? ` Обращайся к получателю так, как они правда зовут друг друга: ${names} — 1–2 раза на всё письмо, не больше; `
      + 'не используй вместо них «любимая», «любимый», «дорогая», «дорогой», «милая», «милый».'
    : '';
  // День зустрічі настав (together.meet) — вони вже разом: «он далеко» було б неправдою
  const near = !!together?.meet && new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' }) >= together.meet;
  const BOTH = 'Сейчас они вместе, рядом: о разлуке и расстоянии не пиши.';
  // Рід — без прикладів дієслів: приклад «я написал» модель вставляла дослівно майже в кожну чернетку
  const who = (he
    ? 'Пишет муж жене, от первого лица: о себе — в мужском роде, к ней — в женском. ' + (near ? BOTH : 'Он далеко и надолго, она ждёт дома.')
    : 'Пишет жена мужу, от первого лица: о себе — в женском роде, к нему — в мужском. ' + (near ? BOTH : 'Она дома, он далеко и надолго.')) + call;
  // Замір 17.11: модель вигадувала спогади й поїздки, обіцяла «скоро вернусь» і писала шаблонами —
  // забороняємо конкретно те, що бачили, а обіцянки ще й відсіює код (FAKE_SOON)
  const rules = 'Никаких слов «мама», «папа», «хозяин», «хозяйка». Без политики, войны, пошлости, хэштегов. '
    + 'Ты ничего не знаешь об их жизни, кроме того, что написано здесь: не придумывай события, воспоминания, места, '
    + 'поездки, планы, что было сегодня или вчера. Когда он вернётся, неизвестно: не обещай сроков, никаких «скоро». '
    + 'Не пиши: «делает мою жизнь ярче», «приносит свет», «как в сказке», «как наши сны», «заставляет меня чувствовать», '
    + '«не просто X, а Y», «Я скучал(а) по тебе» в начале, сравнений «ты как звезда / море / ветер», «меняешь мир». '
    + 'Живым разговорным языком, короткими фразами, как пишут близкому. '
    + 'Только русский язык. Абзацы разделяй переводом строки \n.';
  // Буквальне «\n» → перенос; пробіли в кінці рядків і порожні рядки підряд — геть
  const clean = (x) => String(x || '').replace(/\\n/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  if (b.mode === 'fix') {
    const text = String(b.text || '').trim().slice(0, MAX_LETTER);
    if (!text) throw fail(400, 'text');
    const how = {
      warm: 'сделай теплее и нежнее',
      short: 'сократи примерно вдвое, оставив главное',
      fix: 'исправь только орфографию, пунктуацию и явные ошибки, слова и стиль не меняй',
      fun: 'добавь лёгкого юмора',
      play: 'сделай игривее: оставь все мысли письма и добавь одну короткую фразу — лёгкий флирт, поддразнивание или комплимент',
      passion: 'сделай страстнее: оставь все мысли письма и добавь одну-две короткие фразы о том, чего автору хочется сейчас '
        + '(желание, нетерпение, поцелуи). Красиво, без грубых и откровенных слов и без анатомии',
      long: 'сделай чуть длиннее: оставь все мысли письма и добавь одну-две простые фразы о чувстве автора к тому, что уже сказано',
      again: 'скажи то же самое другими словами и начни иначе; длина примерно та же',
    }[b.fix] || 'сделай теплее';
    // Слова автора (з них народився лист) — щоб кілька правок поспіль не відвели від сказаного
    const src = String(b.words || '').trim().slice(0, MAX_WORDS);
    // Замір 30.12: на «игривее / страстнее / длиннее» модель дописувала спогади й деталі — забороняємо прямо й тримаємо довжину
    const facts = 'Добавлять можно только чувства и желания автора в настоящем времени. Нельзя добавлять, что было раньше, '
      + 'кто что делал, как получатель выглядел, говорил или вёл себя, предметы, погоду и детали, которых нет в письме. '
      + 'Не проси приехать и не обещай встречу. ';
    const most = text.length * 1.6 + 200;
    // Обіцянку чи заборонене слово, яких не було в тексті автора, не повертаємо: одна повторна спроба, далі — «не вийшло»
    for (let attempt = 0; attempt < 2; attempt++) {
      const out = await askAI(env, `Ты бережный редактор личных писем. ${who} ${rules} `
        + `Сохрани смысл, факты и голос автора, ничего не выдумывай. ${facts}Ответь ТОЛЬКО JSON {"text": "..."}.`,
      `Задача: ${how}.\n${src ? `Что хотел сказать автор, его слова (других фактов нет):\n${src}\n` : ''}Письмо:\n${text}\n${genderRule(he)}`, 1200, b.fix === 'fix' ? 0.2 : 0.5);
      const fixed = clean(out.text);
      if (fixed && fixed.length <= most && draftOk(fixed, `${text}\n${src}`)) return json({ text: fixed });
    }
    return json({ text: '' });
  }

  // Лист зі слів автора: думка його, модель лише складає її в лист. Без улюбленців, спільної фрази й жартів від себе
  if (b.mode === 'say') {
    const said = String(b.words || '').trim().slice(0, MAX_WORDS);
    if (!said) throw fail(400, 'words');
    const q = String(b.q || '').trim().slice(0, 120);
    const size = said.length < 80 ? '1–3 коротких предложения'
      : 'примерно столько же, сколько у автора; ни одной его мысли не теряй';
    const HOW = [
      'держись как можно ближе к словам автора: почти те же слова, только складно',
      'начни с самого важного из сказанного, остальное — следом',
      'скажи чуть нежнее, той же длины: теплее слова, но ни одной новой мысли',
    ];
    const sayOne = async (how) => {
      const system = `Ты помогаешь написать короткое личное письмо из слов автора. ${who} ${rules} `
        + 'Автор набросал мысль как попало: исправь ошибки, расставь знаки, сложи в живое письмо. '
        + 'Все факты — только из его слов: ничего не добавляй, не объясняй и не приукрашивай. '
        + `${how[0].toUpperCase()}${how.slice(1)}. Без подписи в конце. Ответь только текстом письма — без кавычек, заголовков и пояснений.`;
      const user = `${q ? `Мысль автору подсказал вопрос «${q}» — сам вопрос в письмо не пиши, к получателю обращайся на «ты». ` : ''}Слова автора:\n${said}\n\nДлина: ${size}. ${genderRule(he)}`;
      for (let attempt = 0; attempt < 2; attempt++) {
        const t = clean(await askText(env, system, user, 900, 0.4).catch(() => ''));
        if (t && draftOk(t, said) && !(he && !near && HE_AT_HOME.test(t) && !HE_AT_HOME.test(said))) return t;
      }
      return '';
    };
    // Найближчий до слів автора — перший; однакові — один раз
    return json({ drafts: [...new Set((await Promise.all(HOW.map(sayOne))).filter(Boolean))] });
  }

  // Привід — з погляду того, хто пише: «тяжёлый день» — у отримувача, а не в автора
  const REASON_TASK = {
    'скучаю': 'сказать, что скучаешь по получателю',
    'доброе утро': 'пожелать доброго утра',
    'спокойной ночи': 'пожелать спокойной ночи',
    'тяжёлый день': 'у получателя тяжёлый день — поддержать его',
    'горжусь тобой': 'сказать получателю, что гордишься им',
    'спасибо': 'поблагодарить получателя',
    'просто так': 'просто сказать, что любишь',
  };
  const raw = String(b.reason || '').trim().slice(0, 200);
  const reason = REASON_TASK[raw] || raw || REASON_TASK['просто так'];
  const words = String(b.words || '').trim().slice(0, 400);
  const long = level(b.long);
  // Коротше, ніж було: довгі чернетки розпливались у загальні слова (прохання 17.11)
  const sentences = long < 34 ? '1–2 коротких предложения' : long < 67 ? '2–3 предложения' : '4–5 предложений';
  const focus = {
    today: 'спросить, как прошёл день у получателя, и пожелать хорошего вечера; ничего не утверждать о том, каким был день',
    future: 'помечтать о встрече в общих словах: без дат, без «скоро», без поездок и планов, которых нет в словах автора',
  }[b.focus] || '';
  // Улюбленці й їхня фраза — лише в одному варіанті, і обирає його код, а не модель (правило в промпті вона ігнорувала).
  // Рід — з mascots (g), інакше модель робить дівчинку хлопчиком
  const petList = Object.values(mascots || {}).filter((x) => x?.name);
  const pet = petList.length ? petList[Math.floor(Math.random() * petList.length)] : null;
  const slot = (i) => {
    if (pet && i === 0) {
      const p = `${String(pet.name).slice(0, 30)} (${String(pet.sp || 'питомец').slice(0, 60)}, ${pet.g === 'f' ? 'она' : 'он'})`;
      return `можно упомянуть питомца ${p}${he ? ' — он дома с ней, автор может только спросить о нём' : ''}; `
        + 'ничего не придумывай о нём: ни окраса, ни повадок, ни того, что он сейчас делает; других питомцев не называй';
    }
    if (together?.phrase && i === 1 && Math.random() < 0.5) return `можно закончить их общей фразой «${String(together.phrase).slice(0, 120)}»`;
    return 'без питомцев и без общих фраз';
  };
  // Кожен варіант — окремий запит зі своїм початком: в одному запиті модель переносила улюбленця й фразу в усі три
  const OPENING = [
    'начни с вопроса получателю',
    'начни сразу с главной мысли, без вступления',
    level(b.funny) >= 40 ? 'начни с лёгкой шутки' : 'начни просто, как пишут в мессенджере',
  ];
  const user = `Задача: ${reason}. ${focus ? `Акцент: ${focus}. ` : ''}`
    + `${words ? `Что обязательно сказать (слова автора): ${words}. ` : ''}`
    + `Длина: ${sentences}. Тон: игриво на ${level(b.funny)}% (0 — нежно), `
    + `поэтично на ${level(b.poetic)}% (0 — просто, как в переписке). ${passionTone(level(b.passion))}${genderRule(he)}`;
  const one = async (i) => {
    const system = `Ты помогаешь написать короткое личное письмо. ${who} ${rules} `
      + `Напиши один вариант: ${OPENING[i]}; ${slot(i)}. Без подписи в конце. `
      + 'Ответь только текстом письма — без кавычек, заголовков и пояснений.';
    // Відсіяне фільтром — ще одна спроба, далі варіант просто випадає
    for (let attempt = 0; attempt < 2; attempt++) {
      const t = clean(await askText(env, system, user, 400).catch(() => ''));
      if (t && draftOk(t, words) && !(he && !near && HE_AT_HOME.test(t))) return t;
    }
    return '';
  };
  const drafts = (await Promise.all([0, 1, 2].map(one)))
    .filter(Boolean)
    // Улюбленець — завжди в першому запиті; перемішуємо, щоб він не стояв завжди першим
    .sort(() => Math.random() - 0.5);
  return json({ drafts });
}

// Обіцянка строку, якої автор не давав: «скоро вернусь», «скоро обниму», «вернусь совсем скоро»
const FAKE_SOON = /скоро[^.!?\n]{0,40}(верн|обним|увид|встрет|приед|буд[уе]м вместе)|(верн|обним|увиж|встрет|приед)[^.!?\n]{0,30}скоро/i;
// Улюбленці не кажуть «мама/папа», і в листах їх нема; модель правило в промпті пропускала
const BANNED_WORD = /(^|[^а-яё])(мам(а|е|у|ы|ой|очк[а-яё]*)|пап(а|е|у|ы|ой|очк[а-яё]*)|хозя(ин|йк)[а-яё]*)(?![а-яё])/i;

// Чужі письмена посеред слова («иหวドмечтаю», «照ять», «не hoànанным») — модель зрідка зривається в них;
// латинська літера, приклеєна до кириличної, — теж зрив
const FOREIGN_SCRIPT = /[\u00C0-\u024F\u1E00-\u1EFF\u0590-\u08FF\u0900-\u0DFF\u0E00-\u0FFF\u1100-\u11FF\u3040-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]|[а-яё][a-z]|[a-z][а-яё]/i;
// Він далеко, дома — вона: «я дома с котом» від його імені — вигадка
const HE_AT_HOME = /(^|[^а-яё])я( сейчас| тут| здесь| уже)? дома(?![а-яё])/i;

// Чернетка без латиниці, без вигаданого «скоро» і без заборонених слів — якщо їх не було в словах автора
function draftOk(t, src) {
  const has = (re, s) => re.test(s || '');
  return !FOREIGN_SCRIPT.test(t)
    && !(has(LATIN_WORD, t) && !has(LATIN_WORD, src))
    && !(has(FAKE_SOON, t) && !has(FAKE_SOON, src))
    && !(has(BANNED_WORD, t) && !has(BANNED_WORD, src));
}

// Пошук GIF: GIPHY і (є ключ) KLIPY навпіл, через одну; ключі лише тут, у Worker. Фільтр для всіх однаковий, мʼякий
// (просив він): GIPHY «r» (порно там нема взагалі), KLIPY «low». Один не відповів — уся сторінка з другого
async function gifSearch(url, env) {
  if (!env.GIPHY_KEY && !env.KLIPY_KEY) throw fail(503, 'nokey');
  const q = (url.searchParams.get('q') || '').trim().slice(0, 80);
  // До 1000 по одному запиту (GIPHY пускає майже до 5000): далі сторінка повторювалась би
  const offset = Math.max(0, Math.min(1000, Number(url.searchParams.get('offset')) || 0));
  const trending = url.searchParams.get('trending') === '1';
  // Суміш настрою просить по 4 з кількох пошуків; звичайна сторінка — 12
  const limit = Math.max(4, Math.min(12, Number(url.searchParams.get('limit')) || 12));
  if (!q && !trending) return json([]);
  const ask = { q, trending };
  const G = (a) => chunked(env, 'g', giphyPage, a);
  const K = (a) => chunked(env, 'k', klipyPage, a);
  if (!env.GIPHY_KEY || !env.KLIPY_KEY) return json(await (env.GIPHY_KEY ? G : K)({ ...ask, limit, offset }));
  const half = Math.ceil(limit / 2);
  const part = { ...ask, offset: Math.floor(offset / 2) };
  const [g, k] = await Promise.allSettled([G({ ...part, limit: half }), K({ ...part, limit: limit - half })]);
  if (g.status === 'rejected' && k.status === 'rejected') throw g.reason;
  if (g.status === 'rejected') return json(await K({ ...ask, limit, offset }));
  if (k.status === 'rejected') return json(await G({ ...ask, limit, offset }));
  const out = [];
  for (let i = 0; i < Math.max(g.value.length, k.value.length); i += 1) out.push(...[g.value[i], k.value[i]].filter(Boolean));
  return json(out);
}
// Пошук картинок (вкладка «Картинки» в шторці «Гифка»). Є ключ Brave — Brave (схоже на Google, платно), нема —
// Openverse: вільні фото (Flickr, Wikimedia…), без ключа, 20 на сторінку, 1000 запитів на добу. Кеш 12 год, як у
// гифок. Превʼю — лише з сервера пошуку (imgs.search.brave.com / api.openverse.org), не з чужих сайтів;
// саму картинку телефон тягне через wish-image. Шукаємо англійською — перекладає телефон (ШІ, як для гифок)
const IMAGES_MAX = 50;
const BRAVE_THUMB = /^https:\/\/imgs\.search\.brave\.com\//;
const OV_THUMB = /^https:\/\/api\.openverse\.org\/v1\/images\/[\w-]+\/thumb\/$/;
const OV_PAGE = 20;
// Pixabay (є ключ — головний) шукає телефон сам: воркер Pixabay не пускає («Russia No Access» — так він бачить
// адреси Cloudflare). Ключ іде лише в boot привʼязаним телефонам пари; сюди, у images, Pixabay не ходить
const imageSource = (env) => (env.PIXABAY_KEY ? 'pixabay' : env.BRAVE_KEY ? 'brave' : 'openverse');
async function imageSearch(url, env) {
  const q = (url.searchParams.get('q') || '').trim().slice(0, 80);
  const page = Math.max(1, Math.min(10, Number(url.searchParams.get('page')) || 1));
  if (!q) return json([]);
  if (env.BRAVE_KEY) return json(page > 1 ? [] : await cachedPage(env, 'b', bravePage, { q, offset: 0, limit: IMAGES_MAX }));
  return json(await cachedPage(env, 'o', openversePage, { q, offset: page, limit: OV_PAGE }));
}
async function openversePage(env, { q, offset: page, limit }) {
  const api = new URL('https://api.openverse.org/v1/images/');
  api.search = new URLSearchParams({ q, page_size: String(limit), page: String(page), mature: 'false' });
  const res = await fetch(api, { headers: { accept: 'application/json', 'user-agent': 'Radovalka/1.0' }, signal: AbortSignal.timeout(10000) })
    .catch(() => { throw fail(502, 'openverse fetch'); });
  // Сторінок менше, ніж просимо, — Openverse відповідає помилкою: це просто «більше нема»
  if (res.status === 400 && page > 1) return [];
  if (!res.ok) throw fail(502, `openverse ${res.status}`);
  const { results = [] } = await res.json();
  return results.filter((r) => !r?.mature).map((r) => ({
    id: `o${String(r?.id || '').slice(0, 40)}`,
    thumb: String(r?.thumbnail || ''),
    url: publicUrl(r?.url)?.href || '',
    title: String(r?.title || '').trim().slice(0, 80),
    source: String(r?.source || '').slice(0, 60),
    by: 'openverse',
  })).filter((r) => OV_THUMB.test(r.thumb) && r.url);
}
async function bravePage(env, { q, limit }) {
  const api = new URL('https://api.search.brave.com/res/v1/images/search');
  api.search = new URLSearchParams({ q, count: String(limit), safesearch: 'strict' });
  const res = await fetch(api, { headers: { accept: 'application/json', 'x-subscription-token': env.BRAVE_KEY }, signal: AbortSignal.timeout(10000) })
    .catch(() => { throw fail(502, 'brave fetch'); });
  if (!res.ok) throw fail(502, `brave ${res.status}`);
  const { results = [] } = await res.json();
  return results.map((r) => ({
    thumb: String(r?.thumbnail?.src || ''),
    url: publicUrl(r?.properties?.url)?.href || '',
    title: String(r?.title || '').trim().slice(0, 80),
    source: String(r?.source || '').slice(0, 60),
    by: 'brave',
  })).filter((r) => BRAVE_THUMB.test(r.thumb) && r.url).map((r, i) => ({ id: `b${i}`, ...r }));
}
// ⭐ Улюблені гифки: свої в кожного, на сервері (не губляться разом із телефоном); нові — першими, до 60.
// PUT { gif, on } — поставити чи зняти зірочку; лише посилання GIPHY / KLIPY, як і в мемчиках
const FAVS_MAX = 60;
async function gifFavs(req, db, side) {
  const k = `gif-favs:${side}`;
  const list = (await getDoc(db, k)) || [];
  if (req.method === 'GET') return json(list);
  if (req.method !== 'PUT') throw fail(405, 'method');
  const b = await readJson(req);
  const g = b.gif || {};
  const url = String(g.url || '');
  if (!GIF_URL.test(url)) throw fail(400, 'url');
  const rest = list.filter((x) => x.url !== url);
  const size = (v) => Math.max(0, Math.min(4000, Number(v) || 0));
  const next = b.on ? [{
    id: String(g.id || '').replace(/[^\w-]/g, '').slice(0, 40),
    preview: GIF_URL.test(String(g.preview || '')) ? String(g.preview) : url,
    url, title: String(g.title || '').slice(0, 80), w: size(g.w), h: size(g.h),
  }, ...rest].slice(0, FAVS_MAX) : rest;
  await putDoc(db, k, next);
  return json(next);
}
// Пачками по 48: ліміт обох сервісів рахує запити, а не гифки (бета-ключ GIPHY і тестовий KLIPY — по 100 на годину),
// тож один запит пачки — це вісім натискань «Ещё». Пачка лежить у кеші, телефону — шматок, як і раніше.
// GIPHY бере до 50 за раз, KLIPY — від 8 до 50
const GIF_CHUNK = 48;
async function chunked(env, tag, fn, a) {
  const from = Math.floor(a.offset / GIF_CHUNK) * GIF_CHUNK;
  const get = (o) => cachedPage(env, tag, fn, { q: a.q, trending: a.trending, offset: o, limit: GIF_CHUNK });
  const skip = a.offset - from;
  const list = (await get(from)).slice(skip, skip + a.limit);
  // Сторінка на межі пачки або сервіс відсіяв частину (реклама KLIPY) — добираємо з наступної; повтори прибирає телефон
  if (list.length >= a.limit) return list;
  const next = await get(from + GIF_CHUNK).catch(() => []);
  const have = new Set(list.map((g) => g.id));
  return list.concat(next.filter((g) => !have.has(g.id))).slice(0, a.limit);
}
// Кеш відповідей GIPHY / KLIPY на 12 год: плитки настроїв — ті самі запити, тож повторний тап (у будь-кого з двох) не
// витрачає ліміт GIPHY (бета-ключ — 100 запитів на годину). Caches API на workers.dev не працює — тому D1.
// Порожнє й помилки не кладемо; старе прибирає cron
const GIF_CACHE_MS = 12 * 3600e3;
async function cachedPage(env, tag, fn, a, ttl = GIF_CACHE_MS) {
  const k = `${tag}|${a.trending ? 'trending' : a.q.toLowerCase()}|${a.offset}|${a.limit}`;
  const hit = await env.DB.prepare('SELECT v, at FROM gif_cache WHERE k = ?').bind(k).first().catch(() => null);
  if (hit && Date.now() - hit.at < ttl) return JSON.parse(hit.v);
  let list;
  try {
    list = await fn(env, a);
  } catch (e) {
    // «⚙️ Техническое»: остання відмова сервісу (429 — вичерпано ліміт ключа)
    await putDoc(env.DB, `gif-fail:${tag}`, { at: Date.now(), msg: String(e?.message || e).slice(0, 60) }).catch(() => {});
    throw e;
  }
  if (list.length) {
    await env.DB.prepare('INSERT INTO gif_cache (k, v, at) VALUES (?, ?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v, at = excluded.at')
      .bind(k, JSON.stringify(list), Date.now()).run().catch(() => {});
  }
  return list;
}
const cyr = (q) => /[а-яёіїєґ]/i.test(q);
async function giphyPage(env, { q, trending, limit, offset }) {
  // Запит кирилицею GIPHY шукає російською, якщо сказати мову
  const api = new URL(`https://api.giphy.com/v1/gifs/${trending ? 'trending' : 'search'}`);
  api.search = new URLSearchParams({
    api_key: env.GIPHY_KEY, limit: String(limit), offset: String(offset), rating: 'r',
    ...(trending ? {} : { q, lang: cyr(q) ? 'ru' : 'en' }),
  });
  const res = await fetch(api);
  if (!res.ok) throw fail(502, `giphy ${res.status}`);
  const { data = [] } = await res.json();
  return data.map((g) => {
    // MP4 оригіналу в 13–20 разів легший за GIF тієї ж якості; у сітці — проріджене webp-превʼю ~50 КБ
    const full = g.images?.original || {};
    const small = g.images?.preview_webp?.url ? { webp: g.images.preview_webp.url } : (g.images?.fixed_width_downsampled || g.images?.fixed_width || {});
    return {
      id: g.id,
      preview: small.webp || small.url,
      // Назва з GIPHY («Cat Hug GIF by …») — підказка ШІ, про що гифка
      title: String(g.title || '').replace(/\s+GIF(\s.*)?$/i, '').trim().slice(0, 80),
      url: full.mp4 || g.images?.downsized_medium?.url || full.url,
      w: Number(full.width) || 0,
      h: Number(full.height) || 0,
    };
  }).filter((g) => g.url && GIF_URL.test(g.url));
}
// KLIPY: сторінки замість зсуву; рекламні картки (type ≠ gif) не беремо
async function klipyPage(env, { q, trending, limit, offset }) {
  const api = new URL(`https://api.klipy.com/api/v1/${env.KLIPY_KEY}/gifs/${trending ? 'trending' : 'search'}`);
  api.search = new URLSearchParams({
    per_page: String(limit), page: String(Math.floor(offset / limit) + 1), customer_id: 'radovalka', content_filter: 'low',
    ...(trending ? {} : { q, locale: cyr(q) ? 'ru' : 'en' }),
  });
  const res = await fetch(api);
  if (!res.ok) throw fail(502, `klipy ${res.status}`);
  const items = (await res.json())?.data?.data || [];
  return items.filter((g) => g?.type === 'gif').map((g) => {
    const f = g.file || {};
    const big = f.hd?.mp4 || f.md?.mp4 || {};
    const small = f.xs?.webp || f.sm?.webp || f.xs?.gif || {};
    return {
      id: `k${g.id}`,
      preview: small.url,
      title: String(g.title || '').trim().slice(0, 80),
      url: big.url,
      w: Number(big.width) || 0,
      h: Number(big.height) || 0,
    };
  }).filter((g) => g.url && g.preview && GIF_URL.test(g.url) && GIF_URL.test(g.preview));
}

async function readJson(req, max = MAX_JSON) {
  const text = await req.text();
  if (text.length > max) throw fail(413, 'size');
  try {
    return JSON.parse(text);
  } catch {
    throw fail(400, 'json');
  }
}

function pick(obj, fields) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw fail(400, 'json');
  return Object.fromEntries(fields.filter((f) => f in obj).map((f) => [f, obj[f]]));
}

function fail(status, message) {
  return Object.assign(new Error(message), { status });
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

// ---- «Планы»: колода ідей, збіги, колесо (клієнт — js/plans.js)
const PLAN_CATS = ['date', 'culture', 'active', 'trip', 'home', 'family', 'holidays', 'dreams', 'pets', 'love', 'other', 'distance', 'nature', 'food', 'craft'];
// Стовпець голосу — лише з цієї мапи за вже перевіреною стороною, ніколи з запиту
const VOTE_COL = { vona: 'vote_vona', vin: 'vote_vin' };
const PLAN_ID = /^[a-z0-9]{1,32}$/;
const PLAN_WORDS = /(?:^|[^а-яё])(?:мам|пап)(?:а|е|у|ы|ой)?(?=[^а-яё]|$)|хозя(?:ин|йк)/i;

let plansMigrated = false;

const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);
const bothLike = (r) => r.vote_vona === 1 && r.vote_vin === 1;

function ideaFields(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw fail(400, 'json');
  return {
    title: String(b.title || '').replace(/\s+/g, ' ').trim().slice(0, 120),
    note: String(b.note || '').trim().slice(0, 300) || null,
    cat: PLAN_CATS.includes(b.cat) ? b.cat : 'other',
  };
}

// Для телефона: без author і без голосів — лише own (моя ідея) і done
function ideaView(r, side) {
  return {
    id: r.id, cat: r.cat, title: r.title, note: r.note, own: r.author === side, ai: !!r.ai,
    done: !!r.done, created: r.created,
  };
}

const matchView = (r, side) => ({ ...ideaView(r, side), matched: r.matched });

// «🎟 Билет»: дата спільного плану — doc plan-date:<id> { at | null, meet, by, ok, okAt, wait: {side}, eve, hour }.
// by кличе, другий згоджується (ok); meet — «когда встретимся», без дати й відповіді
const PLAN_DATE = 'plan-date:';
const PLAN_LASTS = 2 * 3600e3;
async function planDates(db) {
  const { results } = await db.prepare("SELECT k, v FROM docs WHERE k >= 'plan-date:' AND k < 'plan-date;'").all();
  return new Map(results.map((r) => [r.k.slice(PLAN_DATE.length), { raw: r.v, ...(JSON.parse(r.v) || {}) }]));
}
const whenView = (d, side) => (d && (d.at || d.meet)
  ? { at: d.at || null, meet: !!d.meet, mine: d.by === side, ok: !!d.ok, wait: !!d.wait?.[side], waits: !!d.wait?.[other(side)] } : null);
// Для чату: запрошення мені без відповіді й домовлене на сьогодні
async function planTickets(db, side, now = Date.now()) {
  const near = [...await planDates(db)].filter(([, d]) => d.at && (d.ok ? kyivDay(d.at) === kyivDay(now) && d.at + PLAN_LASTS > now : d.by !== side && d.at > now))
    .sort((a, b) => a[1].at - b[1].at).slice(0, 5);
  if (!near.length) return [];
  const { results } = await db.prepare(`SELECT id, title, cat FROM ideas WHERE done = 0 AND id IN (${near.map(() => '?').join(', ')})`).bind(...near.map(([id]) => id)).all();
  return near.map(([id, d]) => { const r = results.find((x) => x.id === id); return r && { id, title: r.title, cat: r.cat, when: whenView(d, side) }; }).filter(Boolean);
}
const whenWords = (at) => new Intl.DateTimeFormat('ru', { timeZone: STOCK_TZ, weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(at));
// Замінити, лише якщо запис не змінився відтоді, як ми його прочитали (двоє відповіли разом, cron наклався)
const swapDate = async (db, id, raw, next) => !!(await db.prepare('UPDATE docs SET v = ?, updated = ? WHERE k = ? AND v = ?')
  .bind(JSON.stringify(next), Date.now(), PLAN_DATE + id, raw).run()).meta?.changes;
async function planWhen(db, side, r, b, notify) {
  if (!bothLike(r) || r.done) throw fail(409, 'match');
  const { raw, ...cur } = (await planDates(db)).get(r.id) || {};
  const now = Date.now();
  const them = other(side);
  const reply = async () => json({ ok: true, when: whenView((await planDates(db)).get(r.id), side) });
  const agree = async () => {
    if (!await swapDate(db, r.id, raw, { ...cur, ok: true, okAt: now })) throw fail(409, 'when');
    notify.send(them, { title: '🎟 Договорились!', body: `${sender(side, 'Он идёт', 'Она идёт')}: «${r.title}», ${whenWords(cur.at)}`, tag: 'plan-date', go: 'plans' });
    return reply();
  };
  if (b.go) {
    // at — що саме бачив той, хто погоджується: дату могли щойно змінити
    if (!cur.at || cur.ok || cur.by === side || cur.at !== b.at || cur.at <= now) throw fail(409, 'when');
    return agree();
  }
  if (b.wait) {
    if (!cur.ok || !cur.at || kyivDay(cur.at) !== kyivDay(now)) throw fail(409, 'when');
    if (!cur.wait?.[side] && await swapDate(db, r.id, raw, { ...cur, wait: { ...cur.wait, [side]: now } })) {
      notify.send(them, { title: sender(side, 'Он уже ждёт 🥰', 'Она уже ждёт 🥰'), body: `«${r.title}» сегодня`, tag: 'plan-date', go: 'letter' });
    }
    return reply();
  }
  if (b.when === null) {
    await db.prepare('DELETE FROM docs WHERE k = ?').bind(PLAN_DATE + r.id).run();
    if (cur.at > now) notify.send(them, { title: '🎟 Дату сняли', body: `«${r.title}» — пока без дня. Можно предложить свой`, tag: 'plan-date', go: 'plans' });
    return reply();
  }
  if (b.when === 'meet') { await putDoc(db, PLAN_DATE + r.id, { at: null, meet: true, by: side, ok: true, set: now }); return reply(); }
  const at = Number(b.when);
  if (!Number.isInteger(at) || at <= now || at > now + 370 * DAY_MS) throw fail(400, 'when');
  // Назвав той самий час, що й другий, — це згода; своє ж удруге — нічого не змінює
  if (cur.at === at && !cur.ok && cur.by === them) return agree();
  if (cur.at === at) return reply();
  await putDoc(db, PLAN_DATE + r.id, { at, meet: false, by: side, ok: false, set: now });
  notify.send(them, { title: `🎟 ${sender(side, 'Он зовёт тебя', 'Она зовёт тебя')}`, body: `«${r.title}», ${whenWords(at)}. Идёшь?`, tag: 'plan-date', go: 'plans' });
  return reply();
}
// «🎞 Наши билеты»: памʼять про зроблений план — doc plan-mem:<id> { no, day, at, words: { side: { t, at } }, img, by }.
// Чуже слово видно, коли написали обоє (або минув тиждень від першого запису) — t приходить уже зашифрованим;
// фото — imgs t-<id>, маленьке для списку — ts-<id>
const PLAN_MEM = 'plan-mem:';
const MEM_WAIT = 7 * DAY_MS;
async function planMems(db) {
  const { results } = await db.prepare("SELECT k, v FROM docs WHERE k >= 'plan-mem:' AND k < 'plan-mem;'").all();
  return new Map(results.map((r) => [r.k.slice(PLAN_MEM.length), JSON.parse(r.v)]));
}
function memGlued(d) {
  const { vona, vin } = d.words;
  if (vona && vin) return true;
  const one = vona || vin;
  return !!one && Date.now() > one.at + MEM_WAIT;
}
function memView(d, side) {
  if (!d) return null;
  const open = memGlued(d);
  const theirs = d.words[other(side)];
  return { no: d.no, day: d.day, open, mine: d.words[side]?.t || null, wrote: !!theirs, theirs: open && theirs ? theirs.t : null, img: d.img || null,
    ...(d.film ? { film: { title: d.film.title, min: d.film.min, rx: d.film.rx, stars: starsView(d.film.stars, side) } } : {}) };
}
// Номер — наступний за найбільшим, тим самим запитом: двоє натиснули разом — квиток один
const memStart = async (db, id, day) => !!(await db.prepare(`INSERT INTO docs (k, v, updated)
  SELECT ?1, json_object('no', (SELECT COALESCE(MAX(json_extract(v, '$.no')), 0) + 1 FROM docs WHERE k >= 'plan-mem:' AND k < 'plan-mem;'), 'day', ?2, 'at', ?3, 'words', json('{}')), ?3
  WHERE NOT EXISTS (SELECT 1 FROM docs WHERE k = ?1)`).bind(PLAN_MEM + id, day, Date.now()).run()).meta?.changes;
const memImg = (id, small) => `${small ? 'ts' : 't'}-${id}`;
async function planMem(req, db, side, id, sub, notify) {
  const r = await db.prepare('SELECT * FROM ideas WHERE id = ?').bind(id).first();
  if (!r) throw fail(404, 'not found');
  const key = PLAN_MEM + id;
  if (req.method === 'GET' && sub === 'photo') {
    const row = await db.prepare('SELECT type, data FROM imgs WHERE name = ?').bind(memImg(id, new URL(req.url).searchParams.has('small'))).first();
    if (!row) throw fail(404, 'not found');
    return new Response(JSON.stringify(row), { headers: { 'content-type': 'application/json', 'cache-control': 'private, max-age=31536000, immutable' } });
  }
  if (!bothLike(r) || !r.done) throw fail(409, 'done');
  const reply = async () => json({ ok: true, mem: memView(await getDoc(db, key), side) });
  const now = Date.now();
  if (req.method === 'PUT' && sub === 'mem') {
    const text = (await readJson(req))?.text;
    if (typeof text !== 'string' || !text.trim() || text.length > 2000) throw fail(400, 'text');
    // Зроблене ще до альбому — номер отримує, коли його вперше дописали; дня вже не знаємо
    await memStart(db, id, null);
    const was = await getDoc(db, key);
    if (was.words[side] && memGlued(was)) throw fail(409, 'glued');
    await db.prepare(`UPDATE docs SET v = json_set(v, '$.words.${side}', json(?)), updated = ? WHERE k = ?`).bind(JSON.stringify({ t: text, at: was.words[side]?.at || now }), now, key).run();
    const cur = await getDoc(db, key);
    if (cur.words[other(side)]) {
      notify.send(other(side), { title: '💞 Билет склеился', body: `«${r.title}»: ${sender(side, 'он тоже написал', 'она тоже написала')} — можно читать`, tag: 'plan-mem', go: 'album' });
    } else if (!was.words[side]) {
      notify.send(other(side), { title: '🎞 Твоя половинка ждёт', body: `${sender(side, 'Он записал', 'Она записала')}, чем запомнилось «${r.title}». Напиши своё — и откроется`, tag: 'plan-mem', go: 'album' });
    }
    return reply();
  }
  if (req.method === 'PUT' && sub === 'photo') {
    const b = await readJson(req, MAX_B64 + 4096);
    const type = String(b?.type || '');
    const data = [String(b?.data || ''), String(b?.small || '')];
    if (!/^image\/(webp|jpeg)$/.test(type)) throw fail(415, 'type');
    if (data.some((x) => !x || x.length > MAX_B64 || !/^[A-Za-z0-9+/]+=*$/.test(x))) throw fail(413, 'size');
    await memStart(db, id, null);
    await db.batch([
      ...data.map((x, i) => db.prepare('INSERT INTO imgs (name, type, data, updated) VALUES (?, ?, ?, ?) ON CONFLICT (name) DO UPDATE SET type = excluded.type, data = excluded.data, updated = excluded.updated').bind(memImg(id, i === 1), type, x, now)),
      db.prepare("UPDATE docs SET v = json_set(v, '$.img', ?), updated = ? WHERE k = ?").bind(now, now, key),
    ]);
    return reply();
  }
  if (req.method === 'DELETE' && sub === 'photo') {
    await db.batch([dropImg(db, memImg(id)), dropImg(db, memImg(id, true)), db.prepare("UPDATE docs SET v = json_remove(v, '$.img'), updated = ? WHERE k = ?").bind(now, key)]);
    return reply();
  }
  throw fail(405, 'method');
}
// Нагадування обом про домовлене: напередодні о 20:00 за Києвом і за годину. Домовились пізніше — те нагадування вже не потрібне
export async function planReminders(env, now = Date.now()) {
  const dates = [...await planDates(env.DB)].filter(([, d]) => d.ok && d.at > now && d.at < now + 2 * DAY_MS && !(d.eve && d.hour));
  for (const [id, { raw, ...d }] of dates) {
    const [hh, mm] = new Intl.DateTimeFormat('en-GB', { timeZone: STOCK_TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(d.at)).split(':').map(Number);
    const midnight = d.at - (hh * 60 + mm) * 60e3;
    const eve = midnight - 4 * 3600e3;
    const hour = d.at - 3600e3;
    const kind = !d.hour && now >= hour && d.okAt < hour ? 'hour' : !d.eve && now >= eve && now < midnight && d.okAt < eve ? 'eve' : null;
    if (!kind) continue;
    const r = await env.DB.prepare('SELECT title, done FROM ideas WHERE id = ?').bind(id).first();
    if (!r || r.done || !await swapDate(env.DB, id, raw, { ...d, [kind]: now })) continue;
    const time = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const note = kind === 'eve' ? { title: `🎟 Завтра в ${time}`, body: `«${r.title}» — вы оба идёте`, tag: 'plan-date', go: 'plans' }
      : { title: '🎟 Через час', body: `«${r.title}» в ${time}`, tag: 'plan-date', go: 'letter', ttl: 3000 };
    await Promise.all(SIDES.map((side) => pushSide(env, side, note)));
  }
}

function ideaInsert(db, side, f, ai, created) {
  const id = newId();
  const col = VOTE_COL[side];
  return {
    row: { id, author: side, ...f, ai, done: 0, created },
    stmt: db.prepare(`INSERT INTO ideas (id, author, cat, title, note, ${col}, ai, created) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`)
      .bind(id, side, f.cat, f.title, f.note, ai, created),
  };
}

// Разовий перенос старого списку «Куда пойдём» (together.wishes): автор ❤️; зроблене — спільне, обидва ❤️.
// Позначка в docs — у тій самій пачці; id сталі, INSERT OR IGNORE — два одночасні запити не задвоять
async function migrateWishes(db) {
  if (plansMigrated) return;
  if (await getDoc(db, 'plans-migrated')) {
    plansMigrated = true;
    return;
  }
  const list = ((await getDoc(db, 'together')) || {}).wishes;
  const items = (Array.isArray(list) ? list : []).filter((w) => w && String(w.text || '').trim());
  const now = Date.now();
  await db.batch([
    ...items.map((w, i) => {
      const by = SIDES.includes(w.by) ? w.by : 'vona';
      const title = String(w.text).replace(/\s+/g, ' ').trim().slice(0, 120);
      // Список дописували згори (unshift), тож перший — найновіший
      const created = now - i;
      // Зроблене вже було спільним: обидва ❤️ і збіг — інакше воно знову прийде другому в колоду
      if (w.done) {
        return db.prepare('INSERT OR IGNORE INTO ideas (id, author, cat, title, note, vote_vona, vote_vin, done, matched, created) '
          + 'VALUES (?, ?, ?, ?, NULL, 1, 1, 1, ?, ?)')
          .bind(`wish${i}`, by, 'other', title, created, created);
      }
      return db.prepare(`INSERT OR IGNORE INTO ideas (id, author, cat, title, note, ${VOTE_COL[by]}, done, created) `
        + 'VALUES (?, ?, ?, ?, NULL, 1, 0, ?)')
        .bind(`wish${i}`, by, 'other', title, created);
    }),
    db.prepare('INSERT INTO docs (k, v, updated) VALUES (?, ?, ?) '
      + 'ON CONFLICT (k) DO UPDATE SET v = excluded.v, updated = excluded.updated')
      .bind('plans-migrated', 'true', now),
  ]);
  plansMigrated = true;
}

// Та сама назва серед незроблених: спершу спільна, тоді моя, тоді другого. Регістр і кирилиця — у JS (LOWER у SQLite лише латиниця)
async function sameIdea(db, side, title) {
  const { results } = await db.prepare('SELECT * FROM ideas WHERE done = 0').all();
  const key = title.toLowerCase();
  const rank = (r) => (bothLike(r) ? 0 : r.author === side ? 1 : 2);
  return results.filter((r) => r.title.toLowerCase() === key).sort((a, b) => rank(a) - rank(b))[0] || null;
}

// deck — чого я ще не оцінив(ла); ours — збіги; mine — мої ❤️ без збігу.
// mine однаковий і коли другий натиснув ✕, і коли ще не дивився — так і задумано
// «🍿 Смотрим вместе» (js/film.js): один сеанс на двох — doc film { id, title, link, plan, by, at, state, base, start, ready, seen, … }.
// state: lobby → run ⇄ pause → end. Час фільму на обох телефонах — base + (тепер − start) за годинником сервера; start
// призначаємо наперед (FILM_LEAD), щоб відлік 3-2-1 почався водночас. Зміни — json_set з умовою: двоє тиснуть разом
const FILM_LEAD = 6000;
const FILM_IDLE = 3 * 3600e3;
const FILM_RX = ['😂', '😱', '🥹', '❤️', '🍿'];
const FILM_WHY = ['tea', 'minute', 'busy', 'talk'];
const filmPos = (d, now) => d.base + (d.state === 'run' ? Math.max(0, now - d.start) : 0);
const filmLive = (d, now = Date.now()) => !!d && d.state !== 'end' && now - Math.max(d.at, d.seen?.vin || 0, d.seen?.vona || 0) < FILM_IDLE;
const filmBrief = (d, side) => (filmLive(d) ? { id: d.id, title: d.title, state: d.state, mine: d.by === side } : null);
// Зірки другого — лише коли поставили обоє
const starsView = (s = {}, side) => ({ me: s[side] || 0, wrote: !!s[other(side)], them: s[side] && s[other(side)] ? s[other(side)] : 0 });
function filmView(d, side, talk, from = 0) {
  const now = Date.now();
  if (!d || (d.state !== 'end' && !filmLive(d, now)) || (d.state === 'end' && now - d.endAt > DAY_MS / 2)) return { film: null, now, talk };
  const them = other(side);
  return { now, talk, film: {
    id: d.id, title: d.title, link: d.link || null, state: d.state, mine: d.by === side, base: d.base, start: d.start || 0,
    ready: { me: !!d.ready[side], them: !!d.ready[them] }, here: now - (d.seen[them] || 0) < 25e3,
    pause: d.pause ? { mine: d.pause.by === side, why: d.pause.why || null } : null,
    shift: d.shift ? { mine: d.shift.by === side, d: d.shift.d, at: d.shift.at } : null,
    rxn: d.rx.length, rx: d.rx.slice(from).map((x) => [x.s === side ? 1 : 0, x.e, x.p]),
    stars: starsView(d.stars, side), ticket: d.ticket || null,
  } };
}
async function filmRoute(req, env, side, act, notify, url) {
  const db = env.DB;
  const m = req.method;
  const now = Date.now();
  const them = other(side);
  const b = m === 'POST' ? await readJson(req) : null;
  if (b && (typeof b !== 'object' || Array.isArray(b))) throw fail(400, 'json');
  const from = Math.max(0, Math.trunc(Number(b ? b.rxn : url.searchParams.get('rxn'))) || 0);
  const [d, call] = await Promise.all([getDoc(db, 'film'), getDoc(db, 'call')]);
  const talk = call?.state === 'live';
  const reply = async (fresh) => json(filmView(fresh === undefined ? await getDoc(db, 'film') : fresh, side, talk, from));
  // Зміна лише того самого сеансу в тому самому стані; false — хтось випередив
  const patch = async (set, args, cond = '', more = []) => !!(await db.prepare(`UPDATE docs SET v = ${set}, updated = ? WHERE k = 'film' AND json_extract(v, '$.id') = ? ${cond}`)
    .bind(...args, now, d.id, ...more).run()).meta?.changes;

  if (m === 'GET' && !act) {
    // «Тут» — не на кожне опитування: раз на 10 с
    if (d && now - (d.seen[side] || 0) > 10e3 && (d.state === 'end' || filmLive(d, now))) {
      await patch(`json_set(v, '$.seen.${side}', ?)`, [now]);
      d.seen[side] = now;
    }
    return reply(d);
  }
  if (m !== 'POST') throw fail(405, 'method');
  const link = (v) => { const s = String(v || '').trim(); if (s && !/^(e1\.|https?:\/\/)/.test(s)) throw fail(400, 'link'); return s.slice(0, 3000) || null; };

  if (!act) {
    const plan = b.plan ? await db.prepare('SELECT * FROM ideas WHERE id = ?').bind(String(b.plan)).first() : null;
    const title = String(b.title || plan?.title || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!title) throw fail(400, 'title');
    const doc = { id: newId(), title, link: link(b.link), plan: plan && bothLike(plan) && !plan.done ? plan.id : null, by: side, at: now, state: 'lobby',
      base: 0, start: 0, ready: {}, seen: { [side]: now }, pause: null, shift: null, rx: [], stars: {} };
    // Сеанс уже йде (другий покликав щойно) — приєднуємось до нього, а не перекриваємо
    const made = await db.prepare(`INSERT INTO docs (k, v, updated) VALUES ('film', ?1, ?2) ON CONFLICT (k) DO UPDATE SET v = excluded.v, updated = excluded.updated
      WHERE docs.v = 'null' OR json_extract(docs.v, '$.state') = 'end' OR docs.updated < ?3`).bind(JSON.stringify(doc), now, now - FILM_IDLE).run();
    if (made.meta?.changes) {
      // Посеред розмови кличе сама «Звонилка» — друге сповіщення зайве
      if (talk) await putLiveCall(db, { ...call, game: { by: side, key: 'film', at: now } });
      else notify.send(them, { title: `🍿 ${sender(side, 'Он зовёт', 'Она зовёт')} смотреть кино`, body: title, tag: 'film', go: 'film' });
    }
    return reply();
  }
  if (!d || b.id !== d.id) throw fail(409, 'film');

  if (act === 'link') {
    await patch("json_set(v, '$.link', ?)", [link(b.link)]);
  } else if (act === 'ready') {
    await patch(`json_set(v, '$.ready.${side}', ?)`, [b.on === false ? null : now], "AND json_extract(v, '$.state') IN ('lobby', 'pause')");
    await patch("json_set(v, '$.state', 'run', '$.start', ?, '$.ready', json('{}'), '$.pause', NULL)", [now + FILM_LEAD],
      "AND json_extract(v, '$.state') IN ('lobby', 'pause') AND json_extract(v, '$.ready.vin') IS NOT NULL AND json_extract(v, '$.ready.vona') IS NOT NULL");
  } else if (act === 'pause') {
    const why = FILM_WHY.includes(b.why) ? b.why : null;
    if (d.state === 'run') {
      await patch("json_set(v, '$.state', 'pause', '$.base', ?, '$.ready', json('{}'), '$.pause', json(?))", [filmPos(d, now), JSON.stringify({ by: side, why })],
        "AND json_extract(v, '$.state') = 'run' AND json_extract(v, '$.start') = ?", [d.start]);
    } else if (why && d.pause?.by === side) await patch("json_set(v, '$.pause.why', ?)", [why], "AND json_extract(v, '$.state') = 'pause'");
  } else if (act === 'shift') {
    const by = Math.trunc(Number(b.d));
    if (!Number.isFinite(by) || !by || Math.abs(by) > 6 * 3600e3) throw fail(400, 'shift');
    if (d.state === 'lobby' || d.state === 'end') throw fail(409, 'state');
    await patch("json_set(v, '$.base', MAX(json_extract(v, '$.base') + ?, ?), '$.shift', json(?))",
      [by, d.state === 'run' ? -Math.max(0, now - d.start) : 0, JSON.stringify({ by: side, d: by, at: now })]);
  } else if (act === 'rx') {
    if (!FILM_RX.includes(b.e)) throw fail(400, 'rx');
    if (d.state === 'run' || d.state === 'pause') {
      await patch("json_insert(v, '$.rx[#]', json(?))", [JSON.stringify({ s: side, e: b.e, p: Math.round(filmPos(d, now) / 1000) })], "AND json_array_length(v, '$.rx') < 500");
    }
  } else if (act === 'end') {
    // Ще не почали — просто скасувати; інакше — титри
    if (d.state === 'lobby') await db.prepare("DELETE FROM docs WHERE k = 'film' AND json_extract(v, '$.id') = ? AND json_extract(v, '$.state') = 'lobby'").bind(d.id).run();
    else await patch("json_set(v, '$.state', 'end', '$.base', ?, '$.endAt', ?)", [filmPos(d, now), now], "AND json_extract(v, '$.state') IN ('run', 'pause')");
  } else if (act === 'stars') {
    const n = Number(b.n);
    if (![1, 2, 3, 4, 5].includes(n)) throw fail(400, 'stars');
    // Обидві оцінки відкриті — вже не змінити
    if (d.state !== 'end' || (d.stars.vin && d.stars.vona)) throw fail(409, 'stars');
    await patch(`json_set(v, '$.stars.${side}', ?)`, [n], "AND (json_extract(v, '$.stars.vin') IS NULL OR json_extract(v, '$.stars.vona') IS NULL)");
    const cur = await getDoc(db, 'film');
    if (cur?.ticket) await db.prepare("UPDATE docs SET v = json_set(v, '$.film.stars', json(?)), updated = ? WHERE k = ? AND json_extract(v, '$.film.id') = ?")
      .bind(JSON.stringify(cur.stars), now, PLAN_MEM + cur.ticket, d.id).run();
  } else if (act === 'ticket') {
    if (d.state !== 'end') throw fail(409, 'state');
    return json({ ...filmView(await filmTicket(db, side, d, notify), side, talk, from), ticket: true });
  } else throw fail(404, 'path');
  return reply();
}
// Квиток у «Наши билеты»: план, з якого почали, стає зробленим; без плану — свій рядок ideas (id film…, у чат не йде).
// Кожен крок можна повторити: натиснули обоє чи обірвався звʼязок — квиток один
async function filmTicket(db, side, d, notify) {
  const now = Date.now();
  const plan = d.plan && await db.prepare('SELECT id FROM ideas WHERE id = ?').bind(d.plan).first('id');
  const id = plan || `film${d.id.slice(0, 12)}`;
  if (plan) {
    await db.batch([db.prepare('UPDATE ideas SET done = 1 WHERE id = ?').bind(id), db.prepare('DELETE FROM docs WHERE k = ?').bind(PLAN_DATE + id)]);
  } else {
    await db.prepare("INSERT OR IGNORE INTO ideas (id, author, cat, title, note, vote_vona, vote_vin, ai, done, matched, created) VALUES (?, ?, 'home', ?, NULL, 1, 1, 0, 1, ?, ?)")
      .bind(id, d.by, d.title, d.at, d.at).run();
  }
  const fresh = await memStart(db, id, d.at);
  const rx = {};
  for (const x of d.rx) rx[x.e] = (rx[x.e] || 0) + 1;
  const { stars } = await getDoc(db, 'film') || d;
  await db.batch([
    db.prepare("UPDATE docs SET v = json_set(v, '$.film', json(?)), updated = ? WHERE k = ?").bind(JSON.stringify({ id: d.id, title: d.title, min: Math.round(d.base / 60e3), rx, stars }), now, PLAN_MEM + id),
    db.prepare("UPDATE docs SET v = json_set(v, '$.ticket', ?), updated = ? WHERE k = 'film' AND json_extract(v, '$.id') = ?").bind(id, now, d.id),
  ]);
  if (fresh) notify.send(other(side), { title: '🎞 Билет в кино — в альбоме', body: `«${d.title}» — половинка твоя. Запиши, чем запомнилось`, tag: 'plan-mem', go: 'album' });
  return getDoc(db, 'film');
}
async function plansRoute(req, db, side, rest, notify) {
  const m = req.method;
  await migrateWishes(db);
  const me = VOTE_COL[side];
  const them = VOTE_COL[other(side)];

  if (m === 'GET' && !rest) {
    const [{ results }, dates, mems] = await Promise.all([db.prepare('SELECT * FROM ideas ORDER BY created DESC, id').all(), planDates(db), planMems(db)]);
    return json({
      deck: results.filter((r) => r[me] == null).reverse().map((r) => ideaView(r, side)),
      ours: results.filter(bothLike).sort((a, b) => b.matched - a.matched).map((r) => ({ ...matchView(r, side), when: r.done ? null : whenView(dates.get(r.id), side), mem: r.done ? memView(mems.get(r.id), side) : null })),
      // Мої ❤️ без збігу — однаково, що б другий не відповів: ні «✕», ні «⏳» назовні не виходять
      mine: results.filter((r) => r[me] === 1 && !bothLike(r)).map((r) => ideaView(r, side)),
      // «Отложенные» — мої ⏳ (автор про них не знає); мій ✕ (-1) у мене ніде не показується
      later: results.filter((r) => r[me] === 0).map((r) => ideaView(r, side)),
      // Обраний колесом — лише поки план спільний і не зроблений
      next: await planNext(db, results),
      // Сьогоднішнє обертання (одне на двох) — колесо показує його замість нового
      spin: await todaySpin(db),
      // Запрошення покрутити разом (до кінця дня): хто покликав і які теми обрав
      invite: await todayInvite(db),
    });
  }

  // Колесо вдвох. Один кличе («Крутим?») зі своїми темами — другому push; запрошення живе до кінця дня.
  // Крутити можна скільки завгодно разів — кожне обертання знову вдвох
  if (m === 'POST' && rest === 'invite') {
    const inv = await todayInvite(db);
    if (inv && inv.by !== side) throw fail(409, 'invited');
    const invite = { by: side, cats: cleanCats((await readJson(req))?.cats), at: Date.now(), day: kyivDay() };
    await putDoc(db, 'plan-invite', invite);
    // Повторне «позвать» того ж дня — без нового push, щоб не смикати
    if (!inv) notify.send(other(side), planInviteNote(side));
    return json({ invite, reaches: await hasPush(db, other(side)) });
  }
  if (m === 'DELETE' && rest === 'invite') {
    const inv = await todayInvite(db);
    if (inv && inv.by === side) await putDoc(db, 'plan-invite', null);
    return json({ ok: true });
  }

  // «Готов»: крутить може лише той, кого покликали. У колесо — теми обох разом (її + його; нічого не обрали — усі);
  // план обирає сервер, і він одразу «идём» у обох. Сектори (slots) зберігаємо — обоє бачать те саме колесо
  if (m === 'POST' && rest === 'spin') {
    const inv = await todayInvite(db);
    if (!inv || inv.by === side) throw fail(409, 'invite');
    const mine = cleanCats((await readJson(req))?.cats);
    // Порожній список у запрошенні — «усі теми»: тоді й колесо з усього
    const both = inv.cats.length ? [...new Set([...inv.cats, ...mine])] : [];
    const { results } = await db.prepare('SELECT * FROM ideas').all();
    const open = results.filter((x) => bothLike(x) && !x.done);
    const inBoth = both.length ? open.filter((x) => both.includes(x.cat)) : [];
    const pool = inBoth.length ? inBoth : open;
    if (!pool.length) throw fail(409, 'pool');
    const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0];
    const r = pool[rnd() % pool.length];
    // На колесі до 12 секторів: обраний і випадкові інші з тієї ж добірки
    const rest12 = pool.filter((x) => x.id !== r.id).sort(() => rnd() - 2 ** 31).slice(0, WHEEL_SLOTS - 1);
    const slots = [r, ...rest12].sort(() => rnd() - 2 ** 31).map((x) => x.id);
    const spin = { id: r.id, by: side, with: inv.by, at: Date.now(), day: kyivDay(), cats: inBoth.length ? both : [], slots };
    await putDoc(db, 'plan-spin', spin);
    await putDoc(db, 'plan-next', { id: r.id, by: side, at: spin.at });
    await putDoc(db, 'plan-invite', null);
    notify.send(inv.by, planGoNote(side));
    return json({ spin, reaches: await hasPush(db, inv.by) });
  }

  if (m === 'POST' && !rest) {
    const b = await readJson(req);
    const f = ideaFields(b);
    if (!f.title) throw fail(400, 'title');
    const fromAi = b.ai === true;
    const same = await sameIdea(db, side, f.title);
    if (same) {
      if (bothLike(same)) return json({ ...ideaView(same, side), dup: true, match: true, idea: matchView(same, side) });
      if (same.author !== side) {
        // Другий уже пропонував те саме — це моє ❤️, тобто збіг
        const at = Date.now();
        await db.prepare(`UPDATE ideas SET ${me} = 1, matched = CASE WHEN ${them} = 1 THEN ? ELSE matched END WHERE id = ?`).bind(at, same.id).run();
        const after = await db.prepare('SELECT * FROM ideas WHERE id = ?').bind(same.id).first();
        if (after && bothLike(after)) {
          if (after.matched === at) notify.send(other(side), planMatchNote(after.title));
          return json({ ...ideaView(after, side), match: true, idea: matchView(after, side) });
        }
      } else {
        // 🍓 — настрій, а не ідея раз назавжди: якщо другий уже відповів, прийде знову. Відповідь автору однакова
        // в обох випадках — інакше з неї було б видно, що відповідали
        if (same.cat === 'love') {
          const answered = same[them] != null;
          same.created = Date.now();
          await db.prepare(`UPDATE ideas SET created = ?, ${them} = NULL WHERE id = ? AND COALESCE(${them}, 0) <> 1`).bind(same.created, same.id).run();
          if (answered) notify.send(other(side), planNewNote(side, same.title, same.cat));
        }
        return json({ ...ideaView(same, side), dup: true });
      }
    }
    const { row, stmt } = ideaInsert(db, side, f, fromAi ? 1 : 0, Date.now());
    await stmt.run();
    // Від ШІ — push лише на першу ідею пачки, решта тихо доповнює той самий рядок у чаті
    const inBatch = fromAi && await db.prepare('SELECT 1 FROM ideas WHERE author = ? AND ai = 1 AND created > ? AND id != ? LIMIT 1')
      .bind(side, row.created - AI_BATCH, row.id).first();
    if (!inBatch) notify.send(other(side), planNewNote(side, f.title, f.cat));
    return json(ideaView(row, side), 201);
  }

  const half = /^([a-z0-9]{1,32})\/(mem|photo)$/.exec(rest);
  if (half) return planMem(req, db, side, half[1], half[2], notify);
  if (!PLAN_ID.test(rest)) throw fail(404, 'not found');
  const r = await db.prepare('SELECT * FROM ideas WHERE id = ?').bind(rest).first();
  if (!r) throw fail(404, 'not found');

  if (m === 'PUT') {
    const b = await readJson(req);
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw fail(400, 'json');
    if ('vote' in b) {
      if (b.vote !== -1 && b.vote !== 0 && b.vote !== 1) throw fail(400, 'vote');
      // Голос — один раз, але ⏳ «потом» можна змінити на ❤️ чи ✕ («Отложенные»); збіг фіксуємо тим самим запитом,
      // щоб два одночасні ❤️ не розминулись
      const votedAt = Date.now();
      await db.prepare(`UPDATE ideas SET ${me} = ?, `
        + `matched = CASE WHEN ? = 1 AND ${them} = 1 THEN ? ELSE matched END WHERE id = ? `
        + `AND (${me} IS NULL OR (${me} = 0 AND ? <> 0))`)
        .bind(b.vote, b.vote, votedAt, r.id, b.vote).run();
      const after = await db.prepare('SELECT * FROM ideas WHERE id = ?').bind(r.id).first();
      // Збіг поставив саме цей запит (matched = наш час) — другому push; два одночасні ❤️ не дадуть двох
      if (after && bothLike(after) && after.matched === votedAt) notify.send(other(side), planMatchNote(after.title));
      // Без збігу — лише false: ні «ще не дивився», ні «✕» назовні не виходить
      return json(after && bothLike(after) ? { match: true, idea: matchView(after, side) } : { match: false });
    }
    if ('when' in b || b.go === true || b.wait === true) return planWhen(db, side, r, b, notify);
    if ('done' in b) {
      if (!bothLike(r)) throw fail(409, 'match');
      const done = b.done ? 1 : 0;
      await db.prepare('UPDATE ideas SET done = ? WHERE id = ?').bind(done, r.id).run();
      const key = PLAN_MEM + r.id;
      if (!done) {
        // Повернули в плани: порожній квиток зникає, дописаний чекає наступного «Сделали»
        const mem = r.done ? await getDoc(db, key) : null;
        if (mem && !mem.img && !mem.film && !Object.keys(mem.words).length) await db.prepare('DELETE FROM docs WHERE k = ?').bind(key).run();
        return json({ ok: true, done: false });
      }
      const when = await getDoc(db, PLAN_DATE + r.id);
      const now = Date.now();
      const fresh = !r.done && await memStart(db, r.id, when?.ok && when.at && when.at <= now ? when.at : now);
      await db.prepare('DELETE FROM docs WHERE k = ?').bind(PLAN_DATE + r.id).run();
      if (fresh) notify.send(other(side), { title: '🎞 Было!', body: `«${r.title}» — половинка билета твоя. Запиши, чем запомнилось`, tag: 'plan-mem', go: 'album' });
      return json({ ok: true, done: true, mem: memView(await getDoc(db, key), side) });
    }
    throw fail(400, 'json');
  }

  if (m === 'DELETE') {
    if (r.author !== side) throw fail(403, 'forbidden');
    // Умова в самому DELETE: другий міг щойно поставити ❤️ — спільний план уже не прибрати.
    // COALESCE: без нього NULL (ще не дивився) дав би NULL замість «так» і видав би різницю з ✕
    const res = await db.prepare('DELETE FROM ideas WHERE id = ? '
      + 'AND NOT (COALESCE(vote_vona, 0) = 1 AND COALESCE(vote_vin, 0) = 1)').bind(r.id).run();
    if (!res.meta?.changes) throw fail(409, 'match');
    return json({ ok: true });
  }

  throw fail(405, 'method');
}

const PLAN_TOPICS = {
  date: 'свидание вдвоём вне дома: прогулка, кафе, кино, концерт, необычное место в городе',
  culture: 'культурный выход вдвоём: театр, балет, опера, концерт, экскурсия, выставка, музей',
  active: 'активное вдвоём: спорт, походы, велосипед, каток, танцы, движение на воздухе',
  family: 'время вместе с друзьями или семьёй: гости, родители, компания, двойное свидание',
  holidays: 'праздники и свои традиции пары: Новый год, годовщина, дни рождения, маленькие ритуалы',
  dreams: 'общие мечты и цели пары: большое путешествие, дом, накопить, выучить, научиться, сделать за год',
  trip: 'поездка вдвоём: на выходные недалеко или в отпуск, с конкретным местом и занятием',
  home: 'вечер или выходной дома вдвоём: готовить, играть, смотреть, мастерить, устроить уют',
  pets: 'время вдвоём вместе с питомцами',
  love: 'романтичная близость вдвоём дома: нежный вечер, ночь только для двоих, игривое свидание; намёком и красиво, без откровенных подробностей',
  other: 'что-то новое вдвоём: научиться, попробовать, сделать своими руками, завести маленькую традицию',
  distance: 'свидание на расстоянии, когда живём в разных городах: по видеосвязи, переписка, посылки, одно занятие в одно время',
  nature: 'природа вдвоём: лес, вода, рассвет, звёзды, пикник, костёр',
  food: 'вкусное вдвоём: кафе и рестораны, готовить вместе, дегустации, кухни разных стран',
  craft: 'творчество вдвоём: мастер-классы, рисовать, лепить, мастерить своими руками, фото',
};

// Запас ідей для «✨ Подкинуть идеи» — написаний заздалегідь (краще за відповіді маленької моделі).
// Беремо випадкові, яких ще нема в колоді; закінчився запас теми — тоді вже ШІ. [назва, пояснення], нічого особистого
const IDEA_POOL = {
  distance: [
    ['Кино в одно время', 'Включить фильм по счёту «три» и переписываться по ходу'],
    ['Ужин по видеосвязи', 'Приготовить одно и то же блюдо и поесть «вместе»'],
    ['Письмо от руки', 'Настоящее, бумажное, с открыткой или засушенным цветком внутри'],
    ['Плейлист на двоих', 'По песне в день о том, по чему скучаешь'],
    ['Одна книга на двоих', 'Читать по главе и обсуждать вечером'],
    ['Посылка-сюрприз', 'Мелочи, которые напомнят о доме'],
  ],
  nature: [
    ['Встретить рассвет', 'Термос с чаем, плед и место повыше'],
    ['Пикник у воды', 'Корзинка, покрывало и никаких планов'],
    ['В лес за грибами', 'Кто больше найдёт, тот выбирает ужин'],
    ['Звёзды за городом', 'Уехать туда, где темно, и найти свои созвездия'],
    ['Новая тропа', 'Маршрут, по которому ещё не ходили'],
    ['Вечер у костра', 'Сосиски на палочках и разговоры до темноты'],
  ],
  food: [
    ['Кухня другой страны', 'Выбрать страну наугад и найти рецепт'],
    ['Завтрак в новом кафе', 'Не торопиться и взять то, что никогда не пробовали'],
    ['Дегустация дома', 'Сыры, вино или шоколад, и оценки по десятибалльной'],
    ['Испечь пирог вместе', 'Один месит, второй украшает'],
    ['Обойти уличную еду', 'Взять всего по кусочку и выбрать лучшее'],
    ['Мастер-класс по пасте', 'Научиться и потом повторить дома'],
  ],
  craft: [
    ['Гончарный мастер-класс', 'Слепить друг другу по кружке'],
    ['Портреты друг друга', 'Чем смешнее, тем лучше, потом повесить на стену'],
    ['Фотоальбом из наших снимков', 'Распечатать, подписать и разложить по годам'],
    ['Пазл на тысячу деталей', 'По кусочку каждый вечер'],
    ['Свечи своими руками', 'Выбрать запахи и сделать на подарок'],
    ['Записать песню', 'Хоть на телефон, главное вдвоём'],
  ],
  dreams: [
    ["Путешествие мечты", "Выбрать страну, посчитать бюджет и повесить карту на холодильник"],
    ["Свой дом с садом", "Нарисовать вместе, каким он будет — до последней скамейки"],
    ["Копилка на большую мечту", "Откладывать понемногу и отмечать каждую тысячу"],
    ["Выучить язык вместе", "Страны, куда поедем, — и говорить там без переводчика"],
    ["Карта желаний на год", "Коллаж из того, что хотим успеть вдвоём"],
    ["Собака или ещё один питомец", "Обсудить, кого, когда и как будем растить"],
    ["Встретить рассвет в каждом сезоне", "Четыре рассвета за год — зимой, весной, летом и осенью"],
    ["Свадебное путешествие заново", "Повторить или устроить то, о котором мечтали"],
    ["Научиться готовить фирменное блюдо", "Одно на двоих — и угощать им гостей"],
    ["Пробежать полумарафон вместе", "Готовиться по плану и финишировать за руку"],
    ["Свой маленький огород", "Вырастить помидоры и съесть первый вместе"],
    ["Ремонт мечты в одной комнате", "Выбрать стиль, цвета и сделать своими руками"],
    ["Год без пустых выходных", "Каждые выходные — что-то новое"],
    ["Посетить десять новых городов", "И собрать по магниту из каждого"],
    ["Книга о нас", "Писать понемногу нашу историю для будущих детей"],
    ["Научиться танцевать по-настоящему", "Чтобы на свадьбе друзей все ахнули"],
    ["Финансовая подушка", "Спокойствие на полгода вперёд — и меньше тревог"],
    ["Наш семейный герб", "Придумать символ, девиз и цвета"],
  ],
  active: [
    ['Скалодром для начинающих', 'Страховать друг друга и хвалить за каждый метр'],
    ['Велопрогулка за город', 'С термосом, бутербродами и остановкой у реки'],
    ['Каток вечером под музыку', 'Держаться за руки — и падать тоже вместе'],
    ['Поход с ночёвкой', 'Рюкзаки, костёр и звёзды без городской засветки'],
    ['Сплав на байдарке', 'Учиться грести в одном ритме'],
    ['Утренняя пробежка в парке', 'А потом заслуженный завтрак'],
    ['Йога вдвоём', 'Парные асаны и много смеха, когда не получается'],
    ['Картинг', 'Кто приедет вторым — тот платит за кофе'],
    ['Лыжи или сноуборд', 'А вечером — горячий шоколад и плед'],
    ['Трамплин-парк', 'Прыгать, как в детстве, и снимать друг друга в полёте'],
    ['Скандинавская ходьба', 'Неспешно, с палками и разговорами обо всём'],
    ['Урок сапбординга', 'Кто первый упадёт в воду'],
    ['Пешеходный маршрут на 15 километров', 'Посчитать шаги и отметить финиш мороженым'],
    ['Боулинг', 'С дурацкими победными танцами после страйка'],
    ['Бадминтон или теннис в парке', 'Без счёта — просто ради удовольствия'],
    ['Конная прогулка в поле', 'Медленно, рядом и под шум ветра'],
    ['Плавание в бассейне', 'А потом сауна и никуда не спешить'],
    ['Танцевальный марафон дома', 'Час любимой музыки — и танцевать без остановки'],
    ['Забег в костюмах', 'Благотворительный, весёлый и с медалью'],
    ['Восхождение на ближайшую вершину', 'Ради вида сверху и фото на память'],
  ],
  family: [
    ['Ужин у родителей', 'С тортом, который испечём вместе'],
    ['Пригласить друзей на настолки', 'Кто проигрывает — моет посуду'],
    ['Двойное свидание', 'С парой, с которой нам всегда весело'],
    ['Пикник большой компанией', 'Каждый приносит своё фирменное блюдо'],
    ['Шашлыки на природе', 'Мангал, гитара и разговоры до темноты'],
    ['Вечер воспоминаний с семьёй', 'Старые альбомы и истории, которые мы ещё не слышали'],
    ['Позвать друзей на домашний кинопоказ', 'Голосованием выбрать фильм'],
    ['Поездка с друзьями на выходные', 'Домик, баня и общий завтрак'],
    ['Помочь родителям на даче', 'Работа вместе — и чай на веранде'],
    ['Караоке-вечер с друзьями', 'Песни, которые все знают наизусть'],
    ['Семейный ужин с новым рецептом', 'Каждый готовит по одному блюду'],
    ['Квиз-вечер командой', 'Собрать друзей и выиграть приз'],
    ['Навестить бабушку и дедушку', 'Послушать их истории про молодость'],
    ['Праздничный бранч для друзей', 'Блины, кофе и долгие разговоры'],
    ['Мастер-класс компанией', 'Гончарный, кулинарный или винный'],
    ['Вечеринка в пижамах', 'С друзьями, какао и мультиками'],
    ['Познакомить друг друга со старыми друзьями', 'Посидеть там, где мы росли'],
    ['Семейная фотосессия', 'Все вместе — и с питомцами'],
  ],
  holidays: [
    ['Наша новогодняя традиция', 'Придумать ритуал, который будем повторять каждый год'],
    ['Украсить ёлку вместе', 'С горячим какао и новогодними фильмами'],
    ['Годовщина как в первый раз', 'Повторить наше первое свидание'],
    ['День рождения-сюрприз', 'Каждая мелочь — о том, что любит именинник'],
    ['Письма друг другу на годовщину', 'И открывать их каждый год'],
    ['Масленица с блинами', 'Кто испечёт самый ровный блин'],
    ['Пасхальный завтрак', 'Покрасить яйца и устроить битву'],
    ['Хэллоуин в костюмах-парах', 'Придумать парный образ'],
    ['Встретить первый снег', 'Выйти на улицу и загадать желание'],
    ['Свой маленький праздник', 'День, который отмечаем только мы двое'],
    ['Ночь на Ивана Купалу', 'Венки, костёр и поиски папоротника'],
    ['День святого Валентина без шаблонов', 'Никаких ресторанов — только своё, придуманное'],
    ['Встречать рассвет первого января', 'Тихо, с шампанским и пледом'],
    ['Адвент-календарь друг для друга', 'Маленький сюрприз каждый день до праздника'],
    ['Новогодний список желаний', 'Записать, что хотим успеть за год вместе'],
    ['Осенний праздник урожая', 'Ярмарка, тыквы и пирог'],
    ['Отметить круглое число дней вместе', 'Тысяча, две тысячи — любой красивый повод'],
    ['Праздничный ужин в стиле другой страны', 'Новый год по-итальянски или Рождество по-французски'],
  ],
  culture: [
    ['Премьера в театре', 'Нарядиться, взять программку и обсудить всё в антракте'],
    ['Балет или опера', 'Вечер, ради которого стоит достать самое красивое платье'],
    ['Концерт любимой группы', 'Петь все песни вслух и не стесняться'],
    ['Органный концерт в соборе', 'Музыка, от которой мурашки, и полумрак под сводами'],
    ['Пешая экскурсия по старому городу', 'С гидом, который знает все легенды и тайные дворики'],
    ['Ночная экскурсия', 'Город после заката совсем другой — с огнями и страшилками'],
    ['Экскурсия по крышам', 'Город сверху, ветер и фото, которых нет ни у кого'],
    ['Мюзикл', 'Выйти с песней в голове и напевать её всю неделю'],
    ['Стендап-вечер', 'Смеяться до слёз и потом пересказывать шутки друг другу'],
    ['Камерный спектакль в маленьком театре', 'Где актёры в двух шагах и видно каждую эмоцию'],
    ['Выставка, о которой все говорят', 'И выбрать по одной картине, которую повесили бы дома'],
    ['Ночь музеев', 'Пройти как можно больше залов, пока город не спит'],
    ['Симфонический оркестр', 'Классика, саундтреки к фильмам или вечер музыки из игр'],
    ['Джазовый вечер в клубе', 'Полумрак, коктейль и саксофон'],
    ['Экскурсия по замку или дворцу', 'Представить, как жили здесь сто лет назад'],
    ['Концерт при свечах', 'Сотни свечей, струнный квартет и любимые мелодии'],
    ['Театр под открытым небом', 'Летний вечер, плед и сцена среди деревьев'],
    ['Закулисье театра', 'Экскурсия туда, куда зрителей обычно не пускают'],
    ['Кинопоказ под звёздами', 'Кино на открытой площадке с пледом и попкорном'],
    ['Фестиваль уличных музыкантов', 'Гулять от сцены к сцене и находить новые любимые песни'],
    ['Экскурсия по местам из любимой книги', 'Пройти маршрутом героев'],
    ['Билеты на дальний ряд в последний момент', 'Спонтанно — на то, что идёт сегодня вечером'],
  ],
  date: [
    ['Ужин в ресторане другой кухни', 'Выбрать страну наугад по карте и найти её кухню в городе'],
    ['Вечер в планетарии', 'Найти на звёздном небе Стрельца — наше созвездие'],
    ['Прогулка без маршрута', 'Сворачивать туда, куда покажет подброшенная монетка'],
    ['Кино на последнем ряду', 'С большим ведром попкорна на двоих'],
    ['Мастер-класс по керамике', 'Слепить друг другу по чашке и потом пить из них чай'],
    ['Завтрак в кафе на рассвете', 'Встать пораньше и поймать первые лучи с горячим кофе'],
    ['Живой концерт в маленьком зале', 'Джаз, акустика или хор — главное, чтобы рядом и вживую'],
    ['Фотопрогулка по старому городу', 'Снять друг друга так, как никто ещё не снимал'],
    ['Свидание как в первый раз', 'Прийти по отдельности и познакомиться заново'],
    ['Вечер настольных игр в антикафе', 'Проигравший заказывает десерт'],
    ['Каток с горячим глинтвейном', 'Держаться за руки — по-честному, для равновесия'],
    ['Музей, где оба ни разу не были', 'И выбрать по одному любимому экспонату'],
    ['Пикник в парке с пледом', 'Корзинка, бутерброды и никаких телефонов'],
    ['Колесо обозрения на закате', 'Загадать желание на самом верху'],
    ['Дегустация сыра или вина', 'Записывать свои оценки и сравнить в конце'],
    ['Танцевальный урок для двоих', 'Сальса, бачата или вальс — кто кому отдавит ноги'],
    ['Ночная прогулка по набережной', 'Огни, тишина и разговоры обо всём'],
    ['Свидание в книжном магазине', 'Выбрать друг другу по книге, не показывая обложку'],
    ['Уличная еда на ярмарке', 'Попробовать то, что никогда раньше не решались'],
    ['Квест-комната вдвоём', 'Проверить, какая из нас команда'],
    ['Ботанический сад или оранжерея', 'Найти самый странный цветок'],
    ['Караоке в отдельной комнате', 'Спеть дуэтом нашу песню'],
    ['Свидание-сюрприз', 'Один придумывает всё, второй узнаёт только место встречи'],
    ['Кофе и пирожное в новой кондитерской', 'Каждый раз — новое место в городе'],
    ['Прогулка по крышам или смотровой площадке', 'Город с высоты — и мы над ним'],
    ['Свидание-квест в стиле «Амели»', 'Записки с подсказками по нашим памятным местам, а в конце — встреча'],
    ['Турист на своей улице', 'Пройти привычный маршрут и найти там незнакомые дворики и кофейни'],
    ['Рисование с бокалом вина', 'Мастер-класс, где оба не умеют рисовать — и это прекрасно'],
    ['Свидания по алфавиту', 'Каждое следующее — на новую букву: «А» — аквапарк, «Б» — боулинг…'],
    ['Лазертаг или пейнтбол', 'Выяснить, кто из нас метче, и потом лечить синяки поцелуями'],
    ['Конная прогулка', 'Медленно по лесу, а потом чай в деревенском кафе'],
  ],
  trip: [
    ['Выходные в домике в горах', 'Камин, тёплые носки и вид на вершины'],
    ['Поездка к морю не в сезон', 'Пустой пляж, ветер и чай из термоса'],
    ['Маленький город, где никогда не были', 'Сесть на первый поезд и выйти там, где понравится'],
    ['Ночь в палатке у озера', 'Костёр, звёзды и утренний туман над водой'],
    ['Гастротур по соседней стране', 'Три города — три любимых блюда'],
    ['Глэмпинг в лесу', 'Природа, но с удобной кроватью'],
    ['Поездка на поезде в купе', 'Чай в подстаканниках и разговоры до ночи'],
    ['Уикенд в европейской столице', 'Без плана — только карта и любопытство'],
    ['Винодельня с ночёвкой', 'Дегустация, виноградники и закат'],
    ['Поход по горному маршруту', 'Подняться вместе туда, где облака ниже нас'],
    ['Термальные источники', 'Тёплая вода, холодный воздух и полное расслабление'],
    ['Замки и крепости за один день', 'Почувствовать себя рыцарем и принцессой'],
    ['Поездка за осенними листьями', 'Найти самый яркий лес и наделать фото'],
    ['Остров на выходные', 'Паром, рыбный ресторан и прогулка по берегу'],
    ['Рыбалка с ночёвкой', 'Удочки, уха и тишина'],
    ['Велосипедный маршрут на целый день', 'С остановками на кофе и перекусы'],
    ['Зимний курорт', 'Лыжи, сноуборд или просто санки и горячий шоколад'],
    ['Поездка по местам нашего детства', 'Показать друг другу, где выросли'],
    ['Спа-отель на выходные', 'Халаты, массаж и ничего не делать'],
    ['Роуд-трип без бронирования', 'Ехать, куда глаза глядят, и ночевать, где понравится'],
    ['Фестиваль под открытым небом', 'Музыка, фонарики и толпа счастливых людей'],
    ['Встретить рассвет в горах', 'Подняться ночью и увидеть, как просыпается мир'],
    ['Поездка на лавандовые поля', 'Фиолетовое море до горизонта'],
    ['Город с каналами', 'Покататься на лодке и заблудиться в улочках'],
    ['Поездка к водопадам', 'Брызги, радуга и шум воды'],
  ],
  home: [
    ['Ужин при свечах дома', 'Красивая скатерть, любимое блюдо и наша музыка'],
    ['Марафон фильмов под пледом', 'Каждый выбирает по одному и не спорит'],
    ['Готовим блюдо, которое ни разу не пробовали', 'Рецепт наугад — и вместе на кухне'],
    ['Вечер настольных игр', 'Монополия, карты или пазл на тысячу деталей'],
    ['Домашний кинотеатр с проектором', 'Простыня на стене и попкорн в миске'],
    ['Испечь пиццу с нуля', 'Каждый собирает свою половину начинки'],
    ['Вечер воспоминаний', 'Пересмотреть старые фото и рассказать, что за ними'],
    ['Пижамный день', 'Никуда не выходить, только еда, сериалы и обнимашки'],
    ['Мастерим что-то своими руками', 'Свечи, картина или скворечник'],
    ['Домашний спа-вечер', 'Маски, ванна, массаж и спокойная музыка'],
    ['Завтрак в постель', 'Блинчики, кофе и никакой спешки'],
    ['Собрать большой пазл', 'И повесить его потом в рамке'],
    ['Вечер танцев в гостиной', 'Выключить свет, включить нашу музыку'],
    ['Шалаш из одеял', 'Как в детстве — с фонариком и сказками'],
    ['Кулинарная битва', 'Один набор продуктов — два разных блюда'],
    ['Рисуем портреты друг друга', 'Чем смешнее — тем лучше'],
    ['Читаем вслух одну книгу', 'По главе за вечер, по очереди'],
    ['Посадить что-то на подоконнике', 'Базилик, мяту или маленькое лимонное дерево'],
    ['Вечер викторины про нас', 'Кто лучше знает другого'],
    ['Домашний фотосет', 'Свет из окна, смешные позы и лучшие кадры в рамку'],
    ['Сделать капсулу времени', 'Письма себе через пять лет — и спрятать'],
    ['Испечь печенье с предсказаниями', 'И спрятать в них свои записки'],
    ['Переставить мебель вместе', 'Устроить дома новое уютное место'],
    ['Вечер без света', 'Только свечи, гирлянда и разговоры'],
    ['Составить карту наших мечтаний', 'Коллаж из того, что хотим сделать вместе'],
    ['Выпечка с завязанными глазами', 'Один печёт вслепую, второй подсказывает словами'],
    ['Домашняя фотобудка', 'Шторка, гирлянда, смешные шляпы — и пачка снимков на холодильник'],
  ],
  pets: [
    ['Долгая прогулка в лесу с собакой', 'Новая тропинка и много палочек'],
    ['Фотосессия питомцев', 'Смешные костюмы и вкусняшки за терпение'],
    ['Пикник вместе с питомцами', 'Плед для нас, миска и игрушка для них'],
    ['Испечь лакомство для питомцев', 'Домашнее печенье по безопасному рецепту'],
    ['Поездка на природу с собакой', 'Речка, поле и свобода бегать'],
    ['Новая игрушка — вместе выбрать', 'И посмотреть, кому больше понравится'],
    ['Вечер обнимашек на диване', 'Все вместе под одним пледом'],
    ['Построить коту крепость из коробок', 'С окошками и тайными ходами'],
    ['Пляж для собак', 'Плавать, бегать и валяться в песке'],
    ['Снять смешное видео про питомцев', 'Сделать маленький фильм про их день'],
    ['Помочь приюту для животных', 'Отвезти корм или погулять с собаками из приюта'],
    ['День рождения питомца', 'Торт, колпаки и фото на память'],
    ['Совместная тренировка с собакой', 'Выучить новую команду или трюк'],
    ['Кафе, куда пускают с животными', 'Кофе для нас, вода и угощение для них'],
    ['Утренняя пробежка всей семьёй', 'Кто первый добежит до лавочки'],
    ['Нарисовать портреты питомцев', 'И повесить на стену как семейную галерею'],
    ['Новый маршрут для прогулки', 'Найти парк, где ещё не были'],
    ['Сделать питомцам уютный уголок', 'Лежанка, плед и любимые игрушки'],
  ],
  love: [
    ['Ночь только для нас', 'Телефоны выключены, свечи зажжены'],
    ['Свидание без телефонов', 'Целый вечер только друг для друга'],
    ['Утро, когда никуда не надо', 'Проснуться и никуда не вставать'],
    ['Ванна с пеной на двоих', 'Свечи, музыка и что-нибудь вкусное'],
    ['Танец на кухне под нашу песню', 'Медленно и очень близко'],
    ['Массаж при свечах', 'По очереди и без спешки'],
    ['Вечер в отеле в своём же городе', 'Как будто убежали от всего мира'],
    ['Письмо, которое прочитаем вслух', 'Написать друг другу о самом нежном'],
    ['Завтрак, который затянется до обеда', 'В постели и в обнимку'],
    ['Свидание при луне', 'Плед, звёзды и тёплое вино'],
    ['Вечер «как в первый раз»', 'Вспомнить, с чего всё началось'],
    ['Медленный танец в темноте', 'Только мы и музыка'],
    ['Подарить друг другу целый вечер', 'Один загадывает — второй исполняет'],
    ['Поцелуи под дождём', 'Выйти, когда все прячутся под зонты'],
    ['Ночь с видом на огни города', 'Номер повыше и шторы открыты'],
    ['Вечер обнимашек без причины', 'Просто потому, что соскучились'],
  ],
  other: [
    ['Научиться чему-то новому вместе', 'Онлайн-курс, язык или инструмент'],
    ['Посадить дерево', 'И приходить к нему каждый год'],
    ['Завести маленькую традицию', 'Например, пятничную пиццу или воскресный кофе'],
    ['Волонтёрский день вдвоём', 'Помочь кому-то — и почувствовать себя командой'],
    ['Список ста желаний', 'Записать всё, что хотим успеть вместе'],
    ['Попробовать экстрим', 'Скалодром, картинг или полёт на шаре'],
    ['Мастер-класс шоколатье', 'Сделать конфеты и съесть половину сразу'],
    ['Записать нашу песню', 'Хоть на телефон, хоть в студии'],
    ['Пробежать забег вместе', 'Пять километров — и медаль на двоих'],
    ['Сделать фотокнигу о нас', 'Лучшие кадры за всё время'],
    ['День без «нет»', 'Говорить друг другу только «да»'],
    ['Сыграть в туристов в своём городе', 'Экскурсия, сувениры и фото у памятников'],
    ['Йога на рассвете', 'Коврики, тишина и первые лучи'],
    ['Собрать гербарий', 'Листья и цветы из всех наших прогулок'],
    ['Испечь торт на три яруса', 'Без повода — просто потому что можем'],
    ['Обменяться ролями на день', 'Каждый делает то, что обычно делает другой'],
    ['Встретить первый снег вместе', 'Выйти и поймать снежинки на ладонь'],
    ['Написать письма в будущее', 'Открыть через год и вспомнить этот день'],
    ['Сходить на мастер-класс по коктейлям', 'И придумать свой фирменный'],
    ['Мини-поход по городу пешком', 'Пройти его из конца в конец за день'],
    ['Мастер-класс по букетам', 'Собрать друг другу по букету и унести домой'],
  ],
};

// «✨ Подкинуть идеи»: 3 пропозиції на тему — спершу із запасу, потім ШІ; у колоду не пишемо — людина обирає ❤️.
// Особисте (питомці) — лише з бази, не з коду
async function planIdeas(req, env, side) {
  if (!env.AI) throw fail(503, 'ai');
  const b = await readJson(req);
  const cat = PLAN_CATS.includes(b?.cat) ? b.cat : 'other';
  const hint = String(b?.hint || '').trim().slice(0, 120);
  await migrateWishes(env.DB);
  const [mascots, recent] = await Promise.all([
    getDoc(env.DB, 'mascots'),
    env.DB.prepare('SELECT title FROM ideas WHERE cat = ? ORDER BY created DESC LIMIT 40').bind(cat).all(),
  ]);
  const pets = Object.values(mascots || {}).map((x) => `${String(x.name || '').slice(0, 30)} (${String(x.sp || 'питомец').slice(0, 60)})`).join(', ');
  const known = (recent.results || []).map((r) => r.title);

  const system = 'Ты придумываешь для пары, куда пойти, куда поехать и как провести время вдвоём. '
    + 'Он сейчас далеко и надолго, она ждёт дома с питомцами; идеи — на то время, когда он вернётся домой. '
    + 'Каждая идея конкретная и выполнимая, с живой деталью: что именно делать, что взять, когда лучше. '
    + 'Без банальностей вроде «сходить в кино» или «погулять в парке» без изюминки. '
    + 'Учитывай, какие у них питомцы: кого можно взять с собой на прогулку или в поездку, а кто останется дома. '
    + 'Никаких слов «мама», «папа», «хозяин», «хозяйка». Без политики, войны, пошлости. '
    + 'Только русский язык, без латиницы и английских слов. '
    + 'Название — 3–8 слов, с большой буквы, без точки в конце; пояснение — одно короткое предложение. '
    + 'Ответь ТОЛЬКО JSON {"ideas": [{"title": "...", "note": "..."}]} — пять заметно разных идей.';
  const user = `Тема: ${PLAN_TOPICS[cat]}. Питомцы дома: ${pets || 'нет'}. `
    + `${hint ? `Пожелание: ${hint}. ` : ''}`
    + `${known.length ? `Уже придумано, не повторяй: ${known.map((t) => `«${t}»`).join(', ')}.` : ''}`;
  // Запас: те, чого ще нема серед ідей (за назвою), у випадковому порядку
  const knownAll = new Set((await env.DB.prepare('SELECT title FROM ideas').all()).results.map((r) => r.title.toLowerCase()));
  const shown = new Set((Array.isArray(b?.skip) ? b.skip : []).map((t) => String(t).toLowerCase()));
  const left = (IDEA_POOL[cat] || []).filter(([t]) => !knownAll.has(t.toLowerCase()) && !shown.has(t.toLowerCase()));
  if (left.length >= 3 || (left.length && !hint)) {
    const pick = left.sort(() => Math.random() - 0.5).slice(0, 3).map(([title, note]) => ({ title, note, cat }));
    return json({ ideas: pick, from: 'pool' });
  }
  const out = await askAI(env, system, user, 900, 0.95);

  const seen = new Set(known.map((t) => t.toLowerCase()));
  const fresh = [];
  for (const x of Array.isArray(out.ideas) ? out.ideas : []) {
    const f = ideaFields({ title: x?.title, note: x?.note, cat });
    f.title = f.title.replace(/^["«]|["».]$/g, '');
    // Модель любить «Кожне Слово З Великої» — лишаємо велику лише першу
    const words = f.title.split(' ');
    if (words.length > 2 && words.every((w) => /^[А-ЯЁ]/.test(w))) f.title = [words[0], ...words.slice(1).map((w) => w.toLowerCase())].join(' ');
    const all = `${f.title} ${f.note || ''}`;
    if (!f.title || LATIN_WORD.test(all) || PLAN_WORDS.test(all) || seen.has(f.title.toLowerCase())) continue;
    seen.add(f.title.toLowerCase());
    fresh.push(f);
  }
  if (!fresh.length) throw fail(502, 'ai');
  return json({ ideas: fresh.slice(0, 3), from: 'ai' });
}

// ── Push-сповіщення ───────────────────────────────────────────────────────
// Web Push: VAPID (RFC 8292) + шифрування вмісту aes128gcm (RFC 8291) на Web Crypto, без бібліотек.
// Без ключа VAPID (локально) усе мовчки нічого не робить. Текст листа в сповіщення не кладемо — його видно на заблокованому екрані

const PUSH_HOSTS = /(^|\.)(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const APP_URL = 'https://vitaliylobko.github.io/raduvalka/';
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (str) => Uint8Array.from(atob(String(str).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

// Відкритий ключ VAPID — з самого закритого (у JWK є x і y): деплой стирає звичайні змінні, а секрет лишається.
// Ключ виходить той самий, тож підписки телефонів не ламаються
function vapidPublic(env) {
  if (env.VAPID_PUBLIC) return env.VAPID_PUBLIC;
  if (!env.VAPID_PRIVATE) return null;
  const { x, y } = JSON.parse(env.VAPID_PRIVATE);
  return b64u(Uint8Array.from([4, ...unb64u(x), ...unb64u(y)]));
}
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of parts) {
    out.set(x, o);
    o += x.length;
  }
  return out;
};

async function hkdf(salt, ikm, info, bytes) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}

// RFC 8291: один запис aes128gcm. asKeys і salt — параметри, щоб тест звірився з прикладом із RFC
export async function encryptPush(sub, payload, { asKeys, salt } = {}) {
  const uaPublic = unb64u(sub.p256dh);
  const auth = unb64u(sub.auth);
  const pair = asKeys || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, pair.privateKey, 256));
  const ikm = await hkdf(auth, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const s16 = salt || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(s16, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(s16, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // 0x02 — роздільник останнього (єдиного) запису
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(payload), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);
  return concat(s16, rs, new Uint8Array([asPublic.length]), asPublic, sealed);
}

// VAPID JWT, підпис ES256 (Web Crypto одразу дає r‖s, як треба для JWT)
export async function vapidAuth(env, endpoint) {
  const jwk = JSON.parse(env.VAPID_PRIVATE);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: APP_URL,
  })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${claims}`));
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${vapidPublic(env)}`;
}

// Ніч у поясі телефону отримувача — без звуку й вібрації, але сповіщення лишається
function quietAt(tz) {
  try {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: tz || 'UTC' }).format(new Date()));
    return hour >= 23 || hour < 7;
  } catch {
    return false;
  }
}

// Одна підписка: 404/410 — телефон відписався, прибираємо
async function pushOne(env, sub, note) {
  // «Нужна помощь» — і вночі зі звуком, і з високим пріоритетом (Android не відкладає до пробудження);
  // loud — разовий виняток із нічної тиші (новорічне «загадуємо бажання» о 23:58)
  const body = await encryptPush(sub, JSON.stringify({ ...note, silent: !note.urgent && (!!note.silent || (!note.loud && quietAt(sub.tz))) }));
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      authorization: await vapidAuth(env, sub.endpoint),
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      // Дзвінок застаріває за хвилину — не будити телефон, що ввімкнувся через годину
      // Комп (не телефон і не «Звонилка») — 15 хв: увімкнули через день — не сиплеться все, що вже бачили на телефоні
      ttl: String(isApp(sub) || phoneOf(sub) ? note.ttl || 86400 : Math.min(note.ttl || 86400, 900)),
      urgency: note.urgent || HIGH_TAGS.test(note.tag || '') ? 'high' : 'normal',
    },
    body,
  });
  if (res.status === 404 || res.status === 410) {
    await env.DB.prepare('DELETE FROM push WHERE endpoint = ?').bind(sub.endpoint).run();
  }
  return res.status;
}

// Журнал сповіщень (без тексту): що відповів push-сервіс кожній підписці і що телефон сам сказав про себе при старті —
// видно, дійшло чи ні і чи не зникла підписка. Помилка журналу нічого не ламає
async function pushLog(db, side, entry) {
  try {
    const k = `push-log:${side}`;
    await putDoc(db, k, [...((await getDoc(db, k)) || []), { at: Date.now(), ...entry }].slice(-80));
  } catch (e) { console.error('push-log', e); }
}

const isApp = (s) => /^app /.test(s.dev || '');
const phoneOf = (s) => /^(?:app|Android \S+) (.+)$/.exec(s.dev || '')?.[1];
const took = (code) => code >= 200 && code < 300;
// Скільки чекати «Звонилку»: Google міг прийняти push, а телефон її приспати. Дзвінок живе хвилину — чекаємо менше
const APP_WAIT = 12_000;
const CALL_WAIT = 7_000;

const ringOf = async (db, side) => (await getDoc(db, `mine:${side}`))?.ring || RING_KEYS[0];

// У того, кому push, гроза: мовчимо, крім «Нужна помощь» (застосунок усе одно оновиться — pulse)
const stormMutes = async (db, side, note) => note.tag !== 'sos' && !!await stormOf(db, side);

async function pushSide(env, side, note) {
  await bumpPulse(env.DB, [side]).catch(() => {});
  if (!env.VAPID_PRIVATE || await stormMutes(env.DB, side, note)) return [];
  // Дзвінок — мелодією, яку вибрав той, кому дзвонять
  if (note.go === 'call') note = { ...note, ring: await ringOf(env.DB, side) };
  const { results } = await env.DB.prepare('SELECT * FROM push WHERE side = ?').bind(side).all();
  const send = (sub, extra) => pushOne(env, sub, { ...note, ...extra }).catch((e) => { console.error('push', e); return 0; });
  // «Звонилка» прийняла — Chrome того самого телефона мовчить; не прийняла (видалили) — показує він
  const apps = results.filter(isApp).map((sub) => ({ sub, n: sub.ack ? crypto.randomUUID() : null }));
  const codes = await Promise.all(apps.map(async ({ sub, n }) => {
    if (!n) return send(sub);
    await env.DB.prepare('INSERT INTO notes (id, endpoint, side, tag, at) VALUES (?, ?, ?, ?, ?)').bind(n, sub.endpoint, side, note.tag || null, Date.now()).run();
    return send(sub, { n, at: Date.now() });
  }));
  const good = apps.filter((x, i) => took(codes[i]));
  const shown = new Set(good.map((x) => phoneOf(x.sub)));
  const rest = results.filter((s) => !isApp(s) && !(phoneOf(s) && shown.has(phoneOf(s))));
  codes.push(...await Promise.all(rest.map((s) => send(s))));
  // «⚙️ Техническое»: чим відповіли push-сервіси останнього разу (201 — прийняли, ще не означає «показали»)
  await putDoc(env.DB, `push-last:${side}`, { at: Date.now(), n: codes.length, ok: codes.filter(took).length,
    bad: [...new Set(codes.filter((c) => !took(c)))] }).catch(() => {});
  await pushLog(env.DB, side, { tag: note.tag, r: [...apps.map((x) => x.sub), ...rest].map((s, i) => `${s.endpoint.slice(-6)}:${codes[i]}`) });
  await backup(env, side, note, good.filter((x) => x.n), results.filter((s) => !isApp(s)), send);
  return codes;
}

// «Звонилка» не підтвердила сповіщення — показує Chrome того самого телефона. Хто перший вписав себе в notes.by, той і показує:
// запізніла «Звонилка» побачить web і промовчить
async function backup(env, side, note, waiting, browsers, send) {
  const pairs = waiting.map((x) => ({ ...x, subs: browsers.filter((s) => phoneOf(s) && phoneOf(s) === phoneOf(x.sub)) })).filter((x) => x.subs.length);
  if (!pairs.length) return;
  await new Promise((ok) => { setTimeout(ok, env.APP_WAIT ?? (note.tag === 'call' ? CALL_WAIT : APP_WAIT)); });
  for (const { n, subs } of pairs) {
    const res = await env.DB.prepare("UPDATE notes SET by = 'web' WHERE id = ? AND by IS NULL").bind(n).run();
    if (!res.meta?.changes) continue;
    const codes = await Promise.all(subs.map((s) => send(s)));
    if (!codes.some(took)) await env.DB.prepare('UPDATE notes SET by = NULL WHERE id = ?').bind(n).run();
    await pushLog(env.DB, side, { tag: `${note.tag} (звонилка мовчить)`, r: subs.map((s, i) => `${s.endpoint.slice(-6)}:${codes[i]}`) });
  }
}

// Прочитали чат на одному пристрої — «Звонилка» прибирає сповіщення про нього. Дзвінок, «Как ты?», «Нужна помощь», ігри й хотілки лишаються
const READ_TAGS = ['letter', 'meme', 'reply', 'heart', 'checkin', 'captain', 'bell-answer', 'like', 'free'];
async function pushSeen(env, side) {
  const { results } = await env.DB.prepare(`SELECT id, endpoint FROM notes WHERE side = ? AND by = 'app' AND tag IN (${READ_TAGS.map(() => '?').join(', ')})`)
    .bind(side, ...READ_TAGS).all();
  for (const endpoint of new Set(results.map((r) => r.endpoint))) {
    const ids = results.filter((r) => r.endpoint === endpoint).map((r) => r.id).slice(-40);
    const sub = await env.DB.prepare('SELECT * FROM push WHERE endpoint = ? AND side = ? AND ack = 1').bind(endpoint, side).first();
    if (sub && env.VAPID_PRIVATE) await pushOne(env, sub, { clear: ids }).catch((e) => console.error('push', e));
  }
  if (results.length) await env.DB.batch(results.map((r) => env.DB.prepare('DELETE FROM notes WHERE id = ?').bind(r.id)));
}

// Для маршрутів: send не чекає відповіді push-сервісу. Заголовок x-no-push (демо, живі тести) — нікого не будимо
// Що треба отримати одразу — висока терміновість: Android у сплячому режимі не притримує такі push пачкою.
// Листи, фото й гифки, відповіді, дзвоночок і відповідь на нього, «Как ты?», «Я в порядке», сердечко, «Да, капитан», ходи в іграх
// (і 18+: кубики, «Клубничка», «Совпадёт? 🔥»). Хотілки, плани, ❤️ на лист і конверти — звичайні, не горять
const HIGH_TAGS = /^(letter|meme|reply|bell|bell-answer|ask|checkin|heart|captain|duel|same|hot|berry|gwish|ticket|safe|tarot|call|ny-call|pair)/;
function pusher(req, env, ctx) {
  const on = !!env.VAPID_PRIVATE && req.headers.get('x-no-push') !== '1';
  return {
    on,
    send(side, note) {
      if (!on) return;
      // Локальна перевірка уведомлень (dev/local-api.mjs): записати, що пішло б, замість справжнього push
      const job = env.PUSH_SPY
        ? (async () => { if (!await stormMutes(env.DB, side, note)) env.PUSH_SPY(side, note); })()
        : pushSide(env, side, note);
      if (ctx?.waitUntil) ctx.waitUntil(job);
    },
  };
}

// Що написати: хто приніс, без самого тексту листа
function letterNote(kind, pet) {
  const brought = pet ? `${pet.name} ${pet.g === 'f' ? 'принесла' : 'принёс'}` : '';
  if (kind === 'date') return { title: 'Письмо к особому дню 💌', body: brought ? `${brought} письмо` : 'Открой, пока тёплое', tag: 'letter' };
  if (kind === 'morning') return { title: 'Письмо на сегодня 💌', body: brought ? `${brought} письмо дня` : 'Открой, пока тёплое', tag: 'letter' };
  return { title: 'Тебе письмо 💌', body: brought ? `${brought} письмо` : 'Открой, пока тёплое', tag: 'letter' };
}

// Мемчик і відповідь: хто й на що, без самого тексту — сповіщення видно на заблокованому екрані
const sender = (side, he, she) => (side === 'vin' ? he : she);
function memeNote(from, gif) {
  return { title: gif ? 'Тебе гифка 🎞' : 'Тебе фото 📷', body: sender(from, 'Он прислал — открой', 'Она прислала — открой'), tag: 'meme' };
}
// Фото-сюрприз: що саме — без самого фото; і «відкрито» — тому, хто надіслав
const WRAPS = ['puzzle', 'scratch'];
function wrapNote(from, wrap) {
  return wrap === 'puzzle'
    ? { title: 'Тебе пазл 🧩', body: sender(from, 'Он прислал фото кусочками — собери', 'Она прислала фото кусочками — собери'), tag: 'meme' }
    : { title: 'Тебе стирашка 🪙', body: sender(from, 'Он спрятал фото под золотом — сотри', 'Она спрятала фото под золотом — сотри'), tag: 'meme' };
}
function solvedNote(from, wrap, s) {
  const took = s < 60 ? `${s} с` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return wrap === 'puzzle'
    ? { title: `${sender(from, 'Он собрал', 'Она собрала')} твой пазл 🧩`, body: `За ${took}`, tag: 'reply' }
    : { title: `${sender(from, 'Он стёр', 'Она стёрла')} золото 🪙`, body: 'Фото открыто', tag: 'reply' };
}
function duoNote(from, kind) {
  const what = kind === 'art' ? 'картину' : kind === 'photo' ? 'фото' : 'пазл';
  return { title: `Собираем ${what} вместе? 🧩`, body: sender(from, 'Он зовёт собирать — открой Радовалку', 'Она зовёт собирать — открой Радовалку'), tag: 'duo' };
}
function stickerNote(from) {
  return { title: 'Тебе наклейка 🐾', body: sender(from, 'Он прислал — открой', 'Она прислала — открой'), tag: 'meme' };
}
function fileNote(from) {
  return { title: 'Тебе файл 📎', body: sender(from, 'Он прислал — открой', 'Она прислала — открой'), tag: 'meme' };
}
function circleNote(from) {
  return { title: '⭕ Кружочек', body: sender(from, 'Он прислал видео — посмотри', 'Она прислала видео — посмотри'), tag: 'meme' };
}
function voiceNote(from) {
  return { title: '🎤 Голосовое', body: sender(from, 'Он прислал голосовое — послушай', 'Она прислала голосовое — послушай'), tag: 'meme' };
}
// go — куди відкрити застосунок за тапом
// Тап — «Написать» одразу в цей конверт. Свій tag: не підміняє «открыла» конверта-сигналу, що прийшло тієї ж миті
function envLastNote(from, e) {
  return {
    title: `Конверт «${e.label}» опустел ${e.emoji || '✉'}`,
    body: sender(from, 'Он прочитал последнее письмо — допиши новое', 'Она прочитала последнее письмо — допиши новое'),
    tag: `env-last-${e.id}`,
    go: `env:${e.id}`,
  };
}
// Тап — «Написать» одразу в цей конверт
function envEmptyNote(from, e) {
  return {
    title: `Конверт «${e.label}» пустой ${e.emoji || '✉'}`,
    body: sender(from, 'Он открыл, а читать нечего — допиши записку', 'Она открыла, а читать нечего — допиши записку'),
    tag: `env-${e.id}`,
    go: `env:${e.id}`,
  };
}

// Тап — «Написать» лист
function envOpenedNote(from, e) {
  return {
    title: `${sender(from, 'Он открыл', 'Она открыла')} «${e.label}» ${e.emoji || '✉'}`,
    body: sender(from, 'Напиши ему пару тёплых слов', 'Напиши ей пару тёплых слов'),
    tag: `env-${e.id}`,
    go: 'write',
  };
}

function wishNote(from, title) {
  // Зашифровану назву сервер не знає — тоді без неї (і на заблокованому екрані її не видно)
  if (SEALED.test(title)) return { title: 'Новая хотелка 🎁', body: sender(from, 'Он добавил хотелку', 'Она добавила хотелку'), tag: 'wish', go: 'wish' };
  return { title: 'Новая хотелка 🎁', body: `${sender(from, 'Он хочет', 'Она хочет')}: «${title}»`, tag: 'wish', go: 'wish' };
}
// «Нежность» — з натяком: «клубничка» замість протокольного «предложил план»
const LOVE_TITLE = 'Заняться любовью';
function planNewNote(from, title, cat) {
  if (cat === 'love') {
    return {
      title: 'Клубничка 🍓',
      body: title === LOVE_TITLE ? `${sender(from, 'Он предлагает', 'Она предлагает')} 🍓😉` : `${sender(from, 'Он предлагает', 'Она предлагает')}: «${title}» 😉`,
      tag: 'plan-new', go: 'deck',
    };
  }
  return { title: 'Новый план 🧭', body: `${sender(from, 'Он предложил', 'Она предложила')}: «${title}». Листай — может, совпадёт 💞`, tag: 'plan-new', go: 'deck' };
}
function planMatchNote(title) {
  return { title: 'Совпало! 💞', body: `Вы оба хотите: «${title}»`, tag: 'plan-match', go: 'plans' };
}

// Побажання другого віддаємо з 23:55 31.12 (телефон бере його заздалегідь: опівночі мережа перевантажена) по 3.01
export const nyWishOpen = (now = Date.now()) => ['01-01', '01-02', '01-03']
  .includes(new Intl.DateTimeFormat('en-CA', { timeZone: STOCK_TZ }).format(new Date(now + 5 * 60e3)).slice(5));
// День за Києвом: «одне обертання на день» міняється опівночі в них, а не за UTC
const kyivDay = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: STOCK_TZ }).format(new Date(t));

async function todaySpin(db) {
  const s = await getDoc(db, 'plan-spin');
  return s && s.day === kyivDay() ? s : null;
}

const inviteToday = (i) => (i && i.day === kyivDay() ? i : null);
const todayInvite = async (db) => inviteToday(await getDoc(db, 'plan-invite'));

const WHEEL_SLOTS = 12;
// Теми з телефона: лише відомі
const cleanCats = (list) => PLAN_CATS.filter((c) => Array.isArray(list) && list.includes(c));

function planInviteNote(from) {
  return {
    title: 'Крутим барабан? 🎰',
    body: `${sender(from, 'Он зовёт', 'Она зовёт')} крутить вместе: выбери темы и жми «Готов».`,
    tag: 'plan-invite',
    go: 'wheel',
  };
}

async function planNext(db, rows) {
  const n = await getDoc(db, 'plan-next');
  const r = n && rows.find((x) => x.id === n.id);
  return r && bothLike(r) && !r.done ? n : null;
}

// Тап — барабан докручується в того, хто кликав. Назви плану нема — інакше крутити вже нема чого
function planGoNote(from) {
  return {
    title: 'Барабан крутится 🎰',
    body: `${sender(from, 'Он готов', 'Она готова')} — открой и посмотри, что выпало.`,
    tag: 'plan-go',
    go: 'wheel',
  };
}

// Перехід на шифрування: кожен телефон сам шифрує те, що написав. Таблиця → поле → чиє воно (колонка-власник):
// автор листа чи мемчика — текст, підпис, цитата; отримувач — свою відповідь; власник хотілки — назву, нотатку, посилання.
// todo віддає лише своє незашифроване; seal приймає лише «e1.…» і лише в свої поля. Чужого відкритого тут не видно
const SEAL_COLS = {
  letters: { text: 'src', quote: 'src', reply: 'dst' },
  memes: { caption: 'src', quote: 'src', reply: 'dst' },
  wishes: { title: 'owner', note: 'owner', link: 'owner' },
};
async function sealRoute(req, db, side, path) {
  if (req.method === 'GET' && path === 'seal/todo') {
    const rows = [];
    for (const [t, cols] of Object.entries(SEAL_COLS)) {
      const owners = [...new Set(Object.values(cols))];
      const { results } = await db.prepare(`SELECT id, ${owners.join(', ')}, ${Object.keys(cols).join(', ')} FROM ${t} WHERE ${owners.map((o) => `${o} = ?`).join(' OR ')}`)
        .bind(...owners.map(() => side)).all();
      for (const r of results) {
        const row = { t, id: r.id };
        for (const [f, own] of Object.entries(cols)) if (r[own] === side && r[f] && !SEALED.test(r[f])) row[f] = r[f];
        if (Object.keys(row).length > 2) rows.push(row);
      }
    }
    // Свої фото (мемчики й хотілки), ще не зашифровані: «RAD1» у base64 починається з UkFEM
    const { results: imgs } = await db.prepare(
      "SELECT i.name FROM imgs i WHERE i.data NOT LIKE 'UkFEM%' AND (i.name IN (SELECT img FROM memes WHERE src = ? AND img IS NOT NULL) OR i.name IN (SELECT img FROM wishes WHERE owner = ? AND img IS NOT NULL))",
    ).bind(side, side).all();
    return json({ rows, imgs: imgs.map((x) => x.name) });
  }
  // Одне фото — зашифроване телефоном; лише своє
  if (req.method === 'POST' && path === 'seal-img') {
    const b = await readJson(req, MAX_B64 + 4096);
    const name = String(b.name || '');
    const data = String(b.data || '');
    if (!data.startsWith('UkFEM') || data.length > MAX_B64 + 200 || !/^[A-Za-z0-9+/]+=*$/.test(data)) throw fail(400, 'data');
    const mine = await db.prepare('SELECT 1 FROM memes WHERE img = ? AND src = ? UNION SELECT 1 FROM wishes WHERE img = ? AND owner = ?').bind(name, side, name, side).first();
    if (!mine) throw fail(404, 'not found');
    await db.prepare('UPDATE imgs SET data = ?, updated = ? WHERE name = ?').bind(data, Date.now(), name).run();
    return json({ ok: true });
  }
  if (req.method === 'POST' && path === 'seal') {
    const b = await readJson(req, 4 * 1024 * 1024);
    const rows = Array.isArray(b.rows) ? b.rows.slice(0, 3000) : [];
    let done = 0;
    for (const x of rows) {
      const cols = SEAL_COLS[x.t || 'letters'];
      if (!cols) continue;
      const owners = [...new Set(Object.values(cols))];
      const r = await db.prepare(`SELECT id, ${owners.join(', ')} FROM ${x.t || 'letters'} WHERE id = ?`).bind(String(x.id || '')).first();
      if (!r) continue;
      const sets = [];
      const args = [];
      for (const [f, own] of Object.entries(cols)) {
        if (r[own] !== side || typeof x[f] !== 'string' || !SEALED.test(x[f]) || x[f].length > MAX_SEALED) continue;
        sets.push(`${f} = ?`);
        args.push(x[f]);
      }
      if (!sets.length) continue;
      await db.prepare(`UPDATE ${x.t || 'letters'} SET ${sets.join(', ')} WHERE id = ?`).bind(...args, r.id).run();
      done += 1;
    }
    return json({ done });
  }
  throw fail(404, 'not found');
}

// «Я в порядке»: час — коли натиснули (з черги без зв'язку відмітка може дійти пізніше), не коли дійшла
// Настрій до відмітки (довге натискання на ❤) — лише з цього списку
const MOODS = ['😊', '😴', '🤒', '😔', '🥰', '🤯', '🤗', '😤', '🥶', '🥵', '🙃', '🍓', '🥱', '⛈️'];
// «⛈️ Злюсь» — не турбувати, поки сам(а) не зніме іншою відміткою: дзвінки не проходять, push — лише «Нужна помощь»,
// листи й мемчики від другого чекають кінця грози. Лист чекає з at = HELD_AT (далі за будь-який справжній час,
// але менше за MAX_SAFE_INTEGER — межу сторінки feed), гроза минула — at знову = created
const STORM = '⛈️';
const HELD_AT = 8e15;
const stormOf = async (db, side) => (await getDoc(db, `storm:${side}`))?.since || null;
// «Как ты?» не частіше, ніж раз на 10 хвилин: щоб не засипати push
const ASK_GAP = 10 * 60 * 1000;

// mineSeen — другий побачив мою останню відмітку; asked — другий спитав «как ты?» після моєї останньої відмітки
async function checkinsOf(db, side) {
  const [mine, theirs, ask, myStorm, theirStorm, bow] = await Promise.all([
    getDoc(db, `checkin:${side}`), getDoc(db, `checkin:${other(side)}`), getDoc(db, `checkin-ask:${other(side)}`),
    getDoc(db, `storm:${side}`), getDoc(db, `storm:${other(side)}`), getDoc(db, 'rainbow')]);
  const asked = ask?.at && ask.at > (mine?.at || 0) && Date.now() - ask.at < CHECKIN_MAX_AGE ? ask.at : null;
  return {
    mine: mine?.at || null,
    mineMood: mine?.mood || null,
    mineSeen: !!mine?.at && mine.seen === mine.at,
    theirs: theirs?.at || null,
    theirsMood: theirs?.mood || null,
    // Записка в букеті «🥰 Скучаю» (шифротекст) — лише другому, лише поки ця відмітка остання
    theirsNote: theirs?.mood === LOVE_MOOD ? theirs.note || null : null,
    asked,
    // Гроза — з якого часу (null — нема)
    mineStorm: myStorm?.since || null,
    theirsStorm: theirStorm?.since || null,
    // «☂️ Зонтик»: з якого часу другий тримає його наді мною / я — над другим
    mineUmbrella: myStorm?.umbrella || null,
    theirsUmbrella: theirStorm?.umbrella || null,
    // Гроза минула сьогодні (за Києвом) — до опівночі в обох веселка: коли минула й чия була
    rainbow: bow?.day === kyivDay() ? { at: bow.at, by: bow.by } : null,
  };
}

async function checkin(req, db, side, notify) {
  const b = await readJson(req);
  const now = Date.now();
  const at = Math.min(now, Number(b.at) || now);
  if (at < now - CHECKIN_MAX_AGE) throw fail(400, 'old');
  return saveCheckin(db, side, at, MOODS.includes(b.mood) ? b.mood : null, notify);
}

async function saveCheckin(db, side, at, mood, notify) {
  const now = Date.now();
  const prev = await getDoc(db, `checkin:${side}`);
  const reaches = await hasPush(db, other(side));
  // Старіша за вже записану (повтор із черги) — нічого не міняє
  if (prev?.at >= at) return json({ at: prev.at, reaches, sent: false });
  const push = reaches && now - at < CHECKIN_PUSH_AGE;
  const storm = await stormOf(db, side);
  // Повторна «⛈️» грозу не продовжує з нового часу: те, що прийшло від початку, так і чекає
  if (mood === STORM && !storm) await putDoc(db, `storm:${side}`, { since: at });
  await putDoc(db, `checkin:${side}`, { at, mood, pushed: push ? now : prev?.pushed || null });
  await addMark(db, side, 'ok', at, mood);
  const held = storm && mood !== STORM ? await stormEnd(db, side, storm, at) : 0;
  // Другий бачить грозу (і її кінець) одразу, навіть без push
  if ((mood === STORM) !== !!storm) await bumpPulse(db, [other(side)]).catch(() => {});
  if (push) notify.send(other(side), checkinNote(side, at, now, mood, !!storm && mood !== STORM));
  return json({ at, reaches, sent: push, held });
}

// Індекс Kp від NOAA SWPC: найбільший за останні 6 год (тригодинні значення; останнє — ще незавершений проміжок)
// і поточна оцінка щохвилинного ряду, якщо вона свіжа. Обидва ряди — масиви об'єктів; старий формат (масив масивів
// із рядком-заголовком) теж розбираємо. Нічого не прочитали — документ не чіпаємо: клієнт сам вимкне сяйво за 4 год
const KP_URL = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json';
const KP_NOW_URL = 'https://services.swpc.noaa.gov/json/planetary_k_index_1m.json';
const kpRows = (rows) => (Array.isArray(rows) ? rows : []).map((r) => (Array.isArray(r)
  ? { t: Date.parse(`${String(r[0]).replace(' ', 'T')}Z`), kp: Number(r[1]) }
  : { t: Date.parse(`${r?.time_tag}Z`), kp: Number(r?.Kp ?? r?.estimated_kp ?? r?.kp_index) }))
  .filter((r) => Number.isFinite(r.t) && Number.isFinite(r.kp) && r.kp >= 0 && r.kp <= 9);
const kpLoad = (u) => fetch(u, { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'raduvalka' } }).then((r) => (r.ok ? r.json() : null));
export async function readKp(at, load = kpLoad) {
  const [three, now] = await Promise.all([load(KP_URL).catch(() => null), load(KP_NOW_URL).catch(() => null)]);
  const kps = [
    ...kpRows(three).filter((r) => r.t > at - 6 * 3600e3 && r.t <= at),
    ...kpRows(now).filter((r) => r.t > at - 3600e3 && r.t <= at + 60e3).slice(-1),
  ].map((r) => r.kp);
  return kps.length ? Math.round(Math.max(...kps) * 100) / 100 : null;
}
async function geomag(db, at) {
  const kp = await readKp(at);
  if (kp != null) await putDoc(db, 'geomag', { kp, at });
}

// Погода за вікном кожного. Місто — обране в «Оформлении» (документ wxplace:<side>; place:<side> — це «Место», не чіпати) або із закритих налаштувань сервера
// (PLACES — JSON { vona: {name, lat, lon}, vin: {...} }; у коді міст нема). Open-Meteo: без ключа, CC BY 4.0
const WX_URL = 'https://api.open-meteo.com/v1/forecast';
const WX_GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const wxLoad = (u) => fetch(u, { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'raduvalka' } }).then((r) => (r.ok ? r.json() : null));
async function placeOf(env, side) {
  let own = await getDoc(env.DB, `wxplace:${side}`);
  if (!own) {
    // 0.7.268–269 клали місто в place:<side> — у документ «Места». Переносимо й звільняємо його
    const old = await getDoc(env.DB, `place:${side}`);
    if (old && !old.started && (old.off || Number.isFinite(old.lat))) {
      own = old.off ? { off: true } : { name: old.name, lat: old.lat, lon: old.lon };
      await putDoc(env.DB, `wxplace:${side}`, own);
      await env.DB.prepare('DELETE FROM docs WHERE k = ?').bind(`place:${side}`).run();
    }
  }
  if (own) return own.off ? null : own;
  try { return JSON.parse(env.PLACES || '{}')[side] || null; } catch { return null; }
}
const num = (v) => (Number.isFinite(v) ? v : null);
// Скільки годин уперед: перші WX_WARN_H — для попереджень (як було), усі — для смужки годин у картці погоди
const WX_WARN_H = 6;
const WX_HOURS = 13;
const hhmm = (s) => (typeof s === 'string' ? s.slice(11, 16) : null);
// Відповідь Open-Meteo → { t, feels, code, day, wind, gust, mm, hum, off, next: [{ t, code, mm, gust }] (6 год),
// hours: [{ time, t, code, day, pop, mm }] (13 год, час місцевий для міста без зсуву), days: [{ date, code, hi, lo, pop, rise, set, gust }]
// (сьогодні й два наступні дні, дата — місцева для міста), at }
export function wxRead(j, at) {
  const c = j?.current;
  if (!c || !Number.isFinite(c.temperature_2m) || !Number.isFinite(c.weather_code)) return null;
  const h = j.hourly || {};
  const hours = (h.time || []).map((time, i) => ({ time, t: num(h.temperature_2m?.[i]), code: num(h.weather_code?.[i]), day: h.is_day?.[i] === 1, pop: num(h.precipitation_probability?.[i]), mm: num(h.precipitation?.[i]), gust: num(h.wind_gusts_10m?.[i]) }));
  const next = hours.slice(0, WX_WARN_H).map(({ t, code, mm, gust }) => ({ t, code, mm, gust }));
  const d = j.daily || {};
  const days = (d.time || []).map((date, i) => ({ date, code: num(d.weather_code?.[i]), hi: num(d.temperature_2m_max?.[i]), lo: num(d.temperature_2m_min?.[i]), pop: num(d.precipitation_probability_max?.[i]), rise: hhmm(d.sunrise?.[i]), set: hhmm(d.sunset?.[i]), gust: num(d.wind_gusts_10m_max?.[i]) }));
  return {
    t: Math.round(c.temperature_2m * 10) / 10, feels: num(c.apparent_temperature), code: c.weather_code, day: !!c.is_day, wind: num(c.wind_speed_10m), gust: num(c.wind_gusts_10m), mm: num(c.precipitation),
    hum: num(c.relative_humidity_2m), off: num(j.utc_offset_seconds), next, hours: hours.map(({ gust, ...x }) => x), days, at,
  };
}
// Від чого попередити на найближчі 6 год (найважливіше першим): гололід, гроза, злива, сильний сніг, буревій, різке похолодання
export function wxWarn(w) {
  const all = [{ t: w.t, code: w.code, mm: w.mm, gust: w.gust }, ...(w.next || []).slice(0, WX_WARN_H)];
  const has = (f) => all.some(f);
  if (has((x) => [56, 57, 66, 67].includes(x.code))) return 'ice';
  // Мокро при нулі й вище, а потім мороз — підмерзне
  const wet = all.findIndex((x) => x.mm > 0.2 && x.t >= 0);
  if (wet >= 0 && all.slice(wet + 1).some((x) => x.t <= -1)) return 'ice';
  if (has((x) => x.code >= 95)) return 'thunder';
  if (has((x) => [65, 82].includes(x.code) || x.mm >= 4)) return 'downpour';
  if (has((x) => [75, 86].includes(x.code))) return 'snowfall';
  if (has((x) => x.gust >= 65)) return 'wind';
  const ts = all.map((x) => x.t).filter(Number.isFinite);
  if (ts.length > 2 && ts[0] - Math.min(...ts) >= 8) return 'cold';
  return null;
}
const WX_WARN = {
  ice: ['🧊', 'Гололёд', 'Скользко на улице — береги себя, ступай осторожно'],
  thunder: ['⛈️', 'Гроза', 'В ближайшие часы — гроза'],
  downpour: ['🌧️', 'Ливень', 'Скоро сильный дождь — возьми зонт'],
  snowfall: ['🌨️', 'Сильный снег', 'Скоро сильный снегопад'],
  wind: ['🌬️', 'Сильный ветер', 'Порывы больше 65 км/ч'],
  cold: ['🥶', 'Резко похолодает', 'Температура упадёт на 8° и больше — одевайся теплее'],
};
async function wxFetch(env, side, place, at) {
  const q = 'current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_gusts_10m,precipitation,relative_humidity_2m'
    + `&hourly=temperature_2m,weather_code,precipitation,wind_gusts_10m,precipitation_probability,is_day&forecast_hours=${WX_HOURS}`
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,wind_gusts_10m_max&forecast_days=3&timezone=auto';
  const w = wxRead(await wxLoad(`${WX_URL}?latitude=${place.lat}&longitude=${place.lon}&${q}`).catch(() => null), at);
  if (!w) return null;
  // Попередження — те саме, що піде push-ом: картка погоди показує його рядком
  const doc = { ...w, warn: wxWarn(w), name: place.name || '' };
  await putDoc(env.DB, `wx:${side}`, doc);
  return doc;
}
// Кожному — про свою погоду: раз на день на кожне явище, у будь-яку годину (вночі тихо — як усі push, quietAt)
async function weatherTick(env, at) {
  for (const side of SIDES) {
    const place = await placeOf(env, side);
    if (!place) continue;
    const w = await wxFetch(env, side, place, at);
    const warn = w && wxWarn(w);
    if (!warn) continue;
    const day = kyivDay();
    const done = await getDoc(env.DB, `wxwarn:${side}`);
    if (done?.day === day && done.kinds?.includes(warn)) continue;
    await putDoc(env.DB, `wxwarn:${side}`, { day, kinds: [...(done?.day === day ? done.kinds || [] : []), warn] });
    const [ic, title, body] = WX_WARN[warn];
    await pushSide(env, side, { title: `${ic} ${title}`, body: `${place.name ? `${place.name}: ` : ''}${body}`, tag: `wx-${warn}`, go: 'letter' });
  }
}
// «Оформление» → «Погода за окном»: { q } — знайти місто (спершу в Україні) і погода одразу; { off: true } — без погоди;
// DELETE — назад до міста за замовчуванням
async function setPlace(req, env, side, m) {
  if (m === 'DELETE') {
    await env.DB.prepare('DELETE FROM docs WHERE k = ?').bind(`wxplace:${side}`).run();
  } else {
    const b = await readJson(req);
    if (b.off) {
      await putDoc(env.DB, `wxplace:${side}`, { off: true });
      await env.DB.prepare('DELETE FROM docs WHERE k = ?').bind(`wx:${side}`).run();
      return json({ place: null, wx: null });
    }
    const q = String(b.q || '').trim().slice(0, 80);
    if (!q) throw fail(400, 'q');
    const g = await wxLoad(`${WX_GEO_URL}?name=${encodeURIComponent(q)}&count=10&language=ru&format=json`).catch(() => null);
    const list = Array.isArray(g?.results) ? g.results : [];
    const hit = list.find((r) => r.country_code === 'UA') || list[0];
    if (!hit) throw fail(404, 'place');
    // Координати — до міста (2 знаки ≈ 1 км), не точніше
    await putDoc(env.DB, `wxplace:${side}`, { name: hit.name, lat: Math.round(hit.latitude * 100) / 100, lon: Math.round(hit.longitude * 100) / 100 });
  }
  const place = await placeOf(env, side);
  const wx = place ? await wxFetch(env, side, place, Date.now()) : null;
  return json({ place: place?.name || null, wx });
}

// «💌 Записка» до щойно поставленої «🥰 Скучаю»: лягає в той самий документ, другий бачить її конвертом у букеті.
// Нова відмітка перезаписує документ — записка зникає разом зі своїм букетом
const LOVE_MOOD = '🥰';
const LOVE_NOTE_MAX = 1200;
async function checkinLoveNote(req, db, side, notify) {
  const b = await readJson(req);
  const doc = await getDoc(db, `checkin:${side}`);
  if (!doc || doc.at !== Number(b.at) || doc.mood !== LOVE_MOOD) throw fail(409, 'gone');
  const note = typeof b.note === 'string' && b.note.trim() ? b.note.trim().slice(0, LOVE_NOTE_MAX) : null;
  await putDoc(db, `checkin:${side}`, { ...doc, note });
  await bumpPulse(db, [other(side)]).catch(() => {});
  // Той самий tag, що й у відмітки: сповіщення «скучает» замінюється на «…і записка»
  if (note && await hasPush(db, other(side))) notify.send(other(side), loveNoteNote(side));
  return json({ ok: true });
}

// Гроза минула: листи, що чекали, — на свій справжній час; скільки всього прийшло (листи й мемчики)
// Тримали зонтик — у чаті рядок «☂️ … держал зонтик» одразу після відмітки, що зняла грозу
async function stormEnd(db, side, since, at) {
  const doc = await getDoc(db, `storm:${side}`);
  if (doc?.umbrella) await addMark(db, other(side), 'umbrella', at + 1);
  const [letters, memes] = await Promise.all([
    db.prepare("UPDATE letters SET at = created WHERE dst = ? AND kind = 'now' AND at = ?").bind(side, HELD_AT).run(),
    db.prepare('SELECT COUNT(*) AS n FROM memes WHERE dst = ? AND created >= ?').bind(side, since).first('n'),
  ]);
  await db.prepare('DELETE FROM docs WHERE k = ?').bind(`storm:${side}`).run();
  await putDoc(db, 'rainbow', { at: Date.now(), by: side, day: kyivDay() });
  return (letters.meta?.changes || 0) + (memes || 0);
}

// «☂️ Зонтик»: у другого гроза — тримаю над ним зонтик. Без push і звуку, раз за грозу; лише поки гроза є
// (умовний UPDATE не воскресить документ грози, якщо її саме зняли)
async function holdUmbrella(db, side) {
  const now = Date.now();
  const r = await db.prepare("UPDATE docs SET v = json_set(v, '$.umbrella', ?), updated = ? WHERE k = ? AND json_extract(v, '$.umbrella') IS NULL")
    .bind(now, now, `storm:${other(side)}`).run();
  const doc = await getDoc(db, `storm:${other(side)}`);
  if (!doc) return json({ storm: false });
  return json({ at: doc.umbrella, again: !r.meta?.changes });
}

// Другий побачив мою відмітку на екрані — у мене поруч зʼявиться «увидела ✓»
// Повтор того самого (черга без зв'язку) — той самий id, другого рядка не буде
async function addMark(db, side, kind, at, mood = null) {
  await db.prepare('INSERT OR IGNORE INTO marks (id, side, kind, mood, at) VALUES (?, ?, ?, ?, ?)')
    .bind(`${kind}-${side}-${at}`, side, kind, mood, at).run();
}

// ── «✊ Спор»: камінь-ножиці-папір до двох перемог. Ходять коли зручно; хід другого не видно, поки не сходили обидва.
// doc duel — гра, що триває (одна на двох); ходи — у duel_moves; кінець — рядок marks kind duel з усіма раундами
const DUEL_MOVES = ['r', 's', 'p'];
const DUEL_BEATS = { r: 's', s: 'p', p: 'r' };
// Готові теми: назву знає сервер (і пише її в push); свою тему телефон шифрує — тоді push без неї
// «Просто так» — без ставки; «На желание» — переможець загадує, той, хто програв, виконує
const DUEL_PRESETS = { free: 'Просто так', wish: 'На желание', dog: 'Кто гуляет с собакой', dishes: 'Кто моет посуду', film: 'Кто выбирает фильм', place: 'Кто выбирает, куда пойдём' };
const DUEL_WINS = 2;
// Забута гра не тримає вічно: новий спор через добу її замінює
const DUEL_STALE = 24 * 3600000;

// Розіграні раунди (обидва ходи є) з переможцем; хто ще не сходив у поточному
function duelState(moves) {
  const by = {};
  for (const mv of moves) (by[mv.round] ||= {})[mv.side] = mv;
  const rounds = [];
  const wins = { vona: 0, vin: 0 };
  let last = 0;
  for (let r = 0; by[r]?.vona && by[r]?.vin; r += 1) {
    const a = by[r].vona.move;
    const b = by[r].vin.move;
    const win = a === b ? null : DUEL_BEATS[a] === b ? 'vona' : 'vin';
    if (win) wins[win] += 1;
    last = Math.max(by[r].vona.at, by[r].vin.at);
    rounds.push({ vona: a, vin: b, win });
    if (wins[win] >= DUEL_WINS) return { rounds, wins, winner: win, open: null, last };
  }
  const open = by[rounds.length] || {};
  for (const s of SIDES) if (open[s]) last = Math.max(last, open[s].at);
  return { rounds, wins, winner: null, open, last };
}

// Що бачить сторона: розіграні раунди повністю, у поточному — лише свій хід і «другий уже сходив»
function duelView(game, st, side) {
  const o = other(side);
  return {
    id: game.id,
    mine: game.by === side,
    topic: game.topic,
    preset: game.preset,
    at: game.at,
    rounds: st.rounds.map((r) => ({ me: r[side], them: r[o], win: r.win ? (r.win === side ? 'me' : 'them') : null })),
    score: { me: st.wins[side], them: st.wins[o] },
    myMove: st.open?.[side]?.move || null,
    theirMoved: !!st.open?.[o],
    done: st.winner ? { won: st.winner === side } : null,
  };
}

// ── Ігри на полі: «❌⭕ Крестики-нолики» 3×3 (хід — клітинка) і «🔴🟡 Четыре в ряд» 7×6 (хід — стовпчик, фішка падає вниз).
// Хто покликав — x і ходить першим, далі по черзі. Нічия — нова партія, першим ходить інший; виграв партію — виграв гру.
// Ходи — ті самі рядки duel_moves: round — порядковий номер ходу, move — клітинка чи стовпчик. k — скільки поспіль треба
// «Точки и квадраты» (dots): w×h клітинок, хід — рисочка між точками (номер ребра), board — ребра
// «🐾 Найди пару» (memo): 4×4 карточки з фото поз улюбленців, 8 пар; хід — відкрити карточку (дві за хід)
const GRIDS = { ttt: { w: 3, h: 3, k: 3 }, c4: { w: 7, h: 6, k: 4, drop: true }, db: { w: 3, h: 3, dots: true }, mm: { w: 4, h: 4, memo: true } };
const gridOf = (game) => (Object.hasOwn(GRIDS, game?.game ?? '') ? GRIDS[game.game] : null);
// Ребра: спершу горизонтальні (h+1 рядів по w), далі вертикальні (h рядів по w+1)
const dotsEdges = (grid) => (grid.h + 1) * grid.w + grid.h * (grid.w + 1);
const emptyBoard = (grid) => '.'.repeat(grid.dots ? dotsEdges(grid) : grid.w * grid.h);

// Куди лягає хід: сама клітинка або найнижча вільна в стовпчику; -1 — так піти не можна
function cellFor(grid, bd, move) {
  const v = String(move ?? '');
  if (!/^\d{1,2}$/.test(v)) return -1;
  const m = Number(v);
  if (grid.dots) return m < dotsEdges(grid) && bd[m] === '.' ? m : -1;
  if (!grid.drop) return m < grid.w * grid.h && bd[m] === '.' ? m : -1;
  if (m >= grid.w) return -1;
  for (let r = grid.h - 1; r >= 0; r -= 1) if (bd[r * grid.w + m] === '.') return r * grid.w + m;
  return -1;
}

// Ряд через щойно зайняту клітинку: k і більше однакових поспіль — по горизонталі, вертикалі чи навскіс
function lineThrough(grid, bd, c) {
  const r0 = Math.floor(c / grid.w);
  const c0 = c % grid.w;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const run = [c];
    for (const dir of [1, -1]) {
      for (let r = r0 + dr * dir, q = c0 + dc * dir; r >= 0 && r < grid.h && q >= 0 && q < grid.w && bd[r * grid.w + q] === bd[c]; r += dr * dir, q += dc * dir) run.push(r * grid.w + q);
    }
    if (run.length >= grid.k) return run.sort((x, y) => x - y);
  }
  return null;
}

function boardState(grid, by, moves, game = null) {
  if (grid.dots) return dotsState(grid, by, moves);
  if (grid.memo) return memoState(grid, game, moves);
  const seq = [...moves].sort((x, y) => x.round - y.round);
  const mark = (x) => (x === by ? 'x' : 'o');
  const rounds = [];
  let first = by;
  let turn = by;
  let bd = emptyBoard(grid).split('');
  let last = 0;
  let lastCell = null;
  let lastBy = null;
  let n = 0;
  for (const mv of seq) {
    const c = cellFor(grid, bd, mv.move);
    // Захист від сміття: не в свою чергу чи туди, куди не можна, — пропускаємо
    if (mv.side !== turn || c < 0) continue;
    bd[c] = mark(mv.side);
    last = Math.max(last, mv.at);
    lastCell = c;
    lastBy = mv.side;
    n += 1;
    const line = lineThrough(grid, bd, c);
    if (line) return { rounds, board: bd.join(''), turn: null, winner: mv.side, line, lastCell, lastBy, n, last, next: 0, wins: { vona: 0, vin: 0, [mv.side]: 1 } };
    if (!bd.includes('.')) {
      rounds.push({ board: bd.join(''), first });
      first = other(first);
      turn = first;
      bd = emptyBoard(grid).split('');
      lastCell = null;
      continue;
    }
    turn = other(turn);
  }
  const next = seq.length ? Math.max(...seq.map((m) => m.round)) + 1 : 0;
  return { rounds, board: bd.join(''), turn, winner: null, line: null, lastCell, lastBy, n, last, next, wins: { vona: 0, vin: 0 } };
}

// Чотири ребра клітинки r, c: верх, низ, ліво, право
function boxEdges(grid, r, c) {
  const H = (grid.h + 1) * grid.w;
  const v = H + r * (grid.w + 1) + c;
  return [r * grid.w + c, (r + 1) * grid.w + c, v, v + 1];
}
// Хід — рисочка; замкнув клітинку (одну чи дві) — вона твоя і ходиш ще, інакше черга іншого.
// Усі рисочки стоять — у кого більше клітинок, той і виграв; порівну — нова партія, починає інший
function dotsState(grid, by, moves) {
  const seq = [...moves].sort((x, y) => x.round - y.round);
  const mark = (x) => (x === by ? 'x' : 'o');
  const empty = () => '.'.repeat(grid.w * grid.h).split('');
  const rounds = [];
  let first = by;
  let turn = by;
  let bd = emptyBoard(grid).split('');
  let boxes = empty();
  let last = 0;
  let lastCell = null;
  let lastBy = null;
  let n = 0;
  const wins = () => ({ vona: boxes.filter((b) => b === mark('vona')).length, vin: boxes.filter((b) => b === mark('vin')).length });
  for (const mv of seq) {
    const e = cellFor(grid, bd, mv.move);
    if (mv.side !== turn || e < 0) continue;
    bd[e] = mark(mv.side);
    last = Math.max(last, mv.at);
    lastCell = e;
    lastBy = mv.side;
    n += 1;
    let closed = 0;
    for (let i = 0; i < boxes.length; i += 1) {
      if (boxes[i] === '.' && boxEdges(grid, Math.floor(i / grid.w), i % grid.w).every((k) => bd[k] !== '.')) { boxes[i] = mark(mv.side); closed += 1; }
    }
    if (!bd.includes('.')) {
      const w = wins();
      if (w.vona !== w.vin) {
        const winner = w.vona > w.vin ? 'vona' : 'vin';
        return { rounds, board: bd.join(''), boxes: boxes.join(''), turn: null, winner, line: null, lastCell, lastBy, n, last, next: 0, wins: w };
      }
      rounds.push({ board: bd.join(''), boxes: boxes.join(''), first });
      first = other(first);
      turn = first;
      bd = emptyBoard(grid).split('');
      boxes = empty();
      lastCell = null;
      continue;
    }
    if (!closed) turn = other(turn);
  }
  const next = seq.length ? Math.max(...seq.map((m) => m.round)) + 1 : 0;
  return { rounds, board: bd.join(''), boxes: boxes.join(''), turn, winner: null, line: null, lastCell, lastBy, n, last, next, wins: wins() };
}

// ── «🐾 Найди пару»: розкладка — 8 файлів поз ×2, перемішані від seed гри й номера партії (у кожної партії своя).
// Сервер знає розкладку; телефону — лише відкриті карточки: знайдені пари, щойно відкрита й пара минулого ходу
const MEMO_PAIRS = 8;
function memoLayout(game, round) {
  const cards = [...game.files, ...game.files];
  let x = (game.seed + round * 7919) >>> 0;
  const rnd = () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
// Відкрив дві: однакові — пара твоя і ходиш ще, різні — обидві видно до наступного ходу, черга іншого.
// Усі пари знайдено — у кого більше, той і виграв; порівну — нова партія з новою розкладкою, починає інший
function memoState(grid, game, moves) {
  const seq = [...moves].sort((x, y) => x.round - y.round);
  const by = game.by;
  const mark = (x) => (x === by ? 'x' : 'o');
  const N = grid.w * grid.h;
  const rounds = [];
  let first = by;
  let turn = by;
  let layout = memoLayout(game, 0);
  let bd = '.'.repeat(N).split('');
  let open = [];
  let flash = null;
  let last = 0;
  let lastCell = null;
  let lastBy = null;
  let n = 0;
  const wins = () => ({ vona: bd.filter((c) => c === mark('vona')).length / 2, vin: bd.filter((c) => c === mark('vin')).length / 2 });
  const faces = (all = false) => bd.map((c, i) => (all || c !== '.' || open.includes(i) || (!open.length && flash?.cells.includes(i)) ? layout[i] : null));
  for (const mv of seq) {
    const c = /^\d{1,2}$/.test(String(mv.move)) ? Number(mv.move) : -1;
    if (mv.side !== turn || c < 0 || c >= N || bd[c] !== '.' || open.includes(c)) continue;
    open.push(c);
    last = Math.max(last, mv.at);
    lastCell = c;
    lastBy = mv.side;
    n += 1;
    if (open.length < 2) continue;
    const [a, b] = open;
    const hit = layout[a] === layout[b];
    flash = { cells: [a, b], by: mv.side, hit };
    if (hit) { bd[a] = mark(mv.side); bd[b] = mark(mv.side); } else turn = other(turn);
    open = [];
    if (bd.includes('.')) continue;
    const w = wins();
    if (w.vona !== w.vin) {
      const winner = w.vona > w.vin ? 'vona' : 'vin';
      return { rounds, board: bd.join(''), faces: faces(true), open, flash, turn: null, winner, line: null, lastCell, lastBy, n, last, next: 0, wins: w };
    }
    rounds.push({ board: bd.join(''), first });
    first = other(first);
    turn = first;
    layout = memoLayout(game, rounds.length);
    bd = '.'.repeat(N).split('');
    flash = null;
    lastCell = null;
  }
  const next = seq.length ? Math.max(...seq.map((m) => m.round)) + 1 : 0;
  return { rounds, board: bd.join(''), faces: faces(), open, flash, turn, winner: null, line: null, lastCell, lastBy, n, last, next, wins: wins() };
}
// Файли поз для пар: усі пози всіх улюбленців без новорічних двійників
async function memoFiles(db) {
  const mascots = (await getDoc(db, 'mascots')) || {};
  const files = [...new Set(Object.values(mascots).flatMap((m) => Object.entries(m.poses || {}).filter(([p]) => !p.startsWith('ny-')).map(([, file]) => file)))];
  for (let i = files.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [files[i], files[j]] = [files[j], files[i]];
  }
  return files.length >= MEMO_PAIRS ? files.slice(0, MEMO_PAIRS) : null;
}

function boardView(game, st, side) {
  const o = other(side);
  const rel = (x) => (x ? (x === side ? 'me' : 'them') : null);
  return {
    id: game.id,
    mine: game.by === side,
    topic: game.topic,
    preset: game.preset,
    at: game.at,
    game: game.game,
    rounds: st.rounds.map((r) => ({ me: null, them: null, win: null, board: r.board, ...(r.boxes ? { boxes: r.boxes } : {}), first: rel(r.first) })),
    score: { me: st.wins[side], them: st.wins[o] },
    ...(st.boxes ? { boxes: st.boxes } : {}),
    // Для картки й старого клієнта: «я вже сходив» = зараз не моя черга
    myMove: st.winner || st.turn === side ? null : 'wait',
    theirMoved: st.lastBy === o,
    done: st.winner ? { won: st.winner === side } : null,
    board: st.board,
    mark: game.by === side ? 'x' : 'o',
    turn: rel(st.turn),
    lastCell: st.lastCell,
    lastBy: rel(st.lastBy),
    line: st.line,
    n: st.n,
    // Найди пару: що видно (файл пози чи null), щойно відкрита, пара минулого ходу
    ...(st.faces ? { faces: st.faces, open: st.open, flash: st.flash ? { cells: st.flash.cells, by: rel(st.flash.by), hit: st.flash.hit } : null } : {}),
  };
}

// ── «🚢 Морской бой» 6×6: флот 3, 2, 2, 1, кораблі не торкаються навіть кутами. Хто покликав — стріляє першим;
// влучив чи потопив — стріляє ще. Розстановку другого бачить лише сервер: телефону — свої кораблі, свої й чужі постріли
// та потоплені ним кораблі (з запискою); решту чужого флоту — лише коли гра скінчилась.
// Флоти — у doc гри (fleets: { vona, vin }), постріли — рядки duel_moves (move — номер клітинки)
const BS_W = 6;
const BS_FLEET = '3,2,2,1';
const isBs = (game) => game?.game === 'bs';

// Розстановка з телефона: [{ cells, note }] → перевірена (інакше 400). Записка — шифр «e1.…» чи відкритий текст до 120
function bsFleet(raw) {
  const bad = () => fail(400, 'fleet');
  if (!Array.isArray(raw) || raw.length !== 4) throw bad();
  const ships = raw.map((s) => {
    const cells = (Array.isArray(s?.cells) ? s.cells : []).map(Number).sort((a, b) => a - b);
    if (!cells.length || cells.some((c) => !Number.isInteger(c) || c < 0 || c >= BS_W * BS_W)) throw bad();
    const row = cells.every((c, i) => c === cells[0] + i && Math.floor(c / BS_W) === Math.floor(cells[0] / BS_W));
    const col = cells.every((c, i) => c === cells[0] + i * BS_W);
    if (!row && !col) throw bad();
    return { cells, note: clip(typeof s.note === 'string' ? s.note : '', 120) || null };
  });
  if (ships.map((s) => s.cells.length).sort((a, b) => b - a).join() !== BS_FLEET) throw bad();
  const near = (a, b) => Math.abs(Math.floor(a / BS_W) - Math.floor(b / BS_W)) <= 1 && Math.abs((a % BS_W) - (b % BS_W)) <= 1;
  for (let i = 0; i < ships.length; i += 1) {
    for (let j = i + 1; j < ships.length; j += 1) if (ships[i].cells.some((a) => ships[j].cells.some((b) => near(a, b)))) throw bad();
  }
  return ships;
}

function bsState(game, moves) {
  const seq = [...moves].sort((a, b) => a.round - b.round);
  const fleets = game.fleets || {};
  const ready = !!(fleets.vona && fleets.vin);
  const fired = { vona: new Set(), vin: new Set() };
  const shots = [];
  let turn = ready ? game.by : null;
  let winner = null;
  let last = game.at;
  const down = (s, ship) => ship.cells.every((x) => fired[s].has(x));
  for (const mv of seq) {
    const c = Number(mv.move);
    // Захист від сміття: не в свою чергу чи вдруге в ту саму клітинку — пропускаємо
    if (!ready || winner || mv.side !== turn || fired[mv.side].has(c)) continue;
    fired[mv.side].add(c);
    const fleet = fleets[other(mv.side)];
    const ship = fleet.find((s) => s.cells.includes(c));
    shots.push({ side: mv.side, c, hit: !!ship, sunk: !!ship && down(mv.side, ship) });
    last = Math.max(last, mv.at);
    if (!ship) turn = other(turn);
    else if (fleet.every((s) => down(mv.side, s))) { winner = mv.side; turn = null; }
  }
  // sunk[s] — кораблі другого, які потопила s
  const sunk = Object.fromEntries(SIDES.map((s) => [s, (fleets[other(s)] || []).filter((sh) => down(s, sh))]));
  const next = seq.length ? Math.max(...seq.map((m) => m.round)) + 1 : 0;
  return { shots, turn, winner, ready, last, next, n: shots.length, sunk, wins: { vona: sunk.vona.length, vin: sunk.vin.length } };
}

function bsView(game, st, side) {
  const o = other(side);
  const mine = game.fleets?.[side] || null;
  const rel = (x) => (x ? (x === side ? 'me' : 'them') : null);
  return {
    id: game.id,
    mine: game.by === side,
    topic: game.topic,
    preset: game.preset,
    at: game.at,
    game: 'bs',
    rounds: [],
    score: { me: st.wins[side], them: st.wins[o] },
    // Для картки й плиток: «не мій хід» — коли чекаю розстановку чи постріл другого
    myMove: st.winner || !mine || st.turn === side ? null : 'wait',
    theirMoved: st.shots.at(-1)?.side === o,
    done: st.winner ? { won: st.winner === side } : null,
    turn: rel(st.turn),
    ready: st.ready,
    needFleet: !mine,
    fleet: mine,
    shots: st.shots.map((s) => ({ by: rel(s.side), c: s.c, hit: s.hit, sunk: s.sunk })),
    // Чужі кораблі — лише потоплені мною (із запискою); решта — без записок і лише після кінця
    sunk: st.sunk[side].map((s) => ({ cells: s.cells, note: s.note })),
    // Скільки записок сховано в чужих кораблях — лише число, для блідих конвертиків
    notes: (game.fleets[o] || []).filter((s) => s.note).length,
    rest: st.winner ? (game.fleets[o] || []).filter((s) => !st.sunk[side].includes(s)).map((s) => ({ cells: s.cells })) : null,
    n: st.n,
  };
}

// Постріл: лише своя черга, коли обидва флоти стоять (інакше 409), і лише туди, куди ще не стріляв (400)
async function bsMove(db, game, side, move, now, reaches, notify) {
  if (!/^\d{1,2}$/.test(String(move ?? '')) || Number(move) >= BS_W * BS_W) throw fail(400, 'duel');
  const c = Number(move);
  const before = bsState(game, await duelMoves(db, game.id));
  if (before.turn !== side) throw fail(409, 'turn');
  if (before.shots.some((s) => s.side === side && s.c === c)) throw fail(400, 'taken');
  await db.prepare('INSERT OR IGNORE INTO duel_moves (duel, round, side, move, at) VALUES (?, ?, ?, ?, ?)')
    .bind(game.id, before.next, side, String(c), now).run();
  const moves = await duelMoves(db, game.id);
  const st = bsState(game, moves);
  if (st.winner) await finishDuel(db, game, st, moves);
  // Push на кожен постріл (тег той самий — новий замінює попередній): мимо, влучив, потопив
  if (reaches && st.n > before.n) {
    const shot = st.shots.at(-1);
    const note = shot.sunk && game.fleets[other(side)].find((s) => s.cells.includes(shot.c))?.note;
    notify.send(other(side), duelNote(side, st.winner ? 'done' : 'bs-shot', game, { ...shot, note: !!note }));
  }
  return json({ duel: bsView(game, st, side), reaches });
}

const gameState = (game, moves) => (isBs(game) ? bsState(game, moves) : gridOf(game) ? boardState(gridOf(game), game.by, moves, game) : duelState(moves));
const gameView = (game, st, side) => (isBs(game) ? bsView(game, st, side) : gridOf(game) ? boardView(game, st, side) : duelView(game, st, side));

async function duelMoves(db, id) {
  return (await db.prepare('SELECT round, side, move, at FROM duel_moves WHERE duel = ?').bind(id).all()).results;
}

// Чинні ігри — по одній кожного виду: doc duel — КНБ, duel-ttt і duel-c4 — на полі, duel-bs — морський бій.
// Гра на полі, що до 0.4.2 лежала в duel (тоді гра була одна на всі види), переїжджає до свого ключа
const DUEL_KEYS = { rps: 'duel', ttt: 'duel-ttt', c4: 'duel-c4', bs: 'duel-bs', db: 'duel-db', mm: 'duel-mm' };
const duelKind = (game) => (gridOf(game) || isBs(game) ? game.game : 'rps');
async function activeDuels(db) {
  const rows = (await db.prepare("SELECT k, v FROM docs WHERE k IN ('duel', 'duel-ttt', 'duel-c4', 'duel-bs', 'duel-db', 'duel-mm')").all()).results;
  const byKey = Object.fromEntries(rows.map((r) => [r.k, JSON.parse(r.v)]));
  const old = byKey.duel;
  if (old?.id && gridOf(old)) {
    const k = DUEL_KEYS[old.game];
    if (!byKey[k]?.id) { await putDoc(db, k, old); byKey[k] = old; }
    await db.prepare("DELETE FROM docs WHERE k = 'duel' AND v LIKE ?").bind(`%"id":"${old.id}"%`).run();
    delete byKey.duel;
  }
  const games = {};
  for (const [kind, k] of Object.entries(DUEL_KEYS)) if (byKey[k]?.id) games[kind] = byKey[k];
  return games;
}
const dropDuelDoc = (db, game) => db.prepare('DELETE FROM docs WHERE k = ? AND v LIKE ?').bind(DUEL_KEYS[duelKind(game)], `%"id":"${game.id}"%`).run();

// Скінчена гра — рядок у чаті; id від гри: обидва запити, що одночасно дограли, пишуть той самий рядок
async function finishDuel(db, game, st, moves) {
  const base = { id: game.id, topic: game.topic, preset: game.preset, by: game.by };
  const mood = JSON.stringify(gridOf(game) || isBs(game)
    ? { ...base, game: game.game, ...(isBs(game) ? { fleets: game.fleets } : {}), ...(game.files ? { files: game.files, seed: game.seed } : {}), rounds: [], seq: [...moves].sort((a, b) => a.round - b.round).map((m) => [m.side, m.move, m.round, m.at]) }
    : { ...base, rounds: st.rounds });
  await db.prepare('INSERT OR IGNORE INTO marks (id, side, kind, mood, at) VALUES (?, ?, ?, ?, ?)')
    .bind(`duel-${game.id}`, st.winner, 'duel', mood, st.last).run();
  // Ходи лишаємо: запит, що дограв одночасно, ще їх перечитає; приберуться з наступною грою
  await dropDuelDoc(db, game);
}

// Дограна гра з рядка marks (для чату й для розкриття тому, хто сходив першим)
function duelMarkView(row, side) {
  const g = JSON.parse(row.mood);
  if (isBs(g)) return bsView({ ...g, at: row.at }, bsState(g, g.seq.map(([s2, move, round, at]) => ({ side: s2, move, round, at }))), side);
  if (gridOf(g)) return boardView({ ...g, at: row.at }, boardState(gridOf(g), g.by, g.seq.map(([s2, move, round, at]) => ({ side: s2, move, round, at })), g), side);
  const wins = { vona: 0, vin: 0 };
  for (const r of g.rounds) if (r.win) wins[r.win] += 1;
  return duelView({ ...g, at: row.at }, { rounds: g.rounds, wins, winner: row.side, open: null }, side);
}

// Остання дограна гра цього виду (kind null — будь-якого: старий клієнт)
async function lastDuel(db, side, kind) {
  const rows = (await db.prepare("SELECT side, mood, at FROM marks WHERE kind = 'duel' ORDER BY at DESC LIMIT 20").all()).results;
  const row = rows.find((r) => !kind || duelKind(JSON.parse(r.mood)) === kind);
  return row ? withGwish(duelMarkView(row, side), await gwishes(db), side) : null;
}

// Загадані желання: рядки marks kind gwish (id gwish-<гра>, side — хто загадав, mood { game, text, done })
async function gwishes(db) {
  const rows = (await db.prepare("SELECT side, mood FROM marks WHERE kind = 'gwish'").all()).results;
  return new Map(rows.map((r) => { const v = JSON.parse(r.mood); return [v.game, { ...v, by: r.side }]; }));
}
function gwishView(w, side) {
  return w ? { text: w.text, done: w.done || null, mine: w.by === side, ...(w.src ? { src: w.src } : {}), ...(w.icons ? { icons: w.icons } : {}), ...(w.texts ? { texts: w.texts } : {}), ...(w.level ? { level: w.level } : {}), ...(w.src === 'dice' ? { lock: !!w.lock, haggled: w.haggled ?? null, stars: w.stars || null, claimed: w.claimed || null, ans: w.ans || null, canHaggle: !w.lock && w.haggled == null && Array.isArray(w.faces), ...pickView(w, w.by === side) } : {}) } : null;
}
// Гра «на желание»: що загадано (чи ще ні) — у вигляді гри
function withGwish(view, wishes, side) {
  return view.preset === 'wish' && view.done ? { ...view, wish: gwishView(wishes.get(view.id), side) } : view;
}

async function duelRoute(req, db, side, rest, notify) {
  const m = req.method;
  const now = Date.now();
  if (m === 'GET' && !rest) {
    const asked = new URL(req.url).searchParams.get('game');
    const kind = Object.hasOwn(DUEL_KEYS, asked ?? '') ? asked : null;
    const views = {};
    for (const [k, g] of Object.entries(await activeDuels(db))) views[k] = gameView(g, gameState(g, await duelMoves(db, g.id)), side);
    // Без ?game= (старий клієнт) — найсвіжіша з тих, що йдуть
    const duel = kind ? views[kind] : Object.values(views).sort((a, b) => b.at - a.at)[0];
    // Для плиток «Игр»: що йде і чия черга
    const live = Object.fromEntries(Object.entries(views).map(([k, v]) => [k, v.myMove ? 'wait' : 'me']));
    return json({ duel: duel || null, last: await lastDuel(db, side, kind), live });
  }
  const b = m === 'POST' ? await readJson(req) : {};
  const reaches = await hasPush(db, other(side));
  // Виклик: тема (готова чи своя) і одразу мій перший хід
  if (m === 'POST' && !rest) {
    const preset = Object.hasOwn(DUEL_PRESETS, b.preset) ? b.preset : null;
    const own = clip(String(b.topic || '').replace(/\s+/g, ' '), 60);
    const topic = preset ? DUEL_PRESETS[preset] : own;
    const grid = gridOf(b);
    // Морський бій: замість першого ходу — своя розстановка (крива — 400)
    const fleet = isBs(b) ? bsFleet(b.fleet) : null;
    if (!topic || !(fleet || grid?.memo || (grid ? cellFor(grid, emptyBoard(grid), b.move) >= 0 : DUEL_MOVES.includes(b.move)))) throw fail(400, 'duel');
    const files = grid?.memo ? await memoFiles(db) : null;
    if (grid?.memo && !files) throw fail(503, 'memo');
    const kind = fleet ? 'bs' : grid ? b.game : 'rps';
    const games = await activeDuels(db);
    // Одна гра кожного виду: поки ця не догра́на (і не забута на добу) — нову того ж виду не починаємо
    if (games[kind] && now - games[kind].at < DUEL_STALE) throw fail(409, 'busy');
    const game = { id: newId(), by: side, topic, preset, at: now, ...(grid ? { game: b.game } : {}), ...(fleet ? { game: 'bs', fleets: { [side]: fleet } } : {}),
      ...(files ? { files, seed: Math.floor(Math.random() * 2 ** 31) } : {}) };
    await putDoc(db, DUEL_KEYS[kind], game);
    // Ходи дограних чи забутих ігор більше не потрібні; ходи інших ігор, що йдуть, лишаються
    const keep = [game.id, ...Object.entries(games).filter(([k]) => k !== kind).map(([, g]) => g.id)];
    await db.prepare(`DELETE FROM duel_moves WHERE duel NOT IN (${keep.map(() => '?').join(', ')})`).bind(...keep).run();
    if (!fleet && !files) await db.prepare('INSERT OR IGNORE INTO duel_moves (duel, round, side, move, at) VALUES (?, 0, ?, ?, ?)').bind(game.id, side, String(b.move), now).run();
    // Найди пару: другому напишемо, коли до нього дійде черга
    if (reaches && !files) notify.send(other(side), duelNote(side, fleet ? 'bs-start' : grid ? 'board-start' : 'start', game));
    return json({ duel: gameView(game, gameState(game, await duelMoves(db, game.id)), side), reaches }, 201);
  }
  const game = Object.values(await activeDuels(db)).find((g) => g.id === String(b.id || '')) || null;
  if (m === 'POST' && rest === '/move') {
    if (!game) throw fail(409, 'gone');
    if (isBs(game)) return bsMove(db, game, side, b.move, now, reaches, notify);
    if (gridOf(game)) return boardMove(db, game, side, b.move, now, reaches, notify);
    if (!DUEL_MOVES.includes(b.move)) throw fail(400, 'duel');
    const before = duelState(await duelMoves(db, game.id));
    const moved = !before.winner && !before.open[side];
    // Уже сходив у цьому раунді — повтор (черга, подвійний тап) нічого не міняє
    if (moved) {
      await db.prepare('INSERT OR IGNORE INTO duel_moves (duel, round, side, move, at) VALUES (?, ?, ?, ?, ?)')
        .bind(game.id, before.rounds.length, side, b.move, now).run();
    }
    // Перечитуємо: другий міг сходити в ту саму мить
    const st = duelState(await duelMoves(db, game.id));
    const view = duelView(game, st, side);
    const closed = st.rounds.length > before.rounds.length;
    // Push на кожен хід: перший у раунді — «уже вибрав», другий закрив раунд — рахунок
    if (st.winner) {
      await finishDuel(db, game, st, []);
      if (reaches && closed) notify.send(other(side), duelNote(side, 'done', game));
    } else if (reaches && (closed || moved)) notify.send(other(side), duelNote(side, closed ? 'turn' : 'moved', game, view.score));
    return json({ duel: view, reaches });
  }
  // «🎁 На желание»: переможець загадує (раз), той, хто програв, відмічає «Исполнено»
  if (m === 'POST' && (rest === '/wish' || rest === '/wish-done')) {
    const id = String(b.id || '');
    const row = await db.prepare("SELECT side, mood FROM marks WHERE id = ? AND kind = 'duel'").bind(`duel-${id}`).first();
    if (rest === '/wish' && (!row || JSON.parse(row.mood).preset !== 'wish')) throw fail(409, 'gone');
    const key = `gwish-${id}`;
    if (rest === '/wish') {
      if (row.side !== side) throw fail(403, 'forbidden');
      const text = clip(b.text, 300);
      if (!text) throw fail(400, 'wish');
      const res = await db.prepare('INSERT OR IGNORE INTO marks (id, side, kind, mood, at) VALUES (?, ?, ?, ?, ?)')
        .bind(key, side, 'gwish', JSON.stringify({ game: id, text, done: null }), now).run();
      if (res.meta?.changes && reaches) notify.send(other(side), gwishNote(side, 'made'));
    } else {
      const w = await db.prepare('SELECT side, mood FROM marks WHERE id = ?').bind(key).first();
      if (!w || w.side === side) throw fail(409, 'gone');
      const v = JSON.parse(w.mood);
      if (!v.done) {
        v.done = now;
        if (v.src === 'dice' && Number.isInteger(b.stars) && b.stars >= 1 && b.stars <= 5) v.stars = b.stars;
        await db.prepare('UPDATE marks SET mood = ? WHERE id = ?').bind(JSON.stringify(v), key).run();
        if (reaches) notify.send(other(side), gwishNote(side, 'done', v.src));
      }
    }
    return json({ wish: gwishView((await gwishes(db)).get(id), side) });
  }
  // Морський бій: той, кого покликали, ставить свій флот (раз); першим стріляє той, хто покликав
  if (m === 'POST' && rest === '/fleet') {
    if (!isBs(game)) throw fail(409, 'gone');
    if (game.by === side || game.fleets?.[side]) throw fail(409, 'turn');
    game.fleets = { ...game.fleets, [side]: bsFleet(b.fleet) };
    await putDoc(db, DUEL_KEYS.bs, game);
    if (reaches) notify.send(other(side), duelNote(side, 'bs-ready', game));
    return json({ duel: bsView(game, bsState(game, await duelMoves(db, game.id)), side), reaches });
  }
  // Передумали — гра зникає без сліду в чаті
  if (m === 'POST' && rest === '/cancel') {
    if (game) {
      await dropDuelDoc(db, game);
      await db.prepare('DELETE FROM duel_moves WHERE duel = ?').bind(game.id).run();
    }
    return json({ ok: true });
  }
  throw fail(404, 'not found');
}

// Хід на полі: лише своя черга (інакше 409 — у телефона застарілий стан) і лише туди, куди можна (вільна клітинка, неповний стовпчик)
async function boardMove(db, game, side, move, now, reaches, notify) {
  if (!/^\d{1,2}$/.test(String(move ?? ''))) throw fail(400, 'duel');
  const grid = gridOf(game);
  const before = boardState(grid, game.by, await duelMoves(db, game.id), game);
  if (before.turn !== side) throw fail(409, 'turn');
  if (cellFor(grid, before.board, move) < 0 || before.open?.includes(Number(move))) throw fail(400, 'taken');
  await db.prepare('INSERT OR IGNORE INTO duel_moves (duel, round, side, move, at) VALUES (?, ?, ?, ?, ?)')
    .bind(game.id, before.next, side, String(move), now).run();
  const moves = await duelMoves(db, game.id);
  const st = boardState(grid, game.by, moves, game);
  if (st.winner) await finishDuel(db, game, st, moves);
  // Точки: замкнув клітинку й ходить ще — другому поки нічого не пишемо
  if (reaches && st.n > before.n && (st.winner || st.turn !== side)) {
    const what = st.winner ? 'done' : st.rounds.length > before.rounds.length ? 'board-draw' : 'board-turn';
    notify.send(other(side), duelNote(side, what, game));
  }
  return json({ duel: boardView(game, st, side), reaches });
}

// ── «💞 Совпадёт?»: 5 питань із двома варіантами, кожен відповідає за себе, коли зручно; відповіді другого
// не видно, поки не відповіли обидва. doc same — гра (питання — ключі з набору в телефоні або своє зашифроване
// { q, a, b }); відповіді — docs same:<side>; кінець — рядок marks kind same з усім
// Питань у грі: 10 (з 0.4.1); 5 — ігри, почати старим телефоном
const SAME_LENS = [5, 10];
// Забута гра не тримає вічно: через три дні новий виклик її замінює
const SAME_STALE = 3 * 24 * 3600000;
const SAME_KEY = /^[a-z0-9]{1,12}$/;

function sameQs(qs) {
  if (!Array.isArray(qs) || !SAME_LENS.includes(qs.length)) throw fail(400, 'same');
  let own = 0;
  const out = qs.map((q) => {
    if (typeof q === 'string' && SAME_KEY.test(q)) return q;
    if (q && typeof q === 'object') {
      const v = { q: clip(q.q, 80), a: clip(q.a, 24), b: clip(q.b, 24) };
      if (v.q && v.a && v.b) { own += 1; return v; }
    }
    throw fail(400, 'same');
  });
  if (own > 1 || new Set(out.filter((q) => typeof q === 'string')).size !== qs.length - own) throw fail(400, 'same');
  return out;
}
// n — скільки питань у цій грі
function sameAns(a, n) {
  if (!Array.isArray(a) || a.length !== n || !a.every((x) => x === 0 || x === 1)) throw fail(400, 'same');
  return a;
}

// Відповіді на гру kind (same / hot / berry) з уже прочитаних docs — лише ті, що до цієї самої гри
const answersIn = (docs, kind, id) => Object.fromEntries(SIDES.map((sd) => [sd, docs[`${kind}:${sd}`]]).filter(([, a]) => a?.id === id));
const gameAnswers = async (db, kind, id) => answersIn(await getDocs(db, SIDES.map((sd) => `${kind}:${sd}`)), kind, id);
const sameAnswers = (db, id) => gameAnswers(db, 'same', id);

// Що бачить сторона: свої відповіді завжди, чужі — лише коли відповіли обидва
function sameView(g, ans, side) {
  const o = other(side);
  const me = ans[side]?.ans || null;
  const them = ans[o]?.ans || null;
  const done = !!(me && them);
  return {
    id: g.id,
    mine: g.by === side,
    at: g.at,
    qs: g.qs,
    me,
    theirDone: !!them,
    them: done ? them : null,
    done,
    hits: done ? me.filter((x, i) => x === them[i]).length : null,
  };
}
function sameMarkView(row, side) {
  const g = JSON.parse(row.mood);
  return sameView({ ...g, at: row.at }, { vona: { ans: g.ans.vona }, vin: { ans: g.ans.vin } }, side);
}
async function lastSame(db, side) {
  const row = await db.prepare("SELECT mood, at FROM marks WHERE kind = 'same' ORDER BY at DESC LIMIT 1").first();
  return row ? sameMarkView(row, side) : null;
}
async function dropSame(db, id) {
  await db.prepare("DELETE FROM docs WHERE k = 'same' AND v LIKE ?").bind(`%"id":"${id}"%`).run();
  await db.prepare("DELETE FROM docs WHERE k IN ('same:vona', 'same:vin') AND v LIKE ?").bind(`%"id":"${id}"%`).run();
}

async function sameRoute(req, db, side, rest, notify) {
  const m = req.method;
  const now = Date.now();
  if (m === 'GET' && !rest) {
    const g = await getDoc(db, 'same');
    return json({ same: g?.id ? sameView(g, await sameAnswers(db, g.id), side) : null, last: await lastSame(db, side) });
  }
  const b = m === 'POST' ? await readJson(req) : {};
  const reaches = await hasPush(db, other(side));
  // Виклик: питання й одразу мої відповіді
  if (m === 'POST' && !rest) {
    const qs = sameQs(b.qs);
    const ans = sameAns(b.ans, qs.length);
    const prev = await getDoc(db, 'same');
    if (prev?.id && now - prev.at < SAME_STALE) throw fail(409, 'busy');
    if (prev?.id) await dropSame(db, prev.id);
    const g = { id: newId(), by: side, qs, at: now };
    await putDoc(db, 'same', g);
    await putDoc(db, `same:${side}`, { id: g.id, ans, at: now });
    if (reaches) notify.send(other(side), sameNote(side, 'start'));
    return json({ same: sameView(g, await sameAnswers(db, g.id), side), reaches }, 201);
  }
  const g = await getDoc(db, 'same');
  if (m === 'POST' && rest === '/answer') {
    if (!g?.id || g.id !== String(b.id || '')) throw fail(409, 'gone');
    const ans = sameAns(b.ans, g.qs.length);
    // Уже відповів — повтор (черга, подвійний тап) нічого не міняє
    if (!(await sameAnswers(db, g.id))[side]) await putDoc(db, `same:${side}`, { id: g.id, ans, at: now });
    const all = await sameAnswers(db, g.id);
    const view = sameView(g, all, side);
    if (view.done) {
      const mood = JSON.stringify({ id: g.id, by: g.by, qs: g.qs, ans: { vona: all.vona.ans, vin: all.vin.ans } });
      await db.prepare('INSERT OR IGNORE INTO marks (id, side, kind, mood, at) VALUES (?, ?, ?, ?, ?)')
        .bind(`same-${g.id}`, g.by, 'same', mood, now).run();
      await dropSame(db, g.id);
      if (reaches) notify.send(other(side), sameNote(side, 'done'));
    }
    return json({ same: view, reaches });
  }
  // Передумали — гра зникає без сліду в чаті
  if (m === 'POST' && rest === '/cancel') {
    if (g?.id && g.id === b.id) await dropSame(db, g.id);
    return json({ ok: true });
  }
  throw fail(404, 'not found');
}

// ── «🔥 Совпадёт?» для двох: 10 питань одного рівня, відповіді «нет / может / да». Другому не видно нічого,
// крім збігів: обидва «да» — 2, «да» + «может» — 1, решта — 0. Тексти питань — у секретах воркера (HOT_SOFT,
// HOT_HOT, HOT_FIRE — JSON { ключ: текст }), у публічному репозиторії лише ключі. doc hot — гра,
// docs hot:<side> — відповіді; кінець — рядок marks kind hot лише зі збігами, відповіді стираються
const HOT_LEVELS = { soft: 'HOT_SOFT', hot: 'HOT_HOT', fire: 'HOT_FIRE', xxx: 'HOT_XXX' };
// «Без запретов» (HOT_XXX) — необовʼязковий: без секрету гра йде з трьома рівнями
const HOT_MUST = ['soft', 'hot', 'fire'];
const HOT_N = 10;
let hotCache = null;
function hotBank(env) {
  if (!hotCache) {
    try {
      const out = {};
      for (const [lvl, name] of Object.entries(HOT_LEVELS)) out[lvl] = env[name] ? JSON.parse(env[name]) : null;
      if (out.xxx && Object.keys(out.xxx).length < HOT_N) out.xxx = null;
      hotCache = HOT_MUST.every((l) => out[l] && Object.keys(out[l]).length >= HOT_N) ? out : false;
    } catch { hotCache = false; }
  }
  return hotCache || null;
}
const hotLevelOk = (bank, level) => Object.hasOwn(HOT_LEVELS, level) && !!bank[level];
// Купони — лише з ігор нової версії (v 2): «Обоим хочется» (збіг 2) стає спільним купоном на зустріч.
// Текст заморожено в рядку гри (texts), стан купона — cp[i] { claimed, done, stars }
// Спільний купон: true — предʼявив другий, виконує ця половина; false — навпаки; null — ще спільний
const hotDue = (c, side) => (c.by ? c.by !== side : null);
function hotCoupons(g) {
  if (g.v !== 2) return null;
  return g.match.map((_, i) => i).filter((i) => hotCoupled(g, i)).map((i) => ({ i, ...(g.cp?.[i] || {}) }));
}
// Збіг став купоном: «Обоим хочется» — одразу, «Можно попробовать» — коли на «Предложить» відповіли «Давай».
// offer[i] у рядку гри: { by, at, ans: 'yes' | 'no', ansAt }
const hotCoupled = (g, i) => g.v === 2 && (g.match?.[i] === 2 || (g.match?.[i] === 1 && g.offer?.[i]?.ans === 'yes'));
// «Пока нет» — тому, хто пропонував, кнопка вернеться за місяць; без відповіді пропозиція живе стільки ж, а в чаті — тиждень
const OFFER_QUIET = 30 * 864e5;
const OFFER_CHAT = 7 * 864e5;
function offerState(o, side, now) {
  if (!o || o.ans === 'yes' || now - (o.ansAt || o.at) > OFFER_QUIET) return null;
  if (o.ans === 'no') return o.by === side ? 'no' : null;
  return o.by === side ? 'sent' : 'got';
}
// Те саме питання могло бути в кількох іграх: пропозиція одна на всі, та, що чекає відповіді, — головна
function hotAsk(games, level, q, side, now) {
  let no = null;
  for (const g of games) {
    const i = g.level === level && g.v === 2 ? g.qs.indexOf(q) : -1;
    const state = i < 0 || g.match?.[i] !== 1 ? null : offerState(g.offer?.[i], side, now);
    if (state === 'got' || state === 'sent') return { state, game: g.id, i };
    if (state) no ||= { state, game: g.id, i };
  }
  return no;
}
// Пропозиції, що чекають моєї відповіді, — для чату; без текстів (18+)
async function hotOffers(db, side, now = Date.now()) {
  const rows = (await db.prepare("SELECT mood FROM marks WHERE kind = 'hot' AND mood LIKE '%\"offer\":{%' ORDER BY at DESC LIMIT 200").all()).results.map((r) => JSON.parse(r.mood));
  const list = rows.flatMap((g) => Object.entries(g.offer).filter(([, o]) => offerState(o, side, now) === 'got' && now - o.at < OFFER_CHAT)
    .map(([i, o]) => ({ id: `${g.id}:${i}`, game: g.id, i: Number(i), at: o.at, level: g.level })));
  if (!list.some((x) => x.level === 'xxx')) return list;
  const consent = await getDoc(db, 'dice-xxx');
  return consent?.vona && consent?.vin ? list : list.filter((x) => x.level !== 'xxx');
}
const hotMatch = (a, b) => (a === 2 && b === 2 ? 2 : Math.min(a, b) === 1 && Math.max(a, b) === 2 ? 1 : 0);
function hotAns(a) {
  if (!Array.isArray(a) || a.length !== HOT_N || !a.every((x) => x === 0 || x === 1 || x === 2)) throw fail(400, 'hot');
  return a;
}
const hotAnswers = (db, id) => gameAnswers(db, 'hot', id);
// Що бачить сторона: свої відповіді, поки гра йде; чужих — ніколи, лише збіги після обох.
// bank — додати тексти питань (шторка гри); у стрічці їх нема
function hotView(g, ans, side, bank = null) {
  const me = ans?.[side]?.ans || null;
  const match = g.match || null;
  const done = !!match;
  return {
    id: g.id,
    mine: g.by === side,
    at: g.at,
    level: g.level,
    n: g.qs.length,
    ...(bank ? { qs: g.texts || g.qs.map((k) => bank[g.level]?.[k] || '') } : {}),
    me: done ? null : me,
    theirDone: done || !!ans?.[other(side)],
    done,
    match,
    hits: done ? match.filter((x) => x > 0).length : null,
    cp: done ? hotCoupons(g)?.map((c) => ({ ...c, due: hotDue(c, side) })) || null : null,
  };
}
async function lastHot(db, side, bank = null) {
  const row = await db.prepare("SELECT mood, at FROM marks WHERE kind = 'hot' ORDER BY at DESC LIMIT 1").first();
  return row ? hotView({ ...JSON.parse(row.mood), at: row.at }, null, side, bank) : null;
}
async function dropHot(db, id) {
  await db.prepare("DELETE FROM docs WHERE k IN ('hot', 'hot:vona', 'hot:vin') AND v LIKE ?").bind(`%"id":"${id}"%`).run();
}
// 10 випадкових ключів рівня
function hotDeal(bank, level) {
  const keys = Object.keys(bank[level]);
  for (let i = keys.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  return keys.slice(0, HOT_N);
}

// Предʼявити чи нагадати — раз на добу (23 год: годинники телефонів і сервера трохи різняться); частіше — без запису й push
const claimedLately = (c, now = Date.now()) => !!c.claimed && now - Date.parse(c.claimed) < 23 * 36e5;
// Предʼявлено: asked — коли вперше (від нього росте плашка), claimed — востаннє
const claimNow = (c) => { c.claimed = new Date().toISOString(); c.asked ||= Date.now(); };
// Купон у рядку marks: сам обʼєкт (його й міняти) і doer — хто виконує. Спільний «Совпадёт?» виконує не той, хто предʼявив
const COUPON_KIND = { dice: 'gwish', ticket: 'ticket', safe: 'safe', hot: 'hot' };
function couponIn(kind, by, v, i) {
  if (kind === 'gwish') return v.src === 'dice' ? { c: v, doer: by } : null;
  if (kind === 'ticket') return ticketResult(v) ? { c: v, doer: other(ticketGets(v, by)) } : null;
  if (kind === 'safe') return v.result ? { c: v, doer: other(safeGets(v, by)) } : null;
  const c = kind === 'hot' && hotCoupled(v, i) ? v.cp?.[i] : null;
  return c?.by ? { c, doer: other(c.by) } : null;
}
const isDue = (x, side) => !!x && x.doer === side && !!x.c.claimed && !x.c.done;
// Що ця половина має виконати — для плашки в чаті; без текстів (18+)
async function dueCoupons(db, side) {
  const [rows, consent] = await Promise.all([
    db.prepare("SELECT side, kind, mood FROM marks WHERE kind IN ('gwish', 'ticket', 'safe', 'hot') AND mood LIKE '%\"claimed\":\"%' ORDER BY at DESC LIMIT 300").all(),
    getDoc(db, 'dice-xxx'),
  ]);
  const both = !!(consent?.vona && consent?.vin);
  const src = Object.fromEntries(Object.entries(COUPON_KIND).map(([s, k]) => [k, s]));
  return rows.results.flatMap((r) => {
    const v = JSON.parse(r.mood);
    if (v.level === 'xxx' && !both) return [];
    return (r.kind === 'hot' ? Object.keys(v.cp || {}).map(Number) : [null]).map((i) => [i, couponIn(r.kind, r.side, v, i)])
      .filter(([, x]) => isDue(x, side))
      .map(([i, { c }]) => ({
        src: src[r.kind], ...(i === null ? { id: v.game || v.id } : { id: `${v.id}:${i}`, game: v.id, i }),
        claimed: c.claimed, asked: c.asked || Date.parse(c.claimed), ans: c.ans || null, ansAt: c.ansAt || null, nudged: c.nudged || null,
      }));
  });
}
// Відповідь того, хто виконує («Исполню» / «При встрече» / «Не сейчас»), і «Сделано — напомни отметить» (раз на добу)
async function couponRoute(req, env, side, notify) {
  const db = env.DB;
  const b = await readJson(req);
  const kind = Object.hasOwn(COUPON_KIND, String(b.src)) ? COUPON_KIND[b.src] : null;
  if (!kind || !['answer', 'nudge'].includes(b.act) || (b.act === 'answer' && !['yes', 'meet', 'soon', 'no'].includes(b.ans))) throw fail(400, 'coupon');
  const key = `${kind}-${String(b.id || '')}`;
  const row = await db.prepare('SELECT side, mood FROM marks WHERE id = ? AND kind = ?').bind(key, kind).first();
  const v = row && JSON.parse(row.mood);
  const x = v && couponIn(kind, row.side, v, Number(b.i));
  if (!x || !x.c.claimed || x.c.done) throw fail(409, 'gone');
  if (x.doer !== side) throw fail(403, 'forbidden');
  const now = Date.now();
  const again = b.act === 'nudge' ? now - (x.c.nudged || 0) < 23 * 36e5 : x.c.ans === b.ans && now - x.c.ansAt < 6e4;
  if (!again) {
    if (b.act === 'nudge') x.c.nudged = now; else Object.assign(x.c, { ans: b.ans, ansAt: now });
    await db.prepare('UPDATE marks SET mood = ? WHERE id = ?').bind(JSON.stringify(v), key).run();
    if (await hasPush(db, other(side))) notify.send(other(side), couponNote(side, b.act === 'nudge' ? 'nudge' : b.ans));
  }
  return json({ ans: x.c.ans || null, ansAt: x.c.ansAt || null, nudged: x.c.nudged || null });
}
// Рядки купонів: спершу невиконані (не губляться за давністю), потім свіжі виконані
const COUPON_ORDER = "ORDER BY json_extract(mood, '$.done') IS NOT NULL, at DESC LIMIT 300";

// Колекція купонів: невиконані — усі (з «Наших планов» не мають зникати), виконані — найсвіжіші до 60 разом
function couponList(all) {
  const byAt = (a, b) => b.at - a.at;
  const open = all.filter((x) => !x.done);
  const done = all.filter((x) => x.done).sort(byAt).slice(0, Math.max(0, 60 - open.length));
  return [...open, ...done].sort(byAt);
}

async function hotRoute(req, env, side, rest, notify) {
  const db = env.DB;
  const bank = hotBank(env);
  if (!bank) throw fail(503, 'hot');
  const m = req.method;
  const now = Date.now();
  // Згода «Без запретов» — та сама, що в «🎲 Кубиках» (doc dice-xxx): рівень xxx — лише коли обоє ввімкнули
  const consent = (await getDoc(db, 'dice-xxx')) || {};
  const xxx = !!(consent.vona && consent.vin);
  const xxxOk = (level) => level !== 'xxx' || xxx;
  if (m === 'GET' && !rest) {
    const g = await getDoc(db, 'hot');
    // past — дограна гра з чату (її купони); не знайшли — null
    const pastId = new URL(req.url).searchParams.get('past');
    const pastRow = pastId ? await db.prepare("SELECT mood, at FROM marks WHERE id = ? AND kind = 'hot'").bind(`hot-${pastId}`).first() : null;
    return json({
      hot: g?.id ? hotView(g, await hotAnswers(db, g.id), side, bank) : null,
      last: await lastHot(db, side, bank),
      past: pastRow ? hotView({ ...JSON.parse(pastRow.mood), at: pastRow.at }, null, side, bank) : null,
      levels: Object.keys(HOT_LEVELS).filter((l) => bank[l]),
      xxx,
    });
  }
  // «Наши совпадения» (вкладка «Планы»): усі збіги з дограних ігор, свіже зверху. Те саме питання з кількох ігор — один
  // рядок із кращим збігом (times — скільки разів). Тексти — заморожені в грі (v 2) або з банку за ключем.
  // «Без запретов» — лише поки обоє згодні (згоду відкликали — ці збіги не показуємо)
  if (m === 'GET' && rest === '/matches') {
    const rows = (await db.prepare("SELECT mood, at FROM marks WHERE kind = 'hot' ORDER BY at DESC LIMIT 200").all()).results;
    const found = new Map();
    const games = rows.map((r) => JSON.parse(r.mood));
    for (const [k, r] of rows.entries()) {
      const g = games[k];
      if (!Array.isArray(g.match) || !xxxOk(g.level)) continue;
      const cps = hotCoupons(g) || [];
      g.match.forEach((mt, i) => {
        const text = mt > 0 ? g.texts?.[i] || bank[g.level]?.[g.qs[i]] || '' : '';
        if (!text) return;
        const key = `${g.level}:${g.qs[i]}`;
        const had = found.get(key);
        const cp = cps.find((c) => c.i === i);
        // Купони з усіх ігор цього питання: старіший виконаний чи ще не виконаний не ховається за новим
        const all = [...(had?.cps || []), ...(cp ? [{ game: g.id, i, claimed: cp.claimed || null, done: cp.done || null, stars: cp.stars || null }] : [])];
        if (had && mt <= had.m) { had.times += 1; had.cps = all; return; }
        found.set(key, {
          q: g.qs[i], canAsk: mt === 1 && g.v === 2 && g.offer?.[i]?.ans !== 'yes',
          id: `${g.id}:${i}`, game: g.id, i, level: g.level, m: mt, text, at: r.at, times: (had?.times || 0) + 1,
          cp: cp ? { claimed: cp.claimed || null, done: cp.done || null, stars: cp.stars || null } : null, cps: all,
        });
      });
    }
    // ask — пропозиція за «Можно попробовать»: { state: got | sent | no, game, i }; can — можна запропонувати
    return json({ list: [...found.values()].map(({ q, canAsk, ...x }) => {
      const ask = x.m === 1 ? hotAsk(games, x.level, q, side, now) : null;
      return { ...x, ask, can: canAsk && !ask && !x.cps.some((c) => !c.done) };
    }) });
  }
  // Роздача питань для виклику: ключі й тексти, гра ще не почалась
  if (m === 'GET' && rest === '/deal') {
    const level = new URL(req.url).searchParams.get('level');
    if (!hotLevelOk(bank, level)) throw fail(400, 'hot');
    if (!xxxOk(level)) throw fail(403, 'consent');
    const keys = hotDeal(bank, level);
    return json({ level, keys, qs: keys.map((k) => bank[level][k]) });
  }
  const b = m === 'POST' ? await readJson(req) : {};
  const reaches = await hasPush(db, other(side));
  if (m === 'POST' && !rest) {
    const level = String(b.level || '');
    if (!hotLevelOk(bank, level) || !Array.isArray(b.qs) || b.qs.length !== HOT_N
      || new Set(b.qs).size !== HOT_N || !b.qs.every((k) => typeof k === 'string' && Object.hasOwn(bank[level], k))) throw fail(400, 'hot');
    if (!xxxOk(level)) throw fail(403, 'consent');
    const ans = hotAns(b.ans);
    const prev = await getDoc(db, 'hot');
    if (prev?.id && now - prev.at < SAME_STALE) throw fail(409, 'busy');
    if (prev?.id) await dropHot(db, prev.id);
    const g = { id: newId(), by: side, level, qs: b.qs, at: now };
    await putDoc(db, 'hot', g);
    await putDoc(db, `hot:${side}`, { id: g.id, ans, at: now });
    if (reaches) notify.send(other(side), hotNote(side, 'start'));
    return json({ hot: hotView(g, await hotAnswers(db, g.id), side, bank), reaches }, 201);
  }
  const g = await getDoc(db, 'hot');
  if (m === 'POST' && rest === '/answer') {
    if (!g?.id || g.id !== String(b.id || '')) throw fail(409, 'gone');
    const ans = hotAns(b.ans);
    if (!(await hotAnswers(db, g.id))[side]) await putDoc(db, `hot:${side}`, { id: g.id, ans, at: now });
    const all = await hotAnswers(db, g.id);
    if (!all.vona || !all.vin) return json({ hot: hotView(g, all, side, bank), reaches });
    // Обидва відповіли: лишаємо тільки збіги, самі відповіді стираємо
    const match = all.vona.ans.map((x, i) => hotMatch(x, all.vin.ans[i]));
    // Тексти збігів заморожуємо: купон не зникне, якщо питання в банку переписали
    const texts = g.qs.map((k, i) => (match[i] > 0 ? bank[g.level]?.[k] || '' : null));
    const end = { id: g.id, by: g.by, level: g.level, qs: g.qs, match, v: 2, texts, cp: {} };
    await db.prepare('INSERT OR IGNORE INTO marks (id, side, kind, mood, at) VALUES (?, ?, ?, ?, ?)')
      .bind(`hot-${g.id}`, g.by, 'hot', JSON.stringify(end), now).run();
    await dropHot(db, g.id);
    if (reaches) notify.send(other(side), hotNote(side, 'done'));
    return json({ hot: hotView({ ...end, at: now }, null, side, bank), reaches });
  }
  if (m === 'POST' && rest === '/cancel') {
    if (g?.id && g.id === b.id) await dropHot(db, g.id);
    return json({ ok: true });
  }
  // Спільний купон «Обоим хочется»: предʼявити (push «Пора исполнять») і «Было жарко» (1–5) — будь-хто з двох
  if (m === 'POST' && rest === '/coupon') {
    const key = `hot-${String(b.id || '')}`;
    const row = await db.prepare("SELECT mood FROM marks WHERE id = ? AND kind = 'hot'").bind(key).first();
    if (!row) throw fail(409, 'gone');
    const end = JSON.parse(row.mood);
    const i = Number(b.i);
    if (!Number.isInteger(i) || !hotCoupled(end, i)) throw fail(400, 'coupon');
    if (b.act !== 'claim' && b.act !== 'done') throw fail(400, 'coupon');
    const c = { ...(end.cp?.[i] || {}) };
    // Предʼявив один — виконує другий, а підтверджує той, хто предʼявив
    if (c.by && c.by !== side) throw fail(403, 'forbidden');
    if (!c.done && !(b.act === 'claim' && claimedLately(c, now))) {
      if (b.act === 'claim') { claimNow(c); c.by ||= side; }
      else {
        c.done = Date.now();
        if (Number.isInteger(b.stars) && b.stars >= 1 && b.stars <= 5) c.stars = b.stars;
      }
      end.cp = { ...(end.cp || {}), [i]: c };
      await db.prepare('UPDATE marks SET mood = ? WHERE id = ?').bind(JSON.stringify(end), key).run();
      if (reaches) notify.send(other(side), hotNote(side, b.act === 'claim' ? 'claim' : 'used'));
    }
    return json({ coupon: { i, ...c } });
  }
  // «Можно попробовать»: ask — предложить, yes / no — відповідь другого. «Пока нет» — тихо, без push.
  // Запропонували обоє — це теж «Давай»
  if (m === 'POST' && rest === '/offer') {
    const i = Number(b.i);
    const rows = (await db.prepare("SELECT id, mood FROM marks WHERE kind = 'hot' ORDER BY at DESC LIMIT 200").all()).results;
    const games = rows.map((r) => JSON.parse(r.mood));
    let end = games.find((x) => x.id === String(b.id || ''));
    if (!end) throw fail(409, 'gone');
    if (!['ask', 'yes', 'no'].includes(b.act) || end.v !== 2 || !Number.isInteger(i) || end.match[i] !== 1) throw fail(400, 'offer');
    if (!xxxOk(end.level)) throw fail(403, 'consent');
    let at = i;
    let act = b.act;
    if (act === 'ask') {
      const q = end.qs[i];
      const live = (g) => { const k = g.level === end.level ? g.qs.indexOf(q) : -1; return k >= 0 && hotCoupled(g, k) && !g.cp?.[k]?.done; };
      if (hotCoupled(end, i) || games.some(live)) throw fail(409, 'coupon');
      const ask = hotAsk(games, end.level, q, side, now);
      if (ask?.state === 'sent') return json({ state: 'sent' });
      if (ask?.state === 'no') throw fail(409, 'later');
      if (ask) { end = games.find((x) => x.id === ask.game); at = ask.i; act = 'yes'; }
    } else {
      const o = end.offer?.[i];
      if (o?.by === side) throw fail(403, 'forbidden');
      if (o?.ans === act) return json({ state: act });
      if (offerState(o, side, now) !== 'got') throw fail(409, 'gone');
    }
    const next = act === 'ask' ? { by: side, at: now } : { ...end.offer[at], ans: act, ansAt: now };
    const was = rows.find((r) => r.id === `hot-${end.id}`);
    const done = await db.prepare('UPDATE marks SET mood = ? WHERE id = ? AND mood = ?')
      .bind(JSON.stringify({ ...end, offer: { ...(end.offer || {}), [at]: next } }), was.id, was.mood).run();
    // Рядок щойно змінив другий — хай телефон перечитає
    if (!done.meta.changes) throw fail(409, 'busy');
    if (reaches && act !== 'no') notify.send(other(side), offerNote(side, act));
    return json({ state: act === 'ask' ? 'sent' : act });
  }
  throw fail(404, 'not found');
}

// ── «🍓 Клубничка»: вікторина 18+ на двох. 10 питань рівня (💗 / 🔥 / 🌶️), 4 варіанти, на кожне 30 секунд.
// Питання сервер видає по одному і ставить час початку: відкрив заново — таймер не скидається, не встиг — без очка.
// Чужих відповідей, правильних варіантів і пояснень не видно нікому, поки обидва не відповіли на всі 10.
// Тексти — у секретах воркера (BERRY_SOFT_0…, BERRY_HOT_0…, BERRY_FIRE_0… — шматки JSON { ключ: [питання,
// [4 варіанти], правильний, пояснення] }; BERRY_WISH_0… — шматки JSON [желание…]), у публічному репозиторії їх нема.
// doc berry — гра { id, by, level, qs, perm, at }; docs berry:<side> — { id, picks, cur, t }; кінець — рядок marks
// kind berry з усім; переможець загадує желание (рядок marks kind gwish, src berry), той, хто програв, відмічає «Исполнено»
const BERRY_LEVELS = { soft: 'BERRY_SOFT', hot: 'BERRY_HOT', fire: 'BERRY_FIRE' };
const BERRY_N = 10;
const BERRY_T = 30000;
// Запас на слабкий зв'язок: відповідь, що прийшла пізніше за 30 с, але в межах запасу, ще рахується
const BERRY_GRACE = 12000;
let berryCache = null;
function berryChunks(env, name) {
  const out = [];
  for (let i = 0; env[`${name}_${i}`]; i += 1) out.push(JSON.parse(env[`${name}_${i}`]));
  return out;
}
function berryBank(env) {
  if (berryCache === null) {
    try {
      const out = {};
      for (const [lvl, name] of Object.entries(BERRY_LEVELS)) out[lvl] = Object.assign({}, ...berryChunks(env, name));
      out.wishes = berryChunks(env, 'BERRY_WISH').flat();
      berryCache = Object.keys(BERRY_LEVELS).every((l) => Object.keys(out[l]).length >= BERRY_N) ? out : false;
    } catch { berryCache = false; }
  }
  return berryCache || null;
}
// Тест на локальному: коротший таймер (env BERRY_T_MS)
const berryT = (env) => Number(env.BERRY_T_MS) || BERRY_T;
const berryAnswers = (db, id) => gameAnswers(db, 'berry', id);
// Правильний варіант у тому порядку, як їх показали (perm[i] — які з 4 вихідних і в якому порядку)
const berryRight = (bank, g, i) => g.perm[i].indexOf(bank[g.level][g.qs[i]][2]);
const berryScore = (bank, g, picks) => picks.reduce((s, p, i) => s + (p >= 0 && p === berryRight(bank, g, i) ? 1 : 0), 0);
// Поки йде гра: лише мій поступ і скільки відповів другий (без його відповідей)
function berryLive(g, ans, side) {
  const mine = ans?.[side];
  const their = ans?.[other(side)];
  return {
    id: g.id, mine: g.by === side, at: g.at, level: g.level, n: g.qs.length, done: false,
    me: mine?.picks?.length || 0, them: their?.picks?.length || 0,
  };
}
// Дограна: рахунок; bank — ще й питання з поясненнями (у шторці; у стрічці лише рахунок)
function berryEnd(row, side, bank = null) {
  const g = row;
  const me = g.picks[side];
  const them = g.picks[other(side)];
  const sc = g.score || {};
  const view = {
    id: g.id, mine: g.by === side, at: g.at, level: g.level, n: g.qs.length, done: true,
    score: { me: sc[side] ?? 0, them: sc[other(side)] ?? 0 },
  };
  view.won = view.score.me > view.score.them;
  view.tie = view.score.me === view.score.them;
  if (bank) {
    view.rows = g.qs.map((k, i) => {
      const it = bank[g.level]?.[k];
      if (!it) return null;
      return { q: it[0], opts: g.perm[i].map((j) => it[1][j]), right: g.perm[i].indexOf(it[2]), fact: it[3] || '', me: me[i], them: them[i] };
    });
  }
  return view;
}
async function lastBerry(db, side, bank = null) {
  const row = await db.prepare("SELECT mood, at FROM marks WHERE kind = 'berry' ORDER BY at DESC LIMIT 1").first();
  return row ? berryEnd({ ...JSON.parse(row.mood), at: row.at }, side, bank) : null;
}
async function dropBerry(db, id) {
  await db.prepare("DELETE FROM docs WHERE k IN ('berry', 'berry:vona', 'berry:vin') AND v LIKE ?").bind(`%"id":"${id}"%`).run();
}
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
// 10 питань, яких ще не було на цьому рівні (doc berry-seen:<рівень>); скінчились — коло заново
async function berryDeal(db, bank, level) {
  const all = Object.keys(bank[level]);
  const seenKey = `berry-seen:${level}`;
  const seen = new Set(((await getDoc(db, seenKey))?.keys || []).filter((k) => Object.hasOwn(bank[level], k)));
  const unseen = shuffle(all.filter((k) => !seen.has(k)));
  let qs;
  let next;
  if (unseen.length >= BERRY_N) {
    qs = unseen.slice(0, BERRY_N);
    next = [...seen, ...qs];
  } else {
    // Невиданих замало — вони всі, решта з уже бачених; нове коло починається з цих
    qs = shuffle([...unseen, ...shuffle([...seen]).slice(0, BERRY_N - unseen.length)]);
    next = qs;
  }
  // Записуємо одразу при роздачі: скасував і роздав знову — ті самі питання не повернуться
  await putDoc(db, seenKey, { keys: next });
  return qs;
}
// Питання i для сторони: текст і варіанти в порядку гри, скільки секунд лишилось
const berryQ = (bank, g, i, left) => {
  const it = bank[g.level][g.qs[i]];
  return { i, q: it[0], opts: g.perm[i].map((j) => it[1][j]), left: Math.max(0, Math.round(left / 1000)) };
};

// Мої відповіді змінились: обидва на всіх 10 — рахунок у marks, гра стерта; я щойно дійшов до 10 — черга другого
async function berrySettle(db, bank, g, side, now, reaches, notify) {
  const all = await berryAnswers(db, g.id);
  if (!SIDES.every((sd) => all[sd]?.picks?.length >= BERRY_N)) {
    if (all[side]?.picks?.length >= BERRY_N && reaches) notify.send(other(side), berryNote(side, 'start'));
    return berryLive(g, all, side);
  }
  const picks = { vona: all.vona.picks, vin: all.vin.picks };
  const score = { vona: berryScore(bank, g, picks.vona), vin: berryScore(bank, g, picks.vin) };
  const end = { id: g.id, by: g.by, level: g.level, qs: g.qs, perm: g.perm, picks, score };
  await db.prepare('INSERT OR IGNORE INTO marks (id, side, kind, mood, at) VALUES (?, ?, ?, ?, ?)')
    .bind(`berry-${g.id}`, g.by, 'berry', JSON.stringify(end), now).run();
  await dropBerry(db, g.id);
  if (reaches) notify.send(other(side), berryNote(side, 'done'));
  return berryEnd({ ...end, at: now }, side, bank);
}

async function berryRoute(req, env, side, rest, notify) {
  const db = env.DB;
  const bank = berryBank(env);
  if (!bank) throw fail(503, 'berry');
  const m = req.method;
  const now = Date.now();
  const T = berryT(env);
  if (m === 'GET' && !rest) {
    const g = await getDoc(db, 'berry');
    const last = await lastBerry(db, side, bank);
    // Загадане переможцем желание — під рахунком
    if (last) last.wish = gwishView((await gwishes(db)).get(last.id), side);
    return json({ berry: g?.id ? berryLive(g, await berryAnswers(db, g.id), side) : null, last });
  }
  if (m === 'GET' && rest === '/wishes') return json({ wishes: bank.wishes });
  const b = m === 'POST' ? await readJson(req) : {};
  const reaches = await hasPush(db, other(side));
  if (m === 'POST' && !rest) {
    const level = String(b.level || '');
    if (!BERRY_LEVELS[level]) throw fail(400, 'berry');
    const prev = await getDoc(db, 'berry');
    if (prev?.id && now - prev.at < SAME_STALE) throw fail(409, 'busy');
    if (prev?.id) await dropBerry(db, prev.id);
    const qs = await berryDeal(db, bank, level);
    const g = { id: newId(), by: side, level, qs, perm: qs.map(() => shuffle([0, 1, 2, 3])), at: now };
    await putDoc(db, 'berry', g);
    return json({ berry: berryLive(g, {}, side) }, 201);
  }
  const g = await getDoc(db, 'berry');
  if (m === 'POST' && rest === '/cancel') {
    if (g?.id && g.id === b.id) await dropBerry(db, g.id);
    return json({ ok: true });
  }
  // Желание переможця: раз, лише після гри; нічия — без желания
  if (m === 'POST' && rest === '/wish') {
    const id = String(b.id || '');
    const row = await db.prepare("SELECT mood FROM marks WHERE id = ? AND kind = 'berry'").bind(`berry-${id}`).first();
    if (!row) throw fail(409, 'gone');
    const end = berryEnd(JSON.parse(row.mood), side);
    if (!end.won) throw fail(403, 'forbidden');
    const text = clip(b.text, 300);
    if (!text) throw fail(400, 'wish');
    const res = await db.prepare('INSERT OR IGNORE INTO marks (id, side, kind, mood, at) VALUES (?, ?, ?, ?, ?)')
      .bind(`gwish-${id}`, side, 'gwish', JSON.stringify({ game: id, text, done: null, src: 'berry' }), now).run();
    if (res.meta?.changes && reaches) notify.send(other(side), gwishNote(side, 'made'));
    return json({ wish: gwishView((await gwishes(db)).get(id), side) });
  }
  if (!g?.id || g.id !== String(b.id || '')) throw fail(409, 'gone');
  const st = await getDoc(db, `berry:${side}`);
  const mine = st?.id === g.id ? st : { id: g.id, picks: [], cur: null, t: 0 };
  const late = (st) => st.cur != null && now > st.t + T + BERRY_GRACE;
  // Наступне питання: те саме, якщо вже відкрите (час іде від першого показу); прострочене — без очка, далі
  if (m === 'POST' && rest === '/next') {
    if (late(mine)) {
      mine.picks.push(-1);
      mine.cur = null;
      await putDoc(db, `berry:${side}`, { ...mine, at: now });
      // Останнє питання прострочене — гра могла скінчитись і тут, не лише в /pick
      if (mine.picks.length >= BERRY_N) return json({ berry: await berrySettle(db, bank, g, side, now, reaches, notify), q: null });
    }
    if (mine.picks.length >= BERRY_N) return json({ berry: berryLive(g, await berryAnswers(db, g.id), side), q: null });
    if (mine.cur == null) { mine.cur = mine.picks.length; mine.t = now; }
    await putDoc(db, `berry:${side}`, { ...mine, at: now });
    return json({ berry: berryLive(g, await berryAnswers(db, g.id), side), q: berryQ(bank, g, mine.cur, mine.t + T - now) });
  }
  // Відповідь на питання i: повтор того самого i (відповідь загубилась у дорозі) — як є, без помилки
  if (m === 'POST' && rest === '/pick') {
    const i = Number(b.i);
    const pick = Number(b.pick);
    if (!Number.isInteger(i) || i < 0 || i >= BERRY_N || ![-1, 0, 1, 2, 3].includes(pick)) throw fail(400, 'berry');
    if (i < mine.picks.length) return json({ berry: berryLive(g, await berryAnswers(db, g.id), side) });
    if (mine.cur !== i) throw fail(409, 'order');
    mine.picks.push(late(mine) ? -1 : pick);
    mine.cur = null;
    await putDoc(db, `berry:${side}`, { ...mine, at: now });
    return json({ berry: await berrySettle(db, bank, g, side, now, reaches, notify) });
  }
  throw fail(404, 'not found');
}

// ── «🎲 Кубики» на зустріч: три кубики (що · де · як) рівня 💗 / 🔥 / 🌶️. Кидаю для другого: до 3 перекидань,
// «Сохранить купоном» — рядок marks kind gwish (src dice), той, кому подарували, відмічає «Исполнено ✓».
// Кидає сервер; грані — у секреті DICE (JSON { soft|hot|fire|xxx: { act, part, how: [6 × [значок, текст]], ban? } }), у репозиторії їх нема.
// doc dice:<side> — мій кидок, що ще не збережений: { id, level, faces, left, at }
// xxx — «Без запретов»: кидати можна, лише коли обоє ввімкнули згоду (doc dice-xxx)
const DICE_LEVELS = ['soft', 'hot', 'fire', 'xxx'];
const DICE_SIDES = ['act', 'part', 'how'];
const DICE_REROLLS = 3;
let diceCache = null;
function diceBank(env) {
  if (diceCache === null) {
    try {
      const b = JSON.parse(env.DICE || 'null');
      const ok = (f) => Array.isArray(f) && f.length === 2 && f.every((t) => typeof t === 'string' && t);
      diceCache = b && DICE_LEVELS.every((l) => DICE_SIDES.every((d) => Array.isArray(b[l]?.[d]) && b[l][d].length === 6 && b[l][d].every(ok))) ? b : false;
    } catch { diceCache = false; }
  }
  return diceCache || null;
}
const DICE_VETO_MAX = 2;
const anyOf = (a) => a[Math.floor(Math.random() * a.length)];
// Кидок без граней, які той, кому дарують, викреслив («Не моё»: veto = { level: { act|part|how: [індекси] } }),
// і без заборонених пар «Что × Куда» (bank[level].ban = [[act, part], …]). prev + which — перекинути лише ці кубики.
// Без повторів: seen = { level: { act|part|how: [індекси] } } — грані збережених купонів дарувальника; поки не випали всі
// дозволені, ці не випадають (коло скидає diceSeen)
const diceAllowed = (veto, level) => DICE_SIDES.map((d) => {
  const no = Array.isArray(veto?.[level]?.[d]) ? veto[level][d] : [];
  const a = [0, 1, 2, 3, 4, 5].filter((i) => !no.includes(i));
  return a.length ? a : [0, 1, 2, 3, 4, 5];
});
function diceRoll(bank, level, veto, prev = null, which = [0, 1, 2], seen = null) {
  const allowed = diceAllowed(veto, level);
  const faces = DICE_SIDES.map((d, i) => {
    if (prev && !which.includes(i)) return prev[i];
    const used = Array.isArray(seen?.[level]?.[d]) ? seen[level][d] : [];
    const fresh = allowed[i].filter((x) => !used.includes(x));
    const pool = fresh.length ? fresh : allowed[i];
    const other = prev ? pool.filter((x) => x !== prev[i]) : pool;
    return anyOf(other.length ? other : allowed[i]);
  });
  const ban = Array.isArray(bank[level]?.ban) ? bank[level].ban : [];
  const bad = (p) => ban.some((x) => Array.isArray(x) && x[0] === faces[0] && x[1] === p);
  if (bad(faces[1])) {
    const ok = allowed[1].filter((p) => !bad(p));
    if (ok.length) faces[1] = anyOf(ok);
  }
  return faces;
}
// Збережений купон додає свої грані в seen; коли дозволені грані кубика вичерпано — нове коло з цієї грані
function diceSeen(seen, veto, level, faces) {
  const allowed = diceAllowed(veto, level);
  const cur = { ...(seen?.[level] || {}) };
  DICE_SIDES.forEach((d, i) => {
    const list = [...new Set([...(Array.isArray(cur[d]) ? cur[d] : []), faces[i]])];
    cur[d] = allowed[i].every((x) => list.includes(x)) ? [faces[i]] : list;
  });
  return { ...(seen || {}), [level]: cur };
}
// Джокер — грань «Как» зі значком 🃏: той, кому подарували, сам обирає одну з інших (крім своїх «Не моё»)
const DICE_JOKER = '🃏';
function dicePick(bank, level, faces, veto) {
  const how = bank[level]?.how;
  if (!how || how[faces[2]]?.[0] !== DICE_JOKER) return null;
  return diceAllowed(veto, level)[2].filter((i) => how[i][0] !== DICE_JOKER).map((i) => [i, how[i][0], how[i][1]]);
}
// Варіанти джокера бачить лише той, кому подарували, і лише поки купон не виконано
const pickView = (v, mine) => (!mine && !v.done && Array.isArray(v.pick) && v.pick.length ? { pick: v.pick } : {});
const diceFace = (bank, r, i) => bank[r.level][DICE_SIDES[i]][r.faces[i]];
const diceView = (bank, r) => ({ id: r.id, level: r.level, faces: r.faces, icons: r.faces.map((_, i) => diceFace(bank, r, i)[0]), texts: r.faces.map((_, i) => diceFace(bank, r, i)[1]), left: r.left });

async function diceRoute(req, env, side, rest, notify) {
  const db = env.DB;
  const bank = diceBank(env);
  if (!bank) throw fail(503, 'dice');
  const m = req.method;
  const now = Date.now();
  const key = `dice:${side}`;
  const consent = (await getDoc(db, 'dice-xxx')) || {};
  // «Не моё» кожного — бачить лише він сам; кидки, що дарують йому, цих граней не дають
  const vetoOf = async (s) => (await getDoc(db, `dice-veto:${s}`)) || {};
  const seenOf = async (s) => (await getDoc(db, `dice-seen:${s}`)) || {};
  if (m === 'GET' && rest === '/faces') {
    const level = new URL(req.url).searchParams.get('level') || '';
    if (!DICE_LEVELS.includes(level)) throw fail(400, 'dice');
    if (level === 'xxx' && !consent[side]) throw fail(403, 'consent');
    return json({ level, faces: DICE_SIDES.map((d) => bank[level][d]), veto: (await vetoOf(side))[level] || {} });
  }
  if (m === 'POST' && rest === '/veto') {
    const b = await readJson(req);
    const level = String(b.level || '');
    const die = Number(b.die);
    const face = Number(b.face);
    if (!DICE_LEVELS.includes(level) || !(die >= 0 && die < DICE_SIDES.length) || !Number.isInteger(face) || face < 0 || face > 5) throw fail(400, 'veto');
    const veto = await vetoOf(side);
    const d = DICE_SIDES[die];
    const cur = (veto[level]?.[d] || []).filter((x) => x !== face);
    if (b.on && cur.length >= DICE_VETO_MAX) throw fail(409, 'veto-limit');
    const next = { ...veto, [level]: { ...(veto[level] || {}), [d]: b.on ? [...cur, face].sort((x, y) => x - y) : cur } };
    await putDoc(db, `dice-veto:${side}`, next);
    return json({ veto: next[level] });
  }
  if (m === 'GET' && !rest) {
    const r = await getDoc(db, key);
    const rows = (await db.prepare("SELECT side, mood, at FROM marks WHERE kind = 'gwish' AND json_extract(mood, '$.src') = 'dice' " + COUPON_ORDER).all()).results;
    // Купон цілком — щоб відкрити його й з «Планов» (повтор кидка, торг, «Было жарко»)
    // Купони з «🎫 Лотереи желаний» — у тій самій колекції: mine — виконую я (як у кубиках дарувальник)
    const tix = (await db.prepare("SELECT side, mood, at FROM marks WHERE kind = 'ticket' " + COUPON_ORDER).all()).results
      .map((x) => ({ by: x.side, t: JSON.parse(x.mood), at: x.at })).filter((x) => ticketResult(x.t))
      .map(({ by, t, at }) => ({ id: t.id, src: 'ticket', mine: ticketGets(t, by) !== side, text: `🎫 ${ticketResult(t) === 'g' ? t.gift : t.owe}`, done: t.done || null, stars: t.stars || null, claimed: t.claimed || null, ans: t.ans || null, at }));
    // Купони з «🔐 Сейфа»: mine — виконую я
    const safes = (await db.prepare("SELECT side, mood, at FROM marks WHERE kind = 'safe' AND json_extract(mood, '$.result') IS NOT NULL " + COUPON_ORDER).all()).results
      .map((x) => ({ by: x.side, s: JSON.parse(x.mood), at: x.at }))
      .map(({ by, s, at }) => ({ id: s.id, src: 'safe', mine: safeGets(s, by) !== side, text: `🔐 ${s.result === 'win' ? s.win : s.lose}`, done: s.done || null, stars: s.stars || null, claimed: s.claimed || null, ans: s.ans || null, at }));
    // Спільні купони «🔥 Совпадёт?» (both — виконуєте вдвох; предʼявити й оцінити може будь-хто)
    const hots = (await db.prepare("SELECT mood, at FROM marks WHERE kind = 'hot' AND json_extract(mood, '$.v') = 2 ORDER BY at DESC LIMIT 200").all()).results
      .flatMap((x) => { const g = JSON.parse(x.mood); return (hotCoupons(g) || []).map((c) => ({ id: `${g.id}:${c.i}`, game: g.id, i: c.i, level: g.level, src: 'hot', both: true, mine: false, text: `🔥 ${g.texts?.[c.i] || ''}`, done: c.done || null, stars: c.stars || null, claimed: c.claimed || null, ans: c.ans || null, due: hotDue(c, side), at: x.at })); });
    const list = rows.map((x) => { const v = JSON.parse(x.mood); return { id: v.game, mine: x.side === side, text: v.text, icons: v.icons, texts: v.texts || null, level: v.level || null, done: v.done || null, stars: v.stars || null, lock: !!v.lock, haggled: v.haggled ?? null, canHaggle: !v.lock && v.haggled == null && Array.isArray(v.faces), claimed: v.claimed || null, ans: v.ans || null, ...pickView(v, x.side === side), at: x.at }; });
    return json({
      roll: r?.id ? diceView(bank, r) : null,
      xxx: { me: !!consent[side], them: !!consent[other(side)] },
      score: { mine: list.filter((x) => x.mine).length, theirs: list.filter((x) => !x.mine).length },
      // «Без запретов» — лише поки обоє згодні, як і в «Наших совпадениях»
      list: couponList([...list, ...tix, ...safes, ...hots].filter((c) => c.level !== 'xxx' || (consent.vin && consent.vona))),
    });
  }
  // Згода на «Без запретов» — у кожного своя
  if (m === 'POST' && rest === '/xxx') {
    const b = await readJson(req);
    const next = { ...consent, [side]: !!b.on };
    await putDoc(db, 'dice-xxx', next);
    return json({ xxx: { me: !!next[side], them: !!next[other(side)] } });
  }
  if (m !== 'POST') throw fail(404, 'not found');
  const b = await readJson(req);
  const cur = await getDoc(db, key);
  // Новий кидок (level) або перекидання того самого (id)
  if (!rest) {
    if (b.id) {
      if (!cur?.id || cur.id !== String(b.id)) throw fail(409, 'gone');
      if (cur.left <= 0) throw fail(409, 'rerolls');
      // Перекинути один кубик (die 0–2) — інша грань саме цього; без die — усі три, як раніше
      const die = Number.isInteger(b.die) && b.die >= 0 && b.die < DICE_SIDES.length ? b.die : null;
      const veto = await vetoOf(other(side));
      const seen = await seenOf(side);
      const faces = die === null ? diceRoll(bank, cur.level, veto, null, [0, 1, 2], seen) : diceRoll(bank, cur.level, veto, cur.faces, [die], seen);
      const r = { ...cur, faces, left: cur.left - 1, at: now };
      await putDoc(db, key, r);
      return json({ roll: diceView(bank, r) });
    }
    const level = String(b.level || '');
    if (!DICE_LEVELS.includes(level)) throw fail(400, 'dice');
    if (level === 'xxx' && !(consent.vin && consent.vona)) throw fail(403, 'consent');
    const r = { id: newId(), level, faces: diceRoll(bank, level, await vetoOf(other(side)), null, [0, 1, 2], await seenOf(side)), left: DICE_REROLLS, at: now };
    await putDoc(db, key, r);
    return json({ roll: diceView(bank, r) }, 201);
  }
  // Зберегти купоном: текст граней — у рядок «желания», другому — сповіщення без тексту
  if (rest === '/keep') {
    if (!cur?.id || cur.id !== String(b.id || '')) throw fail(409, 'gone');
    const v = diceView(bank, cur);
    const text = v.texts.join(' · ');
    const theirVeto = await vetoOf(other(side));
    const pick = dicePick(bank, cur.level, cur.faces, theirVeto);
    const res = await db.prepare('INSERT OR IGNORE INTO marks (id, side, kind, mood, at) VALUES (?, ?, ?, ?, ?)')
      .bind(`gwish-${cur.id}`, side, 'gwish', JSON.stringify({ game: cur.id, text, icons: v.icons, texts: v.texts, faces: cur.faces, level: cur.level, lock: !!b.lock, done: null, src: 'dice', ...(pick ? { pick } : {}) }), now).run();
    await db.prepare('DELETE FROM docs WHERE k = ?').bind(key).run();
    if (res.meta?.changes) await putDoc(db, `dice-seen:${side}`, diceSeen(await seenOf(side), theirVeto, cur.level, cur.faces));
    if (res.meta?.changes && await hasPush(db, other(side))) notify.send(other(side), diceNote(side));
    return json({ wish: gwishView((await gwishes(db)).get(cur.id), side) });
  }
  if (rest === '/claim') {
    const id = String(b.id || '');
    const mk = await db.prepare("SELECT side, mood FROM marks WHERE id = ? AND kind = 'gwish'").bind(`gwish-${id}`).first();
    if (!mk || mk.side === side) throw fail(409, 'gone');
    const v = JSON.parse(mk.mood);
    if (v.src !== 'dice' || v.done) throw fail(409, 'claim');
    if (claimedLately(v, now)) return json({ wish: gwishView((await gwishes(db)).get(id), side) });
    claimNow(v);
    await db.prepare('UPDATE marks SET mood = ? WHERE id = ?').bind(JSON.stringify(v), `gwish-${id}`).run();
    if (await hasPush(db, other(side))) notify.send(other(side), diceClaimNote(side));
    return json({ wish: gwishView((await gwishes(db)).get(id), side) });
  }
  if (rest === '/haggle') {
    const id = String(b.id || '');
    const die = Number(b.die);
    const mk = await db.prepare("SELECT side, mood FROM marks WHERE id = ? AND kind = 'gwish'").bind(`gwish-${id}`).first();
    if (!mk || mk.side === side) throw fail(409, 'gone');
    const v = JSON.parse(mk.mood);
    if (v.src !== 'dice' || v.done || v.lock || v.haggled != null || !Array.isArray(v.faces) || !(die >= 0 && die < DICE_SIDES.length)) throw fail(409, 'haggle');
    if (die === 2 && v.picked != null) throw fail(409, 'haggle');
    // Торгується той, кому подарували, — його «Не моё»
    const myVeto = await vetoOf(side);
    v.faces = diceRoll(bank, v.level || 'hot', myVeto, v.faces, [die], await seenOf(mk.side));
    const view = diceView(bank, { id, level: v.level || 'hot', faces: v.faces, left: 0 });
    Object.assign(v, { icons: view.icons, texts: view.texts, text: view.texts.join(' · '), haggled: die });
    if (die === 2) {
      const pick = dicePick(bank, v.level || 'hot', v.faces, myVeto);
      if (pick) v.pick = pick; else delete v.pick;
    }
    await db.prepare('UPDATE marks SET mood = ? WHERE id = ?').bind(JSON.stringify(v), `gwish-${id}`).run();
    if (await hasPush(db, other(side))) notify.send(other(side), diceHaggleNote(side));
    return json({ wish: gwishView((await gwishes(db)).get(id), side) });
  }
  // Джокер: той, кому подарували, обирає «Как» з запропонованих; дарувальнику — сповіщення без тексту
  if (rest === '/pick') {
    const id = String(b.id || '');
    const face = Number(b.face);
    const mk = await db.prepare("SELECT side, mood FROM marks WHERE id = ? AND kind = 'gwish'").bind(`gwish-${id}`).first();
    if (!mk || mk.side === side) throw fail(409, 'gone');
    const v = JSON.parse(mk.mood);
    if (v.src !== 'dice' || v.done || !Array.isArray(v.pick) || !v.pick.some((p) => p[0] === face)) throw fail(409, 'pick');
    v.faces = [v.faces[0], v.faces[1], face];
    const view = diceView(bank, { id, level: v.level || 'hot', faces: v.faces, left: 0 });
    Object.assign(v, { icons: view.icons, texts: view.texts, text: view.texts.join(' · '), picked: face });
    delete v.pick;
    await db.prepare('UPDATE marks SET mood = ? WHERE id = ?').bind(JSON.stringify(v), `gwish-${id}`).run();
    if (await hasPush(db, other(side))) notify.send(other(side), dicePickNote(side));
    return json({ wish: gwishView((await gwishes(db)).get(id), side) });
  }
  if (rest === '/drop') {
    await db.prepare('DELETE FROM docs WHERE k = ?').bind(key).run();
    return json({ ok: true });
  }
  throw fail(404, 'not found');
}

// ── «🎫 Лотерея желаний»: хто дарує білет, пише два желания — 🎁 що зробить сам і 🙏 що зробить другий — і скільки
// з 6 клітинок під 🎁 (1–5). Другий стирає будь-які 3 клітинки: чого відкрилось більше, те й випало.
// Розклад знають сервер і дарувальник; той, хто стирає, дізнається клітинку, лише коли почав її стирати.
// Рядок marks kind ticket (id ticket-<id>, side — хто подарував), mood { id, gift, owe, cells: 'g'|'o' × 6, open: [номери], done }
const TICKET_CELLS = 6;
// Заготовки желаний за рівнями — секрет TICKET (JSON { soft|hot|fire|xxx: [текст, …] }), у репозиторії їх нема.
// xxx — лише коли обоє дали згоду «Без запретов» (та сама, що в «🎲 Кубиках», doc dice-xxx)
const TICKET_LEVELS = ['soft', 'hot', 'fire', 'xxx'];
let ticketCache = null;
function ticketIdeas(env) {
  if (ticketCache === null) {
    try {
      const b = JSON.parse(env.TICKET || 'null');
      ticketCache = b && TICKET_LEVELS.every((l) => Array.isArray(b[l]) && b[l].length && b[l].every((t) => typeof t === 'string' && t && t.length <= 60)) ? b : false;
    } catch { ticketCache = false; }
  }
  return ticketCache || null;
}
const TICKET_PICK = 3;
// 'g' — відкрилось більше 🎁 (виконує дарувальник), 'o' — більше 🙏 (виконує той, хто стирав); поки не стерто 3 — null
function ticketResult(t) {
  if (t.open.length < TICKET_PICK) return null;
  return t.open.filter((i) => t.cells[i] === 'g').length * 2 > TICKET_PICK ? 'g' : 'o';
}
function ticketView(t, by, side) {
  const mine = by === side;
  const result = ticketResult(t);
  return {
    id: t.id, mine, gift: t.gift, owe: t.owe, gifts: t.cells.filter((c) => c === 'g').length, open: t.open,
    // Дарувальнику — увесь розклад; тому, хто стирає, — лише відкриті, а після результату всі
    cells: mine || result ? t.cells : t.cells.map((c, i) => (t.open.includes(i) ? c : null)),
    result, done: t.done || null, claimed: t.claimed || null, ans: t.ans || null, stars: t.stars || null,
    declined: t.declined || null, counter: t.counter || null,
  };
}
// Купон із білета: хто отримує (предʼявляє, ставить зірки) — випало 🎁 — той, хто стирав; 🙏 — дарувальник
const ticketGets = (t, by) => (ticketResult(t) === 'g' ? other(by) : by);
const ticketKey = (id) => `ticket-${id}`;
async function ticketRow(db, id) {
  const r = await db.prepare("SELECT side, mood FROM marks WHERE id = ? AND kind = 'ticket'").bind(ticketKey(id)).first();
  return r ? { by: r.side, t: JSON.parse(r.mood) } : null;
}
async function ticketRoute(req, env, side, rest, notify) {
  const db = env.DB;
  if (req.method === 'GET' && rest === '/ideas') {
    const ideas = ticketIdeas(env);
    if (!ideas) throw fail(503, 'ticket');
    const level = new URL(req.url).searchParams.get('level') || '';
    if (!TICKET_LEVELS.includes(level)) throw fail(400, 'ticket');
    const consent = (await getDoc(db, 'dice-xxx')) || {};
    const both = !!(consent.vin && consent.vona);
    if (level === 'xxx' && !both) throw fail(403, 'consent');
    return json({ level, ideas: ideas[level], xxx: { me: !!consent[side], them: !!consent[other(side)] } });
  }
  if (req.method !== 'POST') throw fail(404, 'not found');
  const b = await readJson(req);
  const reaches = await hasPush(db, other(side));
  if (!rest) {
    const gift = clip(String(b.gift || '').replace(/\s+/g, ' '), 80);
    const owe = clip(String(b.owe || '').replace(/\s+/g, ' '), 80);
    const n = Number(b.gifts);
    if (!gift || !owe || !Number.isInteger(n) || n < 1 || n >= TICKET_CELLS) throw fail(400, 'ticket');
    const cells = Array.from({ length: TICKET_CELLS }, (_, i) => (i < n ? 'g' : 'o'));
    for (let i = cells.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    const t = { id: newId(), gift, owe, cells, open: [], done: null };
    await db.prepare('INSERT INTO marks (id, side, kind, mood, at) VALUES (?, ?, ?, ?, ?)')
      .bind(ticketKey(t.id), side, 'ticket', JSON.stringify(t), Date.now()).run();
    if (reaches) notify.send(other(side), ticketNote(side, 'new'));
    return json({ ticket: ticketView(t, side, side) }, 201);
  }
  const id = String(b.id || '');
  if (rest === '/scratch') {
    // Стирає лише той, кому подарували; та сама клітинка вдруге нічого не міняє.
    // Два швидкі дотики до різних клітинок — CAS за довжиною open, щоб не відкрилось більше трьох
    const cell = Number(b.cell);
    if (!Number.isInteger(cell) || cell < 0 || cell >= TICKET_CELLS) throw fail(400, 'ticket');
    for (let k = 0; k < 4; k += 1) {
      const row = await ticketRow(db, id);
      if (!row) throw fail(409, 'gone');
      const { by, t } = row;
      if (by === side) throw fail(403, 'forbidden');
      if (t.open.includes(cell)) return json({ ticket: ticketView(t, by, side) });
      // Відмовились чи чекають відповіді на заміну — стирати не можна
      if (t.declined || t.counter) throw fail(409, 'paused');
      if (t.open.length >= TICKET_PICK) throw fail(409, 'done');
      const was = t.open.length;
      t.open = [...t.open, cell];
      const res = await db.prepare("UPDATE marks SET mood = ? WHERE id = ? AND json_array_length(json_extract(mood, '$.open')) = ?")
        .bind(JSON.stringify(t), ticketKey(id), was).run();
      if (!res.meta?.changes) continue;
      if (t.open.length === TICKET_PICK && reaches) notify.send(other(side), ticketNote(side, 'scratched'));
      return json({ ticket: ticketView(t, by, side) });
    }
    throw fail(409, 'busy');
  }
  // «🙅 Не подходит»: поки нічого не стерто, той, кому подарували, відмовляється або пропонує заміну своєму 🙏
  if (rest === '/decline') {
    const row = await ticketRow(db, id);
    if (!row) throw fail(409, 'gone');
    const { by, t } = row;
    if (by === side) throw fail(403, 'forbidden');
    if (t.open.length || t.declined || t.counter) throw fail(409, 'decline');
    const owe = clip(String(b.owe || '').replace(/\s+/g, ' '), 80);
    if (owe) t.counter = { owe, at: Date.now() };
    else t.declined = Date.now();
    await db.prepare('UPDATE marks SET mood = ? WHERE id = ?').bind(JSON.stringify(t), ticketKey(id)).run();
    if (reaches) notify.send(other(side), ticketNote(side, owe ? 'counter' : 'declined'));
    return json({ ticket: ticketView(t, by, side) });
  }
  // Дарувальник на заміну: ok — 🙏 стає запропонованим, можна стирати; ні — білет закрито
  if (rest === '/answer') {
    const row = await ticketRow(db, id);
    if (!row) throw fail(409, 'gone');
    const { by, t } = row;
    if (by !== side) throw fail(403, 'forbidden');
    if (!t.counter || t.declined) throw fail(409, 'answer');
    if (b.ok) { t.owe = t.counter.owe; t.counter = null; } else t.declined = Date.now();
    await db.prepare('UPDATE marks SET mood = ? WHERE id = ?').bind(JSON.stringify(t), ticketKey(id)).run();
    if (reaches) notify.send(other(side), ticketNote(side, b.ok ? 'accepted' : 'rejected'));
    return json({ ticket: ticketView(t, by, side) });
  }
  // Випало — купон, як у «🎲 Кубиках»: той, хто отримує, предʼявляє (push «Пора исполнять») і ставить «🔥 Было жарко» (1–5)
  if (rest === '/claim' || rest === '/done') {
    const row = await ticketRow(db, id);
    if (!row) throw fail(409, 'gone');
    const { by, t } = row;
    if (!ticketResult(t)) throw fail(409, 'open');
    if (ticketGets(t, by) !== side) throw fail(403, 'forbidden');
    if (!t.done && !(rest === '/claim' && claimedLately(t))) {
      if (rest === '/claim') claimNow(t);
      else {
        t.done = Date.now();
        if (Number.isInteger(b.stars) && b.stars >= 1 && b.stars <= 5) t.stars = b.stars;
      }
      await db.prepare('UPDATE marks SET mood = ? WHERE id = ?').bind(JSON.stringify(t), ticketKey(id)).run();
      if (reaches) notify.send(other(side), rest === '/claim' ? diceClaimNote(side) : ticketNote(side, 'done'));
    }
    return json({ ticket: ticketView(t, by, side) });
  }
  throw fail(404, 'not found');
}

// ── «🔐 Сейф»: хто ховає, пише два желания (як у лотереї) і код із 4 різних картинок із 6, обирає 6/8/10 спроб.
// Другий підбирає код: після спроби — скільки «в точку» і скільки «есть, но не там». Відкрив — виконує той, хто ховав;
// спроби скінчились — виконує той, хто ламав. Код знають сервер і той, хто ховав; другому — лише після кінця.
// Рядок marks kind safe (id safe-<id>, side — хто сховав), mood { id, win, lose, code, tries, guesses: [{ g, hit, near }], result }
const SAFE_SYMBOLS = ['lips', 'fire', 'berry', 'wine', 'moon', 'heart'];
const SAFE_LEN = 4;
const SAFE_TRIES = [6, 8, 10];
const safeCodeOk = (c) => Array.isArray(c) && c.length === SAFE_LEN && new Set(c).size === SAFE_LEN && c.every((x) => SAFE_SYMBOLS.includes(x));
// Підказка «Быки и коровы»: hit — на своєму місці, near — є в коді, але не там
function safeScore(code, g) {
  const hit = g.filter((x, i) => code[i] === x).length;
  return { hit, near: g.filter((x) => code.includes(x)).length - hit };
}
// Підказка по кожній картинці спроби: h — на своєму місці, n — є, але не там, o — нема в коді
const safeMarks = (code, g) => g.map((x, i) => (code[i] === x ? 'h' : code.includes(x) ? 'n' : 'o')).join('');
function safeView(s, by, side) {
  const mine = by === side;
  return {
    id: s.id, mine, win: s.win, lose: s.lose, tries: s.tries, result: s.result || null,
    guesses: s.guesses.map((x) => ({ ...x, m: safeMarks(s.code, x.g) })),
    // Код — тому, хто ховав; тому, хто ламає, — лише після кінця
    code: mine || s.result ? s.code : null,
    done: s.done || null, claimed: s.claimed || null, ans: s.ans || null, stars: s.stars || null,
  };
}
// Купон: відкрив ('win') — отримує той, хто ламав (виконує той, хто ховав); ні ('lose') — навпаки
const safeGets = (s, by) => (s.result === 'win' ? other(by) : by);
const safeKey = (id) => `safe-${id}`;
async function safeRow(db, id) {
  const r = await db.prepare("SELECT side, mood FROM marks WHERE id = ? AND kind = 'safe'").bind(safeKey(id)).first();
  return r ? { by: r.side, s: JSON.parse(r.mood) } : null;
}
async function safeRoute(req, env, side, rest, notify) {
  const db = env.DB;
  if (req.method !== 'POST') throw fail(404, 'not found');
  const b = await readJson(req);
  const reaches = await hasPush(db, other(side));
  if (!rest) {
    const win = clip(String(b.win || '').replace(/\s+/g, ' '), 80);
    const lose = clip(String(b.lose || '').replace(/\s+/g, ' '), 80);
    const tries = Number(b.tries);
    if (!win || !lose || !SAFE_TRIES.includes(tries) || !safeCodeOk(b.code)) throw fail(400, 'safe');
    const s = { id: newId(), win, lose, code: [...b.code], tries, guesses: [], result: null, done: null };
    await db.prepare('INSERT INTO marks (id, side, kind, mood, at) VALUES (?, ?, ?, ?, ?)')
      .bind(safeKey(s.id), side, 'safe', JSON.stringify(s), Date.now()).run();
    if (reaches) notify.send(other(side), safeNote(side, 'new'));
    return json({ safe: safeView(s, side, side) }, 201);
  }
  const id = String(b.id || '');
  if (rest === '/guess') {
    if (!safeCodeOk(b.guess)) throw fail(400, 'safe');
    // Два швидкі «Открыть» — CAS за кількістю спроб, щоб не зарахувати зайву
    for (let k = 0; k < 4; k += 1) {
      const row = await safeRow(db, id);
      if (!row) throw fail(409, 'gone');
      const { by, s } = row;
      if (by === side) throw fail(403, 'forbidden');
      if (s.result) throw fail(409, 'done');
      const was = s.guesses.length;
      const sc = safeScore(s.code, b.guess);
      s.guesses = [...s.guesses, { g: [...b.guess], ...sc }];
      // Відкрив на останній спробі — теж відкрив: перемогу перевіряємо раніше, ніж кінець спроб
      if (sc.hit === SAFE_LEN) s.result = 'win';
      else if (s.guesses.length >= s.tries) s.result = 'lose';
      const res = await db.prepare("UPDATE marks SET mood = ? WHERE id = ? AND json_array_length(json_extract(mood, '$.guesses')) = ?")
        .bind(JSON.stringify(s), safeKey(id), was).run();
      if (!res.meta?.changes) continue;
      if (s.result && reaches) notify.send(other(side), safeNote(side, s.result));
      return json({ safe: safeView(s, by, side) });
    }
    throw fail(409, 'busy');
  }
  // Купон, як у лотереї: той, хто отримує, предʼявляє і ставить «🔥 Было жарко» (1–5)
  if (rest === '/claim' || rest === '/done') {
    const row = await safeRow(db, id);
    if (!row) throw fail(409, 'gone');
    const { by, s } = row;
    if (!s.result) throw fail(409, 'open');
    if (safeGets(s, by) !== side) throw fail(403, 'forbidden');
    if (!s.done && !(rest === '/claim' && claimedLately(s))) {
      if (rest === '/claim') claimNow(s);
      else {
        s.done = Date.now();
        if (Number.isInteger(b.stars) && b.stars >= 1 && b.stars <= 5) s.stars = b.stars;
      }
      await db.prepare('UPDATE marks SET mood = ? WHERE id = ?').bind(JSON.stringify(s), safeKey(id)).run();
      if (reaches) notify.send(other(side), rest === '/claim' ? diceClaimNote(side) : safeNote(side, 'done'));
    }
    return json({ safe: safeView(s, by, side) });
  }
  throw fail(404, 'not found');
}

// ── «🔮 Таро страсти»: той, хто гадає, обирає розклад і рівень, сервер тасує 22 аркани. Другий тягне карти з віяла
// (місця 0…21) і відкриває по одній; наприкінці — реакція. Що лежить під місцем, телефон дізнається лише тоді, коли карту
// відкрито: колоди не бачить ніхто з двох. Тексти — у секретах TAROT_0… (JSON { "рівень.позиція": [22 тексти за TAROT_ARC] }),
// у репозиторії їх нема; без секретів гри нема. Рядок marks kind tarot (id tarot-<id>, side — хто гадає),
// mood { id, spread, level, deck, picks, seen, react }: deck — порядок арканів, picks — місця у віялі, seen — тексти відкритих
const TAROT_ARC = ['fool', 'magician', 'priestess', 'empress', 'emperor', 'hierophant', 'lovers', 'chariot', 'strength', 'hermit', 'wheel',
  'justice', 'hanged', 'death', 'temperance', 'devil', 'tower', 'star', 'moon', 'sun', 'judgement', 'world'];
// Молодші аркани (56): масть-ранг. Лише для «Карти дня» й «Колоди»; розклади й далі тасують 22 старші
const TAROT_MINOR = ['wands', 'cups', 'swords', 'pentacles'].flatMap((s) =>
  ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'page', 'knight', 'queen', 'king'].map((r) => `${s}-${r}`));
// Уся колода 78: індекси 0…21 — старші, як і раніше (marks tday зберігають індекс)
export const TAROT_ALL = [...TAROT_ARC, ...TAROT_MINOR];
// each — «Друг другу»: місце 0 — карта, яку той, хто почав, тягне для другого; місце 1 — яку другий тягне для нього
const TAROT_SPREADS = { evening: ['start', 'main', 'end'], mind: ['thoughts', 'desire', 'secret'], day: ['day'], each: ['day', 'day'], year: ['gone', 'comes', 'advice'] };
// «🎄 Расклад на Новый год» — лише з 25.12 по 14.01 за Києвом; свої світлі тексти (TAROT_YEAR), без перевернутих
const tarotYearOpen = () => { const md = kyivDay().slice(5); return md >= '12-25' || md <= '01-14'; };
// «🃏 Классика» — сучасне живе прочитання (не списки Уейта 1911): суть карти й м’яка перевернута — енергія заблокована,
// пішла всередину чи затримується, без лякалок. Порядок TAROT_ARC. Лише тут карта може лягти перевернутою
export const TAROT_CLASSIC = {
  up: [
    'Новое начало, лёгкость и доверие к жизни. Шаг в неизвестное без лишних раздумий',
    'Воля и умение. Всё нужное под рукой, остаётся взять и сделать',
    'Интуиция и тайна. Ответ уже внутри, его слышно в тишине',
    'Изобилие, забота и нежность. Всё растёт и расцветает',
    'Опора, порядок и надёжность. Твёрдая рука и ясные правила',
    'Традиции, наставник и общие ценности. Проверенный путь',
    'Любовь, близость и выбор сердцем. Двое заодно',
    'Движение вперёд, решимость и победа. Курс ясен',
    'Мягкая сила и терпение. Добротой можно приручить любого льва',
    'Тишина, размышления и поиск ответа внутри себя',
    'Перемены и удачный поворот судьбы. Колесо крутится в нужную сторону',
    'Честность и равновесие. Что посеяно, то и пожнётся',
    'Пауза и новый взгляд. Иногда, чтобы увидеть выход, нужно остановиться',
    'Завершение и обновление. Старое уходит и освобождает место новому',
    'Гармония и мера. Всё смешивается в нужных пропорциях',
    'Соблазн и привязанности. То, что тянет сильнее, чем хотелось бы',
    'Внезапная встряска. Рушится то, что держалось на честном слове, и становится свободнее',
    'Надежда, вдохновение и исцеление. После бури светит звезда',
    'Неясность, мечты и предчувствия. Не всё таково, каким кажется',
    'Радость, тепло и успех. Всё получается',
    'Пробуждение и второй шанс. Время подвести итог и начать заново',
    'Цель достигнута, всё сложилось в одно целое. Можно праздновать и выбирать новую вершину',
  ],
  rev: [
    'Порыв есть, но страшно сделать шаг. Или наоборот: хочется прыгнуть, не глядя под ноги',
    'Силы есть, но они распыляются. Задумки остаются в голове и ждут, когда за них возьмутся',
    'Внутренний голос заглушён суетой. Меньше спрашивать других, больше слушать себя',
    'Заботы много, но вся она уходит другим. Себя тоже нужно поливать',
    'Контроля слишком много или, наоборот, не хватает опоры. Нужна середина между строгостью и гибкостью',
    'Старые правила жмут. Хочется сделать по-своему, и это нормально',
    'Сердце и голова тянут в разные стороны. Важный разговор назрел',
    'Колёса буксуют: цель есть, а направления нет. Сначала выбрать дорогу, потом жать на газ',
    'Сил меньше, чем хочется показать. Можно не держаться из последних, а попросить поддержки',
    'Одиночество затянулось. Пора выйти к людям: свет фонаря нужен и другим',
    'Полоса затишья или неудач, но колесо не стоит на месте. Перемены уже в пути',
    'Весы качнулись: где-то нечестно, к себе или к другому. Это можно исправить',
    'Ожидание затянулось. Хватит ждать знака, решение можно принять самому',
    'Перемена просится, но за старое держатся до последнего. Отпустить будет легче, чем кажется',
    'Перекос: чего-то слишком много, чего-то совсем нет. Равновесие стоит вернуть',
    'Цепи ослабли. Привычка, которая держала, отпустит, если сделать шаг',
    'Встряска прошла стороной или идёт внутри. Перемены можно сделать мягко, не дожидаясь грозы',
    'Вера в лучшее потускнела. Её вернёт маленькая радость, хоть чашка какао',
    'Туман рассеивается. Страхи оказываются меньше, а правда проясняется',
    'Солнце за облаком: радость рядом, просто её не замечают',
    'Зов к переменам пока звучит тихо. И не нужно судить себя слишком строго',
    'До финиша остался последний шаг. Не бросать на полпути',
  ],
};
// «🎄 Расклад на Новый год»: що йде зі старим роком, що принесе новий, порада на рік. Порядок TAROT_ARC; усе світле —
// темні карти на «уходит» — те, що лишається позаду, на «придёт» і «совет» — їхній світлий бік; деталі — з малюнків самих карт. На «ты», без роду
export const TAROT_YEAR = {
  gone: [
    'Со старым годом уходит робость первого шага. То, что начиналось наугад, уже нашло свою дорогу',
    'Привычка тянуть всё одному остаётся в прошлом. В новом году помогать будут и тебе',
    'Недосказанность уходит. То, о чём молчали, больше не встанет между вами',
    'Год, когда забота доставалась всем, кроме тебя, позади. Теперь твоя очередь',
    'Лишняя строгость к себе остаётся в старом году. Порядок пусть будет, жить по линейке уже не нужно',
    'Чужие «так положено» уходят. Дальше живёте по своим договорённостям',
    'Сомнения можно оставить в старом году. Вы уже выбрали друг друга, доказывать нечего',
    'Гонка позади. Колесница доехала, можно распрячь коней и перевести дух',
    'Уходит усталость от того, что всё время приходилось держаться. Лев приручён, а сила остаётся с тобой',
    'Отшельник гасит фонарь и уходит вместе со старым годом. Одиноких вечеров станет меньше, даже на расстоянии',
    'Неопределённость уходит. Колесо сделало полный оборот, и полоса меняется',
    'Старые счёты закрыты. Весы выровнялись, обиды можно не брать в новый год',
    'Время ожидания заканчивается. То, что висело в воздухе, наконец сдвинется',
    'Отжившее уходит само. Отпусти его, и для нового освободится место',
    '«То густо, то пусто» остаётся в старом году',
    'Старые привычки и страхи разжимают хватку. Цепи на этой карте всегда висели свободно, их можно просто снять',
    'Самое трудное в этом году уже случилось. Башня отгремела, дальше будет тише',
    'Год, когда надежду приходилось беречь, заканчивается. В новом она начнёт сбываться',
    'Ночные тревоги уходят. То, что пугало в темноте, при свете окажется меньше',
    'Уходит светлый год. Запомните его, а солнце заберите с собой в следующий',
    'Под старым подведена черта. Итог есть, можно жить дальше',
    'Закрывается целый круг. Всё, что должно было случиться в этом году, случилось',
  ],
  comes: [
    'Лёгкость на подъём. Соглашайся на неожиданные планы: Шут собирает узелок за минуту',
    'Умение воплощать задуманное. Всё нужное уже лежит на столе, за что возьмёшься, то и получится',
    'Тонкое чутьё. Понимать друг друга станет проще, иногда без единого слова',
    'Тепло и достаток. Дом наполнится, и на столе будет густо',
    'Твёрдую землю под ногами. Планы станут прочными, их можно строить надолго',
    'Добрые традиции. Появится что-то только ваше, что захочется повторять каждый год',
    'Ещё больше близости. Выбирать друг друга будет легко',
    'Движение вперёд. Дорога приведёт туда, куда вы давно собирались',
    'Спокойную силу. Трудное получится без надрыва',
    'Ясность. Ответ на вопрос, который давно не даёт покоя, найдётся сам',
    'Удачу. Колесо поворачивается в вашу сторону',
    'Справедливую отдачу. Всё, что вложено, вернётся сполна',
    'Новый взгляд на привычное. Иногда стоит остановиться, чтобы увидеть больше',
    'Новую главу. Страница перевёрнута, следующая пока чистая, и писать её вам',
    'Равновесие. Всего будет в меру, и спешить никуда не придётся',
    'Притяжение. Тянуть друг к другу будет сильнее обычного',
    'Резкую перемену, после которой станет просторнее',
    'Сбывшиеся надежды. Загаданное под бой часов тоже считается',
    'Вещие сны и верные предчувствия. Доверяй им, они подскажут дорогу',
    'Радость и тепло. Это самая светлая карта колоды, лучшего начала года не придумать',
    'Долгожданную новость. То, чего давно ждали, наконец случится',
    'Год, когда всё сложится в одну картину',
  ],
  advice: [
    'Не бойся начинать с нуля. Шут идёт налегке, и ему везёт',
    'Не откладывай. Всё нужное уже под рукой, осталось взяться',
    'Чаще слушай себя. И не бойтесь помолчать вдвоём, это тоже разговор',
    'Балуй себя так же щедро, как других. И друг друга почаще',
    'Держи слово и строй планы. Надёжный человек рядом — лучший подарок',
    'Заведите свою традицию: маленькую, зато только вашу',
    'Говорите о чувствах вслух. Даже о том, что и так понятно',
    'Тяните в одну сторону. Колесница едет, когда кони не спорят',
    'Мягкость сильнее упрямства. Льва на этой карте гладят, и он слушается',
    'Находи время побыть наедине с собой. Ответы приходят в тишине',
    'Когда везёт, не откладывай. Колесо долго на месте не стоит',
    'Будьте честны друг с другом, даже в мелочах. Это бережёт больше, чем кажется',
    'Не торопи события. Иногда лучший ход — подождать',
    'Не держись за то, что уже ушло. Отпускай без сожаления',
    'Ищи середину. Всему своё время, и спешка в новом году ни к чему',
    'Не стесняйся своих желаний, но не давай привычкам решать за тебя',
    'Встречай перемены спокойно, даже неожиданные. После грозы воздух чище',
    'Мечтай вслух и загадывай смелее. Звезде не жалко',
    'Доверяй предчувствиям, но проверяй их при свете дня',
    'Радуйся мелочам: кофе вдвоём, письмо в конверте, солнце в окне',
    'Дай себе второй шанс и прости старое. Новый год для этого и придуман',
    'Мечтай с размахом. Мир открыт, спланируйте поездку вдвоём',
  ],
};
const TAROT_REACT = ['yes', 'maybe', 'wow'];
// «☀️ Карта дня» — сама, раз на добу кожному; випадають усі 78 (TAROT_ALL). Сучасне прочитання (не Уейт 1911): суть карти на сьогодні,
// порада й питання дня — [text, tip, ask]. Темні карти — їхній м’який сучасний бік. На «ты», без роду
const TAROT_DAY = [
  ['Лёгкий шаг и новое начало. Хорошо браться за то, что пока существует только в голове', 'Скажи «да» одному неожиданному предложению', 'Что начать, если не бояться выглядеть смешно?'],
  ['Всё нужное уже под рукой. Задуманное сегодня получается с первого раза', 'Доведи до конца одно дело, которое давно откладывается', 'Какой из твоих талантов сегодня пригодится?'],
  ['Чутьё сегодня точнее логики. Больше слушай, меньше объясняй', 'Прежде чем ответить, сделай паузу на три вдоха', 'О чём шепчет интуиция, а ты всё не слушаешь?'],
  ['Карта заботы и уюта. Хорошо всё, что растёт, цветёт и вкусно пахнет', 'Приготовь что-нибудь вкусное или купи цветы себе', 'Чем можно порадовать себя сегодня?'],
  ['Порядок и опора. Планы и списки сегодня работают на тебя', 'Разбери одну давнюю мелочь: ящик, почту, забытый долг', 'На что ты можешь твёрдо опереться прямо сейчас?'],
  ['Проверенный путь сегодня лучше эксперимента. Пригодится совет того, кто старше или опытнее', 'Спроси совета у человека, которому доверяешь', 'Какая ваша общая традиция греет больше всего?'],
  ['Выбор сердцем и близость. Хороший день, чтобы говорить о чувствах', 'Скажи близкому то, что обычно держишь при себе', 'За что ты выбираешь этого человека снова и снова?'],
  ['Движение и напор. Решительность сегодня окупится', 'Возьмись за трудное и не сворачивай на полпути', 'Куда ты держишь курс в этом месяце?'],
  ['Спокойная сила. Мягкость и терпение сегодня сделают больше любого напора', 'На раздражение ответь улыбкой и посмотри, что будет', 'Что в тебе сильнее, чем кажется со стороны?'],
  ['Время тишины и своих мыслей. Ответ найдётся, если побыть наедине с собой', 'Выключи уведомления на полчаса и пройдись пешком', 'Какой ответ ты уже знаешь, но не признаёшься себе?'],
  ['Колесо повернулось: перемены и удачные совпадения. Лови момент', 'Подвернётся случай — не откладывай его на завтра', 'Какое совпадение этого года запомнилось больше всего?'],
  ['Честность и равновесие. Что вложено, то и вернётся', 'Закрой одно маленькое обещание или долг', 'В чём стоит быть честнее с собой?'],
  ['Пауза. Посмотри на привычное под другим углом, и решение найдётся само', 'Не торопи то, что не горит', 'Как это выглядит глазами другого человека?'],
  ['Одно заканчивается, другое начинается. Карта перемен, ничего страшного она не сулит', 'Отдай или выброси вещь, которая давно не нужна', 'С чем пора попрощаться, чтобы стало легче?'],
  ['Золотая середина. Всего в меру: работы, отдыха и сладкого', 'Выпей лишний стакан воды и никуда не спеши', 'Где в твоей жизни сейчас перекос?'],
  ['День соблазнов. Маленькую слабость себе позволь, только руль ей не отдавай', 'Заметь одну привычку, которая решает за тебя', 'Что держит тебя крепче, чем хотелось бы?'],
  ['Встряска. Что-то пойдёт не по плану, и старое освободит место новому', 'Не планируй впритык, оставь запас времени', 'Что в твоей жизни держится только по привычке?'],
  ['Надежда и вдохновение. Самое время мечтать и загадывать', 'Добавь хотелку, о которой давно молчишь', 'О чём ты мечтаешь, но никому не говоришь?'],
  ['Туманный день: не всё таково, каким кажется. Доверяй чутью, но проверяй', 'Важные решения отложи до ясной головы', 'Чего ты боишься и насколько это реально?'],
  ['Самая светлая карта колоды. Радость, тепло и удача', 'Поделись хорошим: фото, шуткой, новостью', 'Что сегодня сделало тебя счастливее?'],
  ['Пробуждение. Хороший момент подвести итог и дать себе второй шанс', 'Вернись к делу или человеку, которого давно откладываешь', 'За что ты можешь себя похвалить в этом году?'],
  ['Круг замкнулся, всё на своих местах. Время завершать начатое', 'Отпразднуй маленькую победу, даже скромную', 'Какое дело можно сегодня закрыть с чистой совестью?'],
  // Жезли: вогонь, бажання, задуми
  ['Искра. Появилась идея или желание, от которого внутри теплеет, и сил на старт хватит', 'Запиши идею, пока горячая, и сделай первый крошечный шаг', 'От чего у тебя сегодня загораются глаза?'],
  ['Мир больше, чем видно из окна. Самое время прикинуть планы на далёкое', 'Найди на карте место, куда хочется поехать вдвоём', 'Куда тянет, если забыть про «потом»?'],
  ['Корабли уже в пути: начатое движется само, можно смотреть дальше', 'Узнай, как дела у того, кто далеко', 'Чего ты ждёшь из-за горизонта?'],
  ['Праздник и дом. Повод собраться, отметить и позвать своих', 'Устрой маленький праздник без повода: свечи, музыка, вкусное', 'Где тебе по-настоящему как дома?'],
  ['Суета и споры, но скорее азартные, чем злые. Соревнование бодрит', 'Сыграйте на интерес, хоть в камень-ножницы-бумагу', 'В каком споре важнее договориться, чем победить?'],
  ['Победа и признание. Старания заметили, можно принимать аплодисменты', 'Похвали близкого вслух, при всех или в чате', 'Какой победой этого года ты гордишься?'],
  ['Стоять на своём. Позицию придётся защищать, и это получится', 'Скажи вежливое «нет» тому, что не твоё', 'Что для тебя не обсуждается?'],
  ['Всё ускоряется: новости, сообщения и решения прилетают разом', 'Ответь на сообщения, которые давно висят', 'Какую новость ты ждёшь сильнее всего?'],
  ['Сил немного, зато рубеж почти взят. Ещё чуть-чуть упорства', 'Попроси помощи хотя бы в одном деле', 'Что помогает держаться, когда сил мало?'],
  ['Многовато на одних плечах. Часть ноши можно и нужно отдать', 'Вычеркни из списка дел одно, без которого мир не рухнет', 'Что ты тащишь в одиночку, хотя можно вдвоём?'],
  ['Любопытство и вести. Тянет попробовать что-то впервые', 'Посмотри урок о том, что давно интересно', 'Чему хочется научиться просто ради удовольствия?'],
  ['Порыв и приключение. Энергии много, только не расплескай её на бегу', 'Сделай что-нибудь спонтанное, но без риска', 'Куда хочется сорваться прямо сейчас?'],
  ['Уверенность и тепло. Ты в своей силе, и это притягивает', 'Надень то, в чём чувствуешь себя на все сто', 'Когда ты нравишься себе больше всего?'],
  ['Видение и размах. Легко брать ответственность и вести за собой', 'Предложи план на выходные и возьми организацию на себя', 'Как видится ваше «через год»?'],
  // Кубки: почуття
  ['Сердце открыто, чувства льются через край. Хорошее начало для нежности', 'Скажи «люблю» без повода', 'Чем сегодня полно твоё сердце?'],
  ['Взаимность. Двое смотрят друг на друга и видят одно и то же', 'Поднимите тост друг за друга, хоть чаем', 'Что вас по-настоящему связывает?'],
  ['Дружба и веселье: компания, смех, общий праздник', 'Напиши друзьям и договорись о встрече', 'С кем тебе легко смеяться?'],
  ['Скука и «всё не то». А хорошее уже стоит рядом, просто его не видно', 'Назови три вещи, за которые сегодня спасибо', 'Что хорошее ты перестаёшь замечать?'],
  ['Грустно о том, что пролилось. Но две чаши ещё стоят, и мост ведёт к дому', 'Погрусти немного, а потом обернись к тому, что осталось', 'Что у тебя есть, даже когда что-то потеряно?'],
  ['Нежность и тёплые воспоминания: детство, старые фото, знакомые запахи', 'Пересмотрите вместе старые фото', 'Какое ваше общее воспоминание самое тёплое?'],
  ['Вариантов и фантазий много. Красиво, но настоящее не всё', 'Выбери одну мечту и сделай для неё конкретный шаг', 'Какая из твоих фантазий самая осуществимая?'],
  ['Пора уйти от того, что больше не наполняет. Иногда это шаг к лучшему', 'Откажись от одного дела, которое делаешь по инерции', 'Где тебе пора искать большего?'],
  ['Карта исполненных желаний. Задуманное сбывается, можно наслаждаться', 'Загадай желание и побалуй себя', 'Какое желание уже сбылось в этом году?'],
  ['Радуга над домом: семья, покой и место, где ждут', 'Проведите вечер вместе без телефонов', 'Как выглядит ваше «долго и счастливо»?'],
  ['Нежная весточка, мечтательность, приятный сюрприз', 'Отправь милое сообщение или записку в конверте', 'Что тебя сегодня тронуло?'],
  ['Романтика и приглашение. Кто-то идёт к тебе с чашей в руках', 'Позови на свидание, хоть на прогулку вокруг дома', 'Каким было бы идеальное свидание?'],
  ['Чуткость и забота. Других слышно хорошо, и себя тоже', 'Спроси у близкого, как настроение, и дослушай до конца', 'Что нужно тебе, чтобы почувствовать заботу?'],
  ['Спокойствие в чувствах. Эмоции под контролем, а сердце не закрыто', 'На резкость ответь мягко и спокойно', 'Как ты успокаиваешься, когда штормит?'],
  // Мечі: думки й слова. Важкі карти — їхній м’який бік
  ['Ясность. Мысль острая, правда очевидна', 'Прими одно решение, которое давно откладывается', 'Что ты наконец понимаешь?'],
  ['Выбор, который не хочется делать. Повязка на глазах мешает увидеть очевидное', 'Выпиши плюсы и минусы обоих вариантов', 'Чего ты не хочешь замечать?'],
  ['Задели слова или накатила грусть. Больно, но после дождя светлеет', 'Поговори о том, что задело, спокойно и без упрёков', 'Что поможет залечить старую обиду?'],
  ['Отдых и восстановление. Можно и нужно передохнуть', 'Ляг пораньше или вздремни днём', 'Когда ты отдыхаешь по-настоящему?'],
  ['Спор, где победа не стоит потерь. Иногда лучше уступить', 'Предложи в споре ничью', 'Что для тебя важнее правоты?'],
  ['Переправа к спокойной воде. Трудное позади, дальше тише', 'Сделай шаг прочь от того, что выматывает', 'Что ты оставляешь за спиной?'],
  ['Хитрости и обходные пути. Внимательнее к мелочам и к тем, кто юлит', 'Перепроверь важное: договор, счёт, обещание', 'Где нужна смекалка, а где прямота?'],
  ['Кажется, что выхода нет, но путы слабые. Достаточно снять повязку', 'Сделай одно маленькое дело, которое докажет, что ловушки нет', 'Что держит тебя только в голове?'],
  ['Тревожные мысли не дают покоя. Ночью всё страшнее, чем днём', 'Расскажи о тревоге вслух, станет легче', 'Какая тревога растает при свете дня?'],
  ['Тяжёлое закончилось, дальше рассвет. Худшее позади', 'Поставь точку в истории, которая вымотала', 'Что начнётся после этой точки?'],
  ['Любопытный ум: вопросы, новости, наблюдения', 'Узнай что-то новое о близком человеке', 'Что тебе интересно понять прямо сейчас?'],
  ['Скорость мысли и напор. Сначала подумай, потом руби', 'Перед резким ответом сосчитай до десяти', 'Куда ты так спешишь?'],
  ['Ясная голова и честное слово. По делу и по справедливости', 'Скажи правду мягко, но не смягчай до неузнаваемости', 'Кому твоя честность сейчас поможет?'],
  ['Трезвый ум и справедливость. Решения — по фактам, а не по настроению', 'Выслушай обе стороны, прежде чем судить', 'Какое решение требует холодной головы?'],
  // Пентаклі: гроші, тіло, дім, справи
  ['Новая возможность в деньгах, деле или здоровье. Семечко, из которого вырастет', 'Отложи немного денег на общую мечту', 'Во что стоит вложиться сегодня?'],
  ['Жонглирование делами и деньгами. Успеется всё, если держать ритм', 'Распиши день и найди в нём окно для себя', 'Как тебе удаётся всё совмещать?'],
  ['Командная работа. Вдвоём получается лучше, чем поодиночке', 'Сделайте вместе одно дело: уборку, ремонт, ужин', 'Что у вас лучше всего получается вдвоём?'],
  ['Держаться за своё. Бережливость хороша, пока не стала скупостью', 'Подари что-нибудь просто так', 'Что ты боишься потерять?'],
  ['Трудные времена, но помощь ближе, чем кажется. Свет горит в соседнем окне', 'Попроси о помощи или предложи свою', 'Кто рядом, когда трудно?'],
  ['Щедрость и обмен. Давать так же приятно, как получать', 'Сделай доброе дело без ожидания ответа', 'Чем ты можешь поделиться сегодня?'],
  ['Терпение. Посаженное растёт, но урожай ещё впереди', 'Оцени, что уже выросло, и не дёргай ростки', 'Что требует от тебя терпения?'],
  ['Мастерство и усердие. Каждая сделанная деталь прибавляет умения', 'Потрать полчаса на навык, который хочется прокачать', 'В чём ты становишься мастером?'],
  ['Достаток и самостоятельность. Можно наслаждаться плодами своих трудов', 'Купи себе маленькую радость, честно заработанную', 'Что из сделанного своими руками радует больше всего?'],
  ['Прочный дом и семья. То, что остаётся надолго и переходит дальше', 'Позвони родным просто так', 'На чём держится ваш дом?'],
  ['Учёба и практичные планы. Начинать хорошо с малого', 'Составь план для одной цели и выполни первый пункт', 'Чему ты хочешь научиться в новом году?'],
  ['Медленно, но верно. Надёжность важнее скорости', 'Доведи до конца скучное, но нужное дело', 'Где твоё упорство окупится?'],
  ['Уют и забота о теле и доме. Тепло, которое можно потрогать', 'Устрой вечер заботы о себе: ванна, плед, вкусный чай', 'Как ты заботишься о себе?'],
  ['Достаток и стабильность. Построенное держится крепко', 'Загляни в бюджет и порадуйся тому, что есть', 'Что даёт тебе чувство надёжности?'],
];
// «Классика» для молодших: пряма — суть із TAROT_DAY, перевернута — своя м’яка (порядок TAROT_MINOR)
const TAROT_MINOR_REV = [
  'Искра есть, но не разгорается. Идея ждёт, когда ей дадут воздуха',
  'Планы на далёкое пока лежат в столе. Страшно выйти за привычные стены',
  'Корабли задерживаются. Ожидание дольше, чем хотелось, но они в пути',
  'Праздник откладывается или дома неспокойно. Уют вернётся, если о нём позаботиться',
  'Споры утихают, или их перестали замечать. Договориться лучше, чем копить',
  'Признание запаздывает. Своей победе можно радоваться и без аплодисментов',
  'Отстаивать своё надоело. Не каждую позицию нужно держать до конца',
  'Всё замедлилось: новости задерживаются, планы стоят. Это ненадолго',
  'Сил на оборону почти не осталось. Можно опустить щит и отдохнуть',
  'Ноша стала слишком тяжёлой. Часть дел пора отпустить совсем',
  'Любопытство есть, а с чего начать, непонятно. Начать с малого',
  'Порыв без направления. Энергия уходит в спешку и суету',
  'Уверенность пошатнулась. Тепло никуда не делось, просто спряталось',
  'Размах есть, а терпения нет. Хочется всего и сразу',
  'Чувства закрыты на замок. Сердцу нужно время, чтобы снова открыться',
  'Двое смотрят в разные стороны. Связь есть, её стоит подлатать',
  'Веселья многовато или компания не та. Хочется тишины вдвоём',
  'Апатия уходит. Глаза снова видят то, что предлагают',
  'Грусть отпускает. Взгляд поворачивается к тому, что осталось',
  'Прошлое тянет назад. Воспоминания греют, но жить хочется здесь и сейчас',
  'Туман фантазий рассеивается. Видно, какая мечта настоящая',
  'Уйти страшно, остаться скучно. Решение зреет внутри',
  'Желание сбылось не совсем так, как мечталось. Или хочется уже другого',
  'В доме всё есть, но не хватает тепла. Его вернут простые общие вечера',
  'Нежность стесняется показаться. Маленькая записка поможет',
  'Обещаний больше, чем дел. Романтика ждёт поступков',
  'Чужие чувства слышно лучше своих. Себя тоже нужно пожалеть',
  'Эмоции слишком долго под замком. Можно показать, что на душе',
  'Мысли путаются, ясность ещё не пришла. Не рубить сгоряча',
  'Повязка спадает. Выбор становится очевиднее',
  'Рана заживает. Обида тихо уходит',
  'Отдых закончился, пора возвращаться к делам. Или отдыха как раз не хватает',
  'Ссора позади, можно мириться. Гордость мешает сделать первый шаг',
  'Переправа откладывается. Тяжёлое ещё держит, но берег виден',
  'Хитрости раскрываются. Честный разговор сбережёт силы',
  'Путы спадают. Выход был всё это время',
  'Ночные тревоги отпускают. Утро приносит облегчение',
  'Худшее позади, понемногу возвращаются силы',
  'Слов больше, чем дел. Слухи и пересуды лучше пропускать мимо',
  'Спешка и резкость. Скорость сейчас не помощник',
  'Честность становится колючей. Правду можно сказать и мягче',
  'Холодный расчёт перевешивает. Не забывать о сердце',
  'Возможность пока не видна или упущена. Будет новая',
  'Шариков стало слишком много. Какой-то пора положить',
  'Работа вдвоём буксует. Нужно заново договориться, кто что делает',
  'Хватка ослабевает. Лишнее можно отпустить без страха',
  'Трудные времена отступают. Помощь уже близко',
  'Щедрость не всегда взаимна. Давать стоит от души, а не из долга',
  'Терпение на исходе, урожай задерживается. Посаженное всё равно растёт',
  'Работа превратилась в рутину. Интерес вернётся вместе с новым навыком',
  'Достаток есть, а радости меньше. Не хватает того, с кем поделиться',
  'Семейные дела запутались. Важно, чтобы дом оставался опорой',
  'Учёба откладывается. Маленький первый шаг лучше большого плана',
  'Надёжность превратилась в застой. Немного новизны не помешает',
  'Забота о других вытеснила заботу о себе. Нужен вечер только для себя',
  'Деньги и дела заслонили остальное. Стабильность не единственная цель',
];
TAROT_CLASSIC.up.push(...TAROT_DAY.slice(TAROT_ARC.length).map((d) => d[0]));
TAROT_CLASSIC.rev.push(...TAROT_MINOR_REV);
// «Классика» за місцем розкладу: свій текст старшого аркана [пряма, перевернута] для кожного місця;
// молодші дописує TAROT_PLACE_MINOR нижче; місце без набору — загальний текст TAROT_CLASSIC. Звертання до того, хто тягне, без роду
export const TAROT_PLACE = {
  // «Три карты» (у «Классиці» місця start/main/end — Прошлое, Настоящее, Будущее). Минуле — безособово, щоб без роду
  start: [
    ['С одного смелого шага в неизвестность всё и началось', 'Был шанс начать новое, но тогда победил страх. Это уже позади'],
    ['Многое сложилось благодаря умению и упорству. Этот опыт ещё пригодится', 'Было много планов и мало дела. Урок усвоен'],
    ['Однажды чутьё подсказало верно, и тот случай помнится до сих пор', 'Тогда что-то осталось недосказанным и ещё напоминает о себе'],
    ['За спиной тепло и забота. На них многое держится и сейчас', 'Заботы тогда досталось меньше, чем хотелось. Её можно добрать'],
    ['Был период, когда пришлось взять всё в свои руки. Он научил держать удар', 'Раньше кто-то решал всё за тебя. От этого пора отвыкать'],
    ['Корни: семья, традиции и то, чему учили. Это опора', 'Когда-то давили чужие правила. Теперь можно выбрать свои'],
    ['Важный выбор сердцем, который и привёл сюда', 'Чувства и разум когда-то тянули в разные стороны. Это прошло'],
    ['Позади рывок и победа, которой можно гордиться', 'Раньше было слишком много спешки. Теперь видно, где можно не гнать'],
    ['Тогда хватило терпения, и это решило всё', 'Трудный период забрал много сил. Они возвращаются'],
    ['Было время побыть в тишине и подумать. Оно не прошло зря', 'Слишком долго всё держалось внутри. Теперь можно выйти к людям'],
    ['Удачное совпадение когда-то повернуло всё к лучшему', 'Полоса невезения позади, колесо уже повернулось'],
    ['Честное решение из прошлого до сих пор приносит плоды', 'Осталась старая обида на несправедливость. Её пора отпустить'],
    ['Пришлось подождать и взглянуть иначе. Отсюда и новый взгляд', 'Долгое ожидание прошло впустую. Хорошо, что время не стоит'],
    ['Что-то важное закончилось и освободило место новому', 'Что-то из прошлого так и не отпущено до конца'],
    ['Спокойный период, когда всё шло в меру. Он дал запас сил', 'Были крайности и перегибы. Теперь понятно, где середина'],
    ['Была привычка, из которой удалось выбраться', 'Старая привязанность ещё тянет назад, но слабее, чем раньше'],
    ['Встряска всё перевернула, и теперь ясно, зачем она была', 'Перемены тогда откладывались, и это чувствуется до сих пор'],
    ['Надежда помогла выстоять в трудное время', 'Был период, когда веры почти не оставалось. Он прошёл'],
    ['Были сомнения и туман, но путь всё-таки нашёлся', 'Старый страх оказался напрасным, и это уже понятно'],
    ['Позади светлое время, которое греет до сих пор', 'Радость тогда была с привкусом грусти, но тепло осталось'],
    ['Однажды выпал второй шанс, и им получилось воспользоваться', 'Остался старый упрёк к себе. Его давно пора снять'],
    ['Позади завершённый этап, которым можно гордиться', 'Что-то так и осталось незаконченным. К нему ещё можно вернуться'],
  ],
  main: [
    ['Время для нового и немного безрассудного', 'Хочется начать, но держит страх. Шаг можно сделать совсем маленький'],
    ['Всё в твоих руках, момент подходящий', 'Сил хватает, фокуса нет. Выбери одно дело'],
    ['Стоит больше слушать, чем говорить. Ответ уже рядом', 'Интуиция шепчет, но её заглушает суета'],
    ['Много тепла и уюта. Хорошо заботиться о себе и близких', 'Отдаёшь много, а себе почти ничего. Пора это исправить'],
    ['Нужен порядок и твёрдая рука. Она у тебя есть', 'Всё держится на контроле. Чуть отпусти'],
    ['Помогут проверенные пути и совет того, кому доверяешь', 'Правила мешают. Можно сделать по-своему'],
    ['Главное сейчас близость и честный выбор сердцем', 'Желание и долг тянут в разные стороны. Стоит поговорить'],
    ['Движение и воля, цель уже близко', 'Всё тянет в разные стороны. Нужно выбрать направление'],
    ['Мягкость действует лучше напора', 'Сил меньше, чем требуется. Береги их'],
    ['Хорошо побыть в тишине и подумать', 'Одиночества многовато. Позови кого-нибудь близкого'],
    ['Что-то поворачивается. Лови момент', 'Всё застыло, но это ненадолго'],
    ['Важна честность, и с другими, и с собой', 'Что-то кажется несправедливым. Об этом стоит сказать'],
    ['Пауза, и в ней есть смысл', 'Ожидание затянулось. Первый шаг можно сделать и без сигнала'],
    ['Что-то заканчивается, чтобы началось новое', 'Держишься за то, что уже отжило'],
    ['Всё в равновесии, так и держать', 'Перекос: где-то слишком много, где-то пусто'],
    ['Рядом соблазн. Реши, стоит ли он того', 'Появился шанс освободиться от того, что тяготит'],
    ['Встряска. Неприятно, зато расчищает место', 'Всё на грани перемен. Лучше сделать их мягко'],
    ['Время надежды и тихой радости', 'Надежда приугасла, но она вернётся'],
    ['Не всё ясно. Не спеши с выводами', 'Туман рассеивается, и правда становится видна'],
    ['Светло и радостно. Наслаждайся', 'Радость есть, только её мало замечают. Оглянись'],
    ['Пора подвести итог и дать себе второй шанс', 'Самокритики многовато. Сбавь'],
    ['Всё складывается, ты на своём месте', 'Почти всё готово, не хватает последнего шага'],
  ],
  end: [
    ['Впереди новое начало и приключение', 'Будет шанс, который легко упустить из осторожности'],
    ['Задуманное получится, всё нужное уже есть', 'Получится, если не распыляться'],
    ['Скоро откроется то, что пока скрыто', 'Ответ придёт не сразу. Дай ему время'],
    ['Тёплое, щедрое время уже на подходе', 'Будет хорошо, если не забывать о себе'],
    ['Под ногами появится твёрдая почва', 'Придётся отпустить контроль, и это к лучшему'],
    ['Будет что-то настоящее и надолго', 'Предстоит выбор: как принято или как хочется'],
    ['Важная встреча или решение сердцем', 'Предстоит выбор. Сердце подскажет, если его не перебивать'],
    ['Победа и движение вперёд', 'Цель будет достигнута, но позже, чем хочется'],
    ['Всё получится благодаря терпению', 'Понадобятся силы. Их стоит копить уже сейчас'],
    ['Придёт понимание чего-то важного', 'Скоро захочется к людям, и это правильно'],
    ['Удачный поворот', 'Удача придёт, но с задержкой'],
    ['Всё будет по справедливости', 'Предстоит разговор, который расставит всё по местам'],
    ['После паузы многое станет понятно', 'Ожидание скоро закончится'],
    ['Старое уйдёт, и начнётся новое', 'Перемены придут, даже если их откладывать'],
    ['Гармония и спокойствие', 'Равновесие вернётся, если чуть замедлиться'],
    ['Будет соблазн. Решать тебе', 'Освобождение от того, что держало'],
    ['Перемены, после которых станет легче', 'Буря пройдёт стороной, если не тянуть с решениями'],
    ['Мечта может сбыться', 'Надежда вернётся, а с ней и мечта'],
    ['Загадка. Доверься интуиции', 'Скоро всё прояснится'],
    ['Радость, тепло и удача', 'Хорошее будет, просто чуть позже'],
    ['Второй шанс и обновление', 'Предстоит важное решение. Не стоит его откладывать'],
    ['Завершение и заслуженная награда', 'Цель совсем рядом, осталось немного'],
  ],
  // «Что у меня на уме»: про що думаєш
  thoughts: [
    ['Планы без плана: куда бы сорваться и что попробовать впервые', 'Хочется нового, но мысль упирается в «а вдруг не выйдет»'],
    ['Ясная голова: как сделать, с чего начать, кого позвать', 'Идей много, а за какую взяться, не решено'],
    ['Думаешь больше, чем говоришь. Ответ уже есть, просто он пока внутри', 'Чутьё что-то подсказывает, а ты отмахиваешься. Стоит прислушаться'],
    ['Тёплые домашние мысли: уют, вкусное, близкие рядом', 'В голове одни дела, а себя в этих мыслях почти нет'],
    ['Порядок и расписание: что, когда и кто за что отвечает', 'Кажется, что всё держится только на тебе'],
    ['Как принято и как будет правильно', 'Привычные правила начали жать. Тянет сделать по-своему'],
    ['Мысли то и дело возвращаются к одному человеку. С одного раза угадаешь к кому', 'Выбор, который никак не сделать: сердце тянет в одну сторону, голова в другую'],
    ['Цель: как дожать и доехать первым', 'Хочется рвануть вперёд, а мысли разбегаются'],
    ['Спокойная уверенность: справишься, и шуметь об этом незачем', 'Внутренний спор, хватит ли сил. Хватит, просто голова устала'],
    ['Тянет подумать в тишине. Мысли глубокие и неспешные', 'Мысли ходят по кругу. Поделись ими с кем-то близким'],
    ['Что-то сдвинулось с места, и это любопытно', 'Кажется, всё застряло. Это пауза перед поворотом'],
    ['Взвешиваешь за и против. Хочется, чтобы было честно', 'Обида на несправедливость. Её стоит проговорить вслух'],
    ['Привычное видится под новым углом, и от этого интересно', 'Всё на паузе: «вот когда…». Ждать можно и меньше'],
    ['Пора кое-что отпустить. Мысль грустная и правильная', 'Держишься за старое, хотя оно уже отжило'],
    ['Спокойно и ровно: всего в меру', 'Мысли качает из крайности в крайность. Нужна середина'],
    ['Мысли крутятся вокруг соблазна. Какого, знаешь только ты', 'Есть мысль бросить одну привычку. Самое время'],
    ['Встряска: старая картинка мира треснула', 'Готовишься к буре, которой, может, и не будет'],
    ['Светлые мысли: надежда и мечты о хорошем', 'Мечтать хочется, а внутренний голос твердит «не сейчас». Сейчас можно'],
    ['Туман и сны наяву. Не всё, что мерещится, правда', 'Туман рассеивается, и становится понятно, что было не так'],
    ['Радостно и просто. Хорошо, и думать тут нечего', 'Радость есть, но мысли её приглушают. Позволь себе улыбнуться'],
    ['Старое решение и мысль о втором шансе', 'Судишь себя строже, чем стоит'],
    ['Что-то получилось, и есть чувство завершённости', 'Финиш рядом, а в голове «ещё не всё». Почти всё'],
  ],
  // Чого хочеш
  desire: [
    ['Сорваться куда-нибудь вдвоём, без плана и чемоданов', 'Тянет на свободу, но первый шаг пока страшный'],
    ['Сделать что-то своими руками и удивить', 'Проявить себя, но не хватает толчка'],
    ['Чтобы поняли без слов', 'Есть желание, о котором ты молчишь. Может, пора сказать'],
    ['Нежности, заботы и чтобы побаловали', 'Позаботиться о себе, а получается всё время о других'],
    ['Опоры и уверенности в завтрашнем дне', 'Чтобы кто-то другой хоть раз всё решил'],
    ['Чего-то настоящего и надолго, своих традиций на двоих', 'Нарушить одно правило. Маленькое'],
    ['Близости и быть рядом с одним-единственным человеком', 'Внимания больше, чем достаётся сейчас'],
    ['Движения: дороги, скорости, новых мест', 'Рвануть вперёд, но пока держишь себя на тормозе'],
    ['Силы, которой не нужно ничего доказывать', 'Чтобы кто-то побыл сильным за тебя'],
    ['Тишины, пледа и чтобы никто не дёргал', 'Спрятаться от всех, хотя скучаешь по теплу'],
    ['Перемен и немного везения', 'Чтобы всё стало как раньше'],
    ['Ясности и честного разговора', 'Чтобы твою правоту наконец признали'],
    ['Паузы: остановиться и оглядеться', 'Чтобы ожидание наконец закончилось'],
    ['Начать с чистого листа', 'Перемен, но жалко расставаться со старым'],
    ['Гармонии и спокойного вечера вдвоём', 'Всего и сразу. Лучше по очереди'],
    ['Немного запретного. Совсем чуть-чуть', 'Освободиться от того, что держит'],
    ['Встряхнуть всё и начать по-новому', 'Перемен, только без потрясений'],
    ['Верить, что всё будет хорошо. Будет', 'Мечтать, но мешает усталость'],
    ['Загадки и капельку волшебства', 'Наконец понять, что происходит'],
    ['Тепла, солнца и смеяться вместе', 'Праздника, а дни пока будничные'],
    ['Второго шанса, и он будет', 'Простить, но пока не получается'],
    ['Большого путешествия или большой мечты', 'Довести до конца то, что давно висит'],
  ],
  // Що приховуєш
  secret: [
    ['Мечтаешь бросить всё и уехать хоть на выходные', 'Боишься выглядеть глупо и поэтому не пробуешь'],
    ['Можешь больше, чем показываешь, и прекрасно это знаешь', 'Сомневаешься в своих силах, хотя виду не подаёшь'],
    ['Есть секрет, и хранить его приятно', 'Знаешь больше, чем говоришь, и это тяготит'],
    ['Ждёшь, что о тебе позаботятся без просьб', 'Устаёшь заботиться обо всех, но не признаёшься'],
    ['Гордишься тем, как всё держишь в руках', 'Хочется хоть раз ничего не решать'],
    ['Ценишь традиции больше, чем признаёшь', 'Споришь про себя с правилами, которые все соблюдают'],
    ['Чувства сильнее, чем ты показываешь', 'Ревнуешь чуть больше, чем признаёшь'],
    ['Мечтаешь о победе, о которой пока никто не знает', 'Хочется сойти с дистанции и отдохнуть'],
    ['Ты сильнее, чем о тебе думают', 'За спокойствием прячется усталость'],
    ['Внутри есть место, куда ты никого не пускаешь', 'Бывает одиноко, даже когда вокруг люди'],
    ['Веришь в знаки и совпадения, хоть и посмеиваешься', 'Ждёшь, что удача повернётся сама'],
    ['Знаешь, кто был прав. И молчишь', 'Грызёт вина за мелочь, о которой все уже забыли'],
    ['Чем-то жертвуешь ради другого и не говоришь об этом', 'Надеешься, что всё решится без тебя'],
    ['Что-то старое уже отпущено, просто вслух это не сказано', 'Держишься за то, что пора отпустить'],
    ['На тебе держится мир в доме, и никто этого не замечает', 'Копится раздражение. Лучше выпускать пар понемногу'],
    ['Есть маленькая слабость, о которой знают единицы', 'Хочется избавиться от одной зависимости. Даже если это сериалы'],
    ['Готовишься к переменам, о которых пока молчишь', 'Боишься, что всё рухнет. Не рухнет'],
    ['Есть мечта, о которой не знает никто', 'Мечта отложена на потом. Пора её достать'],
    ['Снятся сны, которые хочется разгадать', 'Секрет скоро перестанет быть секретом'],
    ['Ты счастливее, чем показываешь', 'За улыбкой прячется маленькая грусть'],
    ['Ждёшь важного разговора и репетируешь его в голове', 'Не можешь простить себе одну старую ошибку'],
    ['Гордишься тем, сколько уже пройдено', 'Кажется, что до полного счастья не хватает мелочи'],
  ],
};
// Молодші за місцем: рядок — карта (порядок TAROT_MINOR), пари [пряма, перевернута] для start, main, end, thoughts, desire, secret
const TAROT_PLACE_MINOR = [
  // Жезли
  [['Всё началось с искры: идеи, от которой внутри потеплело', 'Хорошая идея погасла без поддержки. Угли ещё тёплые'],
    ['Есть искра и силы на старт. Пора начинать', 'Идея есть, но не разгорается. Ей нужно немного воздуха'],
    ['Загорится новая идея, и за ней захочется пойти', 'Вдохновение придёт, когда перестанешь его торопить'],
    ['Новая идея не даёт спокойно сидеть на месте', 'Идея крутится в голове, а до дела пока не доходит'],
    ['Зажечься чем-то новым и сразу начать', 'Вернуть прежний азарт'],
    ['Есть задумка, о которой пока никому ни слова', 'Запал прошёл, а признаваться в этом неловко']],
  [['Однажды захотелось большего, чем видно из окна', 'Далёкие планы так и остались в столе'],
    ['Перед тобой карта мира. Осталось выбрать, куда', 'Большие планы упираются в привычку сидеть дома'],
    ['Откроется дорога дальше, чем планировалось', 'Далёкое подождёт, сначала решится близкое'],
    ['Планы на далёкое: карты, маршруты и «а что, если»', 'Сравниваешь варианты по десятому кругу'],
    ['Увидеть места, которые пока только на картинках', 'Выйти за привычные стены, но с гарантией вернуться'],
    ['В телефоне уже открыты билеты и маршруты', 'Новое манит и пугает поровну']],
  [['Корабли отправлены давно, и первые уже возвращаются', 'Попутного ветра пришлось ждать долго'],
    ['Начатое движется само. Можно смотреть дальше', 'Ответа ещё нет, но корабли уже в пути'],
    ['Придут хорошие новости издалека', 'Результат будет, только с опозданием'],
    ['Ждёшь вестей и уже прикидываешь, что будет потом', 'Проверяешь, не пришёл ли ответ. Опять'],
    ['Увидеть, как начатое приносит плоды', 'Ответа, и поскорее'],
    ['Вслух говоришь «посмотрим», а внутри уже празднуешь', 'Вид терпеливый, а внутри счёт идёт на минуты']],
  [['Позади праздник, о котором приятно вспоминать', 'Праздник сорвался, а так хотелось. Ещё можно наверстать'],
    ['Есть повод отметить и позвать своих', 'Дома немного неспокойно. Общий ужин поможет'],
    ['Будет праздник в доме, и все свои рядом', 'Праздник сдвинется, но состоится'],
    ['Кого позвать, что накрыть и какую включить музыку', 'Где-то дома искрит, и это не выходит из головы'],
    ['Большого стола, своих людей и смеха до ночи', 'Тихого праздника без суеты и гостей'],
    ['Готовишь сюрприз или очень хочешь, чтобы его приготовили тебе', 'На общем веселье иногда хочется домой']],
  [['Были споры, в которых закалился характер', 'Старые споры утихли, победителя уже никто не помнит'],
    ['Вокруг шумно и азартно. Можно поспорить, но по-доброму', 'Спор выдыхается. Самое время договориться'],
    ['Придётся посоревноваться, и это будет весело', 'Спор закончится миром'],
    ['Мысленно доказываешь свою правоту и подбираешь доводы', 'Надоело спорить даже в собственной голове'],
    ['Хорошей игры и победы хотя бы в настолке', 'Хотя бы одного дня без споров'],
    ['Подначиваешь иногда нарочно, потому что это весело', 'Молчишь, чтобы не спорить, а внутри кипит']],
  [['Была победа, и её заметили', 'Старания остались незамеченными. Оцени их хотя бы сейчас'],
    ['Получилось! Аплодисменты заслуженные', 'Результат есть, похвала запаздывает'],
    ['Успех заметят все', 'Успех выйдет тихим, зато настоящим'],
    ['Прокручиваешь удачный момент, и правильно делаешь', 'Гадаешь, заметил ли кто-нибудь твои старания'],
    ['Услышать «у тебя здорово получилось»', 'Признания, о котором неудобно просить'],
    ['От похвалы внутри маленький салют', 'Задело, что не похвалили']],
  [['Пришлось отстоять своё, и получилось', 'Сил на оборону ушло много. Кое-что можно было и уступить'],
    ['Держись своего: позиция у тебя сильная', 'Не каждый спор стоит сил. Этот, похоже, не стоит'],
    ['Своё получится отстоять', 'Уступка окажется выгоднее победы'],
    ['Готовишь доводы на случай, если начнут возражать', 'Всё думаешь, не пора ли уступить'],
    ['Чтобы твоё «нет» услышали с первого раза', 'Перестать обороняться и выдохнуть'],
    ['Уверенности меньше, чем в голосе', 'Давно хочется уступить, но неловко']],
  [['Всё завертелось быстро, почти без подготовки', 'Важная новость пришла с опозданием'],
    ['События летят. Успевай отвечать', 'Всё притормозило. Есть время перевести дух'],
    ['Новости придут быстрее, чем ждёшь', 'Спешить не получится, и это к лучшему'],
    ['Сто мыслей в минуту, и все срочные', 'Мысли буксуют, нужна перезагрузка'],
    ['Чтобы всё случилось ещё вчера', 'Притормозить хотя бы на выходные'],
    ['Сообщения от одного человека открываются первыми', 'Есть сообщение, на которое всё никак не ответить']],
  [['Трудный отрезок пройден на упрямстве', 'Сил ушло больше, чем было. Отсюда и усталость'],
    ['Осталось чуть-чуть, рубеж почти взят', 'Щит можно опустить. Важнее отдых'],
    ['Упорства хватит до самого финиша', 'Защищаться больше не понадобится'],
    ['Мысленно готовишься ко всему сразу', 'Голова устала ждать подвоха'],
    ['Дойти до конца и наконец выспаться', 'Чтобы кто-то посторожил, пока ты отдыхаешь'],
    ['Старые синяки ещё помнятся, поэтому и осторожность', 'Держишься из последних сил и молчишь об этом']],
  [['Раньше на плечах было слишком много, и ничего не упало', 'Тяжёлую ношу удалось сбросить, и стало легче'],
    ['Несёшь за двоих. Отдай часть, тебе помогут', 'Часть дел можно просто не делать. Проверь, какую'],
    ['Ношу получится донести и поставить', 'Скоро станет легче: часть забот уйдёт сама'],
    ['Список дел, который не помещается в голове', 'Прикидываешь, от чего можно отказаться'],
    ['Помощника, который молча заберёт половину дел', 'Всё бросить на пол и полежать рядом'],
    ['Тяжело, а на вопрос «помочь?» отвечаешь «да нормально»', 'Часть дел ты тащишь только из упрямства']],
  [['Началось всё с простого любопытства', 'Новое занятие быстро надоело. Ему можно дать второй шанс'],
    ['Тянет попробовать что-то впервые. Пробуй', 'Интересно всё сразу, поэтому ничего не начато'],
    ['Придёт новость, от которой захочется действовать', 'Новое увлечение найдётся не с первой попытки'],
    ['«А что, если попробовать?» крутится с самого утра', 'Интерес есть, а с чего начать, непонятно'],
    ['Научиться чему-то совсем новому', 'Подсказки, с чего начать'],
    ['Внутри живёт ребёнок, который хочет на горку', 'Быть новичком неловко, поэтому интерес ты скрываешь']],
  [['Был порыв, который унёс далеко', 'Многое решалось в спешке, отсюда и пара шишек'],
    ['Энергии через край. Направь её в одну сторону', 'Торопишься, а куда, не решено. Притормози'],
    ['Впереди приключение, собирайся налегке', 'Дорога откроется, если не гнать'],
    ['Мысленно ты уже в дороге', 'Мысли мчатся впереди дел'],
    ['Сорваться с места прямо сейчас', 'Куда-нибудь деть лишнюю энергию'],
    ['Спокойный вид обманчив: внутри мотор на полных оборотах', 'За спешкой прячется страх не успеть']],
  [['Тепло и уверенность выручали не раз', 'Уверенность пошатнули чужие слова. Они того не стоили'],
    ['Рядом с тобой теплеет, и это замечают', 'Огонь горит тише обычного. Подбрось себе радости'],
    ['Вернётся то самое чувство «я всё могу»', 'Уверенность вырастет понемногу, день за днём'],
    ['Знаешь себе цену и улыбаешься этой мысли', 'Сравниваешь себя с другими, и зря'],
    ['Нравиться и получать от этого удовольствие', 'Комплиментов. Побольше и без повода'],
    ['Прекрасно знаешь, какое впечатление производишь', 'Уверенный вид иногда даётся с трудом']],
  [['Было большое дело, и за тобой пошли', 'Размах обогнал силы. Теперь расчёт точнее'],
    ['Видно далеко, и другим с тобой спокойнее', 'Хочется всего и сразу. Начни с одного'],
    ['Большой замысел станет делом', 'Получится, если добавить терпения'],
    ['Планы с размахом, мелочи в них не помещаются', 'Раздражает, что всё движется медленнее мыслей'],
    ['Построить что-то большое и своё', 'Раздать указания, и чтобы все послушались'],
    ['Есть большой замысел, и ты ждёшь удачного момента', 'Командовать тебе проще, чем просить']],
  // Кубки
  [['Однажды сердце открылось, и многое изменилось', 'Сердце закрылось на замок. Ключ не потерян'],
    ['Чувства льются через край. Делись ими', 'Чувства спрятаны глубоко. Дай им время'],
    ['Нежности станет больше', 'Сердце откроется, когда станет спокойно'],
    ['Тепло на душе, и думать хочется только о хорошем', 'Чувства есть, а слова к ним не подбираются'],
    ['Любить и чтобы любили в ответ', 'Снова почувствовать тот самый трепет'],
    ['Нежности внутри гораздо больше, чем видно', 'Слова о чувствах застревают на полпути']],
  [['Была встреча, после которой стало «мы»', 'Двое разминулись на полшага. Это поправимо'],
    ['Взаимность: один взгляд, и всё понятно', 'Смотрите в разные стороны. Сядьте рядом'],
    ['Один вечер очень сблизит', 'Связь окрепнет после честного разговора'],
    ['В мыслях двое и общий смех', 'Гадаешь, всё ли хорошо между вами'],
    ['Держаться за руки и никуда не спешить', 'Помириться с первого слова, без выяснений'],
    ['Есть человек, чьё «доброе утро» важнее кофе', 'Скучаешь, даже когда всё вроде в порядке']],
  [['Позади весёлая компания и общий смех', 'Гостей собиралось много, а близких среди них мало'],
    ['Время друзей, тостов и хороших новостей', 'Компании многовато. Побудьте вдвоём'],
    ['Будет повод поднять бокалы', 'Шумные планы сменятся тихими, и это понравится'],
    ['Давно пора всех собрать', 'От людей устала голова, хочется тишины'],
    ['Посидеть с друзьями до утра', 'Сбежать с вечеринки вдвоём'],
    ['Одну смешную историю ты бережёшь для удобного случая', 'В шумной компании бывает скучно']],
  [['Хорошее предложение проскочило незамеченным', 'Полоса «ничего не хочу» уже позади'],
    ['Всё кажется не тем. Оглянись, рядом протягивают чашу', 'Интерес возвращается, мир снова цветной'],
    ['Появится предложение, которое легко проглядеть', 'Скука закончится неожиданно'],
    ['Всё не то, и сложно объяснить почему', 'Вдруг снова становится любопытно'],
    ['Чего-то такого, а чего, непонятно', 'Встряхнуться и снова чего-то захотеть'],
    ['Скучаешь, хотя жаловаться вроде не на что', 'Отказ вышел поспешным, и теперь немного жаль']],
  [['Было грустное расставание с чем-то дорогим. Многое всё же уцелело', 'Старая грусть уже отпустила'],
    ['Грустно, и это можно. Две чаши за спиной всё ещё полные', 'Грусть отступает, и видно, сколько осталось'],
    ['Печаль пройдёт, мост к дому на месте', 'Придёт облегчение, и снова захочется планов'],
    ['Возвращаешься к тому, чего уже не изменить', 'Всё чаще думается о хорошем, что осталось'],
    ['Объятий, и можно без слов', 'Перестать жалеть о пролитом'],
    ['Есть грусть, о которой никто не спрашивает', 'Стало легче, и от этого даже неловко']],
  [['Тёплое воспоминание, к которому приятно возвращаться', 'Прошлое долго тянуло назад, теперь отпускает'],
    ['Повеяло детством: знакомый запах, старое фото, добрый жест', 'Воспоминания греют, но сегодняшний день тоже хорош'],
    ['Из прошлого прилетит привет', 'Новое окажется не хуже прежнего'],
    ['Вспоминается «а помнишь, как мы…»', 'Сравниваешь с тем, как было раньше'],
    ['Побыть ребёнком хотя бы один вечер', 'Вернуть одно лето целиком'],
    ['Где-то хранится мелочь на память, о которой никто не знает', 'Иногда пересматриваешь старые фото и скучаешь']],
  [['Было много мечтаний, и одно оказалось дельным', 'Красивая иллюзия развеялась, зато стало яснее'],
    ['Вариантов много, и все блестят. Проверь, какой настоящий', 'Туман рассеялся, и выбор стал проще'],
    ['Предстоит выбирать из заманчивого', 'Станет ясно, какая мечта твоя'],
    ['Витаешь в облаках, и там неплохо', 'Потихоньку отделяешь мечты от планов'],
    ['Всего из витрины, можно без коробки', 'Ясности: что взять, а что оставить'],
    ['В фантазиях у тебя уже есть домик в горах', 'Одну свою мечту ты считаешь глупой. Зря']],
  [['Хватило смелости бросить ненужное дело', 'Пустое занятие тянулось дольше, чем стоило'],
    ['Какое-то дело больше не наполняет. Можно идти дальше', 'Бросить жалко, продолжать скучно. Не торопись решать'],
    ['Отпустишь лишнее и пойдёшь налегке', 'Решение созреет само, торопить не нужно'],
    ['Не пора ли что-то закончить и выйти на воздух', 'Взвешиваешь: бросить затею или дать ей ещё шанс'],
    ['Оставить дела и уйти гулять под луной', 'Повода остаться и довести до ума'],
    ['Одно занятие давно держится только на привычке', 'Жаль потраченных сил, поэтому и не бросаешь']],
  [['Одно желание уже сбылось, помнишь?', 'Мечта сбылась, но с опечаткой'],
    ['Всё, чего хотелось, уже рядом. Наслаждайся', 'Вроде всё есть, а хочется другого'],
    ['Желание сбудется', 'Сбудется, но с поправкой от жизни'],
    ['Довольство и мысль «а хорошо ведь»', 'Того ли хотелось? Вопрос остаётся'],
    ['Вкусного ужина и чтобы никто не торопил', 'Порадоваться тому, что уже есть'],
    ['Желание загадано. Рассказывать нельзя, не сбудется', 'Довольный вид немного преувеличен']],
  [['Позади счастливые дни, на них и держится дом', 'Тепла в доме не хватало. Свой можно устроить иначе'],
    ['Дом, покой и свои рядом. Это оно и есть', 'Всё есть, а тепла маловато. Поужинайте вместе'],
    ['Над домом будет радуга', 'Тепло вернётся через простые общие вечера'],
    ['Все мысли о своих и о том, как хорошо вместе', 'Дом в голове идеальный, а настоящий шумный. Настоящий лучше'],
    ['Своего дома, где всегда ждут', 'Общего вечера без телефонов'],
    ['Самое большое счастье у тебя очень простое', 'Хочешь, чтобы всё было идеально, и устаёшь от этого']],
  [['Пришла весточка, от которой потеплело', 'Нежные слова остались в черновиках'],
    ['Рядом приятный сюрприз или милое сообщение', 'Нежность стесняется. Помоги ей запиской'],
    ['Придёт нежная весточка', 'Сюрприз задержится, но будет'],
    ['Мечтаешь, глядя в окно', 'Сочиняешь сообщение и стираешь'],
    ['Милого сюрприза без всякого повода', 'Чтобы первый шаг сделали навстречу'],
    ['Перечитываешь старые сообщения и улыбаешься', 'Неосторожное слово обижает тебя на весь день']],
  [['Был красивый жест, который запомнился', 'Обещаний было больше, чем дел'],
    ['Время романтики: свидание, цветы, приглашение', 'Красивые слова есть, не хватает поступка'],
    ['Тебя куда-то пригласят', 'Романтика будет, если шагнуть ей навстречу'],
    ['Сочиняешь, как красиво позвать на свидание', 'Представляешь красивую сцену, а в жизни всё проще'],
    ['Свидания по всем правилам', 'Поступка вместо обещания'],
    ['Внутри живёт романтик, просто не афиширует', 'Обещание ещё не выполнено, и ты об этом помнишь']],
  [['Чья-то забота спасла трудный день', 'Чужие переживания ставились выше своих'],
    ['Чувствуешь других с полуслова. Послушай и себя', 'Всех жалеешь, а себя в последнюю очередь'],
    ['Придёт время большой нежности', 'Научишься беречь себя так же, как других'],
    ['Всё ли хорошо у близких и не нужна ли им помощь', 'Чужие заботы заняли всю голову'],
    ['Вечера, когда можно не притворяться', 'Чтобы спросили «а ты как?»'],
    ['По голосу слышишь чужое настроение, но не всегда говоришь', 'Слёзы иногда совсем близко, и это нормально']],
  [['В самую бурю удалось сохранить спокойствие', 'Эмоции долго были под замком'],
    ['На душе спокойно, и другим рядом с тобой тоже', 'Спокойствие снаружи, шторм внутри. Расскажи кому-то'],
    ['Чувства успокоятся, и решение придёт легко', 'Получится сказать то, о чём долго молчалось'],
    ['Мысли ровные, как море в штиль', 'Стараешься не думать о том, что волнует'],
    ['Спокойствия, которое ничем не пробить', 'Разрешить себе расчувствоваться'],
    ['За спокойствием очень тёплое сердце', 'Фильм растрогал, а сказано было «просто соринка»']],
  // Мечі
  [['Однажды всё стало ясно за одну минуту', 'Что-то было сказано сгоряча. Выводы сделаны'],
    ['Голова ясная. Можно решать', 'Ясности пока нет, с решением подожди'],
    ['Правда выйдет на свет, и станет легче', 'Ответ найдётся, когда уляжется шум'],
    ['Одна чёткая мысль, и она верная', 'Мысли спутались, как наушники в кармане'],
    ['Правды, прямо и без намёков', 'Ясной головы, желательно уже к вечеру'],
    ['Правду знаешь давно и ждёшь случая сказать', 'Не всё понятно, но ты киваешь']],
  [['Выбор откладывался до последнего', 'Трудный выбор уже сделан, можно не возвращаться'],
    ['Выбор ждёт. Сними повязку, и станет проще', 'Глаза открываются, решение почти очевидно'],
    ['Придётся выбрать, и это окажется не страшно', 'Сомнения закончатся'],
    ['Две чаши весов, и ни одна не перевешивает', 'Ответ ясен, осталось себе признаться'],
    ['Переложить выбор на кого-нибудь другого', 'Прекратить метаться и решить'],
    ['Делаешь вид, что не замечаешь очевидного', 'Выбор сделан давно, просто об этом никто не знает']],
  [['Когда-то ранили слова. След остался, боли уже меньше', 'Старая рана затянулась'],
    ['Что-то задело. Скажи об этом, станет легче', 'Обида уходит, не держи её'],
    ['Немного грусти, а за ней светлые дни', 'Обида растает, и на сердце полегчает'],
    ['Крутятся чужие слова, которые задели', 'Вспоминаешь обиду, а она уже не болит'],
    ['Извинений, простых и человеческих', 'Простить и больше не вспоминать'],
    ['Больно, но ты отшучиваешься', 'Прощение уже состоялось, осталось сказать']],
  [['Передышка пришлась вовремя и вернула силы', 'Отдыха долго не хватало, это ещё чувствуется'],
    ['Самое полезное дело сейчас: полежать', 'Пора понемногу возвращаться к делам'],
    ['Наконец получится выспаться', 'Отдых закончится, зато сил прибавится'],
    ['Тишина. И это лучшая мысль за день', 'Голова не выключается даже в кровати'],
    ['Выспаться. Просто выспаться', 'Снова взяться за дело с новыми силами'],
    ['Мечтаешь отменить все планы и остаться под одеялом', 'Отдыхаешь и чувствуешь вину. Напрасно']],
  [['Был спор, где победа никого не обрадовала', 'Старая ссора позади, можно мириться'],
    ['Можно выиграть спор и испортить вечер. Выбирай вечер', 'Пора мириться. Кто-то должен начать'],
    ['Получится вовремя промолчать, и это спасёт вечер', 'Помиритесь быстрее, чем кажется'],
    ['Доспориваешь вчерашний разговор, и там ты побеждаешь', 'Подбираешь слова для примирения'],
    ['Оставить последнее слово за собой', 'Мира, и можно без разбора полётов'],
    ['Победа в споре радует, хоть и немного стыдно', 'Вина признана, но пока только про себя']],
  [['Трудный берег остался позади', 'Переправа затянулась, но всё-таки случилась'],
    ['Самое бурное позади, вода успокаивается', 'Пора отчаливать, а что-то ещё держит у берега'],
    ['Начнётся тихая вода', 'Спокойствие придёт, когда оставишь лишний груз'],
    ['Прощаешься с тяжёлым и смотришь вперёд', 'Мысли возвращаются на старый берег'],
    ['Уплыть туда, где тихо', 'Наконец сдвинуться с мёртвой точки'],
    ['Прошлое уже почти не болит, но об этом ты молчишь', 'Везёшь с собой чемодан старых обид']],
  [['В нужный момент выручила хитрость', 'Чья-то хитрость раскрылась, и это к лучшему'],
    ['Внимательнее к мелочам: где-то прячется подвох', 'Тайное становится явным, и всем легче'],
    ['Пригодится смекалка', 'Честный разговор сбережёт силы'],
    ['Придумываешь обходной путь, и он неплох', 'Прикидываешь, не признаться ли'],
    ['Схитрить, и чтобы никто не заметил', 'Играть в открытую'],
    ['Последняя конфета исчезла не сама', 'Маленькая хитрость вот-вот раскроется']],
  [['Казалось, что выхода нет. Он нашёлся', 'Старые страхи больше не держат'],
    ['Путы слабее, чем кажется. Пошевелись', 'Становится свободнее. Делай шаг'],
    ['Выход найдётся там, где его не искали', 'Придёт свобода от лишних «надо»'],
    ['Сплошные «нельзя» и «не получится». Проверь их', 'Начинаешь видеть выход'],
    ['Вырваться из круга «надо»', 'Наконец вдохнуть полной грудью'],
    ['Помощь нужна, но попросить трудно', 'Запреты эти придуманы тобой, и ты уже догадываешься']],
  [['Были тревожные ночи. Большая часть страхов не сбылась', 'Тревога отпустила, и вернулся сон'],
    ['Тревожно, но ночью всё кажется страшнее', 'Тревога уходит, утро уже близко'],
    ['Беспокойство окажется напрасным', 'Вернётся спокойный сон'],
    ['Крутятся «а вдруг». Запиши их и ложись спать', 'Понемногу перестаёшь накручивать себя'],
    ['Спать спокойно, и чтобы рядом обнимали', 'Выключить тревогу одной кнопкой'],
    ['Иногда не спится, а утром ты говоришь «всё нормально»', 'Один страх уже смешно вспоминать']],
  [['Самое тяжёлое уже закончилось', 'Силы возвращались медленно, но вернулись'],
    ['Ниже некуда, значит, дальше вверх', 'Понемногу становится легче. Не торопи себя'],
    ['Тяжёлая полоса закончится рассветом', 'Сил с каждым днём будет больше'],
    ['«Всё, хватит». И это хорошая мысль', 'Вспоминаешь, как было трудно, и удивляешься, что прошло'],
    ['Дожить до выходных и ничего не делать', 'Начать утро с ясной головой'],
    ['Сил почти не осталось, и признаться в этом трудно', 'Уже легче, просто боишься сглазить']],
  [['Один вопрос привёл к большому открытию', 'Лишние разговоры наделали шума'],
    ['Спрашивай и замечай, это пригодится', 'Слухов много, проверяй'],
    ['Узнаешь что-то интересное', 'Сплетня окажется пустой'],
    ['Вопросы, вопросы и ещё одна открытая вкладка', 'Додумываешь за других. Лучше спросить'],
    ['Разузнать всё до мелочей', 'Меньше разговоров и больше дела'],
    ['Любопытство иногда заводит тебя в чужие истории', 'Одна сплетня так и просится наружу']],
  [['Решать пришлось быстро, и вышло верно', 'Резкие слова вылетели раньше мысли. Теперь паузы длиннее'],
    ['Мысль быстрая, напор есть. Проверь цель и вперёд', 'Не руби сплеча, спешка не помощник'],
    ['Всё решится быстро', 'Придётся сбавить скорость, и так выйдет точнее'],
    ['Мысль летит быстрее слов', 'Сердитые мысли просятся наружу. Сначала чай'],
    ['Решить всё за один вечер', 'Высказать всё и сразу. Лучше завтра'],
    ['Ответ у тебя готов раньше, чем дослушан вопрос', 'О паре резких слов ты жалеешь']],
  [['Честное слово избавило от лишних иллюзий', 'Правда прозвучала слишком резко, но была правдой'],
    ['Говори прямо, тебя поймут', 'Правда колется. Заверни её во что-нибудь мягкое'],
    ['Нужные слова найдутся и попадут в точку', 'Мягкое слово сработает лучше острого'],
    ['Всё разложено по полочкам, лишнее отброшено', 'Подмечаешь чужие промахи. И свои заодно'],
    ['Разговора начистоту', 'Отдохнуть от роли самого строгого человека'],
    ['Видишь людей насквозь и вежливо молчишь', 'За колючками прячется нежность']],
  [['Трезвый расчёт спас положение', 'Голова перекричала сердце'],
    ['Решай по фактам, они на твоей стороне', 'Расчёт верный, но спроси и сердце'],
    ['Решение будет справедливым', 'Логики окажется мало, пригодится чутьё'],
    ['Факты, доводы, выводы. Всё по пунктам', 'Пытаешься объяснить логикой то, что чувствуется'],
    ['Порядка в мыслях и ясных правил', 'Хоть раз решить сердцем'],
    ['За строгим видом прячутся сомнения', 'Холодный тон иногда просто защита']],
  // Пентаклі
  [['Маленькое семечко попало в хорошую землю', 'Одна возможность уплыла, зато научила смотреть внимательнее'],
    ['Появилась реальная возможность. Сажай', 'Возможность есть, но пока неприметная'],
    ['Появится новое дело или приятная прибавка', 'Первый шанс может уйти, будет второй'],
    ['Во что бы вложить силы и деньги', 'Подсчитываешь упущенное. Лучше считать возможное'],
    ['Начать своё, пусть и маленькое', 'Верного шанса, чтобы не прозевать'],
    ['Есть заначка. Или хотя бы план заначки', 'Одну упущенную возможность всё ещё жаль']],
  [['Раньше приходилось успевать всё сразу, и получалось', 'Когда-то один шарик упал, и мир устоял'],
    ['Много дел в воздухе, но ритм есть', 'Шариков слишком много. Один положи'],
    ['Всё успеется, если держать ритм', 'Станет меньше дел и больше порядка'],
    ['Жонглируешь делами, платежами и списком покупок', 'Не забыть бы, что именно хотелось не забыть'],
    ['Успеть всё и не взмокнуть', 'Лишнюю пару часов в сутках'],
    ['Лёгкость напускная, расписание трещит', 'Об одном деле ты забываешь каждый день']],
  [['Общее дело когда-то сблизило', 'О работе договорились не с первого раза'],
    ['Вместе получается лучше. Зови на помощь', 'Каждый тянет по-своему. Договоритесь заново'],
    ['Общий проект удастся', 'Дело пойдёт, когда разделите роли'],
    ['Что бы такого сделать вместе', 'Кажется, что проще всё сделать в одиночку'],
    ['Сделать что-то вдвоём, хоть полку повесить', 'Чтобы твой вклад заметили'],
    ['Тебе нравится, когда просят совета', 'Переделываешь за другими, когда никто не видит']],
  [['Бережливость очень выручила', 'Лишнее удалось отпустить, и ничего не случилось'],
    ['Крепко держишь своё. Не сжимай слишком', 'Хватка слабеет, и становится легче'],
    ['Сбережения пригодятся', 'Потратишь на радость и не пожалеешь'],
    ['Считаешь, хватит ли, и выходит, что хватит', 'Не пора ли себя побаловать? Пора'],
    ['Запаса, чтобы спать спокойно', 'Купить бесполезное и красивое'],
    ['Лучшее спрятано «на особый случай»', 'Одна покупка обошлась дороже, чем ты говоришь']],
  [['Было туго, но помощь нашлась', 'Трудные времена остались позади'],
    ['Непросто, но свет в соседнем окне горит для тебя', 'Понемногу теплеет. Принимай помощь'],
    ['Помощь придёт вовремя', 'Станет легче, и надолго'],
    ['Беспокоишься, хватит ли сил и средств', 'Всё чаще думается «справимся»'],
    ['Открытой двери и приглашения в тепло', 'Передышки от трудностей, желательно насовсем'],
    ['О трудностях ты рассказываешь только половину', 'За одну помощь ещё не сказано спасибо']],
  [['Чья-то щедрость пришлась очень кстати', 'Отдано было больше, чем вернулось'],
    ['Хорошо и давать, и принимать', 'Кто-то даёт больше. Выровняйте чаши'],
    ['Добро вернётся', 'Научишься принимать без чувства долга'],
    ['Думаешь, чем порадовать близких', 'Мысленно ведёшь счёт, кто кому должен'],
    ['Дарить подарки без повода', 'Получить столько же, сколько отдаёшь'],
    ['Дарить тебе приятнее, чем получать', 'Принимать помощь тебе неловко']],
  [['Посажено давно, и корни уже крепкие', 'Терпения не хватило, урожай собрали рано'],
    ['Всё растёт. Оставь лопату, полюбуйся', 'Урожай медлит. Полить и подождать'],
    ['Терпение окупится', 'Урожай будет позже, зато больше'],
    ['Прикидываешь, стоило ли оно того. Стоило', 'Сколько ещё ждать?'],
    ['Увидеть первые ростки', 'Результата уже сегодня'],
    ['Потихоньку копишь на что-то важное', 'Хочется бросить на полпути, но жаль трудов']],
  [['Мастерство выросло из сотен повторений', 'Работа съела почти всё время'],
    ['Деталь за деталью, и умения прибавляется', 'Рутина заела. Добавь что-то новое'],
    ['Усердие превратится в мастерство', 'Интерес вернётся с новым навыком'],
    ['Как сделать ещё лучше и аккуратнее', 'Работа не отпускает даже дома'],
    ['Заниматься любимым делом без перерывов', 'Отложить работу и ничего не улучшать'],
    ['Тренируешься, пока никто не видит', 'Любимое дело немного надоело']],
  [['Многое построено своими руками', 'Раньше радоваться приходилось в одиночку'],
    ['Наслаждайся: это плоды твоих трудов', 'Достаток есть, раздели его с кем-то'],
    ['Будет время пожить в своё удовольствие', 'Радость удвоится, когда поделишься'],
    ['Приятно оглядеться: сколько всего сделано', 'Всё есть, а рассказать хочется кому-то близкому'],
    ['Красивой жизни хотя бы на выходные', 'Компании для своих маленьких радостей'],
    ['Где-то припрятана шоколадка, и делиться ты не планируешь', 'Самостоятельность иногда утомляет']],
  [['За спиной крепкий дом и несколько поколений', 'Семейные истории были непростыми. Дальше пишется своя'],
    ['Дом стоит крепко. Это твоя опора', 'Семейные дела запутались. Распутывайте вместе'],
    ['Построенное останется надолго', 'Дома всё наладится'],
    ['Дом, семья и планы на годы вперёд', 'Из головы не идут семейные дела'],
    ['Большого дома и чтобы всем хватило места', 'Мира между родными'],
    ['Уже представляешь вас старенькими', 'Чужие ожидания давят, а ты делаешь вид, что нет']],
  [['Учёба открыла нужную дверь', 'Одно начинание застряло на первой странице'],
    ['Начинай с малого, это работает', 'План огромный, шага нет. Сделай маленький'],
    ['Новый навык скоро пригодится', 'Начнёшь позже, чем собираешься, но начнёшь'],
    ['Чему бы научиться и где найти время', '«С понедельника». Снова'],
    ['Научиться, и чтобы сразу пригодилось', 'Лёгкого старта без длинной теории'],
    ['Учишься новому и ждёшь, когда будет чем похвастаться', 'Тот курс так и не пройден, но вкладка открыта']],
  [['Медленный путь привёл точно в цель', 'Осторожность затянула дело'],
    ['Медленно и верно. Темп хороший', 'Всё по накатанной. Сверни разок с дороги'],
    ['Дойдёшь, шаг за шагом', 'Дело сдвинется, когда добавишь новизны'],
    ['Спокойный план на неделю и ещё на одну', 'Каждый день похож на вчерашний'],
    ['Чтобы всё шло по плану', 'Сделать что-нибудь не по расписанию'],
    ['Любишь, когда всё предсказуемо', 'Устаёшь быть опорой для всех']],
  [['Запах домашней еды и чувство, что всё в порядке', 'Забота о других долго была на первом месте'],
    ['Уют, еда, плед. Всё на месте', 'Вечер для себя давно просится в планы'],
    ['Скоро станет по-домашнему уютно', 'Найдётся вечер только для тебя'],
    ['Что приготовить и как сделать уютнее', 'Думаешь обо всех, кроме себя'],
    ['Горячей ванны, вкусного ужина и тишины', 'Ужина, который приготовит кто-то другой'],
    ['Забота для тебя способ сказать «люблю»', 'Иногда хочется заказать еду и ничего не готовить']],
  [['Построено прочно, и это видно', 'Дела заслонили людей'],
    ['Под ногами твёрдо. Можно расслабиться', 'Дела подождут, позвони близким'],
    ['Будет достаток и спокойствие', 'Найдётся время для главного'],
    ['Цифры сходятся, и на душе спокойно', 'Думаешь о деньгах чаще, чем хочется'],
    ['Чтобы у своих всё было', 'Выходного без единого рабочего звонка'],
    ['Любишь хорошие вещи и знаешь в них толк', 'За делами прячется страх подвести']],
];
for (const row of TAROT_PLACE_MINOR) ['start', 'main', 'end', 'thoughts', 'desire', 'secret'].forEach((p, k) => TAROT_PLACE[p].push(row[k]));
// День народження когось із двох (дата з «Вместе»): карта дня в обох — лише світла: Сонце, Зірка, Світ, Колесо, Сила, Закохані
const TAROT_BDAY = [19, 17, 21, 10, 8, 6];
// Рядок marks kind tday, id tday-<сторона>-<київська дата>: що випало — видно, лише коли власник відкрив
function tdayView(m, owner, side, id) {
  return { id, mine: owner === side, date: m.date, opened: m.opened || null, ...(m.opened ? { arc: TAROT_ALL[m.arc], text: TAROT_DAY[m.arc][0], tip: TAROT_DAY[m.arc][1], ask: TAROT_DAY[m.arc][2] } : {}) };
}
let tarotCache = null;
// Розклад є, коли для кожного обов'язкового рівня є всі його позиції по 22 тексти; жодного — гри нема.
// levels — рівні з повним набором текстів, окремо для кожного розкладу
function tarotBank(env) {
  if (tarotCache === null) {
    try {
      const texts = {};
      for (let i = 0; env[`TAROT_${i}`]; i += 1) Object.assign(texts, JSON.parse(env[`TAROT_${i}`]));
      const spreads = Object.keys(TAROT_SPREADS);
      // 08.12: страсні рівні прибрано (тексти не вдались) — нові розклади лише «Классика»; тексти лишаються для вже розкладених
      const levels = Object.fromEntries(spreads.map((sp) => [sp, [sp === 'year' ? 'year' : 'classic']]));
      tarotCache = { texts, spreads, levels };
    } catch { tarotCache = { texts: {}, spreads: Object.keys(TAROT_SPREADS), levels: Object.fromEntries(Object.keys(TAROT_SPREADS).map((sp) => [sp, [sp === 'year' ? 'year' : 'classic']])) }; }
  }
  return tarotCache || null;
}
// Тасування Фішера — Єйтса на криптовипадковості; n — розмір колоди (78 — «Классика», 22 — новорічний)
function tarotShuffle(n) {
  const a = [...Array(n).keys()];
  const r = crypto.getRandomValues(new Uint32Array(a.length));
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = r[i] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function tarotView(t, by, side) {
  return {
    id: t.id, mine: by === side, spread: t.spread, level: t.level, n: TAROT_SPREADS[t.spread].length, size: t.deck.length,
    // Зайняті місця у віялі — без того, що під ними; відкриті карти — з текстом
    taken: t.spread === 'each' ? (t.pk || []).filter((x) => x != null) : t.picks,
    // rev — карта лягла перевернутою («Классика»); до відкриття не видно навіть цього
    cards: t.seen.map((text, k) => ({ arc: TAROT_ALL[t.deck[t.picks[k]]], text, ...(t.sr?.[k] ? { rev: true } : {}) })),
    react: t.react || null,
    // «Друг другу»: хто вже витягнув (без того, що саме), і відповідь того, хто почав
    ...(t.spread === 'each' ? { each: { me: t.pk?.[by === side ? 0 : 1] != null, them: t.pk?.[by === side ? 1 : 0] != null }, reactBy: t.reactBy || null } : {}),
  };
}
const tarotKey = (id) => `tarot-${id}`;
async function tarotRow(db, id) {
  const r = await db.prepare("SELECT side, mood FROM marks WHERE id = ? AND kind = 'tarot'").bind(tarotKey(id)).first();
  return r ? { by: r.side, mood: r.mood, t: JSON.parse(r.mood) } : null;
}
async function tarotRoute(req, env, side, rest, notify) {
  const db = env.DB;
  const bank = tarotBank(env);
  if (!bank) throw fail(503, 'tarot');
  // «Без запретов» — та сама згода, що в «🎲 Кубиках» (doc dice-xxx): рівень xxx — лише коли обоє ввімкнули
  const consent = (await getDoc(db, 'dice-xxx')) || {};
  // «📖 Колода»: усі 22 старші аркани з сучасним значенням (суть, порада, питання — як у «Карті дня») і скільки разів
  // кожна випадала цьому боку картою дня (лише відкриті)
  if (req.method === 'GET' && rest === '/deck') {
    const { results } = await db.prepare("SELECT json_extract(mood, '$.arc') arc, count(*) n FROM marks WHERE kind = 'tday' AND side = ? AND json_extract(mood, '$.opened') IS NOT NULL GROUP BY arc")
      .bind(side).all();
    const got = Object.fromEntries((results || []).map((r) => [TAROT_ALL[r.arc], r.n]));
    return json({ cards: TAROT_ALL.map((arc, i) => ({ arc, text: TAROT_DAY[i][0], tip: TAROT_DAY[i][1], ask: TAROT_DAY[i][2], n: got[arc] || 0 })) });
  }
  if (req.method === 'GET' && !rest) {
    // «Карта дня» як розклад не пропонуємо: дублює щоденну карту (старий застосунок ще може її створити)
    return json({ spreads: bank.spreads.filter((sp) => sp !== 'day' && (sp !== 'year' || tarotYearOpen())), levels: bank.levels, xxx: { me: !!consent[side], them: !!consent[other(side)] } });
  }
  // Хто гадає — фото Поліни: приватне сховище FILES, ключі reader-1.webp… (кладе deploy.mjs), лише за ключем пари
  if (req.method === 'GET' && rest === '/reader') {
    if (!env.FILES) throw fail(404, 'reader');
    const keys = (await env.FILES.list({ prefix: 'reader-' })).objects.map((o) => o.key).filter((k) => /^reader-\d+\.webp$/.test(k));
    const imgs = [];
    for (const k of keys) {
      const o = await env.FILES.get(k);
      if (!o) continue;
      const bytes = new Uint8Array(await new Response(o.body).arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      imgs.push(`data:image/webp;base64,${btoa(bin)}`);
    }
    if (!imgs.length) throw fail(404, 'reader');
    return json({ imgs });
  }
  if (req.method !== 'POST') throw fail(404, 'not found');
  // Карта дня: today — завести (вдруге нічого не змінює), today/open — відкрити свою. Без push
  if (rest === '/today' || rest === '/today/open') {
    const day = kyivDay();
    const id = `tday-${side}-${day}`;
    if (rest === '/today') {
      const T = (await getDoc(db, 'together')) || {};
      const bday = [T.bdayVin, T.bdayVona].some((d) => typeof d === 'string' && d.slice(5) === day.slice(5));
      const ok = bday ? TAROT_BDAY : [...TAROT_DAY.keys()];
      const arc = ok[crypto.getRandomValues(new Uint32Array(1))[0] % ok.length];
      await db.prepare('INSERT OR IGNORE INTO marks (id, side, kind, mood, at) VALUES (?, ?, ?, ?, ?)')
        .bind(id, side, 'tday', JSON.stringify({ date: day, arc, opened: null }), Date.now()).run();
    } else {
      await db.prepare("UPDATE marks SET mood = json_set(mood, '$.opened', ?) WHERE id = ? AND kind = 'tday' AND json_extract(mood, '$.opened') IS NULL")
        .bind(Date.now(), id).run();
    }
    const row = await db.prepare("SELECT side, mood FROM marks WHERE id = ? AND kind = 'tday'").bind(id).first();
    return json({ tday: row ? tdayView(JSON.parse(row.mood), row.side, side, id) : null });
  }
  const b = await readJson(req);
  const reaches = await hasPush(db, other(side));
  if (!rest) {
    const spread = String(b.spread || '');
    // Старий застосунок ще може попросити страсний рівень — гадаємо «Классикою»
    const level = spread === 'year' ? 'year' : bank.levels[spread]?.includes(String(b.level)) ? String(b.level) : 'classic';
    if (!bank.spreads.includes(spread) || (spread === 'year' && !tarotYearOpen())) throw fail(400, 'tarot');
    // «Классика» — уся колода 78; новорічний і старі страсні набори — 22 старші (їхні тексти лише для них)
    const t = { id: newId(), spread, level, deck: tarotShuffle(level === 'classic' ? TAROT_ALL.length : TAROT_ARC.length), picks: [], seen: [], react: null };
    if (spread === 'each') t.pk = [null, null];
    // «Классика»: як лягла кожна карта колоди — вирішено при тасуванні, лишається в рядку, назовні — лише відкрите
    if (level === 'classic') { const r = crypto.getRandomValues(new Uint8Array(t.deck.length)); t.rv = [...r].map((x) => x & 1); t.sr = []; }
    await db.prepare('INSERT INTO marks (id, side, kind, mood, at) VALUES (?, ?, ?, ?, ?)')
      .bind(tarotKey(t.id), side, 'tarot', JSON.stringify(t), Date.now()).run();
    if (reaches) notify.send(other(side), tarotNote(side, spread === 'each' ? 'each' : spread === 'year' ? 'year' : 'new'));
    return json({ tarot: tarotView(t, side, side) }, 201);
  }
  const id = String(b.id || '');
  // Тягне, відкриває й відповідає лише той, кому гадають; два швидкі тапи — CAS за всім рядком
  for (let k = 0; k < 4; k += 1) {
    const row = await tarotRow(db, id);
    if (!row) throw fail(409, 'gone');
    const { by, mood, t } = row;
    const pos = TAROT_SPREADS[t.spread];
    // Текст карти k (заморожується в рядку): «Классика» — пряма чи перевернута, решта — з набору рівня
    const reveal = (k2) => {
      const card = t.deck[t.picks[k2]];
      if (t.level === 'year') { t.seen = [...t.seen, TAROT_YEAR[pos[k2]][card]]; return; }
      if (t.level !== 'classic') { t.seen = [...t.seen, bank.texts[`${t.level}.${pos[k2]}`][card]]; return; }
      // «Друг другу»: суть і порада з «Карти дня», карта завжди пряма
      if (t.spread === 'each') { t.seen = [...t.seen, `${TAROT_DAY[card][0]}. ${TAROT_DAY[card][1]}`]; t.sr = [...t.sr, 0]; return; }
      const rev = !!t.rv[t.picks[k2]];
      const place = TAROT_PLACE[pos[k2]]?.[card];
      t.seen = [...t.seen, place ? place[rev ? 1 : 0] : TAROT_CLASSIC[rev ? 'rev' : 'up'][card]];
      t.sr = [...t.sr, rev ? 1 : 0];
    };
    let opened = false;
    if (t.spread === 'each') {
      // «Друг другу»: кожен тягне одну карту для другого; обидві відкриваються разом, коли витягнуто обидві
      const slot = by === side ? 0 : 1;
      if (rest === '/pick') {
        const i = Number(b.i);
        if (!Number.isInteger(i) || i < 0 || i >= t.deck.length) throw fail(400, 'tarot');
        if (t.pk[slot] != null) throw fail(409, 'full');
        if (t.pk.includes(i)) throw fail(409, 'taken');
        t.pk = t.pk.map((x, k) => (k === slot ? i : x));
        if (t.pk.every((x) => x != null)) { t.picks = [...t.pk]; reveal(0); reveal(1); opened = true; }
      } else if (rest === '/react') {
        if (!TAROT_REACT.includes(b.r)) throw fail(400, 'tarot');
        if (t.seen.length < 2) throw fail(409, 'open');
        const f = by === side ? 'reactBy' : 'react';
        if (t[f]) return json({ tarot: tarotView(t, by, side) });
        t[f] = b.r;
      } else throw fail(404, 'not found');
      const res = await db.prepare("UPDATE marks SET mood = ? WHERE id = ? AND kind = 'tarot' AND mood = ?").bind(JSON.stringify(t), tarotKey(id), mood).run();
      if (!res.meta?.changes) continue;
      if (reaches && opened) notify.send(other(side), tarotNote(side, 'eachopen'));
      else if (reaches && rest === '/react') notify.send(other(side), tarotNote(side, b.r));
      return json({ tarot: tarotView(t, by, side) });
    }
    if (by === side) throw fail(403, 'forbidden');
    if (rest === '/pick') {
      const i = Number(b.i);
      if (!Number.isInteger(i) || i < 0 || i >= t.deck.length) throw fail(400, 'tarot');
      if (t.picks.length >= pos.length) throw fail(409, 'full');
      if (t.picks.includes(i)) throw fail(409, 'taken');
      t.picks = [...t.picks, i];
    } else if (rest === '/open') {
      const k2 = t.seen.length;
      if (k2 >= t.picks.length) throw fail(409, 'pick');
      // Текст заморожується в рядку: зміна набору в секретах не переписує вже відкрите
      reveal(k2);
    } else if (rest === '/react') {
      if (!TAROT_REACT.includes(b.r)) throw fail(400, 'tarot');
      if (t.seen.length < pos.length) throw fail(409, 'open');
      if (t.react) return json({ tarot: tarotView(t, by, side) });
      t.react = b.r;
    } else throw fail(404, 'not found');
    const res = await db.prepare("UPDATE marks SET mood = ? WHERE id = ? AND kind = 'tarot' AND mood = ?").bind(JSON.stringify(t), tarotKey(id), mood).run();
    if (!res.meta?.changes) continue;
    if (reaches && rest === '/react') notify.send(other(side), tarotNote(side, t.react));
    else if (reaches && rest === '/open' && t.seen.length === pos.length) notify.send(other(side), tarotNote(side, 'open'));
    return json({ tarot: tarotView(t, by, side) });
  }
  throw fail(409, 'busy');
}

// «Поменяться темами»: обмін діє добу від натискання або до «Вернуть» (будь-хто з двох)
const SWAP_DAY = 864e5;
const liveSwap = (d) => (d?.at && Date.now() - d.at < SWAP_DAY ? { at: d.at, by: d.by } : null);
async function swapThemes(req, db, side) {
  const b = await readJson(req);
  const doc = b.on ? { at: Date.now(), by: side } : { at: 0, by: side, off: Date.now() };
  await putDoc(db, 'swap', doc);
  return json({ swap: liveSwap(doc) });
}

// «🏹 Стріла долітає»: постріл із сузірʼя — мітка часу другому (без push); його телефон зіграє стрілу, щойно побачить
// новішу. Частіше хвилини не приймаємо — щоб тапи підряд не засипали стрілами.
// art — малюнок вогняної пари, який бачить той, хто пустив: другому покажемо той самий (стара версія шле порожнє)
const ARROW_GAP = 60e3;
const ARROW_ART = /^(art\/fire-[a-z0-9-]{1,40}\.webp|fire18\/[a-z0-9-]{1,24})$/;
async function sendArrow(req, db, side) {
  const b = await readJson(req).catch(() => null);
  const art = typeof b?.art === 'string' && ARROW_ART.test(b.art) ? b.art : null;
  const k = `arrow:${other(side)}`;
  const prev = await getDoc(db, k);
  const now = Date.now();
  if (prev?.at && now - prev.at < ARROW_GAP) return json({ ok: true, at: prev.at, skipped: true });
  await putDoc(db, k, { at: now, art });
  return json({ ok: true, at: now });
}

// «🌙 Спокойной ночи» через Луну: мітка часу другому (без push), його Луна засвітиться, щойно телефон побачить.
// Скільки завгодно, але не частіше раз на 3 с — подвійний тап не шле двічі
async function sendMoon(db, side) {
  const k = `moon:${other(side)}`;
  const prev = await getDoc(db, k);
  const now = Date.now();
  if (prev?.at && now - prev.at < 3000) return json({ ok: true, at: prev.at, skipped: true });
  await putDoc(db, k, { at: now });
  return json({ ok: true, at: now });
}

// «🎈 Шарики»: у день народження другого лопаю шарики — йому лічильник за день (без push); його телефон покаже, щойно побачить.
// Телефон шле пачкою (кілька шариків за раз), n — скільки в пачці; день — за Києвом, назавтра лічба з нуля
async function sendPop(db, side, n) {
  const k = `pop:${other(side)}`;
  const add = Math.max(1, Math.min(50, Math.floor(Number(n) || 1)));
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date());
  const prev = await getDoc(db, k);
  const doc = { at: Date.now(), n: (prev?.day === day ? prev.n || 0 : 0) + add, day };
  await putDoc(db, k, doc);
  return json({ ok: true, ...doc });
}

// ── «📹 Видеозвонок»: відео йде між телефонами напряму (WebRTC), сервер лише зводить їх. doc call — один дзвінок на двох:
// { id, by, at, state: ring | live | end, offer, answer, liveAt, beatAt, endAt, reason }. offer / answer — опис зʼєднання,
// запечатаний секретом пари (сервер його не читає). Строки в чаті — marks kind call (mood: { dur } або { missed, declined })
const RING_MS = 45e3;
// Розмова без «я тут» від жодного телефону довше — зʼєднання втрачене, дзвінок закриваємо
const CALL_BEAT_MS = 90e3;
const CALL_LOG_MAX = 30;
const CALL_SDP_MAX = 60000;

// Дзвонить другий саме зараз — { id, at }, інакше null
function ringingFor(doc, side) {
  // Опис зʼєднання ще їде (pre) — браузеру показувати рано: відповісти нічим
  return doc?.state === 'ring' && doc.offer && doc.by === other(side) && Date.now() - doc.at < RING_MS ? { id: doc.id, at: doc.at, audio: !!doc.audio } : null;
}

// Гра посеред розмови: хто обрав — кличе другого (Звонилка показує «Зовёт: …» і відкриває ту саму гру)
const CALL_GAMES = {
  rps: ['Камень-ножницы', 'duel:rps'], ttt: ['Крестики-нолики', 'duel:ttt'], c4: ['Четыре в ряд', 'duel:c4'],
  bs: ['Морской бой', 'duel:bs'], db: ['Точки и квадраты', 'duel:db'], mm: ['Найди пару', 'duel:mm'],
  jig: ['Пазл вместе', 'jig'], tarot: ['Таро', 'tarot'], same: ['Совпадёт?', 'same'], film: ['🍿 Смотрим вместе', 'film'],
};
const CALL_GAME_MS = 10 * 60e3;
function callGame(doc, side) {
  const g = doc.game;
  if (!g || g.by === side || Date.now() - g.at > CALL_GAME_MS || !CALL_GAMES[g.key]) return null;
  const [name, go] = CALL_GAMES[g.key];
  return { key: g.key, name, go, at: g.at };
}

function callView(doc, side) {
  if (!doc) return null;
  const { id, by, at, state, reason, audio } = doc;
  return { id, by, at, state, reason: reason || null, audio: !!audio,
    // Вже дзвонить, а опис зʼєднання ще збирається: «Звонилка» показує вхідний одразу й забирає опис згодом
    wait: state === 'ring' && by !== side && !doc.offer,
    // Опис зʼєднання — лише тому, кому він потрібен: дзвонять мені — offer, відповіли мені — answer
    offer: by !== side ? doc.offer || null : null, answer: by === side ? doc.answer || null : null,
    // Переподключення посеред розмови: новий опис від того, хто дзвонив, і відповідь на нього
    reoffer: by !== side ? doc.reoffer || null : null, reanswer: by === side ? doc.reanswer || null : null,
    // У того, кому дзвонили, змінилась мережа — тому, хто дзвонив, час починати новий обмін
    kick: by === side ? doc.kick || 0 : 0,
    game: callGame(doc, side) };
}

// Запис у живий дзвінок лише поки він живий: покладений щойно другим телефоном не оживає
async function putLiveCall(db, doc) {
  const now = Date.now();
  await db.prepare("UPDATE docs SET v = ?, updated = ? WHERE k = 'call' AND json_extract(v, '$.state') = 'live' AND json_extract(v, '$.id') = ?")
    .bind(JSON.stringify(doc), now, doc.id).run();
}

// Кінець дзвінка: рядок у чаті обом; не дочекались відповіді — тому, кому дзвонили, «пропущений» тим самим тегом,
// і сповіщення «звонит» на його телефоні змінюється на нього
async function finishCall(env, doc, reason, notify, talked = null) {
  const now = Date.now();
  const was = doc.state;
  const end = { id: doc.id, by: doc.by, at: doc.at, state: 'end', reason, endAt: now, liveAt: doc.liveAt || 0, audio: !!doc.audio };
  // Голосовий дзвінок — рядок у чаті «Звонок», не «Видеозвонок»
  const voice = doc.audio ? { voice: 1 } : {};
  await putDoc(env.DB, 'call', end);
  if (was === 'live' && reason === 'fail') {
    // Відповіли, але телефони так і не зʼєдналися
    await addMark(env.DB, doc.by, 'call', doc.liveAt, JSON.stringify({ fail: 1, ...voice }));
  } else if (was === 'live') {
    // Зв'язок обірвався: скільки проговорили, каже телефон, що лишився (з останнього «я тут» вийшло б до 20 с менше)
    const told = Number.isFinite(talked) && talked > 0 ? doc.liveAt + Math.min(talked * 1000, now - doc.liveAt) : 0;
    const last = reason === 'lost' ? told || doc.beatAt || doc.liveAt : now;
    await addMark(env.DB, doc.by, 'call', doc.liveAt, JSON.stringify({ dur: Math.max(1, Math.round((last - doc.liveAt) / 1000)), ...voice }));
  } else if (was === 'ring') {
    await addMark(env.DB, doc.by, 'call', doc.at, JSON.stringify(reason === 'decline' ? { missed: 1, declined: 1, ...voice } : { missed: 1, ...voice }));
    if (reason !== 'decline' && notify) notify.send(other(doc.by), missedCallNote(doc.by, doc.audio));
  }
  await bumpPulse(env.DB, ['vona', 'vin']).catch(() => {});
  return end;
}

// Завислий дзвінок (ніхто не поклав трубку, телефон вимкнувся) — закриваємо при першому ж зверненні
async function liveCall(env, notify) {
  const doc = await getDoc(env.DB, 'call');
  if (!doc || doc.state === 'end') return doc;
  const now = Date.now();
  if (doc.state === 'ring' && now - doc.at > RING_MS + 10e3) return finishCall(env, doc, 'timeout', notify);
  if (doc.state === 'live' && now - (doc.beatAt || doc.liveAt) > CALL_BEAT_MS) return finishCall(env, doc, 'lost', notify);
  return doc;
}

// STUN Cloudflare — завжди; ретранслятор (TURN) — коли задані його ключі: короткочасні паролі на кожен дзвінок,
// сам ключ на телефон не потрапляє. Порт 53 браузери блокують — без нього, щоб не чекати тайм-ауту
async function iceServers(env) {
  const stun = [{ urls: ['stun:stun.cloudflare.com:3478'] }];
  if (!env.TURN_KEY_ID || !env.TURN_KEY_TOKEN) return stun;
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.TURN_KEY_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ ttl: 4 * 3600 }),
    });
    if (!r.ok) return stun;
    const list = [].concat((await r.json()).iceServers || [])
      .map((s) => ({ ...s, urls: [].concat(s.urls || []).filter((u) => !/:53(\?|$)/.test(u)) })).filter((s) => s.urls.length);
    return list.length ? list : stun;
  } catch {
    return stun;
  }
}

async function callRoute(req, env, side, path, notify) {
  const m = req.method;
  if (m === 'GET' && path === 'call/ice') return json({ iceServers: await iceServers(env) });
  // storm — у другого гроза «⛈️ Злюсь»: Звонилка показує її на головному й сірить кнопки
  if (m === 'GET' && path === 'call') return json({ call: callView(await liveCall(env, notify), side), storm: await stormOf(env.DB, other(side)) });
  const b = m === 'POST' ? await readJson(req) : {};
  // Після розмови телефон каже, скільки прийшло через ретранслятор (TURN): для «⚙️ Техническое».
  // Свій документ на кожну половину — два телефони не затирають один одного
  if (m === 'POST' && path === 'call/usage') {
    const num = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v)) || 0));
    const secs = num(b.secs, 6 * 3600);
    const rx = num(b.rx, 20 * 1024 ** 3);
    await bumpMonth(env.DB, `turn:${side}`, b.relay ? { calls: 1, secs, relayCalls: 1, relaySecs: secs, rx } : { calls: 1, secs });
    // call/usage шле лише дзвінок у браузері (Звонилка — ні): коли він був востаннє — у «⚙️ Техническое»
    await putDoc(env.DB, `call-web:${side}`, { at: Date.now(), secs });
    return json({ ok: true });
  }
  // Звонилка наприкінці розмови: що було зі звʼязком — у «⚙️ Техническое» (останні CALL_LOG_MAX, обидва боки)
  if (m === 'POST' && path === 'call/log') {
    const num = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v)) || 0));
    const word = (v, ok) => (ok.includes(v) ? v : null);
    const nets = String(b.nets || '').split('>').filter((x) => x === 'wifi' || x === 'cell').slice(-8).join('>');
    const row = { at: Date.now(), id: num(b.id, 1e14), side, role: word(b.role, ['caller', 'callee']),
      reason: word(b.reason, ['hangup', 'decline', 'cancel', 'timeout', 'lost', 'fail', 'peer']),
      dur: num(b.dur, 6 * 3600), drops: num(b.drops, 999), down: num(b.down, 6 * 3600), restarts: num(b.restarts, 999),
      loss: num(b.loss, 100), rtt: num(b.rtt, 60e3), relay: b.relay === true, tcp: b.tcp === true, nets, vpause: num(b.vpause, 6 * 3600),
      video: b.video === true, app: String(b.app || '').slice(0, 20) };
    const cur = await getDoc(env.DB, 'call-log');
    await putDoc(env.DB, 'call-log', { list: [row, ...(cur?.list || [])].slice(0, CALL_LOG_MAX) });
    return json({ ok: true });
  }
  const sdp = (v) => (typeof v === 'string' && v.length <= CALL_SDP_MAX ? v : null);
  if (m === 'POST' && path === 'call') {
    // pre — подзвонити одразу, а опис зʼєднання дослати (call/offer), щойно телефон збере свої адреси
    const offer = sdp(b.offer);
    if (!offer && b.pre !== true) return json({ error: 'offer' }, 400);
    // У другого гроза — не дзвонимо (без call стара Звонилка скаже «Сейчас не получается»)
    const storm = await stormOf(env.DB, other(side));
    if (storm) return json({ storm });
    const cur = await liveCall(env, notify);
    // Подзвонили одночасно — беремо дзвінок другого: цей телефон відповідає, а не дзвонить
    if (cur?.state === 'ring' && cur.by === other(side)) return json({ incoming: callView(cur, side) });
    if (cur?.state === 'live') return json({ busy: true, call: callView(cur, side) });
    const now = Date.now();
    const doc = { id: now, by: side, at: now, state: 'ring', offer, audio: !!b.audio };
    await putDoc(env.DB, 'call', doc);
    const reaches = await hasPush(env.DB, other(side));
    if (reaches) notify.send(other(side), callNote(side, doc.audio, doc.id));
    return json({ call: callView(doc, side), reaches });
  }
  const cur = await liveCall(env, notify);
  const mine = cur && cur.id === Number(b.id) && cur.state !== 'end';
  // Обрав гру посеред розмови — покликати другого. Номер дзвінка не потрібен: лише в живий, той, що йде
  if (m === 'POST' && path === 'call/game') {
    if (!CALL_GAMES[b.game] || cur?.state !== 'live') return json({ ok: false });
    await putLiveCall(env.DB, { ...cur, game: { by: side, key: b.game, at: Date.now() } });
    return json({ ok: true });
  }
  if (m === 'POST' && path === 'call/offer') {
    const offer = sdp(b.offer);
    if (!offer) return json({ error: 'offer' }, 400);
    if (!mine || cur.state !== 'ring' || cur.by !== side) return json({ ok: false });
    // Лише поки дзвонить: відхилений щойно дзвінок не оживає
    await env.DB.prepare("UPDATE docs SET v = json_set(v, '$.offer', ?), updated = ? WHERE k = 'call' "
      + "AND json_extract(v, '$.state') = 'ring' AND json_extract(v, '$.id') = ?").bind(offer, Date.now(), cur.id).run();
    return json({ ok: true });
  }
  if (m === 'POST' && path === 'call/answer') {
    const answer = sdp(b.answer);
    if (!mine || cur.state !== 'ring' || cur.by === side || !cur.offer || !answer) return json({ call: callView(cur, side), late: true });
    const now = Date.now();
    const doc = { ...cur, state: 'live', answer, liveAt: now, beatAt: now };
    delete doc.offer;
    await putDoc(env.DB, 'call', doc);
    return json({ call: callView(doc, side) });
  }
  // Зв'язок обірвався (інша мережа, Wi-Fi → мобільний): той, хто дзвонив, шле новий опис зʼєднання, другий — відповідь.
  // n — номер спроби, щоб стара відповідь не лягла на новий опис
  if (m === 'POST' && path === 'call/restart') {
    const offer = sdp(b.offer);
    const n = Number(b.n);
    if (!mine || cur.state !== 'live' || cur.by !== side || !offer || !(n > 0)) return json({ ok: false });
    // tcp — той, хто дзвонив, пішов лише через ретранслятор по TCP (443): другий робить так само
    await putLiveCall(env.DB, { ...cur, reoffer: { n, sdp: offer, tcp: b.tcp === true }, reanswer: null, beatAt: Date.now() });
    return json({ ok: true });
  }
  // Мережа змінилась у того, кому дзвонили: новий обмін починає той, хто дзвонив, — сказати йому одразу
  if (m === 'POST' && path === 'call/kick') {
    if (!mine || cur.state !== 'live' || cur.by === side) return json({ ok: false });
    await putLiveCall(env.DB, { ...cur, kick: Date.now() });
    return json({ ok: true });
  }
  if (m === 'POST' && path === 'call/reanswer') {
    const answer = sdp(b.answer);
    const n = Number(b.n);
    if (!mine || cur.state !== 'live' || cur.by === side || !answer || cur.reoffer?.n !== n) return json({ ok: false });
    await putLiveCall(env.DB, { ...cur, reanswer: { n, sdp: answer }, beatAt: Date.now() });
    return json({ ok: true });
  }
  if (m === 'POST' && path === 'call/beat') {
    // Лише в живий дзвінок: щойно покладений (другий телефон уже записав end) не оживає
    if (mine && cur.state === 'live') {
      const now = Date.now();
      await env.DB.prepare("UPDATE docs SET v = json_set(v, '$.beatAt', ?), updated = ? WHERE k = 'call' "
        + "AND json_extract(v, '$.state') = 'live' AND json_extract(v, '$.id') = ?").bind(now, now, cur.id).run();
    }
    return json({ ok: !!mine });
  }
  if (m === 'POST' && path === 'call/end') {
    if (!mine) return json({ call: callView(cur, side) });
    const reason = ['hangup', 'decline', 'cancel', 'timeout', 'lost', 'fail'].includes(b.reason) ? b.reason : 'hangup';
    return json({ call: callView(await finishCall(env, cur, reason, notify, Number(b.dur)), side) });
  }
  return json({ error: 'not found' }, 404);
}

async function checkinSeen(req, db, side) {
  const b = await readJson(req);
  const k = `checkin:${other(side)}`;
  const doc = await getDoc(db, k);
  if (!doc?.at || doc.at !== Number(b.at) || doc.seen === doc.at) return json({ ok: true });
  await putDoc(db, k, { ...doc, seen: doc.at });
  return json({ ok: true });
}

async function checkinAsk(req, db, side, notify) {
  const now = Date.now();
  const reaches = await hasPush(db, other(side));
  const prev = await getDoc(db, `checkin-ask:${side}`);
  if (prev?.at && now - prev.at < ASK_GAP) return json({ reaches, sent: false, again: true });
  const token = [...crypto.getRandomValues(new Uint8Array(18))].map((x) => x.toString(16).padStart(2, '0')).join('');
  await putDoc(db, `checkin-ask:${side}`, { at: now, token });
  await addMark(db, side, 'ask', now);
  if (reaches) notify.send(other(side), askNote(side, token, new URL(req.url).origin));
  return json({ reaches, sent: reaches && notify.on });
}

// Токен разовий і живе добу; відмітка — від того, кого питали
async function checkinOk(req, env, ctx, info) {
  const b = await readJson(req);
  const token = String(b.token || '');
  if (!/^[0-9a-f]{36}$/.test(token)) throw fail(400, 'token');
  for (const asker of SIDES) {
    const ask = await getDoc(env.DB, `checkin-ask:${asker}`);
    if (ask?.token !== token || Date.now() - ask.at > CHECKIN_MAX_AGE) continue;
    await putDoc(env.DB, `checkin-ask:${asker}`, { at: ask.at });
    const side = other(asker);
    info.side = side;
    info.path = 'checkin';
    return saveCheckin(env.DB, side, Date.now(), null, pusher(req, env, ctx));
  }
  throw fail(404, 'token');
}

// «Место»: doc place:<side> — роздача місця на час (dev/docs/place-share-plan.md). Місце — лише «e1.» (сервер
// координат не бачить), без push і без boot. Стоп — запис зі stopped (мітка updated міняється → у другого картка йде).
// sos — роздачу ввімкнув сигнал «Нужна помощь»: без окремого push (досить SOS), «Отбой» її зупиняє
const PLACE_MINS = [15, 60, 180, 480];
const PLACE_DEV = /^[a-z0-9]{8,32}$/;
const placeLive = (p, now = Date.now()) => !!p && !p.stopped && now < p.until;
const placeView = (p, now = Date.now()) => (placeLive(p, now)
  ? { started: p.started, until: p.until, dev: p.dev, by: p.by || null, loc: p.loc || null, at: p.at || null, sos: p.sos || null } : null);
function placeNote(from, mins) {
  const span = mins < 60 ? `${mins} мин` : `${mins / 60} ч`;
  return { title: '📍 Место', body: `${sender(from, 'Он делится', 'Она делится')} местом на ${span}. Открой Радовалку`, tag: 'place', go: 'letter' };
}

// «🌸 Цикл»: один doc на пару, весь стан зашифрований ключем пари (e1.…) — сервер бачить лише рядок і rev.
// Відмічати можуть обоє: запис зі старим rev — 409, телефон перечитує й повторює свою зміну
const CYCLE_MAX = 60_000;
// Формат стану: старий телефон при записі викинув би нові поля (обильність, нові стани) за всі дні — 426, хай оновиться
const CYCLE_SCHEMA = 3;
async function cycleRoute(req, db, side, notify) {
  const m = req.method;
  const cur = await getDoc(db, 'cycle');
  if (m === 'GET') return json({ data: cur?.data || null, rev: cur?.rev || 0, by: cur?.by || null });
  if (m === 'PUT') {
    const b = await readJson(req, CYCLE_MAX + 1024);
    const data = String(b.data || '');
    if (!data.startsWith('e1.') || data.length > CYCLE_MAX) throw fail(400, 'data');
    if (Number(b.schema || 1) < CYCLE_SCHEMA) throw fail(426, 'update');
    if (Number(b.rev || 0) !== (cur?.rev || 0)) throw fail(409, 'rev');
    const rev = Math.max(Date.now(), (cur?.rev || 0) + 1);
    await putDoc(db, 'cycle', { data, rev, by: side });
    // Push — лише на «началось», коли телефон сам попросив (у неї ввімкнені підказки йому). Текст нейтральний:
    // його видно на екрані блокування, і він іде через сервіс push — про цикл у ньому ні слова
    if (b.note === 'start') notify.send(other(side), { title: '🌸 Радовалка', body: 'Загляни, там кое-что для тебя', tag: 'cycle', go: 'cycle' });
    return json({ rev });
  }
  throw fail(405, 'method');
}

// «Скрыть от него / от неё»: самопочуття й замітки окремих днів — окремий запис кожної сторони, сервер віддає його
// лише власникові. Зашифровано тим самим ключем пари: це сховано в застосунку, а не секрет від власника сервера
async function cycleOwnRoute(req, db, side) {
  const key = `cycle-own:${side}`;
  const cur = await getDoc(db, key);
  if (req.method === 'GET') return json({ data: cur?.data || null, rev: cur?.rev || 0 });
  if (req.method === 'PUT') {
    const b = await readJson(req, CYCLE_MAX + 1024);
    const data = String(b.data || '');
    if (!data.startsWith('e1.') || data.length > CYCLE_MAX) throw fail(400, 'data');
    if (Number(b.rev || 0) !== (cur?.rev || 0)) throw fail(409, 'rev');
    const rev = Math.max(Date.now(), (cur?.rev || 0) + 1);
    await putDoc(db, key, { data, rev });
    return json({ rev });
  }
  throw fail(405, 'method');
}

async function placeRoute(req, db, side, notify) {
  const m = req.method;
  const key = `place:${side}`;
  const now = Date.now();
  if (m === 'GET') {
    const [mine, theirs] = await Promise.all([getDoc(db, key), getDoc(db, `place:${other(side)}`)]);
    return json({ mine: placeView(mine, now), theirs: placeView(theirs, now) });
  }
  if (m === 'POST') {
    const b = await readJson(req);
    const mins = Number(b.mins);
    if (!PLACE_MINS.includes(mins)) throw fail(400, 'mins');
    if (!PLACE_DEV.test(String(b.dev || ''))) throw fail(400, 'dev');
    const sos = CID.test(String(b.sos || '')) ? b.sos : null;
    const p = { started: now, until: now + mins * 60_000, mins, dev: b.dev, by: null, loc: null, at: null, stopped: null, sos };
    await putDoc(db, key, p);
    return json({ place: placeView(p, now) }, 201);
  }
  const cur = await getDoc(db, key);
  if (m === 'PUT') {
    const b = await readJson(req);
    // Стоп, вийшов строк чи це вже інша роздача — той, хто шле, зупиняється
    if (!placeLive(cur, now) || Number(b.started) !== cur.started) throw fail(409, 'stopped');
    const loc = String(b.loc || '');
    if (!loc.startsWith('e1.') || loc.length > 600) throw fail(400, 'loc');
    const first = !cur.at;
    await putDoc(db, key, { ...cur, loc, at: now, by: b.by === 'dialer' ? 'dialer' : 'app' });
    // Push — з першою точкою (роздача справді пішла), без координат
    if (first && !cur.sos) notify.send(other(side), placeNote(side, cur.mins));
    return json({ until: cur.until });
  }
  if (m === 'DELETE') {
    if (cur && !cur.stopped) await putDoc(db, key, { ...cur, loc: null, at: null, stopped: now });
    return json({ ok: true });
  }
  throw fail(405, 'method');
}

// «Нужна помощь»: doc sos:<side> — останній сигнал цієї половини; голос — рядок imgs sos-<side>.
// Сигнал іде одразу, місце й голос доганяють окремими запитами. Координати — лише тут, не в push і не в boot
const sosAudioName = (side) => `sos-${side}`;

async function sosWipe(db, side) {
  await db.prepare('DELETE FROM imgs WHERE name = ?').bind(sosAudioName(side)).run();
}

// Що віддаємо телефону: свіже (до доби), без даних голосу — лише чи він є
function sosView(s, now = Date.now()) {
  if (!s || now - s.at > SOS_MAX_AGE) return null;
  const { id, at, created, lat, lon, acc, loc, locAt, audio, audioType, seen, ok } = s;
  return { id, at, created, lat: lat ?? null, lon: lon ?? null, acc: acc ?? null, loc: loc || null, locAt: locAt || null, audio: !!audio, audioType: audioType || null, seen: seen || null, ok: ok || null };
}

async function sosRoute(req, db, side, path, notify) {
  const m = req.method;
  const key = `sos:${side}`;
  const theirKey = `sos:${other(side)}`;
  if (m === 'GET' && path === 'sos') {
    const [mine, theirs] = await Promise.all([getDoc(db, key), getDoc(db, theirKey)]);
    return json({ mine: sosView(mine), theirs: sosView(theirs), reaches: await hasPush(db, other(side)) });
  }
  const now = Date.now();
  if (m === 'POST' && path === 'sos') {
    const b = await readJson(req);
    const id = String(b.id || '');
    if (!CID.test(id)) throw fail(400, 'id');
    const prev = await getDoc(db, key);
    const reaches = await hasPush(db, other(side));
    // Повтор із черги без зв'язку — той самий сигнал, другого push не треба
    if (prev?.id === id) return json({ sos: sosView(prev, now), reaches, again: true });
    const at = Math.min(now, Number(b.at) || now);
    if (at < now - SOS_MAX_AGE) throw fail(400, 'old');
    await sosWipe(db, side);
    const s = { id, at, created: now };
    await putDoc(db, key, s);
    notify.send(other(side), sosNote(side, at, now));
    return json({ sos: sosView(s, now), reaches }, 201);
  }
  const mm = path.match(/^sos\/([a-z0-9]{16,32})(?:\/(seen|ok|audio))?$/);
  if (!mm) throw fail(404, 'not found');
  const [, id, act] = mm;
  // Голос другого — звичайним запитом із ключем, без кешу (у телефоні не лишається)
  if (m === 'GET' && act === 'audio') {
    const s = await getDoc(db, theirKey);
    if (!s || s.id !== id || !s.audio) throw fail(404, 'not found');
    const row = await db.prepare('SELECT type, data FROM imgs WHERE name = ?').bind(sosAudioName(other(side))).first();
    if (!row) throw fail(404, 'not found');
    const bin = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
    return new Response(bin, { headers: { 'content-type': row.type, 'cache-control': 'no-store' } });
  }
  // «Вижу» — тисне той, кому прийшов сигнал
  if (m === 'POST' && act === 'seen') {
    const s = await getDoc(db, theirKey);
    if (!s || s.id !== id) throw fail(404, 'not found');
    // Патчем, не переписуючи документ: місце в цей момент могло оновитись
    if (!s.seen) {
      await db.prepare("UPDATE docs SET v = json_patch(v, ?), updated = ? WHERE k = ? AND json_extract(v, '$.id') = ?")
        .bind(JSON.stringify({ seen: now }), now, theirKey, id).run();
    }
    return json({ ok: true });
  }
  const s = await getDoc(db, key);
  if (!s || s.id !== id) throw fail(404, 'not found');
  if (s.ok) throw fail(409, 'over');
  // «Отбой: всё хорошо» — місце й голос стираємо одразу
  if (m === 'POST' && act === 'ok') {
    await sosWipe(db, side);
    await putDoc(db, key, { id: s.id, at: s.at, created: s.created, seen: s.seen || null, ok: now });
    // Місце, яке ввімкнув цей сигнал, — теж стоп (Звонилка дізнається за хвилину й згасне)
    const pl = await getDoc(db, `place:${side}`);
    if (pl?.sos === id && placeLive(pl, now)) await putDoc(db, `place:${side}`, { ...pl, loc: null, at: null, stopped: now });
    notify.send(other(side), sosOkNote(side));
    return json({ ok: true });
  }
  if (m === 'PUT' && !act) {
    const b = await readJson(req, MAX_AUDIO_B64 + 4096);
    if (b.audio) {
      const type = String(b.audio.type || '');
      const data = String(b.audio.data || '');
      if (!SOS_AUDIO.test(type)) throw fail(415, 'type');
      if (!data || data.length > MAX_AUDIO_B64 || !/^[A-Za-z0-9+/]+=*$/.test(data)) throw fail(413, 'size');
      await db.prepare('INSERT INTO imgs (name, type, data, updated) VALUES (?, ?, ?, ?) '
        + 'ON CONFLICT (name) DO UPDATE SET type = excluded.type, data = excluded.data, updated = excluded.updated')
        .bind(sosAudioName(side), type, data, now).run();
      await putDoc(db, key, { ...s, audio: true, audioType: type });
      notify.send(other(side), sosVoiceNote(side));
      return json({ ok: true });
    }
    // Місце оновлюється, поки відкрита шторка (до раза на 30 с): дописуємо патчем у той самий сигнал,
    // не переписуючи документ, — інакше одночасне «Вижу» другого могло б загубитись. locAt — коли оновили
    const patchLoc = (fields) => db.prepare("UPDATE docs SET v = json_patch(v, ?), updated = ? WHERE k = ? AND json_extract(v, '$.id') = ? AND json_extract(v, '$.ok') IS NULL")
      .bind(JSON.stringify({ ...fields, locAt: now }), now, key, s.id).run();
    // Зашифроване місце (loc: «e1.…») — сервер не знає координат, лише зберігає
    if (typeof b.loc === 'string' && SEALED.test(b.loc)) {
      await patchLoc({ loc: clip(b.loc, 2000) });
      return json({ ok: true });
    }
    const lat = Number(b.lat);
    const lon = Number(b.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw fail(400, 'coords');
    const acc = Number.isFinite(Number(b.acc)) ? Math.round(Number(b.acc)) : null;
    await patchLoc({ lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6, acc });
    return json({ ok: true });
  }
  throw fail(404, 'not found');
}

// Сигнал старший за добу — прибрати разом із місцем і голосом
// Місце в базі: D1 безкоштовно — 500 МБ на базу. Дані зайняли понад PHOTO_KEEP ліміту — стираємо найстаріші фото
// з переписки (лише картинки мемчиків m-*: улюбленці, хотілки, решта imgs і гифки-посилання не чіпаються), рівно
// стільки, щоб повернутися під поріг. Рахуємо самі дані, не розмір файлу: звільнене SQLite не віддає, а бере знову,
// тож за розміром файлу cron стирав би щоночі ще. DB_LIMIT_BYTES — інший ліміт (тест)
const DB_LIMIT = 500 * 1024 * 1024;
const PHOTO_KEEP = 0.7;
const liveBytes = (db) => db.prepare('SELECT (SELECT IFNULL(SUM(LENGTH(data)), 0) FROM imgs)'
  + ' + (SELECT IFNULL(SUM(LENGTH(v)), 0) FROM docs)'
  + ' + (SELECT IFNULL(SUM(LENGTH(text) + IFNULL(LENGTH(quote), 0) + IFNULL(LENGTH(reply), 0) + IFNULL(LENGTH(gift), 0)), 0) FROM letters) AS n').first('n');
async function photoCleanup(env, now = Date.now()) {
  const db = env.DB;
  const limit = Number(env.DB_LIMIT_BYTES) || DB_LIMIT;
  let over = (await liveBytes(db)) - limit * PHOTO_KEEP;
  let gone = 0;
  while (over > 0) {
    const { results } = await db.prepare('SELECT m.id, m.img, LENGTH(i.data) AS n FROM memes m JOIN imgs i ON i.name = m.img '
      + "WHERE m.img LIKE 'm-%' ORDER BY m.created ASC LIMIT 50").all();
    if (!results.length) break;
    const pick = [];
    for (const r of results) {
      if (over <= 0) break;
      pick.push(r);
      over -= r.n;
    }
    await db.batch(pick.flatMap((r) => [
      db.prepare('DELETE FROM imgs WHERE name = ?').bind(r.img),
      db.prepare("UPDATE memes SET img = '', gone = ? WHERE id = ?").bind(now, r.id),
    ]));
    gone += pick.length;
  }
  if (gone) console.log('photoCleanup', { gone });
  return gone;
}

// Файли в R2 понад FILES_LIMIT: стираємо найстаріші, сам рядок лишається з позначкою gone.
// Рахуємо все в R2 — і файли переписки (f-), і вкладення листів у конверт (l-). Стираємо спершу файли переписки,
// коли їх уже нема — вкладення відкритих листів; вкладення ще не відкритого листа не стираємо ніколи
const LETTER_FILES = "FROM letters WHERE media IS NOT NULL AND json_extract(media, '$.s') IS NOT NULL "
  + "AND json_extract(media, '$.gone') IS NULL";
async function fileCleanup(env, now = Date.now()) {
  const db = env.DB;
  if (!env.FILES) return 0;
  const live = "FROM memes WHERE file IS NOT NULL AND gone IS NULL";
  let over = (await db.prepare(`SELECT IFNULL(SUM(json_extract(file, '$.s')), 0) AS n ${live}`).first('n'))
    + (await db.prepare(`SELECT IFNULL(SUM(json_extract(media, '$.s')), 0) AS n ${LETTER_FILES}`).first('n'))
    - (Number(env.FILES_LIMIT_BYTES) || FILES_LIMIT);
  let gone = 0;
  const sweep = async (list, drop) => {
    while (over > 0) {
      const { results } = await list();
      if (!results.length) return;
      const pick = [];
      for (const r of results) {
        if (over <= 0) break;
        pick.push(r);
        over -= r.n;
      }
      await drop(pick);
      gone += pick.length;
    }
  };
  await sweep(() => db.prepare(`SELECT id, json_extract(file, '$.s') AS n ${live} ORDER BY created ASC LIMIT 50`).all(), async (pick) => {
    await env.FILES.delete(pick.map((r) => `f-${r.id}`));
    await db.batch(pick.map((r) => db.prepare('UPDATE memes SET gone = ? WHERE id = ?').bind(now, r.id)));
  });
  await sweep(() => db.prepare(`SELECT id, json_extract(media, '$.s') AS n ${LETTER_FILES} AND opened IS NOT NULL ORDER BY created ASC LIMIT 50`).all(), async (pick) => {
    await env.FILES.delete(pick.flatMap((r) => lkeys(r.id)));
    await db.batch(pick.map((r) => db.prepare("UPDATE letters SET media = json_set(media, '$.gone', ?) WHERE id = ?").bind(now, r.id)));
  });
  if (gone) console.log('fileCleanup', { gone });
  return gone;
}

// Лист у конверті читається один раз — вкладення відкритого листа більше ніде не показується.
// Через ATTACH_KEEP_MS після відкриття байти стираємо (рядок лишається з позначкою gone)
const ATTACH_KEEP_MS = 30 * DAY_MS;
async function openedAttachCleanup(env, now = Date.now()) {
  if (!env.FILES) return 0;
  const db = env.DB;
  const { results } = await db.prepare(`SELECT id ${LETTER_FILES} AND opened IS NOT NULL AND opened < ? LIMIT 150`).bind(now - ATTACH_KEEP_MS).all();
  if (!results.length) return 0;
  await env.FILES.delete(results.flatMap((r) => lkeys(r.id)));
  await db.batch(results.map((r) => db.prepare("UPDATE letters SET media = json_set(media, '$.gone', ?) WHERE id = ?").bind(now, r.id)));
  console.log('openedAttachCleanup', { gone: results.length });
  return results.length;
}

// Файли в R2 без свого рядка (скинули базу, обірвалось між «поклали файл» і «записали лист») — не рахуються
// в межу й інакше лежали б вічно. Раз на добу: старші за добу (щойно покладений ще може чекати свій рядок)
const R2_KEY = /^([fl])-([a-z0-9]{16,32})(-\d)?$/;
async function orphanFiles(env, now = Date.now()) {
  if (!env.FILES?.list) return 0;
  const db = env.DB;
  const live = async (table, ids) => {
    const cond = table === 'memes' ? 'file IS NOT NULL AND gone IS NULL' : "media IS NOT NULL AND json_extract(media, '$.gone') IS NULL";
    const out = new Set();
    for (let i = 0; i < ids.length; i += 90) {
      const part = ids.slice(i, i + 90);
      const { results } = await db.prepare(`SELECT id FROM ${table} WHERE ${cond} AND id IN (${part.map(() => '?').join(', ')})`).bind(...part).all();
      results.forEach((r) => out.add(r.id));
    }
    return out;
  };
  let cursor;
  let gone = 0;
  do {
    const page = await env.FILES.list({ cursor, limit: 500 });
    const old = page.objects.filter((o) => R2_KEY.test(o.key) && now - new Date(o.uploaded).getTime() > DAY_MS);
    const idOf = (k) => k.slice(2).replace(/-\d$/, '');
    const ids = (p) => old.filter((o) => o.key[0] === p).map((o) => idOf(o.key));
    const [chat, mail] = await Promise.all([live('memes', ids('f')), live('letters', ids('l'))]);
    const dead = old.filter((o) => !(o.key[0] === 'f' ? chat : mail).has(idOf(o.key))).map((o) => o.key);
    if (dead.length) await env.FILES.delete(dead);
    gone += dead.length;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  if (gone) console.log('orphanFiles', { gone });
  return gone;
}

// «⚙️ Техническое»: частини переписки, які можна стерти вручну. Один опис — і для підрахунку, і для видалення,
// тож «буде видалено N» у підтвердженні збігається з тим, що стреться. Альбоми (не m-) і вкладення листів не чіпаємо
const TECH_PARTS = {
  photo: { from: "FROM memes m JOIN imgs i ON i.name = m.img WHERE m.img LIKE 'm-%'", size: 'LENGTH(i.data)' },
  file: { from: "FROM memes m WHERE m.file IS NOT NULL AND m.gone IS NULL AND json_extract(m.file, '$.v') IS NULL", size: "json_extract(m.file, '$.s')" },
  voice: { from: "FROM memes m WHERE m.file IS NOT NULL AND m.gone IS NULL AND json_extract(m.file, '$.v') = 1", size: "json_extract(m.file, '$.s')" },
};
const TECH_CLEAN = { media: ['photo', 'file'], voice: ['voice'] };
// Лише з цього списку — помилка телефона не зможе попросити «стерти все»
const TECH_DAYS = [30, 90, 180, 365];
const TECH_CHUNK = 40;
const R2_FREE = 10 * 1024 ** 3;
// Ліміти безкоштовного плану (developers.cloudflare.com, 12.2026); добові скидаються о 00:00 UTC
const PLAN = { requests: 100_000, rowsRead: 5_000_000, rowsWritten: 100_000, r2A: 1_000_000, r2B: 10_000_000, dbMax: 500 * 1024 ** 2 };

const techSum = (db, part, before) => db.prepare(`SELECT COUNT(*) AS n, IFNULL(SUM(${TECH_PARTS[part].size}), 0) AS b ${TECH_PARTS[part].from} AND m.created < ?`)
  .bind(before).first();

async function techRoute(req, env, rest, url) {
  const m = req.method;
  if (m === 'GET' && rest === '') return json(await techStats(env));
  const ask = m === 'GET' ? Object.fromEntries(url.searchParams) : (await readJson(req)) || {};
  const { what } = ask;
  if (what === 'gif') {
    const gif = await env.DB.prepare('SELECT COUNT(*) AS n, IFNULL(SUM(LENGTH(v)), 0) AS b FROM gif_cache').first();
    if (m === 'GET' && rest === '/clean') return json(gif);
    if (m === 'POST' && rest === '/clean') {
      await env.DB.prepare('DELETE FROM gif_cache').run();
      return json({ ...gif, more: false });
    }
  }
  if (!TECH_CLEAN[what]) throw fail(400, 'what');
  const days = Number(ask.days);
  if (!TECH_DAYS.includes(days)) throw fail(400, 'days');
  const before = Date.now() - days * DAY_MS;
  if (m === 'GET' && rest === '/clean') {
    const sums = await Promise.all(TECH_CLEAN[what].map((p) => techSum(env.DB, p, before)));
    return json({ n: sums.reduce((a, s) => a + s.n, 0), b: sums.reduce((a, s) => a + s.b, 0) });
  }
  // Стираємо шматками: безкоштовний план — до 50 запитів до бази за виклик; телефон повторює, поки more
  if (m === 'POST' && rest === '/clean') {
    for (const part of TECH_CLEAN[what]) {
      const done = await techDrop(env, part, before);
      if (done.n) return json({ ...done, more: true });
    }
    return json({ n: 0, b: 0, more: false });
  }
  throw fail(404, 'not found');
}

async function techDrop(env, part, before, now = Date.now()) {
  const db = env.DB;
  const p = TECH_PARTS[part];
  const { results } = await db.prepare(`SELECT m.id, m.img, ${p.size} AS n ${p.from} AND m.created < ? ORDER BY m.created ASC LIMIT ?`)
    .bind(before, TECH_CHUNK).all();
  if (!results.length) return { n: 0, b: 0 };
  if (part === 'photo') {
    await db.batch(results.flatMap((r) => [
      db.prepare('DELETE FROM imgs WHERE name = ?').bind(r.img),
      db.prepare("UPDATE memes SET img = '', gone = ? WHERE id = ?").bind(now, r.id),
    ]));
  } else {
    if (!env.FILES) throw fail(503, 'files');
    await env.FILES.delete(results.map((r) => `f-${r.id}`));
    await db.batch(results.map((r) => db.prepare('UPDATE memes SET gone = ? WHERE id = ?').bind(now, r.id)));
  }
  console.log('techDrop', { part, gone: results.length });
  return { n: results.length, b: results.reduce((a, r) => a + (Number(r.n) || 0), 0) };
}

// Справжній обсяг R2 (зашифровані байти, разом з альбомами) — списком сховища; до 20 сторінок по 1000
async function r2Usage(files) {
  if (!files?.list) return null;
  const out = { chat: 0, letters: 0, albums: 0, other: 0, objects: 0, partial: false };
  let cursor;
  let pages = 0;
  do {
    const page = await files.list({ cursor, limit: 1000 });
    for (const o of page.objects) {
      const k = o.key;
      const group = k.startsWith('f-') ? 'chat' : k.startsWith('l-') ? 'letters' : /^(us|her|his)-photo/.test(k) ? 'albums' : 'other';
      out[group] += Number(o.size) || 0;
      out.objects += 1;
    }
    cursor = page.truncated ? page.cursor : undefined;
    pages += 1;
  } while (cursor && pages < 20);
  out.partial = !!cursor;
  out.total = out.chat + out.letters + out.albums + out.other;
  return out;
}

const dayKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const monthKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 7);
// Лічильник за період (доба чи місяць за UTC): новий період — з нуля. Помилка лічильника не ламає саму дію
async function bumpPeriod(db, k, p, add) {
  try {
    const cur = await getDoc(db, k);
    const next = cur?.p === p ? cur : { p };
    for (const [f, v] of Object.entries(add)) next[f] = (next[f] || 0) + v;
    await putDoc(db, k, next);
  } catch (e) {
    console.log('counter', k, String(e?.message || e));
  }
}
const bumpMonth = (db, k, add) => bumpPeriod(db, k, monthKey(), add);
const countAi = (db, add) => bumpPeriod(db, 'ai-day', dayKey(), add);

// Журнал помилок для «⚙️ Техническое»: 20 останніх; та сама підряд — лічильник, а не новий рядок.
// Не частіше разу на 10 с з одного isolate: коли падає сама база, 500 дає кожен запит — не множимо читання й записи
let errorAt = 0;
async function noteError(env, where, e) {
  const now = Date.now();
  if (now - errorAt < 10_000) return;
  errorAt = now;
  try {
    const msg = String(e?.message || e).replace(/\s+/g, ' ').slice(0, 140);
    const list = (await getDoc(env.DB, 'errors'))?.list || [];
    const top = list[0];
    if (top && top.where === where && top.msg === msg) Object.assign(top, { n: (top.n || 1) + 1, at: now });
    else list.unshift({ at: now, where: String(where).slice(0, 24), msg, n: 1 });
    await putDoc(env.DB, 'errors', { list: list.slice(0, 20) });
  } catch { /* база недоступна — лишається console.error */ }
}

const HEALTH_DOCS = ['cron-at', 'errors', 'ai-day', 'turn:vin', 'turn:vona', 'push-last:vin', 'push-last:vona', 'gif-fail:g', 'gif-fail:k', 'call-web:vin', 'call-web:vona', 'call-log'];
async function techHealth(env, now) {
  const db = env.DB;
  const hour = now - 3600e3;
  const [docs, gif, subs] = await Promise.all([
    db.prepare(`SELECT k, v FROM docs WHERE k IN (${HEALTH_DOCS.map(() => '?').join(', ')})`).bind(...HEALTH_DOCS).all(),
    db.prepare("SELECT (SELECT COUNT(*) FROM gif_cache WHERE k LIKE 'g|%' AND at > ?) AS g, (SELECT COUNT(*) FROM gif_cache WHERE k LIKE 'k|%' AND at > ?) AS k")
      .bind(hour, hour).first(),
    db.prepare('SELECT side, COUNT(*) AS n FROM push GROUP BY side').all(),
  ]);
  const doc = {};
  for (const r of docs.results) { try { doc[r.k] = JSON.parse(r.v); } catch { /* зіпсований — пропускаємо */ } }
  const cur = (d, p) => (d?.p === p ? d : { p });
  return {
    cron: doc['cron-at']?.at || null,
    errors: doc.errors?.list || [],
    ai: { ...cur(doc['ai-day'], dayKey(now)), claudeKey: !!env.ANTHROPIC_KEY },
    turn: { vin: cur(doc['turn:vin'], monthKey(now)), vona: cur(doc['turn:vona'], monthKey(now)), on: !!env.TURN_KEY_ID },
    web: { vin: doc['call-web:vin']?.at || null, vona: doc['call-web:vona']?.at || null },
    calls: doc['call-log']?.list || [],
    push: Object.fromEntries(SIDES.map((s) => [s, { subs: subs.results.find((r) => r.side === s)?.n || 0, last: doc[`push-last:${s}`] || null }])),
    gif: { giphy: gif.g, klipy: gif.k, giphyCap: 100, giphyOn: !!env.GIPHY_KEY, klipyOn: !!env.KLIPY_KEY, fail: { giphy: doc['gif-fail:g'] || null, klipy: doc['gif-fail:k'] || null } },
  };
}

async function techStats(env) {
  const db = env.DB;
  const now = Date.now();
  const far = now + DAY_MS;
  const probe = await db.prepare('SELECT COUNT(*) AS n FROM docs').run().catch(() => null);
  const rows = await db.prepare('SELECT ' + ['docs', 'letters', 'memes', 'imgs', 'marks', 'ideas', 'wishes', 'push', 'duel_moves', 'gif_cache']
    .map((t) => `(SELECT COUNT(*) FROM ${t}) AS ${t}`).join(', ')).first();
  const [photo, file, voice, attach, gif, data, counted, r2, health] = await Promise.all([
    techSum(db, 'photo', far), techSum(db, 'file', far), techSum(db, 'voice', far),
    db.prepare(`SELECT COUNT(*) AS n, IFNULL(SUM(json_extract(media, '$.s')), 0) AS b ${LETTER_FILES}`).first(),
    db.prepare('SELECT COUNT(*) AS n, IFNULL(SUM(LENGTH(v)), 0) AS b FROM gif_cache').first(),
    liveBytes(db), storedFiles(db), r2Usage(env.FILES).catch(() => null), techHealth(env, now),
  ]);
  const quota = async (k, cap) => {
    const q = await getDoc(db, k);
    return q && now - q.from < DAY_MS ? { n: q.n, b: q.b, cap } : { n: 0, b: 0, cap };
  };
  const today = {};
  for (const s of SIDES) today[s] = { files: await quota(`files-day:${s}`, FILES_PER_DAY), voice: await quota(`voice-day:${s}`, VOICE_PER_DAY) };
  const dbLimit = Number(env.DB_LIMIT_BYTES) || DB_LIMIT;
  return {
    at: now,
    db: { size: probe?.meta?.size_after ?? null, data, limit: dbLimit, photoAt: Math.round(dbLimit * PHOTO_KEEP), rows },
    files: { counted, limit: Number(env.FILES_LIMIT_BYTES) || FILES_LIMIT, hard: Number(env.FILES_HARD_BYTES) || FILES_HARD, free: R2_FREE, r2 },
    parts: { photo, file, voice, attach, gif },
    today: { ...today, bytesCap: FILES_BYTES_PER_DAY },
    plan: PLAN,
    days: TECH_DAYS,
    health,
  };
}

async function sosCleanup(db) {
  const now = Date.now();
  for (const side of SIDES) {
    const s = await getDoc(db, `sos:${side}`);
    if (s && now - s.at > SOS_MAX_AGE) {
      await sosWipe(db, side);
      await db.prepare('DELETE FROM docs WHERE k = ?').bind(`sos:${side}`).run();
    }
  }
}

// SOS без «Вижу» й «Отбой»: push другому щохвилини (cron), не довше SOS_REPEAT від сигналу — телефон дзвонить
// і з вимкненим екраном. Коли нагадали востаннє — окремим документом sosping:<сторона>, щоб не переписувати
// сам сигнал (паралельне «Вижу» не загубиться)
const SOS_REPEAT = 30 * 60 * 1000;
async function sosRepeat(env, now = Date.now()) {
  if (!env.VAPID_PRIVATE) return;
  for (const side of SIDES) {
    const s = await getDoc(env.DB, `sos:${side}`);
    const since = s?.created || s?.at;
    if (!s || s.seen || s.ok || now - since > SOS_REPEAT || now - since < 50_000) continue;
    const ping = await getDoc(env.DB, `sosping:${side}`);
    if (ping?.id === s.id && now - ping.at < 50_000) continue;
    await putDoc(env.DB, `sosping:${side}`, { id: s.id, at: now });
    await pushSide(env, other(side), sosNote(side, s.at, now));
  }
}

// Без координат: push видно на заблокованому екрані. Час — коли натиснули (міг дійти із запізненням)
function sosNote(from, at, now) {
  const time = new Intl.DateTimeFormat('ru', { timeZone: STOCK_TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(at));
  const late = now - at > 5 * 60 * 1000;
  return {
    title: '🚨 Нужна помощь',
    body: `${sender(from, 'Он нажал', 'Она нажала')} «Нужна помощь»${late ? ` в ${time}` : ''}. Открой Радовалку`,
    tag: 'sos',
    go: 'letter',
    urgent: true,
  };
}

function sosVoiceNote(from) {
  return { title: '🎙 Голосовое к «Нужна помощь»', body: sender(from, 'Он записал голосовое', 'Она записала голосовое'), tag: 'sos', go: 'letter', urgent: true };
}

function sosOkNote(from) {
  return { title: 'Отбой ❤️', body: sender(from, 'Он нажал «Всё хорошо»', 'Она нажала «Всё хорошо»'), tag: 'sos', go: 'letter' };
}

// Час відмітки — у тексті, якщо вона дійшла із запізненням: давню «всё хорошо» не видаємо за свіжу
function checkinNote(from, at, now, mood, calm = false) {
  const late = now - at > 15 * 60 * 1000;
  const time = new Intl.DateTimeFormat('ru', { timeZone: STOCK_TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(at));
  if (mood === STORM) {
    return {
      title: `⛈️ ${sender(from, 'Он злится', 'Она злится')}`,
      body: `Пока идёт гроза, звонки не пройдут, письма ${sender(from, 'он получит', 'она получит')} после грозы`,
      tag: 'checkin',
      go: 'letter',
    };
  }
  if (calm) {
    return {
      title: '🌤 Гроза прошла',
      body: `${sender(from, 'Он отметился', 'Она отметилась')} 👌${mood ? ` ${mood}` : ''} — можно звонить и писать`,
      tag: 'checkin',
      go: 'letter',
    };
  }
  return {
    title: `${sender(from, 'Он отметился', 'Она отметилась')} 👌`,
    body: (late ? `В ${time}: всё хорошо` : 'Всё хорошо') + (mood ? ` ${mood}` : ''),
    tag: 'checkin',
    go: 'letter',
  };
}

export function loveNoteNote(from) {
  return {
    title: `🥰 ${sender(from, 'Он скучает', 'Она скучает')}`,
    body: `И ${sender(from, 'положил', 'положила')} в букет записку 💌`,
    tag: 'checkin',
    go: 'letter',
  };
}

// «Как ты?»: кнопка в самому сповіщенні відмічає «Я в порядке», не відкриваючи застосунок (Android; на iPhone — тап відкриває)
function askNote(from, token, origin) {
  return {
    title: sender(from, 'Он спрашивает: как ты? 🫶', 'Она спрашивает: как ты? 🫶'),
    body: `Нажми «Я в порядке» — ${sender(from, 'он', 'она')} узнает`,
    tag: 'ask',
    go: 'letter',
    actions: [{ action: 'ok', title: '👌 Я в порядке' }],
    ok: { url: `${origin}/api/checkin-ok`, token },
  };
}

// «🫡 Да, капитан!»: на що саме погодились — у тексті; тап — у чат
// «✊ Спор»: виклик, «твой ход» після розіграного раунду, кінець. Хто переміг — не пишемо: хай побачить розкриття
const cap1 = (x) => x[0].toUpperCase() + x.slice(1);
const BOARD_TITLE = { ttt: ['♂️♀️', 'Крестики-нолики'], c4: ['🔵🔴', 'Четыре в ряд'], bs: ['🚢', 'Морской бой'], db: ['✏️', 'Точки и квадраты'], mm: ['🐾', 'Найди пару'] };
function duelNote(from, what, game, score) {
  const kind = duelKind(game);
  const base = kind === 'rps' ? { tag: 'duel', go: 'duel' } : { tag: `duel-${kind}`, go: `duel:${kind}` };
  const { topic, preset } = game;
  const t = preset === 'free' || SEALED.test(topic) ? '' : `«${topic}»`;
  const stake = preset === 'wish' ? ' на желание' : t ? `: ${t}` : '';
  if (what === 'start') return { ...base, title: '✊ Камень-ножницы', body: `${sender(from, 'Он зовёт сыграть', 'Она зовёт сыграть')}${stake}. Твой ход!` };
  if (what === 'done') return { ...base, title: '🏆 Игра окончена', body: `${t || 'Игра'} — посмотри, кто победил` };
  // Ігри на полі: push на кожен хід
  const [icon, name] = BOARD_TITLE[game.game] || BOARD_TITLE.ttt;
  // Морський бій: ціль — у світі того, кому пишемо: в обох кораблики
  if (what === 'bs-start') return { ...base, title: '🚢 Морской бой', body: `${sender(from, 'Он зовёт сыграть', 'Она зовёт сыграть')}${stake}. Расставь кораблики!` };
  if (what === 'bs-ready') return { ...base, title: '🚢 Морской бой', body: sender(from, 'Он расставил кораблики — стреляй первой!', 'Она расставила кораблики — стреляй первым!') };
  if (what === 'bs-shot') {
    const target = 'твой кораблик';
    const body = !score.hit ? `${sender(from, 'Он промахнулся', 'Она промахнулась')} — твой ход!`
      : score.sunk ? `${sender(from, 'Он потопил', 'Она потопила')} ${target}${score.note ? ` и ${sender(from, 'нашёл', 'нашла')} записку 💌` : ' 💔'} — стреляет ещё`
        : `${sender(from, 'Он попал', 'Она попала')} в ${target} 💥 — стреляет ещё`;
    return { ...base, title: '🚢 Морской бой', body };
  }
  if (what === 'board-start') return { ...base, title: `${icon} ${name}`, body: `${sender(from, 'Он зовёт сыграть', 'Она зовёт сыграть')}${stake}. Твой ход!` };
  if (what === 'board-draw') return { ...base, title: `${icon} Ничья`, body: `${t ? `${t}: ` : ''}${t ? 'н' : 'Н'}овая партия — ты начинаешь!` };
  if (what === 'moved') return { ...base, title: '✊ Камень-ножницы', body: `${sender(from, 'Он уже выбрал', 'Она уже выбрала')} — твой ход!` };
  if (what === 'board-turn') return { ...base, title: `${icon} ${name}`, body: `${t ? `${t}: ` : ''}${t ? 'т' : 'Т'}вой ход!` };
  const s = score.me === score.them ? `пока ${score.me}:${score.them}` : `счёт ${score.them}:${score.me} ${score.them > score.me ? 'в твою пользу' : sender(from, 'в его пользу', 'в её пользу')}`;
  return { ...base, title: '✊ Камень-ножницы', body: `${t ? `${t}: ` : ''}${t ? s : cap1(s)}. Твой ход!` };
}

// «🎁 Желание»: загадали — тому, хто програв; виконано — переможцю
function gwishNote(from, what, src) {
  if (what === 'done' && src === 'dice') return { title: '🎲 Купон использован', body: sender(from, 'Он отметил купон: исполнено ✓', 'Она отметила купон: исполнено ✓'), tag: 'gwish', go: 'letter' };
  if (what === 'made') return { title: '🎁 Желание', body: sender(from, 'Он загадал желание — посмотри', 'Она загадала желание — посмотри'), tag: 'gwish', go: 'letter' };
  return { title: '🎁 Желание исполнено', body: sender(from, 'Он отметил: исполнено ✓', 'Она отметила: исполнено ✓'), tag: 'gwish', go: 'letter' };
}

// «💞 Совпадёт?»: виклик і «відповіді відкрились» (скільки збіглося — не пишемо: хай подивиться сама/сам)
function sameNote(from, what) {
  const base = { tag: 'same', go: 'same', title: '💞 Совпадёт?' };
  if (what === 'start') return { ...base, body: sender(from, 'Он ответил на вопросы — теперь ты. Совпадёт?', 'Она ответила на вопросы — теперь ты. Совпадёт?') };
  return { ...base, body: 'Ответы открылись — посмотри, сколько совпало' };
}
// Відповідь на предʼявлений купон і «сделано, отметь» — без тексту купона
function couponNote(from, what) {
  const base = { tag: 'coupon', go: 'plans' };
  if (what === 'yes') return { ...base, title: '🔥 Купон принят', body: sender(from, 'Он ответил: «Исполню»', 'Она ответила: «Исполню»') };
  if (what === 'meet') return { ...base, title: '📅 Купон — при встрече', body: sender(from, 'Он исполнит, когда увидитесь', 'Она исполнит, когда увидитесь') };
  if (what === 'soon') return { ...base, title: '📅 Купон — на днях', body: sender(from, 'Он исполнит на днях', 'Она исполнит на днях') };
  if (what === 'no') return { ...base, title: '🙈 Не сейчас', body: sender(from, 'Он просит подождать с купоном — через неделю напомним', 'Она просит подождать с купоном — через неделю напомним') };
  return { ...base, title: '💌 Купон исполнен?', body: sender(from, 'Он говорит, что всё сделал. Отметь «Исполнено ✓»', 'Она говорит, что всё сделала. Отметь «Исполнено ✓»') };
}
// «🎲 Кубики»: подарований купон — без тексту граней
function diceClaimNote(from) {
  return { tag: 'gwish', go: 'letter', title: '📩 Купон предъявлен', body: sender(from, 'Он предъявляет тебе купон 😏 Пора исполнять', 'Она предъявляет тебе купон 😏 Пора исполнять') };
}
function diceHaggleNote(from) {
  return { tag: 'gwish', go: 'letter', title: '🎲 Торг по купону', body: sender(from, 'Он перебросил один кубик в твоём купоне — посмотри', 'Она перебросила один кубик в твоём купоне — посмотри') };
}
function dicePickNote(from) {
  return { tag: 'gwish', go: 'letter', title: '🃏 Джокер в купоне', body: sender(from, 'Он выбрал, как именно — посмотри', 'Она выбрала, как именно — посмотри') };
}
// «🎫 Лотерея желаний»: без текстів желаний — їх видно лише в чаті
// Парні реакції: запрошення автору й «Дзынь!» тому, хто поставив
export function pairAskNote(from, glyph) {
  const body = {
    '🥂': sender(from, 'Он поднял бокал за твоё сообщение — чокнись в ответ', 'Она подняла бокал за твоё сообщение — чокнись в ответ'),
    '🍷': sender(from, 'Он поднял бокал вина за твоё сообщение — чокнись в ответ', 'Она подняла бокал вина за твоё сообщение — чокнись в ответ'),
    '☕': sender(from, 'Он зовёт на кофе вдвоём — чокнись чашкой', 'Она зовёт на кофе вдвоём — чокнись чашкой'),
    '🤗': sender(from, 'Он тянется обнять — обними в ответ', 'Она тянется обнять — обними в ответ'),
  }[glyph];
  return { tag: 'pair', go: 'letter', title: `${glyph} Ждёт ответа`, body };
}
export function pairNote(from, glyph) {
  const body = glyph === '🤗' ? sender(from, 'Он обнял тебя в ответ', 'Она обняла тебя в ответ')
    : glyph === '☕' ? sender(from, 'Он чокнулся с тобой чашкой', 'Она чокнулась с тобой чашкой')
      : sender(from, 'Он чокнулся с тобой', 'Она чокнулась с тобой');
  return { tag: 'pair', go: 'letter', title: glyph === '🤗' ? '🤗 Обнимашки!' : `${glyph} Дзынь!`, body };
}
function tarotNote(from, what) {
  if (what === 'new') return { tag: 'tarot', go: 'letter', title: '🔮 Таро', body: sender(from, 'Полина принесла тебе карты от него — вытяни свои', 'Полина принесла тебе карты от неё — вытяни свои') };
  if (what === 'year') return { tag: 'tarot', go: 'letter', title: '🎄 Таро на Новый год', body: sender(from, 'Полина принесла тебе новогодний расклад от него — вытяни три карты', 'Полина принесла тебе новогодний расклад от неё — вытяни три карты') };
  if (what === 'each') return { tag: 'tarot', go: 'letter', title: '🔮 Таро', body: sender(from, 'Полина зовёт гадать друг другу — вытяни карту для него', 'Полина зовёт гадать друг другу — вытяни карту для неё') };
  if (what === 'eachopen') return { tag: 'tarot', go: 'letter', title: '🔮 Карты открыты', body: sender(from, 'Он вытянул карту для тебя — посмотри обе', 'Она вытянула карту для тебя — посмотри обе') };
  if (what === 'open') return { tag: 'tarot', go: 'letter', title: '🔮 Карты открыты', body: sender(from, 'Он открыл все карты — посмотри, что выпало', 'Она открыла все карты — посмотри, что выпало') };
  const say = { yes: '🔮 Сбудется', maybe: '😏 Посмотрим', wow: '🙈 Откуда они знают' }[what] || '';
  return { tag: 'tarot', go: 'letter', title: '🔮 Таро', body: `${sender(from, 'Он ответил', 'Она ответила')}: ${say}` };
}
function safeNote(from, what) {
  if (what === 'new') return { tag: 'safe', go: 'letter', title: '🔐 Сейф', body: sender(from, 'Он спрятал для тебя сейф — подбери код', 'Она спрятала для тебя сейф — подбери код') };
  if (what === 'win') return { tag: 'safe', go: 'letter', title: '🔓 Сейф открыт', body: sender(from, 'Он подобрал код к твоему сейфу', 'Она подобрала код к твоему сейфу') };
  if (what === 'lose') return { tag: 'safe', go: 'letter', title: '🔐 Сейф устоял', body: sender(from, 'Ему не хватило попыток — сейф не открылся', 'Ей не хватило попыток — сейф не открылся') };
  return { tag: 'safe', go: 'letter', title: '🔐 Купон использован', body: sender(from, 'Он отметил купон из сейфа: исполнено ✓', 'Она отметила купон из сейфа: исполнено ✓') };
}
function ticketNote(from, what) {
  if (what === 'new') return { tag: 'ticket', go: 'letter', title: '🎫 Лотерейный билет', body: sender(from, 'Он прислал тебе билет — сотри три клетки и узнай, кому повезло', 'Она прислала тебе билет — сотри три клетки и узнай, кому повезло') };
  if (what === 'counter') return { tag: 'ticket', go: 'letter', title: '🎫 Встречное предложение', body: sender(from, 'Он предлагает свою замену в билете — посмотри', 'Она предлагает свою замену в билете — посмотри') };
  if (what === 'declined') return { tag: 'ticket', go: 'letter', title: '🎫 Билет не подошёл', body: sender(from, 'Он отказался от билета', 'Она отказалась от билета') };
  if (what === 'accepted') return { tag: 'ticket', go: 'letter', title: '🎫 Замена принята', body: sender(from, 'Он согласился — можно стирать', 'Она согласилась — можно стирать') };
  if (what === 'rejected') return { tag: 'ticket', go: 'letter', title: '🎫 Замена не принята', body: sender(from, 'Он не согласился — билет закрыт', 'Она не согласилась — билет закрыт') };
  if (what === 'scratched') return { tag: 'ticket', go: 'letter', title: '🎫 Билет стёрт', body: sender(from, 'Он стёр твой билет — посмотри, кому повезло', 'Она стёрла твой билет — посмотри, кому повезло') };
  return { tag: 'ticket', go: 'letter', title: '🎫 Купон использован', body: sender(from, 'Он отметил купон из билета: исполнено ✓', 'Она отметила купон из билета: исполнено ✓') };
}
function diceNote(from) {
  return { tag: 'gwish', go: 'letter', title: '🎲 Купон на встречу', body: sender(from, 'Он выкинул тебе купон — посмотри', 'Она выкинула тебе купон — посмотри') };
}
// «🍓 Клубничка»: скромно — ні рівня, ні питань у сповіщенні
function berryNote(from, what) {
  const base = { tag: 'berry', go: 'berry', title: '🍓 Клубничка' };
  if (what === 'start') return { ...base, body: sender(from, 'Он ответил на вопросы — теперь ты', 'Она ответила на вопросы — теперь ты') };
  return { ...base, body: 'Счёт открылся — посмотри, кто знает больше' };
}
// «🔥 Совпадёт?» для двох: скромно — ні рівня, ні питань у сповіщенні
function hotNote(from, what) {
  const base = { tag: 'hot', go: 'hot', title: '🔥 Только для вас двоих' };
  if (what === 'start') return { ...base, body: sender(from, 'Он ответил на вопросы — теперь ты', 'Она ответила на вопросы — теперь ты') };
  // Купон — без тексту бажання: сповіщення бачать на заблокованому екрані
  if (what === 'claim') return { tag: 'gwish', go: 'letter', title: '📩 Купон предъявлен', body: sender(from, 'Он предъявляет ваш общий купон 😏 Пора исполнять', 'Она предъявляет ваш общий купон 😏 Пора исполнять') };
  if (what === 'used') return { tag: 'gwish', go: 'letter', title: '🔥 Купон исполнен', body: sender(from, 'Он отметил ваш общий купон — было жарко', 'Она отметила ваш общий купон — было жарко') };
  return { ...base, body: 'Ответы открылись — посмотри, где совпало' };
}

// «Можно попробовать»: пропозиція і «Давай» — без тексту
function offerNote(from, act) {
  if (act === 'yes') return { tag: 'hot-offer', go: 'plans', title: '🔥 Давай!', body: sender(from, 'Он согласен попробовать — купон в «Планах»', 'Она согласна попробовать — купон в «Планах»') };
  return { tag: 'hot-offer', go: 'letter', title: '✨ Попробуем?', body: sender(from, 'Он кое-что предлагает — посмотри в чате', 'Она кое-что предлагает — посмотри в чате') };
}

// «📌 Закреплённое»: doc pin { key: 'l:<id>' | 'm:<id>', by, at } — одне на двох. Саме повідомлення (шифроване) — разом зі стрічкою:
// воно буває давнішим за першу сторінку. Видалене чи ще не видиме цій половині — ніби не закріплене
async function pinRow(db, side, key) {
  const [, kind, id] = /^([lm]):([\w-]{1,64})$/.exec(String(key || '')) || [];
  if (kind === 'm') {
    const [r, cut] = await Promise.all([db.prepare('SELECT * FROM memes WHERE id = ?').bind(id).first(), stormCut(db, side)]);
    return r && (r.src === side || r.created < cut) ? { t: r.created, meme: view(r, side) } : null;
  }
  const r = kind && await db.prepare("SELECT * FROM letters WHERE id = ? AND kind IN ('now', 'morning', 'date') AND at <= ?").bind(id, Date.now()).first();
  return r ? { t: r.at, letter: { id: r.id, mine: r.src === side, kind: r.kind, text: r.text, quote: r.quote || null, reply: r.reply, opened: !!r.opened, media: mediaOf(r) } } : null;
}
async function pinOf(db, side) {
  const p = await getDoc(db, 'pin');
  const row = p?.key ? await pinRow(db, side, p.key) : null;
  return row ? { key: p.key, mine: p.by === side, at: p.at, ...row } : null;
}
async function pinRoute(req, db, side, notify) {
  const b = await readJson(req);
  const cur = await pinOf(db, side);
  if (!b.on) {
    if (cur?.key === b.key) await putDoc(db, 'pin', null);
    return json({ pin: cur?.key === b.key ? null : cur });
  }
  if (!(await pinRow(db, side, b.key))) throw fail(404, 'not found');
  if (cur && cur.key !== b.key && !b.swap) throw fail(409, 'pinned');
  if (cur?.key !== b.key) {
    await putDoc(db, 'pin', { key: b.key, by: side, at: Date.now() });
    notify.send(other(side), { tag: 'pin', go: 'letter', silent: true, title: '📌 Закреплено', body: sender(side, 'Он закрепил сообщение вверху чата', 'Она закрепила сообщение вверху чата') });
  }
  return json({ pin: await pinOf(db, side) });
}

function captainNote(from, quote) {
  return { title: '🫡 Да, капитан!', body: quote ? `На «${quote}»` : sender(from, 'Он согласен', 'Она согласна'), tag: 'captain', go: 'letter' };
}

// Сердечко з листівки «Вместе»: тап — одразу шторка, там воно прилетить
function bellNote(from) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: STOCK_TZ }).format(new Date()));
  const night = h >= 23 || h < 8;
  return { title: '🔔 Звоночек', body: sender(from, 'Он потряс телефон — зовёт тебя, загляни 💛', 'Она потрясла телефон — зовёт тебя, загляни 💕'), tag: 'bell', go: 'letter', buzz: !night };
}
// «🟢 Могу говорить»: не довше за пів доби; { me, them } — до котрої вільні (минуле — 0)
const FREE_MAX_MS = 12 * 3600e3;
// «Была в 14:32»: коли Радовалка другого востаннє була на екрані; on — просто зараз.
// Пишемо не частіше разу на 45 с, тож on — запас у два такі кроки
const HERE_STEP = 45e3;
async function markHere(db, side) {
  const now = Date.now();
  if (now - ((await getDoc(db, `here:${side}`)) || 0) >= HERE_STEP) await putDoc(db, `here:${side}`, now);
}
const hereOf = async (db, side) => hereFrom(await getDoc(db, `here:${other(side)}`));
function hereFrom(doc) {
  const at = doc || 0;
  return { at, on: Date.now() - at < HERE_STEP * 2 };
}
async function freeOf(db, side) {
  return freeFrom(await getDocs(db, SIDES.map((x) => `free:${x}`)), side);
}
function freeFrom(docs, side) {
  const [me, them] = [docs[`free:${side}`], docs[`free:${other(side)}`]];
  const now = Date.now();
  const live = (d) => (d?.until > now ? d.until : 0);
  return { me: live(me), them: live(them) };
}
function freeNote(from, until) {
  const hhmm = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: STOCK_TZ }).format(new Date(until));
  return {
    title: '🟢 Можно звонить', body: sender(from, `Он может говорить до ${hhmm}`, `Она может говорить до ${hhmm}`),
    tag: 'free', go: 'letter', ttl: Math.max(60, Math.round((until - Date.now()) / 1000)),
  };
}
// Видеозвонок: дзвонить і вночі, сповіщення висить і вібрує, як дзвінок; за хвилину вже не будить
function callNote(from, voice, id) {
  return { title: voice ? '📞 Звонок' : '📹 Видеозвонок', body: sender(from, 'Он звонит тебе — ответь 💛', 'Она звонит тебе — ответь 💕'), tag: 'call', go: 'call', urgent: true, ttl: 60, id };
}
function missedCallNote(from, voice = false) {
  return { title: voice ? '📞 Пропущенный звонок' : '📹 Пропущенный видеозвонок', body: sender(from, 'Он звонил тебе', 'Она звонила тебе'), tag: 'call', go: 'letter' };
}
function bellAnswerNote(from, a) {
  return {
    title: a === 'go' ? '🏃 Ответ на звоночек' : '⏳ Ответ на звоночек',
    body: a === 'go' ? sender(from, 'Он уже идёт!', 'Она уже идёт!') : sender(from, 'Он подойдёт чуть позже', 'Она подойдёт чуть позже'),
    tag: 'bell-answer', go: 'letter',
  };
}
function loveNote(from) {
  return { title: '❤️ Люблю тебя!', body: sender(from, 'Он отправил тебе сердечко', 'Она отправила тебе сердечко'), tag: 'heart', go: 'letter' };
}

function heartNote(from) {
  return { title: '💞 Сердечко', body: sender(from, 'Он отправил тебе сердечко с Юпитера', 'Она отправила тебе сердечко с Земли'), tag: 'heart', go: 'together' };
}

// Дата зустрічі: «12 декабря» (дата без часу — рахуємо в UTC, щоб не зсунулась на день)
const meetDay = (d) => new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00Z`));
function meetNote(from, was, now) {
  if (!now) return { title: 'Встреча снята', body: sender(from, 'Он убрал дату встречи', 'Она убрала дату встречи'), tag: 'meet', go: 'together' };
  if (was) return { title: 'Встреча перенесена 💞', body: `${sender(from, 'Он перенёс', 'Она перенесла')} встречу на ${meetDay(now)}`, tag: 'meet', go: 'together' };
  return { title: 'Встреча 💞', body: `${sender(from, 'Он назначил', 'Она назначила')} встречу: ${meetDay(now)}`, tag: 'meet', go: 'together' };
}

// Тап — «Письма», де в надісланих видно ❤️
function likeNote(from, kind) {
  return {
    title: `${sender(from, 'Ему понравилось', 'Ей понравилось')} ❤️`,
    body: kind === 'env' || kind === 'tpl' ? 'твоя записка в конверте' : 'твоё письмо',
    tag: 'like',
    go: 'letter',
  };
}

// as — чим відповіли, якщо не словами: 'gif' | 'photo'
function replyNote(from, on, as) {
  const what = on === 'gif' ? 'на твою гифку' : on === 'photo' ? 'на твоё фото' : on === 'file' ? 'на твой файл' : on === 'voice' ? 'на твоё голосовое' : on === 'circle' ? 'на твой кружочек' : on === 'sticker' ? 'на твою наклейку' : 'на твоё письмо';
  const how = { gif: 'Гифкой', photo: 'Фото', file: 'Файлом', sticker: 'Наклейкой', voice: 'Голосовым', circle: 'Кружочком' }[as];
  return {
    title: `${sender(from, 'Он ответил', 'Она ответила')} 💌`,
    body: how ? `${how} ${what}` : what[0].toUpperCase() + what.slice(1),
    tag: 'reply',
  };
}
// Відповідь новим повідомленням: цитата (до 300 знаків) і на що — для push
const quoteOf = (b) => clip(b.quote, 300) || null;
// «🤫 Тихо»: те саме сповіщення, але без звуку й вібрації
const quoteOn = (b) => (['gif', 'photo', 'file', 'sticker', 'voice', 'circle'].includes(b.on) ? b.on : 'letter');

async function pushRoute(req, env, side, path) {
  const m = req.method;
  if (m === 'GET' && path === 'push-key') return json({ key: vapidPublic(env) });
  const b = await readJson(req);
  const endpoint = String(b.endpoint || '');
  // «Звонилка» отримала сповіщення. shown — Chrome уже показав, вона мовчить
  if (m === 'POST' && path === 'push-got') {
    const n = String(b.n || '');
    await env.DB.prepare("UPDATE notes SET by = 'app' WHERE id = ? AND side = ? AND by IS NULL").bind(n, side).run();
    return json({ shown: (await env.DB.prepare('SELECT by FROM notes WHERE id = ? AND side = ?').bind(n, side).first('by')) === 'web' });
  }
  if (m === 'POST' && path === 'push-seen') { await pushSeen(env, side); return json({ ok: true }); }
  if (m === 'DELETE' && path === 'push') {
    // phone — «Выключить уведомления»: разом із Chrome замовкає й «Звонилка» цього телефона (половина off:…, доки не ввімкнуть знову)
    const phone = b.phone && phoneOf((await env.DB.prepare('SELECT dev FROM push WHERE endpoint = ? AND side = ?').bind(endpoint, side).first()) || {});
    const off = phone ? await env.DB.prepare('UPDATE push SET side = ? WHERE side = ? AND dev = ?').bind(`off:${side}`, side, `app ${phone}`).run() : null;
    await env.DB.prepare('DELETE FROM push WHERE endpoint = ?').bind(endpoint).run();
    return json({ ok: true, app: !!off?.meta?.changes });
  }
  let host = '';
  try {
    const u = new URL(endpoint);
    if (u.protocol === 'https:') host = u.hostname;
  } catch { /* не адреса */ }
  if (!PUSH_HOSTS.test(host)) throw fail(400, 'endpoint');
  if (m === 'PUT' && path === 'push') {
    const p256dh = String(b.keys?.p256dh || '');
    const auth = String(b.keys?.auth || '');
    if (unb64u(p256dh).length !== 65 || unb64u(auth).length !== 16) throw fail(400, 'keys');
    const tz = String(b.tz || '').slice(0, 64) || null;
    const dev = String(b.diag?.dev || '').slice(0, 120) || null;
    // Сповіщення цього телефона вимкнені в «О Радовалке» — «Звонилка» підписується на кожному старті, але мовчить.
    // Chrome знову підписаний — отже, ввімкнули, вертаємо і її
    const off = isApp({ dev }) && !!(await env.DB.prepare('SELECT 1 FROM push WHERE side = ? AND dev = ?').bind(`off:${side}`, dev).first());
    if (!isApp({ dev }) && phoneOf({ dev })) await env.DB.prepare('UPDATE push SET side = ? WHERE side = ? AND dev = ?').bind(side, `off:${side}`, `app ${phoneOf({ dev })}`).run();
    await env.DB.prepare('INSERT INTO push (endpoint, side, p256dh, auth, tz, created, dev, ack) VALUES (?, ?, ?, ?, ?, ?, ?, ?) '
      + 'ON CONFLICT (endpoint) DO UPDATE SET side = excluded.side, p256dh = excluded.p256dh, auth = excluded.auth, tz = excluded.tz, dev = excluded.dev, ack = excluded.ack')
      .bind(endpoint, off ? `off:${side}` : side, p256dh, auth, tz, Date.now(), dev, b.ack ? 1 : null).run();
    // Chrome телефона буває сам губить підписку й робить нову — стара лишалась би й давала зайві сповіщення
    if (phoneOf({ dev })) await env.DB.prepare('DELETE FROM push WHERE side = ? AND dev = ? AND endpoint <> ?').bind(off ? `off:${side}` : side, dev, endpoint).run();
    if (b.diag) await pushLog(env.DB, side, { ep: endpoint.slice(-6), diag: JSON.stringify(b.diag).slice(0, 1500) });
    return json({ ok: true, off, ring: await ringOf(env.DB, side) });
  }
  // Перевірка: лише на цей телефон, і лише якщо він підписаний за цією половиною
  if (m === 'POST' && path === 'push-test') {
    if (!env.VAPID_PRIVATE) throw fail(503, 'nokey');
    const sub = await env.DB.prepare('SELECT * FROM push WHERE endpoint = ? AND side = ?').bind(endpoint, side).first();
    if (!sub) throw fail(404, 'not subscribed');
    const note = { title: 'Радовалка', body: 'Уведомления работают ✓', tag: 'test' };
    // Сповіщення цього телефона показує «Звонилка» — її й перевіряємо
    const app = !isApp(sub) && phoneOf(sub) ? await env.DB.prepare('SELECT * FROM push WHERE side = ? AND dev = ?').bind(side, `app ${phoneOf(sub)}`).first() : null;
    const byApp = app ? await pushOne(env, app, note).catch(() => 0) : 0;
    if (took(byApp)) return json({ status: byApp, app: true });
    return json({ status: await pushOne(env, sub, note) });
  }
  throw fail(404, 'not found');
}

// Дата, година й північ «сьогодні» в поясі отримувача
function localDay(tz, now) {
  let parts;
  try {
    parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(now));
  } catch {
    return localDay(STOCK_TZ, now);
  }
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const offset = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(now / 1000) * 1000;
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, start: Date.UTC(+p.year, +p.month - 1, +p.day) - offset };
}

// Запас: уже ранок у отримувача, а листа на сьогодні (прийшов чи заплановано на сьогодні) нема — найстаріший
// із запасу стає «На утро» зараз, і cronPush нижче сповістить. Лише покладені до сьогоднішньої півночі:
// щойно покладений не піде того ж дня. Відправник не вибрав «с какого дня» — запас на паузі
async function releaseStock(db, now) {
  const { results } = await db.prepare("SELECT DISTINCT src, dst FROM letters WHERE kind = 'stock'").all();
  if (!results.length) return;
  const pets = Object.keys((await getDoc(db, 'mascots')) || {});
  for (const { src, dst } of results) {
    const from = (await getDoc(db, `mine:${src}`))?.stockFrom;
    if (!DATE_FIELD.test(String(from || ''))) continue;
    const tz = await db.prepare('SELECT tz FROM push WHERE side = ? AND tz IS NOT NULL ORDER BY created DESC LIMIT 1').bind(dst).first('tz');
    const day = localDay(tz || STOCK_TZ, now);
    if (day.date < from || day.hour < MORNING_HOUR) continue;
    const today = await db.prepare(
      "SELECT 1 FROM letters WHERE dst = ? AND kind IN ('now', 'morning', 'date') AND at >= ? AND at < ? LIMIT 1",
    ).bind(dst, day.start, day.start + 24 * 3600 * 1000).first();
    if (today) continue;
    const r = await db.prepare(
      "SELECT id, mascot FROM letters WHERE src = ? AND dst = ? AND kind = 'stock' AND created < ? ORDER BY created LIMIT 1",
    ).bind(src, dst, day.start).first();
    if (!r) continue;
    // Без кур'єра конверт стоїть порожній — даємо випадкового
    const pet = pets.includes(r.mascot) ? r.mascot : pets[Math.floor(Math.random() * pets.length)] || null;
    // Умова kind = 'stock' — два накладені запуски не видадуть той самий лист двічі
    await db.prepare("UPDATE letters SET kind = 'morning', at = ?, created = ?, pushed = NULL, mascot = ? WHERE id = ? AND kind = 'stock'")
      .bind(now, now, pet, r.id).run();
  }
}

// Cron раз на 10 хвилин. Вікно в 6 годин: перший запуск не розбудить старими листами
// «К дате» в хотілках: другому (хто дарує) — за 7 і за 2 дні, зранку від 9:00 за Києвом; «куплено» — не нагадуємо.
// Назва зашифрована — у push лише дата й «хотелка к этому дню»
const WISH_REMIND_HOUR = 9;
export async function wishReminders(env) {
  if (!env.VAPID_PRIVATE) return;
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: STOCK_TZ }).format(now));
  if (hour < WISH_REMIND_HOUR) return;
  const today = kyivDay();
  const { results } = await env.DB.prepare(
    "SELECT id, owner, due, reminded FROM wishes WHERE due IS NOT NULL AND due >= ? AND gifted IS NULL AND had IS NULL AND gone IS NULL AND (mark IS NULL OR mark != 'bought')",
  ).bind(today).all();
  for (const w of results) {
    const days = Math.round((Date.parse(`${w.due}T00:00Z`) - Date.parse(`${today}T00:00Z`)) / 864e5);
    const stage = days <= 2 ? 2 : days <= 7 ? 7 : 0;
    if (!stage) continue;
    const done = w.reminded === `${w.due}:2` || w.reminded === `${w.due}:${stage}`;
    if (done) continue;
    // Спершу позначка — два накладені запуски cron не надішлють двічі
    const res = await env.DB.prepare('UPDATE wishes SET reminded = ? WHERE id = ? AND reminded IS ?')
      .bind(`${w.due}:${stage}`, w.id, w.reminded ?? null).run();
    if (res.meta?.changes) await pushSide(env, other(w.owner), wishDueNote(w.owner, w.due, days));
  }
  // Наступного ранку після дати: куплене, але не відмічене «Подарено» — «Вручил? Отметь 🎁» (раз; до 3 днів, якщо cron пропустив)
  const from = new Date(Date.parse(`${today}T00:00Z`) - 3 * 864e5).toISOString().slice(0, 10);
  const { results: after } = await env.DB.prepare(
    "SELECT id, owner, title, due, reminded FROM wishes WHERE due IS NOT NULL AND due < ? AND due >= ? AND gifted IS NULL AND had IS NULL AND mark = 'bought'",
  ).bind(today, from).all();
  for (const w of after) {
    if (w.reminded === `${w.due}:after`) continue;
    const res = await env.DB.prepare('UPDATE wishes SET reminded = ? WHERE id = ? AND reminded IS ?')
      .bind(`${w.due}:after`, w.id, w.reminded ?? null).run();
    if (res.meta?.changes) await pushSide(env, other(w.owner), giftAskNote(w));
  }
  await feastReminders(env, today);
}
// «Вручил? Отметь 🎁» тому, хто дарує; зашифрована назва — без назви
export function giftAskNote(w) {
  const name = SEALED.test(w.title || '') ? '' : w.title;
  const giver = other(w.owner);
  const gave = sender(giver, 'Вручил', 'Вручила');
  return {
    title: name ? `🎁 ${gave} «${name}»?` : `🎁 ${gave} подарок?`,
    body: `${sender(giver, 'Ты купил', 'Ты купила')} ${sender(w.owner, 'его', 'её')} хотелку к ${meetDay(w.due)}. Если уже ${sender(giver, 'подарил', 'подарила')} — отметь «🎁 Подарено», ${sender(w.owner, 'ему', 'ей')} придёт «Сбылось ✨»`,
    tag: `wish-after-${w.id}`, go: `wish:${w.id}`,
  };
}

// За 10 днів до дня народження (з «Вместе») і Нового року — тому, хто дарує: скільки хотілок і скільки «очень хочу».
// Раз на свято: doc remind:<кому>:<що>:<дата>
const FEAST_AHEAD = 10;
const nextOn = (today, mmdd) => {
  const y = Number(today.slice(0, 4));
  const fix = (yy) => (mmdd === '02-29' && new Date(Date.UTC(yy, 1, 29)).getUTCMonth() !== 1 ? `${yy}-02-28` : `${yy}-${mmdd}`);
  return fix(y) >= today ? fix(y) : fix(y + 1);
};
async function feastReminders(env, today) {
  const together = (await getDoc(env.DB, 'together')) || {};
  for (const to of SIDES) {
    const owner = other(to);
    const bday = together[owner === 'vona' ? 'bdayVona' : 'bdayVin'];
    const feasts = [['ny', nextOn(today, '01-01')], ...(DATE_FIELD.test(String(bday || '')) ? [['bday', nextOn(today, bday.slice(5))]] : [])];
    for (const [kind, date] of feasts) {
      const days = Math.round((Date.parse(`${date}T00:00Z`) - Date.parse(`${today}T00:00Z`)) / 864e5);
      if (days < 1 || days > FEAST_AHEAD) continue;
      const key = `remind:${to}:${kind}:${date}`;
      if (await getDoc(env.DB, key)) continue;
      await putDoc(env.DB, key, { at: Date.now() });
      const c = await env.DB.prepare("SELECT count(*) n, sum(hot) hot, sum(CASE WHEN mark = 'bought' THEN 1 ELSE 0 END) bought FROM wishes WHERE owner = ? AND gifted IS NULL AND gone IS NULL AND had IS NULL")
        .bind(owner).first();
      await pushSide(env, to, feastNote(owner, kind, days, c || {}));
    }
  }
}

const daysWord = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'день' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'дня' : 'дней');
function feastNote(owner, kind, days, c) {
  const when = days === 1 ? 'Завтра' : `Через ${days} ${daysWord(days)}`;
  const title = kind === 'ny' ? `🎄 ${when} Новый год` : `🎂 ${when} ${sender(owner, 'его', 'её')} день рождения`;
  const n = Number(c.n) || 0;
  const hot = Number(c.hot) || 0;
  const bought = Number(c.bought) || 0;
  const body = !n ? `${sender(owner, 'У него', 'У неё')} пока нет хотелок — можно спросить, о чём ${sender(owner, 'мечтает', 'мечтает')}`
    : `В ${sender(owner, 'его', 'её')} хотелках: ${n}${hot ? `, из них «очень хочу» — ${hot}` : ''}${bought ? `. Уже куплено: ${bought}` : ''}`;
  return { title, body, tag: `feast-${kind}`, go: 'wish' };
}

// «💭 Намекнуть»: soft — просто нагадати, date — «к дате» підтискає, hot — «очень-очень»
const HINT_TONES = ['soft', 'date', 'hot'];
const HINT_FEASTS = { '12-31': 'Новому году', '01-01': 'Новому году', '02-14': '14 февраля', '03-08': '8 марта',
  '12-06': 'Николаю', '12-25': 'Рождеству', '10-01': 'Дню защитников' };
// «к её дню рождения» / «к 8 марта» / «к 12 апреля» — очима того, хто дарує
function hintDueName(owner, due, together) {
  const md = due.slice(5);
  if (together[owner === 'vona' ? 'bdayVona' : 'bdayVin']?.slice(5) === md) return `к ${sender(owner, 'его', 'её')} дню рождения`;
  if (together[owner === 'vona' ? 'bdayVin' : 'bdayVona']?.slice(5) === md) return 'к твоему дню рождения';
  if (together.since?.slice(5) === md) return 'к годовщине';
  if (HINT_FEASTS[md]) return `к ${HINT_FEASTS[md]}`;
  return `к ${new Date(`${due}T00:00Z`).toLocaleDateString('ru', { day: 'numeric', month: 'long', timeZone: 'UTC' })}`;
}
// Назва зашифрована (e1.…) — сервер її не знає, тоді «одна хотелка» без назви. Уже куплено — тихо і з підморгуванням:
// автор цього не бачить, а дарувальник не має хвилюватись, що щось пропустив
export function hintNote(w, tone, together, today) {
  const o = w.owner;
  const name = SEALED.test(w.title || '') ? '' : w.title;
  const go = `wish:${w.id}`;
  const base = { tag: 'wish-hint', go };
  if (w.mark === 'bought') {
    return { ...base, silent: true, title: '😏 Намёк',
      body: `${sender(o, 'Он намекает', 'Она намекает')} на ${name ? `«${name}»` : 'хотелку'}, а ты уже ${sender(o, 'купила', 'купил')}. Сюрприз в силе 🤫` };
  }
  const days = w.due ? Math.round((Date.parse(`${w.due}T00:00Z`) - Date.parse(`${today}T00:00Z`)) / 864e5) : -1;
  if (tone === 'date' && days >= 0) {
    const when = days === 0 ? 'уже сегодня' : days === 1 ? 'уже завтра' : `через ${days} ${daysWord(days)}`;
    return { ...base, title: '⏳ Время поджимает',
      body: `${name ? `«${name}»` : sender(o, 'Его хотелка', 'Её хотелка')} ждёт ${hintDueName(o, w.due, together)} — ${when} 🎁` };
  }
  if (tone === 'hot') {
    return { ...base, title: '🥺 Очень-очень',
      body: `${sender(o, 'Он', 'Она')} очень-очень хочет ${name ? `«${name}»` : 'одну штуку из своих хотелок'} 🥺` };
  }
  return { ...base, title: '💭 Намёк',
    body: `${sender(o, 'Он тут вспоминал', 'Она тут вспоминала')} ${name ? `про «${name}»` : 'одну свою хотелку'}… 😉` };
}

// Автор відмітив «Уже есть» хотілку, яку другий уже купив: про покупку автор так і не дізнається
export function hadNote(w) {
  const name = SEALED.test(w.title || '') ? '' : w.title;
  const giver = other(w.owner);
  return {
    title: name ? `✓ «${name}» ${sender(w.owner, 'у него', 'у неё')} уже есть` : `✓ ${sender(w.owner, 'У него', 'У неё')} уже есть то, что ты ${sender(giver, 'купил', 'купила')}`,
    body: `${sender(w.owner, 'Он отметил', 'Она отметила')} хотелку «Уже есть». Подарок можно приберечь к другому поводу — о покупке ${sender(w.owner, 'он', 'она')} не узнает 🤫`,
    tag: `wish-had-${w.id}`, go: `wish:${w.id}`,
  };
}

// Новий рік: 31.12 о 23:58 за Києвом (пропустив хвилину — о 23:59) обом push, раз на рік — зі звуком і вночі.
// Бажання загадують подумки на екрані застосунку (js/newyear.js), сюди нічого не приходить
export async function nyCall(env, at) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: STOCK_TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  }).formatToParts(new Date(at)).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  if (p.month !== 12 || p.day !== 31 || p.hour !== 23 || p.minute < 58) return false;
  const key = `ny-call:${p.year}`;
  if (await getDoc(env.DB, key)) return false;
  await putDoc(env.DB, key, { at });
  await Promise.all(SIDES.map((side) => pushSide(env, side, nyCallNote())));
  return true;
}
export const nyCallNote = () => ({
  title: '🕯 Через минуту — Новый год', body: 'Открой Радовалку — загадаем желание под бой часов ✨',
  tag: 'ny-call', go: 'letter', loud: true, ttl: 600,
});

// ── «⏳ Капсула времени»: лист другому, що відкриється 31.12 наступного року о 12:00 за Києвом. Пишуть з 25.12 по 1.01,
// по одному від кожного (можна змінити чи прибрати, поки не відкрився). Це звичайний святковий лист (kind date) з env 'capsule':
// його доставить cronPush; до того другий бачить лише, що лист є, а у відправника його нема в стрічці (висів би вгорі цілий рік)
// «📊 Наш <рік>»: підсумки року історіями (js/recap.js) — лише кількості, тексти запечатані й серверу не видні.
// Рік — той, що закінчується: до 31.12 включно поточний, у січні — минулий. Межі року за Києвом (узимку UTC+2);
// година й день для «полуночника» та «найбалакучішого дня» — теж за зимовим часом: дані року з кінця листопада
const RECAP_TZ_MS = 2 * 3600 * 1000;
export function recapYear(now = Date.now()) {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: STOCK_TZ }).format(new Date(now));
  const y = Number(d.slice(0, 4));
  return d.slice(5, 7) === '01' ? y - 1 : y;
}
export async function recapStats(db, now = Date.now()) {
  const year = recapYear(now);
  const from = Date.UTC(year, 0, 1) - RECAP_TZ_MS;
  const to = Math.min(now, Date.UTC(year + 1, 0, 1) - RECAP_TZ_MS);
  const all = (sql, ...args) => db.prepare(sql).bind(...args).all().then((r) => r.results || []);
  const pair = (rows, key = 'src') => Object.fromEntries(SIDES.map((sd) => [sd, rows.find((r) => r[key] === sd)?.n || 0]));
  // Листи: чат (now), конверти (env), «на ранок» (date) — без заготовок і капсул; ще не показані (at у майбутньому) — не рахуємо
  const LET = "created >= ? AND created < ? AND at <= ? AND kind IN ('now', 'env', 'date') AND env IS NOT 'capsule'";
  const [chat, envs, calls, marks, memes, gifts, tday, top, night, couriers, first] = await Promise.all([
    all(`SELECT src, count(*) n FROM letters WHERE ${LET} AND kind = 'now' GROUP BY src`, from, to, now),
    all(`SELECT count(*) n FROM letters WHERE ${LET} AND kind = 'env'`, from, to, now),
    all("SELECT side, count(*) n, sum(json_extract(mood, '$.dur')) dur, max(json_extract(mood, '$.dur')) top FROM marks WHERE kind = 'call' AND at >= ? AND at < ? AND json_extract(mood, '$.dur') IS NOT NULL GROUP BY side", from, to),
    all("SELECT kind, side, count(*) n FROM marks WHERE kind IN ('heart', 'ok', 'ask') AND at >= ? AND at < ? GROUP BY kind, side", from, to),
    all('SELECT src, count(*) n FROM memes WHERE created >= ? AND created < ? GROUP BY src', from, to),
    all('SELECT count(*) n FROM wishes WHERE gifted >= ? AND gifted < ?', from, to),
    all("SELECT side, json_extract(mood, '$.arc') arc, count(*) n, max(at) last FROM marks WHERE kind = 'tday' AND json_extract(mood, '$.opened') IS NOT NULL AND at >= ? AND at < ? GROUP BY side, arc ORDER BY n DESC, last DESC", from, to),
    all(`SELECT date((created + ${RECAP_TZ_MS}) / 1000, 'unixepoch') d, count(*) n FROM letters WHERE ${LET} AND kind = 'now' GROUP BY d ORDER BY n DESC, d DESC LIMIT 1`, from, to, now),
    all(`SELECT src, count(*) n FROM letters WHERE ${LET} AND kind = 'now' AND CAST(strftime('%H', (created + ${RECAP_TZ_MS}) / 1000, 'unixepoch') AS INTEGER) < 5 GROUP BY src`, from, to, now),
    // Хто з улюбленців приніс більше: листи й фото/гифки разом
    all(`SELECT mascot k, count(*) n FROM (SELECT mascot FROM letters WHERE ${LET} UNION ALL SELECT mascot FROM memes WHERE created >= ? AND created < ?) WHERE mascot IS NOT NULL GROUP BY mascot ORDER BY n DESC`, from, to, now, from, to),
    all("SELECT min(created) n FROM letters WHERE kind IN ('now', 'env', 'date')"),
  ]);
  const kind = (k) => pair(marks.filter((r) => r.kind === k), 'side');
  const card = (sd) => { const r = tday.find((x) => x.side === sd); return r ? { arc: TAROT_ALL[r.arc], n: r.n } : null; };
  return {
    year, first: first[0]?.n || null,
    chat: pair(chat), envelopes: envs[0]?.n || 0,
    calls: { ...pair(calls, 'side'), dur: calls.reduce((a, r) => a + (r.dur || 0), 0), top: Math.max(0, ...calls.map((r) => r.top || 0)) },
    heart: kind('heart'), ok: kind('ok'), ask: kind('ask'),
    memes: pair(memes), gifts: gifts[0]?.n || 0,
    tday: { vin: card('vin'), vona: card('vona') },
    top: top[0] ? { date: top[0].d, n: top[0].n } : null,
    night: pair(night), couriers: couriers.slice(0, 3),
  };
}
const CAPSULE_HOUR_UTC = 10;
export function capsuleWindow(now = Date.now()) {
  const [y, md] = (([d]) => [Number(d.slice(0, 4)), d.slice(5)])([new Intl.DateTimeFormat('en-CA', { timeZone: STOCK_TZ }).format(new Date(now))]);
  if (md >= '12-25') return Date.UTC(y + 1, 11, 31, CAPSULE_HOUR_UTC);
  if (md === '01-01') return Date.UTC(y, 11, 31, CAPSULE_HOUR_UTC);
  return null;
}
async function capsuleRoute(req, env, side, m, notify) {
  const db = env.DB;
  const pending = (who) => db.prepare("SELECT id, text, at, created FROM letters WHERE src = ? AND env = 'capsule' AND kind = 'date' AND at > ? ORDER BY at")
    .bind(who, Date.now()).all().then((r) => r.results);
  const open = capsuleWindow();
  if (m === 'GET') {
    const [mine, theirs] = await Promise.all([pending(side), pending(other(side))]);
    return json({ open, mine: mine.map((r) => ({ id: r.id, text: r.text, at: r.at, created: r.created })), theirs: theirs.map((r) => ({ at: r.at, created: r.created })) });
  }
  if (!open) throw fail(403, 'closed');
  const own = (await pending(side)).find((r) => r.at === open);
  if (m === 'PUT') {
    const b = await readJson(req);
    const text = clip(b.text, MAX_LETTER);
    if (!text) throw fail(400, 'letter');
    if (own) {
      await db.prepare('UPDATE letters SET text = ?, edited = ? WHERE id = ?').bind(text, Date.now(), own.id).run();
      return json({ id: own.id, at: open, created: own.created });
    }
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const now = Date.now();
    await db.prepare("INSERT INTO letters (id, src, dst, kind, env, text, at, created) VALUES (?, ?, ?, 'date', 'capsule', ?, ?, ?)")
      .bind(id, side, other(side), text, open, now).run();
    notify.send(other(side), capsuleNote(side));
    return json({ id, at: open, created: now }, 201);
  }
  if (m === 'DELETE') {
    if (own) await db.prepare('DELETE FROM letters WHERE id = ?').bind(own.id).run();
    return json({ ok: true });
  }
  throw fail(405, 'method');
}
export const capsuleNote = (from) => ({
  title: '⏳ Капсула времени', body: `${sender(from, 'Он положил', 'Она положила')} в неё письмо тебе — откроется через год. Можно положить и своё`,
  tag: 'capsule', go: 'capsule',
});
export const capsuleOpenNote = (from) => ({
  title: '⏳ Капсула времени открылась', body: `Письмо, которое ${sender(from, 'он написал', 'она написала')} тебе год назад 💌`, tag: 'letter', go: 'letter',
});

function giftedNote(from) {
  return { title: 'Сбылось ✨', body: sender(from, 'Он подарил то, что ты хотела', 'Она подарила то, что ты хотел'), tag: 'wish-gifted', go: 'wish' };
}

function wishDueNote(owner, due, days) {
  const when = days === 0 ? 'Сегодня' : days === 1 ? 'Завтра' : `Через ${days} ${days < 5 ? 'дня' : 'дней'}`;
  return {
    title: `🎁 ${when} — ${meetDay(due)}`,
    body: `${sender(owner, 'У него', 'У неё')} хотелка к этому дню. Подарок уже есть? Если купили — отметь «куплено»`,
    tag: `wish-due-${due}`, go: 'wish',
  };
}

async function cronPush(env) {
  if (!env.VAPID_PRIVATE) return;
  await ensureSchema(env.DB);
  const now = Date.now();
  const { results } = await env.DB.prepare(
    "SELECT id, src, dst, kind, env, mascot, quiet FROM letters WHERE kind IN ('morning', 'date') AND pushed IS NULL AND at <= ? AND at > ?",
  ).bind(now, now - 6 * 3600 * 1000).all();
  if (!results.length) return;
  const mascots = (await getDoc(env.DB, 'mascots')) || {};
  for (const r of results) {
    // Спершу позначка — щоб два накладені запуски cron не надіслали двічі
    const res = await env.DB.prepare('UPDATE letters SET pushed = ? WHERE id = ? AND pushed IS NULL').bind(now, r.id).run();
    // Тихий лист — позначка є, а push нема
    if (res.meta?.changes && !r.quiet) await pushSide(env, r.dst, r.env === 'capsule' ? capsuleOpenNote(r.src) : letterNote(r.kind, mascots[r.mascot]));
  }
}
