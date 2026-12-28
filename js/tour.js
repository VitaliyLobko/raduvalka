// Знайомство від улюбленців. Перший день — тур: вітання, доступи одним тапом і головне на «Письмах».
// Далі щодня один «секретик» (раз на добу за Києвом, не в день туру): улюбленець вибовкує фішку й підсвічує, де вона.
// Розказані збираються в меню «Секретики питомцев». Ролі: push — собака-листоноша, memes — кіт, aside — лінива кішка.
// Тексти без роду читача; рід другого — з who(). Про сюрпризи лише натякаємо; сезони, свята, Луну й «Её фото» не чіпаємо
import { mascotImg, petName, petFor, petSrc, firstPose, petsReady } from './icons.js';
import { h, reduceMotion, toast } from './ui.js';
import { DATA, who } from './data.js';
import { turnOn, pushState, testPush, disablePush } from './push.js';
import { applyTheme } from './theme.js';

const KEY = 'radovalka:toured';
const DAY_KEY = 'radovalka:toured-day';
const SECRETS_KEY = 'radovalka:secrets';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date());
const her = () => DATA.side !== 'vin';
// «у него» / «у неё», «его» / «её» — про другого
const gen = () => (her() ? 'него' : 'неё');
const pet = (role) => petName(petFor(role)) || '';

// sel — що підсвітити (перше видиме зі списку); без sel або коли цілі нема — картка посередині.
// side — лише для цієї половини; perms — крок дозволів; pose — пози за змістом кроку (перша, що є в улюбленця).
// Тур — лише головне; решта фішок — у секретиках
const STEPS = [
  {
    who: 'push',
    text: () => `Привет! Я ${pet('push')}, ношу письма. ${pet('memes')} носит фото и гифки, ${pet('aside')} в основном лежит.\n\nПокажем, что тут где. Это быстрее, чем я бегу к миске.`,
  },
  {
    who: 'memes',
    perms: true,
    pose: ['look', 'wide'],
    text: 'Сначала три разрешения. Нажми «Разрешить», и телефон спросит по очереди:',
  },
  {
    sel: '.feed-row.is-sealed, .feed-row.is-theirs, .feed-box .mk-wait, .feed-box',
    who: 'push',
    pose: ['tilt', 'nose'],
    text: () => (document.querySelector('.feed-row.is-sealed')
      ? 'Это ваш чат. Новое письмо приходит конвертом, а я стучу уведомлением.\n\nТап по конверту, и оно откроется.'
      : 'Это ваш чат, новое внизу.\n\nСмахни сообщение вправо, чтобы ответить. Тап по цитате вернёт к тому сообщению.'),
  },
  {
    sel: '.checkin-row, .top-ok',
    who: 'push',
    pose: ['sun', 'grin'],
    text: () => `«Я в порядке»: один тап, и ${who().partner} узнает, что всё хорошо. Подержи 👌, чтобы добавить настроение. ❤️ рядом скажет «Люблю тебя».\n\n«💬 Как ты?» спрашивает в ответ, тоже одним тапом.`,
  },
  {
    sel: '.sos-slider, .top-sos',
    who: 'aside',
    pose: ['hunt', 'peek'],
    text: () => `Красная кнопка — на крайний случай. Проведи кружок вправо, и у ${gen()} громко зазвонит даже без звука, с местом на карте и голосовым.\n\nРади такого я даже встану.`,
  },
  {
    sel: '.cbar-row, .cbar',
    who: 'memes',
    pose: ['tux', 'cool'],
    text: 'Здесь пишут. В «＋» фото, гифки, голос, файлы, письмо ко времени и игры. Держи 🎤 и говори — получится голосовое.\n\nНад строкой видно, кто понесёт. Смахни мордочку, чтобы выбрать другого.',
  },
  {
    sel: '.tab[data-tab=envelopes]',
    who: 'aside',
    pose: ['sleepy'],
    text: 'Конверты «Открой, когда…»: тяжёлый день, скучаешь, не спится. Открывай подходящий, внутри записка.\n\n«Не спится» мой любимый. Я его не открываю, я сразу сплю.',
  },
  {
    sel: '.tab[data-tab=plans]',
    who: 'memes',
    pose: ['shades', 'smug'],
    text: () => `Планы: листай идеи, ❤️ или ✕. Совпало у обоих — значит, идёте.\n\nНаверху «Вместе»: сколько дней до встречи. Сердечко можно донести пальцем до ${her() ? 'его' : 'её'} планеты.`,
  },
  {
    sel: '.tab[data-tab=wish]',
    who: 'push',
    pose: ['blep', 'teeth'],
    text: () => `Хотелки: пиши, чего хочется, и подглядывай, что хочется ${who().toWhom}.\n\nОтметки «присмотрено» и «куплено» видишь только ты.`,
  },
  {
    sel: '#about-btn',
    who: 'aside',
    pose: ['peek', 'bowl'],
    text: 'Тап по «Радовалка» открывает меню: оформление, звуки, шрифт писем, фото и песни.\n\nА ещё каждый день кто-то из нас выболтает по секретику, они собираются там же. Рассказала бы всё сразу, но лень.',
  },
];

