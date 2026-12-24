// המסכים של האפליקציה, ומה קורה כשלוחצים על דברים.

const state = {
  tab: 'today',
  items: [],
  inspo: [],
  profile: null,
  today: { weather: 'mild', occasion: 'casual', looks: [], missing: [], index: -1 },
  draft: null,   // פריט שממלאים עכשיו בטופס
  buyResult: null,
};

const view = document.getElementById('view');

// ---------- עזרים ----------

const urls = new Map();
function imgUrl(rec) {
  if (!urls.has(rec.id)) urls.set(rec.id, URL.createObjectURL(rec.image));
  return urls.get(rec.id);
}
function forgetUrl(id) {
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function chips(name, options, selected, multi = false) {
  const buttons = Object.entries(options).map(([key, label]) =>
    `<button type="button" class="chip ${selected.includes(key) ? 'on' : ''}" data-val="${key}">${label}</button>`
  ).join('');
  return `<div class="chips" data-name="${name}" data-multi="${multi ? 1 : 0}">${buttons}</div>`;
}

function colorChips(selected) {
  const buttons = Object.entries(COLORS).map(([key, c]) =>
    `<button type="button" class="chip ${selected === key ? 'on' : ''}" data-val="${key}">
       <span class="dot" style="background:${c.hex}"></span>${c.name}</button>`
  ).join('');
  return `<div class="chips" data-name="color" data-multi="0">${buttons}</div>`;
}

function readChips(name) {
  return [...view.querySelectorAll(`.chips[data-name="${name}"] .chip.on`)].map(b => b.dataset.val);
}

// לחיצה על צ'יפ: בבחירה יחידה מסמנים רק אותו, בבחירה מרובה מדליקים או מכבים.
view.addEventListener('click', e => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  const group = chip.parentElement;
  if (group.dataset.multi === '1') {
    chip.classList.toggle('on');
  } else {
    group.querySelectorAll('.chip').forEach(c => c.classList.remove('on'));
    chip.classList.add('on');
  }
  group.dispatchEvent(new CustomEvent('chips-change', { bubbles: true, detail: group.dataset.name }));
});

// מקטינים תמונה לפני שמירה, כדי שהטלפון לא יתמלא.
async function shrinkImage(file, max = 900) {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  } catch {
    return file; // אם הדפדפן לא מצליח להקטין, שומרים כמו שהיא
  }
}

function lookHTML(look) {
  return `<div class="look">${look.map(i =>
    `<figure><img src="${imgUrl(i)}" alt=""><figcaption>${TYPES[i.type]} · ${COLORS[i.color].name}</figcaption></figure>`
  ).join('')}</div>`;
}

function miniLookHTML(look) {
  return `<div class="mini-look">${look.map(i => `<img src="${imgUrl(i)}" alt="">`).join('')}</div>`;
}

// ---------- ניווט ----------

function go(tab) {
  if (tab !== state.tab && tab !== 'add') state.draft = null; // יוצאים מטופס באמצע: מתחילים טופס חדש
  state.tab = tab;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.body.classList.toggle('no-tabs', tab === 'welcome');
  render();
  window.scrollTo(0, 0);
}

function render() {
  const screens = {
    welcome: renderProfile,
    profile: renderProfile,
    today: renderToday,
    closet: renderCloset,
    add: renderAdd,
    buy: renderBuy,
    inspo: renderInspo,
  };
  screens[state.tab]();
}

// ---------- הסגנון שלי (וגם מסך הפתיחה) ----------

