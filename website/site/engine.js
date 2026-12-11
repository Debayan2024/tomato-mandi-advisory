/* Recommendation logic (price scan ported from the Streamlit app), harvest and
   transport estimates. No DOM code here. */
const VARIETIES = ['Hybrid', 'Deshi', 'Other'];
const GROWTH_DAYS = { Deshi: 70, Other: 75, Hybrid: 80 };
const SCAN_DAYS = 30;          // planting window unless the farmer picks a later last date
const MAX_SCAN_DAYS = 365;     // the model ignores the year, so longer windows only repeat
const NEAR_KM = 100;
const ROOMY_LOADS = 5;         // a mandi trading this many times your load is "High"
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

// ---- Harvest estimate ----
const SQ_FT_PER_ACRE = 43560;
const SPACING_FT = { standard: [4, 1.5], dense: [3, 1.5], wide: [5, 2] };   // [between rows, between plants]
const KG_PER_PLANT = {
  Hybrid: { open_field: 3.5, raised_bed: 4.8, polyhouse: 9.5 },
  Deshi:  { open_field: 1.8, raised_bed: 2.4, polyhouse: 4.5 },
  Other:  { open_field: 2.5, raised_bed: 3.4, polyhouse: 6.8 }
};
const IRRIGATION = { drip: 1.15, flood: 1.00, rainfed: 0.75 };
const SEASON = { rabi: 1.10, kharif: 0.95, summer: 0.85 };

function estimateTomatoYield({
  acres, variety = 'Hybrid', setup = 'open_field', rowSpacingFt = 4, plantSpacingFt = 1.5,
  customPlantCount = null, hasStaking = false, irrigation = 'flood', season = 'rabi'
}) {
  const usable = setup === 'polyhouse' ? 0.80 : 0.90;
  const totalPlants = customPlantCount > 0
    ? Math.round(customPlantCount)
    : Math.round(acres * SQ_FT_PER_ACRE / (rowSpacingFt * plantSpacingFt) * usable);
  // Polyhouse yields already include trellising
  const stake = setup !== 'polyhouse' && hasStaking ? 1.20 : 1.0;
  const tonnes = totalPlants * KG_PER_PLANT[variety][setup] * stake * IRRIGATION[irrigation] * SEASON[season] / 1000;
  return {
    totalPlants,
    expectedTonnes: Number(tonnes.toFixed(1)),
    minTonnes: Number((tonnes * 0.88).toFixed(1)),
    maxTonnes: Number((tonnes * 1.12).toFixed(1))
  };
}

// ---- Mandi trips ----
const VEHICLE_TONNES = { tata_ace: 0.85, bolero_pickup: 1.35, mini_truck: 2.50, tractor_trolley: 3.00, heavy_truck: 8.50 };
const wholeUp = x => Math.ceil(x - 1e-9);   // rounding noise must not add a trip

function calculateTomatoMandiTrips({
  totalTonnes, vehicleType = 'bolero_pickup', customCapacityTonnes = null,
  packaging = 'plastic_crates', totalPickings = null
}) {
  const custom = vehicleType === 'custom' && customCapacityTonnes > 0;
  let capacity = custom ? customCapacityTonnes : (VEHICLE_TONNES[vehicleType] || VEHICLE_TONNES.bolero_pickup);
  // Loose loading fits about 12% more than crates
  if (packaging === 'loose' && !custom) capacity = Number((capacity * 1.12).toFixed(2));
  const containers = packaging === 'loose' ? 0 : wholeUp(totalTonnes * 1000 / (packaging === 'wooden_boxes' ? 20 : 25));
  const tonnesPerPicking = totalPickings ? totalTonnes / totalPickings : null;
  const tripsPerPicking = totalPickings ? wholeUp(tonnesPerPicking / capacity) : null;
  const totalTrips = totalPickings ? tripsPerPicking * totalPickings : wholeUp(totalTonnes / capacity);
  return { capacity, containers, tonnesPerPicking, tripsPerPicking, totalTrips };
}

function lookup(table, key, fallback) {
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : fallback;
}

// Every mandi x variety x planting date in the window
function scanPlantDates(model, state, district, start, loads, days = SCAN_DAYS) {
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
          safe: dailyVol >= loads[variety],   // tonnes the farmer brings in one day
          // 0 = High, 1 = Medium, 2 = Low (Risk): the mandi's daily trade against your load
          tier: dailyVol >= ROOMY_LOADS * loads[variety] ? 0 : dailyVol >= loads[variety] ? 1 : 2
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