// Секретики: по одному в день, у порядку (і «Ещё секретик» — наступний одразу). Перший вільний — той, що ще не
// розказано (лічильник на телефоні). Спершу — головне, що не ввійшло в тур
const SECRETS = [
  { who: 'memes', sel: '.feed-row:not(.is-sealed), .feed-box', text: 'Подержи палец на сообщении, и появятся реакции. У каждой своя анимация.\n\nТолько 🤮 мне не ставь, я ранимый.' },
  { who: 'push', text: () => `🔔 Звоночек: потряси телефон, и у ${gen()} он забьётся сердцем и зазвенит. В ответ можно нажать «Иду!» или «Чуть позже».` },
  { who: 'memes', sel: '.feed-box', text: 'Смахни сообщение вправо, чтобы ответить на него. Тап по цитате вернёт к тому сообщению. Я тоже всё смахиваю, но со стола.' },
  { who: 'push', sel: '.cbar-act, .cbar-row', text: 'Голосовое: держи 🎤 и говори, отпустишь — уйдёт. Потяни вверх — замок, можно не держать. Влево — отмена. Лаять в микрофон тоже можно, проверено.' },
  { who: 'push', sel: '.cbar-act, .cbar-row', text: 'Не хочется будить? Удержи стрелку «Отправить», и появится «🤫 Отправить тихо»: письмо придёт без уведомления и просто подождёт в чате, пока его откроют. Я ночью тоже хожу на цыпочках.' },
  { who: 'push', side: 'vona', sel: '#about-btn', text: 'В меню, в «Фото и песни», есть альбом «Его фото». Положи туда его снимки, и когда поставишь 🛡️ на его письмо, он появится прямо в щите.' },
  { who: 'memes', sel: '.cbar-row', text: 'Не знаешь, что написать? В «Написать…» есть «✨ Помочь»: выбери повод и настроение, и будут варианты. Я бы и сам помог, но у меня лапки.' },
  { who: 'push', text: 'Раз в пару дней на экран прилетит печенька 🥠. Коснись, и она разломится. Что внутри, не скажу: я её не ела. Честно. Почти.' },
  { who: 'aside', text: 'На фоне есть созвездие Стрельца. Тапни по нему. Что будет — не скажу: объяснять лень, а смотреть интересно.' },
  { who: 'push', text: () => `Стрела Стрельца долетает: раз в минуту она улетает за край экрана и прилетает в небо к ${DATA.side === 'vin' ? 'ней' : 'нему'}. Я пробовала поймать. Не догнала.` },
  { who: 'aside', text: () => `${DATA.side === 'vin' ? '' : 'В ночной теме на небе есть Луна. '}Тапни по Луне: она живая и умеет подмигивать. Тапнешь сразу ещё раз — из-за неё выглянет кто-то из нас. Ночью Луна спит, так что тихонько.` },
  { who: 'aside', text: 'В ночи настоящих звездопадов, например Персеиды в августе и Геминиды в декабре, у нас на небе тоже звездопад. Загадывай желание. Я уже загадала: миску побольше.' },
  { who: 'aside', side: 'vona', text: '31 октября загляни на наше небо: тыква в листьях что-то задумала, а в сумерках кто-то летает. Тапни по небу и узнаешь. Я, если что, под одеялом.' },
  { who: 'memes', sel: '.cbar-row', text: '«＋» → 🎲 Игры: крестики, «Четыре в ряд», морской бой, «Найди пару» с нами на карточках. Играть можно на желание или на посуду. Я за посуду, мне всё равно не мыть.' },
  { who: 'push', text: 'В морском бое в кораблик можно спрятать записку. Её прочитают, только когда потопят. Топить корабли ради записки — это романтично, я считаю.' },
  { who: 'aside', text: 'В «Играх» есть дверь «Для двоих» 🔒. Мы туда не заходим, мы воспитанные. Но слышали, как там бросают кубики, а потом дарят друг другу купоны на встречу. Купоны лежат в «Наших планах». Больше ничего не скажем 🙈' },
  { who: 'memes', sel: '.cbar-row', text: 'В смайлах 😊 есть вкладка с нами 🐾: можно отправить в чат наклейку кого-то из нас. Выбирай меня, у меня лучший профиль.' },
  { who: 'push', sel: '.cbar-row', text: 'Фото перед отправкой можно украсить: подпись, наклейки, рамка-сердце или щит, полароид, карандаш. А 💧 замажет то, что видеть не надо. Например, мою миску.' },
  { who: 'memes', sel: '.cbar-row', text: 'Гифки ищутся своими словами, по-русски: «обнимаю», «скучаю по тебе», «я злой кот». Последнее, кстати, про меня есть.' },
  { who: 'push', sel: '.cbar-row', text: '«＋» → Праздник: золотой конверт, хлопушки, конфетти, и приносим его мы все вместе. Я в колпаке. Не смейся.' },
  { who: 'aside', sel: '.cbar-row', text: '«＋» → Позже: письмо придёт в нужный день и час. Можно написать сейчас, а отправить утром. Утром я сплю, но письмо донесут.' },
  { who: 'aside', sel: '.cbar-row', text: 'В письмо в конверт или праздничное кладётся 🎵 Музыка: голосом, ссылкой или песней с телефона, а всего до 6 фото, гифок и песен. Откроют письмо — песня заиграет сама. Под колыбельную я бы и в конверт залезла.' },
  { who: 'memes', sel: '.feed-box', text: 'Своё письмо в конверте или праздничное можно поправить, пока его не открыли: под ним в чате «Поправить». У праздничного там же переносится время, а «Посмотреть» покажет, как оно откроется. Я тоже всегда проверяю, как выгляжу.' },
  { who: 'memes', text: () => `В реакциях есть группа «Про нас»: 🪐 Юпитер, 🏹 стрела Стрельца, 🌌 «Вселенная нас любит». Для 🌌 положи ваши фото в меню → «Фото и песни» → «Наши фото».` },
  { who: 'push', text: 'Среди реакций есть 🫡 «Да, капитан!». На сообщение падает пиратская треуголка. Я её ношу по выходным.' },
  { who: 'aside', sel: '.tab[data-tab=envelopes]', text: () => `Конверт оказался пустым? ${who().partner === 'он' ? 'Он' : 'Она'} узнает и допишет. А под конвертом есть «перечитать», там все старые записки. Я их перечитываю. Перед сном. Вместо сна.` },
  { who: 'memes', sel: '.tab[data-tab=plans]', text: 'В «Планах» у идеи три ответа: ❤️, ✕ и ⏳ «потом». Отложенные лежат внизу и ждут. Я тоже всё откладываю, это называется мудрость.' },
  { who: 'push', sel: '.tab[data-tab=plans]', text: '🎰 «Наугад» в «Планах»: один зовёт крутить, второй жмёт «Готов», и барабан выбирает из ваших общих тем. Что выпало, то и решено. Спорить с барабаном бесполезно, я пробовала.' },
  { who: 'aside', sel: '.tab[data-tab=plans]', text: 'В «Планах» есть кнопка 🍓. Что она делает, узнаешь, если нажать. Я отвернусь. Я и так всё время отвёрнута, я сплю.' },
  { who: 'memes', sel: '.tab[data-tab=wish]', text: 'Вставь в «Хотелки» ссылку из магазина и нажми «✨ Заполнить»: название, цена и фото встанут сами. А «К дате» подскажет, к какому празднику.' },
  { who: 'push', sel: '#about-btn', text: 'Меню → «Письма» → шрифт: Почерк, Открытка, Мягкий, Книжный. Там же «Открывать письма сразу», если конверты долго открывать. Мне не долго, я зубами.' },
  { who: 'aside', sel: '#about-btn', text: 'Меню → «Звуки» → «Мой инструмент»: у каждого свой, письмо звучит инструментом того, кто прислал. Мой инструмент — храп.' },
  { who: 'memes', sel: '#about-btn', text: () => `В «Оформлении» есть кнопка для розыгрыша. Нажмёшь, и ${who().partner} очень удивится. Подробностей не будет, я в этом не участвую. Наверное.` },
  { who: 'push', sel: '#about-btn', text: 'В «Оформлении» тему можно сделать «По времени»: ночная включится на закате и выключится на рассвете. Как я: на закате лаю, на рассвете тоже.' },
  { who: 'aside', text: 'Наклони телефон: фон уходит в глубину. Если укачивает, в меню → «Оформление» есть «Движение фона». Меня укачивает от любого движения.' },
  { who: 'push', text: 'Позвали звоночком? Ответь «🏃 Иду!» или «⏳ Чуть позже», ответ прилетит обратно. А с 23 до 8 звоночек только тихо стучит, чтобы никого не разбудить. Даже меня.' },
  { who: 'memes', sel: '#about-btn', text: 'Меню → «Замок»: PIN или отпечаток при входе. «Нужна помощь» работает и с замка. Я за безопасность, особенно моей миски.' },
  { who: 'push', text: 'Фото из любой галереи можно отправить сюда через «Поделиться» → «Радовалка». Сразу откроется редактор. Я бы поделилась и сосиской, но не делюсь.' },
  { who: 'memes', sel: '.feed-box', text: 'Тап по дате в чате («Вчера», «12 ноября») сворачивает весь день. А ⋯ рядом с «Письма» очистит чат, только у тебя, и вернёт обратно. Порядок я люблю.' },
  { who: 'aside', sel: '#about-btn', text: 'Меню → «Фото и песни» → 🎵 Плейлист: все песни из ваших писем, можно слушать подряд. Под них отлично лежится.' },
  { who: 'push', sel: '.feed-box', text: 'Голосовое можно слушать на скорости 1×–2×. На 2× я звучу как щенок. Не проверяй.' },
  { who: 'memes', text: 'Нет связи? Радовалка покажет последнее и сама отправит, когда связь появится. А всё, что вы пишете, зашифровано: видите только вы двое. Даже я не читаю. Ну, почти не читаю.' },
  { who: 'push', sel: '.chat-head-acts', text: 'Над чатом золотой блок: 📞 звонок голосом и 📹 видеозвонок. Если уведомления включены, звонок дойдёт, даже когда Радовалка закрыта. Я трубку не беру, у меня лапы мокрые.' },
  { who: 'memes', sel: '.chat-free-btn', text: () => `Можно поболтать? Нажми стрелку рядом с кнопками звонка и выбери «Могу говорить»: на 15 минут, полчаса, час или до нужного времени. У ${gen()} кнопки звонка станут зелёными. Я всегда могу говорить, просто меня никто не слушает.` },
  { who: 'aside', text: 'В видеозвонке своё окошко можно тапнуть, и оно станет крупнее. А ещё его можно утащить в любой угол, там оно и останется. Я тоже так: где легла, там и лежу.' },
  { who: 'push', text: 'В звонке есть кнопка «Голос»: Бурундук, Великан, Робот и Инопланетянин, собеседник слышит сразу. Я пробовала говорить Великаном. Вышло как обычно.' },
  { who: 'aside', sel: '#about-btn', text: 'Меню → «Звуки» → «Мелодия звонка»: шесть мотивов, играет, когда звонят тебе. Я бы выбрала колыбельную. Чтобы не просыпаться.' },
  { who: 'memes', sel: '#about-btn', text: 'Буквы мелковаты? Меню → «Письма» → «Размер букв». Я читаю только крупно. И только про еду.' },
  { who: 'push', sel: '#about-btn', text: 'Меню → «Защита» → «Проверить «Нужна помощь»»: разреши место и микрофон заранее, тогда в трудную минуту телефон ничего не спросит. Пусть не пригодится. Я посторожу.' },
  { who: 'aside', text: 'Секретики кончились. Дальше сами. Мы рядом: носим письма. И спим.' },
];

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* приватне вікно */ } },
};
const toured = () => store.get(KEY) === '1';
const mine = (s) => !s.side || s.side === DATA.side;
const readSecrets = () => { try { return JSON.parse(store.get(SECRETS_KEY)) || { n: 0, day: '' }; } catch { return { n: 0, day: '' }; } };