function renderProfile() {
  const first = state.tab === 'welcome';
  const styles = state.profile ? state.profile.styles : [];
  view.innerHTML = `
    ${first ? `<h2>היי! 👋</h2>
      <p class="lead">נכיר רגע את הסגנון שלך. אחר כך נמלא את הארון, ואני ארכיב לך לוקים ממה שכבר יש לך.</p>`
      : `<h2>הסגנון שלי</h2>`}
    <div class="card">
      <h3>איזה סגנונות את אוהבת? (אפשר כמה)</h3>
      ${chips('styles', STYLES, styles, true)}
      <h3>השראה</h3>
      <p class="note">יש לך צילומי מסך של בנות שאת אוהבת איך שהן מתלבשות? אפשר להעלות אותם בלשונית "השראה".
      ${state.inspo.length ? `כרגע שמורות ${state.inspo.length} תמונות.` : ''}</p>
      <p class="err" id="err"></p>
      <button class="btn primary block" id="save">${first ? 'יאללה, לארון' : 'שמירה'}</button>
    </div>`;

  document.getElementById('save').onclick = async () => {
    const chosen = readChips('styles');
    if (!chosen.length) {
      document.getElementById('err').textContent = 'בחרי לפחות סגנון אחד.';
      return;
    }
    state.profile = { styles: chosen };
    await Store.put('settings', state.profile, 'profile');
    go(first ? 'closet' : 'today');
  };
}

// ---------- הארון ----------

function renderCloset() {
  if (!state.items.length) {
    view.innerHTML = `
      <div class="empty card">
        <div class="big">🚪</div>
        <h2>הארון עוד ריק</h2>
        <p class="lead">מצלמים כל פריט בנפרד, או בוחרים תמונה מהגלריה.</p>
        <button class="btn primary block" id="add">+ הוסיפי פריט ראשון</button>
        <button class="btn block" id="demo">רק לנסות? מלאי ארון לדוגמה</button>
      </div>`;
    document.getElementById('add').onclick = startAdd;
    document.getElementById('demo').onclick = fillDemoCloset;
    return;
  }

  const groups = Object.entries(TYPES).map(([type, label]) => {
    const list = state.items.filter(i => i.type === type);
    if (!list.length) return '';
    return `
      <div class="section-title"><h3>${label}</h3><span class="count">${list.length}</span></div>
      <div class="grid">${list.map(i =>
        `<button class="tile" data-id="${i.id}" title="לחצי כדי למחוק">
           <img src="${imgUrl(i)}" alt="${label} ${COLORS[i.color].name}">
           <span class="dot" style="background:${COLORS[i.color].hex}"></span>
         </button>`).join('')}
      </div>`;
  }).join('');

  view.innerHTML = `
    <div class="section-title"><h2>הארון שלי</h2><span class="count">${state.items.length} פריטים</span></div>
    <button class="btn primary block" id="add">+ הוסיפי פריט</button>
    ${groups}
    <p class="note">כדי למחוק פריט, לוחצים עליו.</p>`;

  document.getElementById('add').onclick = startAdd;
  view.querySelectorAll('.tile').forEach(t => t.onclick = async () => {
    if (!confirm('למחוק את הפריט מהארון?')) return;
    await Store.remove('items', t.dataset.id);
    forgetUrl(t.dataset.id);
    state.items = state.items.filter(i => i.id !== t.dataset.id);
    resetToday();
    render();
  });
}

function newDraft() {
  return { id: uid(), image: null, preview: null, type: null, color: null, weather: ['mild'], occasions: ['casual'] };
}

function startAdd() {
  state.draft = newDraft();
  go('add');
}

function renderAdd() {
  view.innerHTML = `<h2>פריט חדש</h2><div class="card">${itemFormHTML('הוסיפי לארון')}</div>
    <button class="btn block" id="cancel">ביטול</button>`;
  document.getElementById('cancel').onclick = () => go('closet');
  bindItemForm(async item => {
    await Store.put('items', item);
    state.items.push(item);
    resetToday();
    go('closet');
  });
}

// ---------- טופס פריט (משמש גם את הארון וגם את "שווה לקנות?") ----------

function photoHTML() {
  const d = state.draft;
  return `${d.preview ? `<img src="${d.preview}" alt="">` : '<div class="ph">📷</div>'}
    <label class="btn">${d.preview ? 'החליפי תמונה' : 'צלמי או בחרי תמונה'}
      <input type="file" accept="image/*" id="photo" hidden></label>`;
}

