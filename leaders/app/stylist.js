// ה"סטייליסטית": כאן נמצאים כל כללי ההרכבה.
// בגרסה הזו אלה כללים פשוטים, בלי AI.
// בשלב הבא (סטייליסטית AI) מחליפים את הקובץ הזה, ושאר האפליקציה נשארת כמו שהיא.

const TYPES = {
  top: 'חלק עליון',
  bottom: 'מכנס / חצאית',
  dress: 'שמלה',
  shoes: 'נעליים',
  outer: 'מעיל / ז׳קט',
};

const WEATHER = { cold: 'קר', mild: 'נעים', hot: 'חם' };

const OCCASIONS = {
  casual: 'יומיום / לימודים',
  evening: 'ערב / בילוי',
  formal: 'עבודה / אירוע',
  sport: 'ספורט',
};

const STYLES = {
  classic: 'קלאסי',
  minimal: 'מינימליסטי',
  street: 'סטריט / ספורטיבי',
  romantic: 'רומנטי',
  boho: 'בוהו',
  trendy: 'טרנדי',
  elegant: 'אלגנטי',
  colorful: 'צבעוני',
};

// neutral: צבע ניטרלי שהולך עם הכול
const COLORS = {
  black:     { name: 'שחור',   hex: '#1d1d1f', neutral: true },
  white:     { name: 'לבן',    hex: '#f7f7f7', neutral: true },
  grey:      { name: 'אפור',   hex: '#9ca3af', neutral: true },
  beige:     { name: 'בז׳',    hex: '#d8c4a4', neutral: true },
  brown:     { name: 'חום',    hex: '#7b5537', neutral: true },
  denim:     { name: 'ג׳ינס',  hex: '#4a6fa5', neutral: true },
  navy:      { name: 'נייבי',  hex: '#1f2a4d', neutral: true },
  olive:     { name: 'זית',    hex: '#6b7046', neutral: true },
  red:       { name: 'אדום',   hex: '#d62828', neutral: false },
  pink:      { name: 'ורוד',   hex: '#f4a6c1', neutral: false },
  orange:    { name: 'כתום',   hex: '#f08a24', neutral: false },
  yellow:    { name: 'צהוב',   hex: '#f2c94c', neutral: false },
  green:     { name: 'ירוק',   hex: '#3a8d5c', neutral: false },
  blue:      { name: 'כחול',   hex: '#2f6fdb', neutral: false },
  lightblue: { name: 'תכלת',   hex: '#8ecae6', neutral: false },
  purple:    { name: 'סגול',   hex: '#8e5bbf', neutral: false },
};

// כלל הצבעים: לכל היותר צבע "חזק" אחד בלוק. ניטרליים הולכים עם הכול.
function colorsMatch(look) {
  const bold = new Set(look.map(i => i.color).filter(c => COLORS[c] && !COLORS[c].neutral));
  return bold.size <= 1;
}

function fits(item, weather, occasion) {
  return item.weather.includes(weather) && item.occasions.includes(occasion);
}

// מחזיר את כל הלוקים האפשריים למזג אוויר ואירוע, ואילו סוגי פריטים חסרים.
function buildLooks(items, weather, occasion) {
  const pool = type => items.filter(i => i.type === type && fits(i, weather, occasion));
  const tops = pool('top'), bottoms = pool('bottom'), dresses = pool('dress');
  const shoes = pool('shoes'), outers = pool('outer');

  const bases = [];
  for (const t of tops) for (const b of bottoms) bases.push([t, b]);
  for (const d of dresses) bases.push([d]);

  const missing = [];
  if (!bases.length) {
    if (!dresses.length && !tops.length) missing.push('top');
    if (!dresses.length && !bottoms.length) missing.push('bottom');
  }
  if (!shoes.length) missing.push('shoes');
  const needOuter = weather === 'cold';
  if (needOuter && !outers.length) missing.push('outer');

  const looks = [];
  if (!missing.length) {
    for (const base of bases) {
      for (const s of shoes) {
        if (needOuter) {
          for (const o of outers) looks.push([...base, s, o]);
        } else {
          looks.push([...base, s]);
        }
      }
    }
  }
  return { looks: looks.filter(colorsMatch), missing };
}

function lookKey(look) {
  return look.map(i => i.id).sort().join('|');
}

// "שווה לקנות?": כמה לוקים חדשים הפריט פותח, בכל מזג אוויר ואירוע.
function evaluatePurchase(items, candidate) {
  const all = [...items, candidate];
  const newLooks = new Map();
  for (const w of Object.keys(WEATHER)) {
    for (const o of Object.keys(OCCASIONS)) {
      for (const look of buildLooks(all, w, o).looks) {
        if (look.some(i => i.id === candidate.id)) newLooks.set(lookKey(look), look);
      }
    }
  }
  const similar = items.filter(i => i.type === candidate.type && i.color === candidate.color);
  const count = newLooks.size;

  let verdict, tone;
  if (count === 0) {
    verdict = 'לא שווה כרגע: הפריט לא מתחבר לאף לוק עם מה שיש לך בארון.';
    tone = 'bad';
  } else if (count <= 2) {
    verdict = 'אולי: הוא פותח רק מעט לוקים חדשים.';
    tone = 'meh';
  } else {
    verdict = 'שווה לשקול: הפריט מתחבר להרבה דברים שכבר יש לך.';
    tone = 'good';
  }
  return { count, examples: [...newLooks.values()].slice(0, 3), similar, verdict, tone };
}