export function maybeTour() {
  if (!toured()) startTour();
}

const visible = (el) => {
  if (!el || el.closest('[hidden]')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};
// Варіанти через кому — за пріоритетом, а не за порядком у документі (обгортка інакше завжди перша)
const find = (sel) => {
  if (!sel) return null;
  for (const one of sel.split(',')) {
    // У чаті свіже — внизу: беремо останній видимий, інакше тур прокрутив би стрічку до найстаршого
    const el = [...document.querySelectorAll(one)].findLast(visible);
    if (el) return el;
  }
  return null;
};

// Крок дозволів: сповіщення, місце (для «Нужна помощь»), мікрофон — одним тапом, кожен зі своєю галочкою
const PERMS = [
  ['push', '🔔', 'уведомления — чтобы письмо, ход в игре и звоночек не прошли мимо'],
  ['geo', '📍', 'место — только для «Нужна помощь», в обычные дни никто не смотрит'],
  ['mic', '🎙', 'микрофон — для голосовых'],
];
async function granted(kind) {
  // Дозволу мало: потрібна підписка на цьому телефоні (після перевстановлення дозвіл лишається, а підписки нема)
  if (kind === 'push') return (await pushState()) === 'on';
  try { return (await navigator.permissions.query({ name: kind === 'geo' ? 'geolocation' : 'microphone' })).state === 'granted'; } catch { return false; }
}
async function ask(kind) {
  if (kind === 'push') {
    // iPhone дає сповіщення лише застосунку з екрана «Домой» — у Safari їх нема зовсім: кажемо, що зробити
    if (!('Notification' in window)) {
      toast(/iPhone|iPad/.test(navigator.userAgent) ? 'На iPhone уведомления работают, когда Радовалка на экране «Домой»: «Поделиться» → «На экран «Домой»», и открыть оттуда' : 'Этот браузер не умеет уведомления — открой Радовалку в Chrome');
      return false;
    }
    return turnOn();
  }
  if (kind === 'geo') {
    return new Promise((done) => {
      if (!navigator.geolocation) { done(false); return; }
      navigator.geolocation.getCurrentPosition(() => done(true), () => done(false), { timeout: 20000, maximumAge: 600000 });
    });
  }
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    return true;
  } catch { return false; }
}
function permsBlock(onDone) {
  const rows = PERMS.map(([kind, icon, label]) => {
    const mark = h('span', { class: 'tour-perm-mark', 'aria-hidden': 'true' }, '○');
    const li = h('li', { class: 'tour-perm' }, mark, h('span', {}, `${icon} ${label}`));
    granted(kind).then((ok) => { if (ok) { mark.textContent = '✓'; li.classList.add('is-ok'); } });
    return { kind, mark, li };
  });
  const run = async () => {
    // Дозвіл на сповіщення — прямо з тапу, до будь-якого запиту в мережу: iPhone інакше вікна не покаже, Android — покаже тихо.
    // Підписка (ключ із сервера) — уже після, дозвіл тоді вже є
    const pr = rows.find((r) => r.kind === 'push');
    const pre = pr && !pr.li.classList.contains('is-ok') && 'Notification' in window && Notification.permission === 'default' ? Notification.requestPermission() : null;
    if (pre) { pr.mark.textContent = '…'; await pre.catch(() => {}); }
    // Далі по черзі: сповіщення (підписка), місце, мікрофон
    for (const r of rows) {
      if (r.li.classList.contains('is-ok')) continue;
      r.mark.textContent = '…';
      const ok = await ask(r.kind);
      r.mark.textContent = ok ? '✓' : '✕';
      r.li.classList.toggle('is-ok', ok);
      r.li.classList.toggle('is-no', !ok);
    }
    // Сповіщення ввімкнулись — одразу справжнє пробне: прийшло на телефон, значить, працює
    if (pr?.li.classList.contains('is-ok')) testPush().then(() => toast('🔔 Сейчас придёт проверочное уведомление — значит, всё работает')).catch(() => {});
    if (rows.some((r) => !r.li.classList.contains('is-ok'))) toast('Не всё разрешено — включить можно потом в настройках телефона');
    onDone();
  };
  return { list: h('ul', { class: 'tour-perms' }, ...rows.map((r) => r.li)), run };
}