function itemFormHTML(submitLabel) {
  const d = state.draft;
  return `
    <div class="photo-pick" id="photo-area">${photoHTML()}</div>
    <h3>מה זה?</h3>${chips('type', TYPES, [d.type])}
    <h3>צבע</h3>${colorChips(d.color)}
    <h3>מתאים למזג אוויר</h3>${chips('weather', WEATHER, d.weather, true)}
    <h3>מתאים ל...</h3>${chips('occasions', OCCASIONS, d.occasions, true)}
    <p class="err" id="err"></p>
    <button class="btn primary block" id="submit">${submitLabel}</button>`;
}

function bindItemForm(onDone) {
  const area = document.getElementById('photo-area');
  const bindPhoto = () => {
    document.getElementById('photo').onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      const d = state.draft;
      d.image = await shrinkImage(file);
      if (d.preview) URL.revokeObjectURL(d.preview);
      d.preview = URL.createObjectURL(d.image);
      area.innerHTML = photoHTML();
      bindPhoto();
    };
  };
  bindPhoto();

  document.getElementById('submit').onclick = async () => {
    const d = state.draft;
    const [type] = readChips('type');
    const [color] = readChips('color');
    const weather = readChips('weather');
    const occasions = readChips('occasions');
    const err = document.getElementById('err');
    if (!d.image) return (err.textContent = 'צריך תמונה של הפריט.');
    if (!type) return (err.textContent = 'בחרי מה זה (חלק עליון, נעליים...).');
    if (!color) return (err.textContent = 'בחרי צבע.');
    if (!weather.length) return (err.textContent = 'בחרי לפחות מזג אוויר אחד.');
    if (!occasions.length) return (err.textContent = 'בחרי לפחות סוג יציאה אחד.');
    if (d.preview) URL.revokeObjectURL(d.preview);
    const item = { id: d.id, image: d.image, type, color, weather, occasions, createdAt: Date.now() };
    state.draft = null;
    await onDone(item);
  };
}

// ---------- מה ללבוש היום ----------

function resetToday() {
  state.today.looks = [];
  state.today.missing = [];
  state.today.index = -1;
}

function renderToday() {
  const t = state.today;
  let result = '';
  if (t.index >= 0) {
    if (t.missing.length) {
      result = `<div class="card"><p class="verdict bad">אין לי מספיק בגדים ללוק כזה.</p>
        <p>חסר בארון פריט מסוג: <b>${t.missing.map(m => TYPES[m]).join(', ')}</b>
        שמתאים ל"${WEATHER[t.weather]}" ול"${OCCASIONS[t.occasion]}".</p></div>`;
    } else if (!t.looks.length) {
      result = `<div class="card"><p class="verdict bad">לא מצאתי שילוב שהצבעים שלו הולכים ביחד.</p>
        <p class="note">נסי להוסיף פריטים בצבע ניטרלי (שחור, לבן, ג׳ינס, בז׳).</p></div>`;
    } else {
      result = `<div class="card">
        <div class="section-title"><h3>הלוק שלך</h3><span class="count">לוק ${t.index + 1} מתוך ${t.looks.length}</span></div>
        ${lookHTML(t.looks[t.index])}
        ${t.looks.length > 1 ? '<button class="btn block" id="next">🔄 תני לי עוד אחד</button>' : ''}
      </div>`;
    }
  }

  view.innerHTML = `
    <h2>מה ללבוש היום?</h2>
    ${state.items.length ? '' : '<p class="note">הארון עוד ריק. קודם מוסיפים בגדים בלשונית "הארון".</p>'}
    <div class="card">
      <h3>מזג אוויר</h3>${chips('weather', WEATHER, [t.weather])}
      <h3>לאן יוצאים?</h3>${chips('occasion', OCCASIONS, [t.occasion])}
      <button class="btn primary block" id="go">✨ תרכיבי לי לוק</button>
    </div>
    ${result}`;

  view.querySelector('.chips[data-name="weather"]').addEventListener('chips-change', () => {
    t.weather = readChips('weather')[0]; resetToday(); render();
  });
  view.querySelector('.chips[data-name="occasion"]').addEventListener('chips-change', () => {
    t.occasion = readChips('occasion')[0]; resetToday(); render();
  });
  document.getElementById('go').onclick = () => {
    const { looks, missing } = buildLooks(state.items, t.weather, t.occasion);
    t.looks = shuffle(looks);
    t.missing = missing;
    t.index = 0;
    render();
  };
  const next = document.getElementById('next');
  if (next) next.onclick = () => { t.index = (t.index + 1) % t.looks.length; render(); };
}

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- שווה לקנות? ----------

