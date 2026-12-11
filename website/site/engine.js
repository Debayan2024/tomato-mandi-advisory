/* Recommendation logic, a port of the Streamlit app. No DOM code here. */
const VARIETIES = ['Hybrid', 'Deshi', 'Other'];
const GROWTH_DAYS = { Deshi: 70, Other: 75, Hybrid: 80 };
const SCAN_DAYS = 30;          // planting window unless the farmer picks a later last date
const MAX_SCAN_DAYS = 365;     // the model ignores the year, so longer windows only repeat
const NEAR_KM = 100;
const YIELD_TONNES_PER_ACRE = 22.0;
const SEED_GRAMS_PER_ACRE = 50.0;
const TRIPS = 5.5;
const DAY_MS = 86400000;

// numpy-style rounding (ties go to the even number)
function rint(x) {
  const f = Math.floor(x);
  const d = x - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}
function round(x, digits) {
  const k = 10 ** digits;
  return rint(x * k) / k;
}

// Dates are UTC midnight timestamps, so no timezone shifts.
function todayInIndia() {
  const s = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function isoWeek(ms) {
  const d = new Date(ms);
  const thursday = ms + (3 - (d.getUTCDay() + 6) % 7) * DAY_MS;
  const jan1 = Date.UTC(new Date(thursday).getUTCFullYear(), 0, 1);
  return Math.floor((thursday - jan1) / DAY_MS / 7) + 1;
}

function predict(model, x) {
  let sum = 0;
  for (const t of model.trees) {
    let n = t.f.length ? 0 : -1;
    while (n >= 0) n = x[t.f[n]] <= t.t[n] ? t.l[n] : t.r[n];
    sum += t.v[~n];
  }
  return sum;
}

function harvestPlan(acres, seedGrams) {
  const coverable = seedGrams / SEED_GRAMS_PER_ACRE;
  const planted = Math.min(acres, coverable);
  const tonnes = round(planted * YIELD_TONNES_PER_ACRE, 1);
  return { coverable, planted, tonnes, trip: round(tonnes / TRIPS, 2) };
}

function lookup(table, key, fallback) {
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : fallback;
}

// Every mandi x variety x planting date in the window
function scanPlantDates(model, state, district, start, tripLoad, days = SCAN_DAYS) {
  const mandis = (model.geo[state] || {})[district] || [];
  const sEnc = lookup(model.state_means, state, model.train_mean);
  const rows = [];
  for (const mandi of mandis) {
    const vol = lookup(model.mandi_vol, mandi, 10.0);
    const logVol = Math.log1p(vol);
    const mEnc = lookup(model.mandi_means, mandi, model.train_mean);
    const dailyVol = round(vol, 1);
    for (const variety of VARIETIES) {
      const known = new Map();   // dates in the same week and month get the same price
      for (let i = 0; i < days; i++) {
        const plant = start + i * DAY_MS;
        const harvest = plant + GROWTH_DAYS[variety] * DAY_MS;
        const week = isoWeek(harvest);
        const month = new Date(harvest).getUTCMonth() + 1;
        const f = {
          mandi_encoded: mEnc,
          state_encoded: sEnc,
          log_arrival: logVol,
          mandi_arrival_interact: mEnc * logVol,
          sin_week: Math.sin(2 * Math.PI * week / 52),
          cos_week: Math.cos(2 * Math.PI * week / 52),
          sin_month: Math.sin(2 * Math.PI * month / 12),
          cos_month: Math.cos(2 * Math.PI * month / 12),
          variety_Deshi: variety === 'Deshi' ? 1 : 0,
          variety_Hybrid: variety === 'Hybrid' ? 1 : 0,
          variety_Other: variety === 'Other' ? 1 : 0
        };
        const key = week * 100 + month;
        if (!known.has(key)) known.set(key, predict(model, model.features.map(name => f[name])));
        const priceQ = known.get(key);
        rows.push({
          mandi, variety, plant, harvest, dailyVol, priceQ,
          priceKg: round(priceQ / 100, 2),
          priceTonne: round(priceQ * 10, 0),
          safe: dailyVol >= tripLoad,
          liquidity: dailyVol >= 10 ? 'High (Hub)' : dailyVol >= 2 ? 'Medium' : 'Low (Risk)'
        });
      }
    }
  }
  return rows;
}

// The district of the mandi closest to a position, or null when none is near.
// places is a list of [latitude, longitude, state, district].
function nearestPlace(places, lat, lon) {
  let best = null, bestKm = NEAR_KM;
  for (const [pLat, pLon, state, district] of places) {
    const x = (pLon - lon) * Math.cos((pLat + lat) * Math.PI / 360);
    const km = 111.2 * Math.hypot(x, pLat - lat);
    if (km <= bestKm) { best = { state, district }; bestKm = km; }
  }
  return best;
}

// First highest-priced row wins, like pandas idxmax
function maxPrice(rows) {
  return rows.reduce((best, r) => (r.priceQ > best.priceQ ? r : best));
}

function bestPerVariety(rows) {
  return VARIETIES.map(variety => {
    const all = rows.filter(r => r.variety === variety);
    let pool = all.filter(r => r.safe);
    const fallback = pool.length === 0;
    if (fallback) {
      const biggest = Math.max(...all.map(r => r.dailyVol));
      pool = all.filter(r => r.dailyVol === biggest);
    }
    return { variety, row: maxPrice(pool), fallback };
  });
}

// Best planting date for every mandi x variety; safe mandis first, then by price
function bestRows(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = r.mandi + '\u0000' + r.variety;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  return [...groups.keys()].sort()
    .map(k => maxPrice(groups.get(k)))
    .sort((a, b) => (b.safe - a.safe) || (b.priceQ - a.priceQ));
}