// Спільний шар: підсвітка цілі й картка з улюбленцем. steps — список кроків; secret — режим секретика;
// more — «Ещё секретик» (наступний одразу), коли є що розказати
function overlay(steps, { secret = false, more = null, onFinish = () => {}, solo = false } = {}) {
  let i = -1;
  const hole = h('div', { class: 'tour-hole', 'aria-hidden': 'true' });
  const petEl = h('span', { class: 'mascot tour-pet', 'aria-hidden': 'true' });
  const say = h('div', { class: 'bubble tour-say', 'aria-live': 'polite' });
  // Лічильник «3 из 10» — коротший за ряд крапок і не переноситься на 360 px
  const dots = h('span', { class: 'tour-dots tour-count', 'aria-live': 'polite' });
  // Обробник — властивістю onclick (go ставить свій на кожен крок, а крок дозволів — «Разрешить»)
  const next = h('button', { type: 'button', class: 'btn btn-primary tour-next' }, 'Дальше');
  const skip = h('button', {
    type: 'button', class: 'btn tour-skip',
    onclick: () => (!secret ? finish() : more ? finish(more) : finish(openSecrets)),
  }, !secret ? 'Пропустить' : more ? 'Ещё секретик' : 'Все секретики');
  // Слоган — лише на першому кроці туру
  const slogan = h('p', { class: 'tour-slogan', hidden: true }, 'Радовалка — любовь в каждом пикселе!');
  // solo — разова підказка (новорічна): без «Ещё секретик»
  if (solo) skip.hidden = true;
  const card = h('div', { class: 'tour-card' }, slogan, h('div', { class: 'tour-talk' }, petEl, say), h('div', { class: 'tour-foot' }, skip, dots, next));
  // Шар ловить усі дотики: під час туру нічого під ним не натискається
  const root = h('div', { class: 'tour', role: 'dialog', 'aria-modal': 'true', 'aria-label': secret ? 'Секретик от питомца' : 'Знакомство с Радовалкой' }, hole, card);
  const onKey = (e) => { if (e.key === 'Escape') finish(); };
  const onResize = () => place(find(steps[i]?.sel));

  function finish(then) {
    document.removeEventListener('keydown', onKey);
    removeEventListener('resize', onResize);
    root.remove();
    onFinish();
    then?.();
  }

  function place(el) {
    if (!el) {
      // Без цілі — уся сторінка під завісою, картка посередині
      Object.assign(hole.style, { top: '50%', left: '50%', width: '0px', height: '0px' });
      card.classList.add('is-center');
      card.style.top = '';
      card.style.bottom = '';
      return;
    }
    card.classList.remove('is-center');
    const r = el.getBoundingClientRect();
    const pad = 8;
    // Висока ціль (довга стрічка) — підсвічуємо лише верх, щоб картці лишилось місце
    const hgt = Math.min(r.height, innerHeight * 0.4);
    // Віконце не виходить за край екрана — крайня марка внизу праворуч інакше обрізалась би
    const top = Math.max(4, r.top - pad);
    const left = Math.max(4, r.left - pad);
    const right = Math.min(innerWidth - 4, r.right + pad);
    const bottom = Math.min(innerHeight - 4, r.top + hgt + pad);
    Object.assign(hole.style, { top: `${top}px`, left: `${left}px`, width: `${right - left}px`, height: `${bottom - top}px` });
    const below = r.top + hgt / 2 < innerHeight / 2;
    card.style.top = below ? `${r.top + hgt + pad + 14}px` : '';
    card.style.bottom = below ? '' : `${innerHeight - r.top + pad + 14}px`;
  }

  function go(n) {
    if (n >= steps.length) { finish(); return; }
    i = n;
    const s = steps[i];
    const el = find(s.sel);
    // Нижнє меню нерухоме; решту (і шапку — вона їде разом зі сторінкою) — у середину екрана
    if (el && !el.closest('.tabs')) el.scrollIntoView({ block: 'center' });
    place(el);
    const key = petFor(s.who);
    const name = petName(key);
    const last = i === steps.length - 1;
    // Перший і останній крок туру — своя поза туру (tour), а нема — святкова; інакше — поза за змістом кроку.
    // Докачується у фоні — поки її нема (новий телефон), головна, яка є з першого екрана
    const want = [...(!secret && (last || i === 0) ? ['tour', 'festive'] : []), ...(s.pose || [])];
    const pose = key && want.length ? firstPose(key, ...want) : 'main';
    petEl.innerHTML = key ? mascotImg(key, petSrc(key, pose) ? pose : 'main') : '';
    // Поза ще не готова (екран не чекає улюбленців) — головна, а щойно готові — та, що треба, якщо крок той самий
    const shown = petEl.firstElementChild;
    if (key && !petSrc(key, pose)) petsReady().then(() => { if (shown?.isConnected && petSrc(key, pose)) petEl.innerHTML = mascotImg(key, pose); });
    petEl.hidden = !key;
    const text = typeof s.text === 'function' ? s.text() : s.text;
    say.replaceChildren(...String(text).split('\n\n').map((para, k) => h('p', {}, ...[k === 0 && name ? h('b', {}, `${name}: `) : null, para].filter(Boolean))));
    slogan.hidden = secret || i !== 0;
    next.textContent = s.later || (secret ? 'Понятно 🐾' : last ? 'Начнём 💜' : 'Дальше');
    next.onclick = () => go(i + 1);
    // acts — кнопки «зробити зараз» прямо в картці: закривають її й відкривають потрібне вікно
    if (s.acts?.length) say.append(h('div', { class: 'tour-acts' }, ...s.acts.map((a) => h('button', { type: 'button', class: 'btn btn-primary', onclick: () => finish(a.run) }, a.label))));
    if (s.perms) {
      const { list, run } = permsBlock(() => { next.textContent = 'Дальше'; next.disabled = false; next.onclick = () => go(i + 1); });
      say.append(list);
      next.textContent = 'Разрешить 🐾';
      next.onclick = () => { next.disabled = true; run(); };
    }
    // Улюбленці говорять по черзі з різних боків — і щоразу заново «застрибують»
    card.classList.toggle('is-right', i % 2 === 1);
    petEl.classList.remove('is-hop');
    void petEl.offsetWidth;
    petEl.classList.add('is-hop');
    dots.textContent = secret ? '' : `${i + 1} из ${steps.length}`;
    next.focus({ preventScroll: true });
  }

  document.body.append(root);
  document.addEventListener('keydown', onKey);
  addEventListener('resize', onResize);
  go(0);
}