function renderBuy() {
  const r = state.buyResult;
  if (r) {
    const c = r.candidate;
    view.innerHTML = `
      <h2>שווה לקנות?</h2>
      <div class="card">
        <div class="photo-pick"><img src="${imgUrl(c)}" alt=""></div>
        <p class="verdict ${r.tone}">${r.verdict}</p>
        <p>הפריט הזה פותח <b>${r.count}</b> לוקים חדשים עם מה שכבר יש לך.</p>
        ${r.similar.length ? `<p class="note">⚠️ כבר יש לך ${r.similar.length === 1 ? 'פריט אחד' : r.similar.length + ' פריטים'} מאותו סוג ובאותו צבע.</p>` : ''}
        ${r.examples.length ? `<h3>דוגמאות ללוקים איתו</h3>${r.examples.map(miniLookHTML).join('')}` : ''}
        <p class="note">הבדיקה לפי כללים: כמה הפריט מתחבר לארון. היא עוד לא יודעת להגיד אם הוא מחמיא לך, את זה תעשה הסטייליסטית AI בגרסה הבאה.</p>
        <div class="row">
          <button class="btn primary" id="bought">קניתי! הוסיפי לארון</button>
          <button class="btn" id="again">בדיקת פריט אחר</button>
        </div>
      </div>`;
    document.getElementById('bought').onclick = async () => {
      await Store.put('items', c);
      state.items.push(c);
      state.buyResult = null;
      resetToday();
      go('closet');
    };
    document.getElementById('again').onclick = () => { forgetUrl(c.id); state.buyResult = null; render(); };
    return;
  }

  if (!state.draft) state.draft = newDraft();
  view.innerHTML = `
    <h2>שווה לקנות?</h2>
    <p class="lead">בחנות ומתלבטת? צלמי את הפריט, ואבדוק כמה לוקים חדשים הוא פותח עם מה שכבר יש לך.</p>
    ${state.items.length ? '' : '<p class="note">הארון עוד ריק, אז כל פריט ייראה כמו "לא מתחבר". כדאי למלא קודם את הארון.</p>'}
    <div class="card">${itemFormHTML('🔍 בדקי')}</div>`;
  bindItemForm(async candidate => {
    state.buyResult = { candidate, ...evaluatePurchase(state.items, candidate) };
    render();
  });
}

// ---------- השראה ----------