// Перший день наново (репетиція): листівка, тур, секретики, оформлення й підказки, підписка на push.
// Ключ, секрет, ПІН, чернетки й черга лишаються; дозволи браузера застосунок скинути не може — лише налаштування сайту
const FIRST_DAY = ['welcomed', 'toured', 'toured-day', 'secrets', 'season', 'theme', 'letter-font', 'text-size', 'emoji-kind', 'sticker-pet',
  'recent-stickers', 'recent-colors', 'push-ask', 'push-off', 'mood-tip', 'voice-hint', 'checkin-folded', 'auto-open', 'sound-off', 'still'];
export async function forgetFirstDay() {
  // Не довше 3 с: без сервіс-воркера (чи звʼязку) відписка може не відповісти зовсім — тур однаково спитає
  try { await Promise.race([disablePush(), new Promise((ok) => { setTimeout(ok, 3000); })]); } catch { /* так само */ }
  for (const k of FIRST_DAY) { try { localStorage.removeItem(`radovalka:${k}`); } catch { /* приватне вікно */ } }
}

// У неї — «По сезону» й світла тема, якщо на цьому пристрої ще нічого не обрано (далі міняє в «Оформлении»). Стару «Весну»,
// яку сама Радовалка ставила до зими 2026, один раз міняємо на «По сезону». Не лише в
// перший день: його телефон, де тур давно пройдено, у її половині показує те саме, що й у неї
export function firstDayLook() {
  if (!her()) return;
  try {
    const was = localStorage.getItem('radovalka:season');
    if (!was || (was === 'spring' && !localStorage.getItem('radovalka:season-auto'))) localStorage.setItem('radovalka:season', 'auto');
    localStorage.setItem('radovalka:season-auto', '1');
    if (!localStorage.getItem('radovalka:theme')) localStorage.setItem('radovalka:theme', 'light');
  } catch { /* приватне вікно */ }
  applyTheme();
}

export function startTour() {
  if (document.querySelector('.tour')) return;
  firstDayLook();
  overlay(STEPS.filter(mine), {
    onFinish: () => {
      store.set(KEY, '1');
      // У день туру секретиків не буде — перший завтра
      if (!store.get(DAY_KEY)) store.set(DAY_KEY, today());
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      // Чат — знову на свіжому
      const box = document.querySelector('.feed-box');
      box?.scrollTo({ top: box.scrollHeight, behavior: reduceMotion ? 'auto' : 'smooth' });
    },
  });
}

// Секретик дня: лише після туру, не в його день, раз на добу, коли на екрані нічого не відкрито і видно «Письма»
const BUSY = '.tour, .welcome, .backdrop, .reader, .cookie-layer, .sheet, .photo-view, .plan-match, .lock, .pin-keys';
const mySecrets = () => SECRETS.filter(mine);
export function maybeSecret() {
  if (!toured() || document.visibilityState !== 'visible' || document.body.classList.contains('is-booting')) return;
  const d = today();
  const st = readSecrets();
  if (store.get(DAY_KEY) === d || st.day === d) return;
  if (document.querySelector(BUSY) || !document.querySelector('.tab.is-active[data-tab="letter"]')) return;
  if (nyHintDue(d)) { nyHint(d); return; }
  if (st.n >= mySecrets().length) return;
  tellSecret();
}