function renderInspo() {
  view.innerHTML = `
    <h2>השראה</h2>
    <p class="lead">צילומי מסך של בנות שאת אוהבת איך שהן מתלבשות.</p>
    <label class="btn primary block">+ העלי צילומי מסך
      <input type="file" accept="image/*" multiple id="inspo-files" hidden></label>
    <p class="note">בגרסה הזו התמונות נשמרות כאן כלוח השראה. בגרסה הבאה הסטייליסטית AI תלמד מהן את הסגנון שלך.</p>
    ${state.inspo.length
      ? `<div class="grid">${state.inspo.map(p =>
          `<button class="tile" data-id="${p.id}" title="לחצי כדי למחוק"><img src="${imgUrl(p)}" alt=""></button>`).join('')}</div>
         <p class="note">כדי למחוק תמונה, לוחצים עליה.</p>`
      : '<div class="empty"><div class="big">✨</div><p class="note">עוד אין תמונות.</p></div>'}`;

  document.getElementById('inspo-files').onchange = async e => {
    for (const file of e.target.files) {
      const rec = { id: uid(), image: await shrinkImage(file, 1200), createdAt: Date.now() };
      await Store.put('inspo', rec);
      state.inspo.push(rec);
    }
    render();
  };
  view.querySelectorAll('.tile').forEach(t => t.onclick = async () => {
    if (!confirm('למחוק את התמונה?')) return;
    await Store.remove('inspo', t.dataset.id);
    forgetUrl(t.dataset.id);
    state.inspo = state.inspo.filter(p => p.id !== t.dataset.id);
    render();
  });
}

// ---------- ארון לדוגמה (כדי לנסות את האפליקציה בלי לצלם) ----------

const DEMO = [
  ['top', 'white', ['cold', 'mild', 'hot'], ['casual', 'formal', 'sport']],
  ['top', 'black', ['cold', 'mild', 'hot'], ['casual', 'evening', 'formal']],
  ['top', 'red', ['mild', 'hot'], ['casual', 'evening']],
  ['top', 'grey', ['cold', 'mild'], ['casual', 'sport']],
  ['bottom', 'denim', ['cold', 'mild'], ['casual', 'evening']],
  ['bottom', 'black', ['cold', 'mild', 'hot'], ['evening', 'formal']],
  ['bottom', 'beige', ['mild', 'hot'], ['casual']],
  ['bottom', 'grey', ['cold', 'mild', 'hot'], ['sport']],
  ['dress', 'green', ['mild', 'hot'], ['casual', 'evening']],
  ['shoes', 'white', ['cold', 'mild', 'hot'], ['casual', 'sport']],
  ['shoes', 'black', ['cold', 'mild'], ['casual', 'evening', 'formal']],
  ['shoes', 'beige', ['hot'], ['casual', 'evening']],
  ['outer', 'black', ['cold', 'mild'], ['casual', 'evening', 'formal']],
  ['outer', 'grey', ['cold'], ['casual', 'sport']],
];
const DEMO_ICONS = { top: '👕', bottom: '👖', dress: '👗', shoes: '👟', outer: '🧥' };

function demoImage(type, color) {
  const c = document.createElement('canvas');
  c.width = c.height = 300;
  const g = c.getContext('2d');
  g.fillStyle = '#f3eef0';
  g.fillRect(0, 0, 300, 300);
  g.fillStyle = COLORS[color].hex;
  if (g.roundRect) { g.beginPath(); g.roundRect(60, 50, 180, 170, 28); g.fill(); }
  else g.fillRect(60, 50, 180, 170);
  g.font = '64px sans-serif';
  g.textAlign = 'center';
  g.fillText(DEMO_ICONS[type], 150, 160);
  g.fillStyle = '#2b2230';
  g.font = 'bold 26px sans-serif';
  g.fillText(`${TYPES[type]} · ${COLORS[color].name}`, 150, 265);
  return new Promise(resolve => c.toBlob(resolve, 'image/png'));
}

async function fillDemoCloset() {
  for (const [type, color, weather, occasions] of DEMO) {
    const item = { id: uid(), image: await demoImage(type, color), type, color, weather, occasions, createdAt: Date.now(), demo: true };
    await Store.put('items', item);
    state.items.push(item);
  }
  resetToday();
  render();
}

// ---------- התחלה ----------

async function init() {
  [state.items, state.inspo, state.profile] = await Promise.all([
    Store.all('items'), Store.all('inspo'), Store.get('settings', 'profile'),
  ]);
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => go(b.dataset.tab));
  go(state.profile ? 'today' : 'welcome');
}

init();