// Новорічна підказка улюбленця (25–31.12 за Києвом): побажання на Новий рік і «⏳ Капсула времени», поки свого нема.
// Не частіше разу на день і не більше NY_HINT_MAX разів за рік; того дня звичайного секретика нема. Заповнили — мовчить
const NY_HINT_KEY = 'radovalka:ny-hint';
const NY_HINT_MAX = 3;
const readNyHint = (year) => { try { const v = JSON.parse(store.get(NY_HINT_KEY)); return v?.year === year ? v : { year, n: 0, day: '' }; } catch { return { year, n: 0, day: '' }; } };
function nyHintDue(d) {
  const md = d.slice(5);
  if (md < '12-25' || md > '12-31') return false;
  const st = readNyHint(d.slice(0, 4));
  return st.n < NY_HINT_MAX && st.day !== d;
}
let nyBusy = false;
async function nyHint(d) {
  if (nyBusy) return;
  nyBusy = true;
  try {
    const { get } = await import('./api.js');
    const [wish, cap] = await Promise.all([get('ny-wish'), get('capsule')]);
    const year = d.slice(0, 4);
    const st = readNyHint(year);
    const needWish = !wish?.mine;
    const needCap = !!cap?.open && !(cap.mine || []).length;
    // Усе вже є — більше не питаємо цього року
    if (!needWish && !needCap) { store.set(NY_HINT_KEY, JSON.stringify({ ...st, n: NY_HINT_MAX })); return; }
    // Поки ходили по мережу, відкрили щось інше — наступного разу
    if (document.querySelector(BUSY) || !document.querySelector('.tab.is-active[data-tab="letter"]')) return;
    store.set(NY_HINT_KEY, JSON.stringify({ year, n: st.n + 1, day: d }));
    const sec = readSecrets();
    store.set(SECRETS_KEY, JSON.stringify({ ...sec, day: d }));
    const he = her() ? 'он' : 'она';
    const to = her() ? 'ему' : 'ей';
    const did = her() ? 'загадал' : 'загадала';
    const put = her() ? 'положил' : 'положила';
    const parts = [];
    if (needWish) {
      parts.push(wish?.has
        ? `Псс… ${he} уже ${did} тебе пожелание на Новый год 🎄 Прочтёшь его в полночь, в новогодней печеньке. А ты ${to}?`
        : `Можно загадать ${to} пожелание на Новый год 🎄 ${he[0].toUpperCase() + he.slice(1)} прочтёт его ровно в полночь, в новогодней печеньке.`);
    }
    if (needCap) {
      parts.push(`${needWish ? 'И ещё: в' : 'В'} «Наше» открылась ⏳ Капсула времени — письмо, которое ${he} откроет только через год, 31 декабря.`
        + ((cap.theirs || []).length ? ` ${he[0].toUpperCase() + he.slice(1)} уже ${put} туда письмо для тебя.` : ''));
    }
    const acts = [
      needWish ? { label: '🎄 Пожелание', run: () => import('./newyear.js').then((m) => m.openNyWish()) } : null,
      needCap ? { label: '⏳ В капсулу', run: () => import('./capsule.js').then((m) => m.openCapsule()) } : null,
    ].filter(Boolean);
    overlay([{ who: 'push', pose: ['festive'], text: parts.join('\n\n'), acts, later: 'Потом' }], { secret: true, solo: true });
  } catch { /* нема мережі — спробуємо іншим разом */ } finally { nyBusy = false; }
}
// Наступний секретик одразу: щоденний, «Ещё секретик» у його картці й у меню. День — сьогодні, тож щоденний
// завтра прийде як звичайно
function tellSecret() {
  const all = mySecrets();
  const st = readSecrets();
  if (st.n >= all.length || document.querySelector('.tour')) return;
  store.set(SECRETS_KEY, JSON.stringify({ n: st.n + 1, day: today() }));
  overlay([all[st.n]], { secret: true, more: st.n + 1 < all.length ? tellSecret : null });
}
// Старт, повернення в застосунок і хвилинна перевірка: зайняте зараз — спробуємо пізніше
let secretTimer = 0;
export function watchSecrets() {
  const later = (ms) => { clearTimeout(secretTimer); secretTimer = setTimeout(maybeSecret, ms); };
  later(6000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') later(4000); });
  setInterval(maybeSecret, 60000);
}

// Меню → «Секретики питомцев»: уже розказані, решта — замочками
export const secretsNote = () => {
  const n = Math.min(readSecrets().n, mySecrets().length);
  return n ? `Рассказано ${n} из ${mySecrets().length}` : `Пока не рассказано ни одного из ${mySecrets().length}`;
};
export function openSecrets() {
  const all = mySecrets();
  const n = Math.min(readSecrets().n, all.length);
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { document.removeEventListener('keydown', onKey); box.remove(); backdrop.remove(); };
  const items = all.slice(0, n).map((s) => {
    const name = petName(petFor(s.who));
    return h('li', { class: 'secret-item' }, name ? h('b', {}, `${name}: `) : null, typeof s.text === 'function' ? s.text() : s.text);
  });
  const rest = all.length - n;
  const backdrop = h('div', { class: 'backdrop', onclick: close });
  const box = h('div', { class: 'sheet sheet-together sheet-about sheet-secrets', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Секретики питомцев' },
    h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Закрыть', onclick: close }, '✕'),
    h('div', { class: 'sheet-inner' },
      h('h2', { class: 'title' }, 'Секретики питомцев'),
      h('p', { class: 'about-sub' }, secretsNote()),
      items.length ? h('ol', { class: 'secret-list' }, ...items) : null,
      rest ? h('p', { class: 'secret-rest' }, `🔒 Ещё ${rest} — по одному в день`) : null,
      // Не чекати завтра: наступний — одразу, з підсвіткою, де він
      rest ? h('button', { type: 'button', class: 'btn btn-primary secret-more', onclick: () => { close(); tellSecret(); } }, 'Ещё секретик 🐾') : null));
  document.body.append(backdrop, box);
  document.addEventListener('keydown', onKey);
}
