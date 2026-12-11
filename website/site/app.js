/* User interface. Calculations live in engine.js, text in i18n.js. */
const $ = id => document.getElementById(id);
const SCREENS = ['home', 'market', 'chart'];

const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => Math.round(n).toLocaleString('en-IN');

let lang = 'en';
let selectedState = 'Maharashtra';
let model = null;
let live = { records: [], fetched_at: null };
let view = null;          // results for the current inputs
let variety = 'all';
let lastDate = null;      // last planting date picked by the farmer; null = 30 days
let calendarMonth = null; // month shown in the calendar
let userChose = false;    // a hand-picked place is not replaced by the detected one
let pending = 0;          // timer for a queued recalculation
let stakingChoice = 'no'; // kept while polyhouse forces "yes"
const PAGE_TITLE = document.title;
const shell = document.querySelector('.phone-shell');

// The state's own language first (if it has one), then Hindi, then English
function languagesFor(state) {
  return [STATE_LANG[state], 'hi', 'en'].filter(Boolean);
}

function t(key, vars = {}) {
  return (I18N[lang][key] ?? I18N.en[key]).replace(/\{(\w+)\}/g, (_, name) => vars[name]);
}

function fmt(ms) {
  const d = new Date(ms);
  const month = MONTH_NAMES[lang].split(' ')[d.getUTCMonth()];
  return `${String(d.getUTCDate()).padStart(2, '0')}-\u2060${month}-\u2060${d.getUTCFullYear()}`;
}

function remembered(key) {
  try { return localStorage.getItem(key); } catch { return null; }   // storage can be blocked
}
function remember(key, value) {
  try { localStorage.setItem(key, value); } catch { /* not essential */ }
}

// Picking a state switches to its language, or to Hindi when it has none
function changeState(state) {
  selectedState = state;
  remember('state', state);
  const next = languagesFor(state)[0];
  if (next !== lang) {
    lang = next;
    remember('lang', lang);
    applyLanguage();
  }
}

function applyLanguage() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  $('lang-short').textContent = t('langShort');
  $('lang-name').textContent = t('langName');
  $('language').setAttribute('aria-label', t('changeLang'));
  $('search').placeholder = t('search');
  $('search').setAttribute('aria-label', t('search'));
  $('actual').placeholder = t('useEstimate');
  for (const b of document.querySelectorAll('[data-step]')) b.setAttribute('aria-label', b.dataset.dir > 0 ? '+' : '-');
  document.title = lang === 'en' ? PAGE_TITLE : localizeText('Tomato', lang) + ' - ' + t('tagline');
  for (const o of document.querySelectorAll('#state option, #district option')) o.textContent = o.value;
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  $('greeting').textContent = t(hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening');
  if (view) renderAll();
  else localizePage(shell, lang);
}

function fillSelect(el, values, preferred) {
  // The value attribute keeps stray spaces that exist in some data names
  el.innerHTML = values.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  el.value = values.includes(preferred) ? preferred : values[0];
}

function fillDistricts() {
  fillSelect($('district'), Object.keys(model.geo[$('state').value]).sort(), 'Nashik');
}

function readNumber(id) {
  const el = $(id);
  const text = asciiDigits(el.value).trim();
  const v = Number(text);
  if (text === '' || !Number.isFinite(v)) return Number(el.defaultValue);
  return Math.min(Number(el.getAttribute('max')), Math.max(Number(el.getAttribute('min')), v));
}

// An optional box: null when left empty
function readOptional(id) {
  return asciiDigits($(id).value).trim() === '' ? null : readNumber(id);
}

// Show only the boxes that the chosen options need
function syncOptions() {
  const spacing = $('spacing').value;
  $('custom-spacing').hidden = spacing !== 'custom';
  $('count-field').hidden = spacing !== 'count';
  $('capacity-field').hidden = $('vehicle').value !== 'custom';
  const polyhouse = $('setup').value === 'polyhouse';
  $('staking').disabled = polyhouse;
  $('staking').value = polyhouse ? 'yes' : stakingChoice;
}

function farmInputs() {
  const spacing = $('spacing').value;
  const [rowSpacingFt, plantSpacingFt] = spacing === 'custom'
    ? [readNumber('row-ft'), readNumber('plant-ft')] : SPACING_FT[spacing] ?? SPACING_FT.standard;
  return {
    acres: readNumber('acres'), setup: $('setup').value, rowSpacingFt, plantSpacingFt,
    customPlantCount: spacing === 'count' ? readNumber('seedlings') : null,
    hasStaking: $('staking').value === 'yes', irrigation: $('irrigation').value, season: $('season').value
  };
}

function liveRecords(state, district) {
  const norm = s => String(s ?? '').trim().toLowerCase();
  return live.records
    .filter(r => norm(r.state) === norm(state) && norm(r.district) === norm(district))
    .slice(0, 10);
}

function calculate() {
  syncOptions();
  const state = $('state').value;
  const district = $('district').value;
  const chosen = $('variety').value;
  const farm = farmInputs();
  const transport = {
    vehicleType: $('vehicle').value, customCapacityTonnes: readNumber('capacity'),
    packaging: $('packaging').value, totalPickings: Math.round(readOptional('pickings') ?? 0) || null
  };
  const yields = {};
  const loads = {};   // tonnes brought to a mandi in one day, to judge if it is big enough
  for (const v of VARIETIES) {
    yields[v] = estimateTomatoYield({ ...farm, variety: v });
    const tonnes = (v === chosen ? readOptional('actual') : null) ?? yields[v].expectedTonnes;
    const own = calculateTomatoMandiTrips({ ...transport, totalTonnes: tonnes });
    loads[v] = own.tonnesPerPicking ?? Math.min(own.capacity, tonnes);   // one picking, or one vehicle load
  }
  const hauled = readOptional('actual') ?? yields[chosen].expectedTonnes;
  const trips = calculateTomatoMandiTrips({ ...transport, totalTonnes: hauled });
  const { start, end } = planWindow();
  const rows = scanPlantDates(model, state, district, start, loads, (end - start) / DAY_MS + 1);
  view = {
    state, district, chosen, start, end, yields, hauled, trips,
    pickings: transport.totalPickings, packaging: transport.packaging,
    picks: rows.length ? bestPerVariety(rows) : [],
    best: rows.length ? bestRows(rows) : [],
    gov: liveRecords(state, district)
  };
  renderAll();
}

function renderEstimates() {
  const { chosen, yields, hauled, trips, pickings, packaging } = view;
  const y = yields[chosen];
  $('harvest-label').textContent = `${t('harvest')} (${t(chosen)})`;
  $('harvest-total').textContent = t('tonnes', { n: y.expectedTonnes });
  $('harvest-range').textContent = t('range', { min: y.minTonnes, max: y.maxTonnes });
  $('harvest-plants').textContent = t('plants', { n: inr(y.totalPlants) });
  $('trips-total').textContent = inr(trips.totalTrips);
  $('trips-for').textContent = t('forTonnes', { n: hauled });
  $('trips-load').textContent = t('perLoad', { n: trips.capacity });
  $('trips-picking').textContent = pickings ? t('perPicking', { trips: trips.tripsPerPicking, pickings }) : '';
  $('trips-containers').textContent = trips.containers
    ? t(packaging === 'wooden_boxes' ? 'boxesNeeded' : 'cratesNeeded', { n: inr(trips.containers) }) : '';
}

function renderAll() {
  const { state, district, start, end, best } = view;
  $('location-text').textContent = `${district}, ${state}`;
  renderEstimates();
  $('window').textContent = t('window', { start: fmt(start), end: fmt(end) });
  $('last-date-text').textContent = fmt(end);
  if (!$('calendar').hidden) renderCalendar();

  for (const el of document.querySelectorAll('.results')) el.hidden = best.length === 0;
  for (const el of document.querySelectorAll('.empty')) el.hidden = best.length !== 0;
  renderPicks();
  renderGov();
  renderChart();
  renderMandis();
}

// Numbers typed by the user, shown in the chosen language's digits
function showInputs() {
  for (const el of document.querySelectorAll('input.num')) {
    const shown = nativeDigits(asciiDigits(el.value), lang);
    if (shown === el.value) continue;
    const at = el.selectionStart;
    el.value = shown;
    if (document.activeElement === el) el.setSelectionRange(at, at);   // keep the cursor while typing
  }
}

function recalculateSoon() {
  if (!pending) pending = setTimeout(() => { pending = 0; calculate(); }, 120);
}

// The up and down buttons beside the number boxes
function stepInput(id, direction) {
  const el = $(id);
  const step = Number(el.getAttribute('step'));
  // An empty box starts from its usual value; actual harvest starts from the estimate
  const empty = asciiDigits(el.value).trim() === '';
  const from = !empty ? readNumber(id) : id === 'actual' ? view.yields[view.chosen].expectedTonnes : Number(el.defaultValue);
  const next = Math.min(Number(el.getAttribute('max')), Math.max(Number(el.getAttribute('min')), from + direction * step));
  const decimals = (el.getAttribute('step').split('.')[1] || '').length;
  el.value = nativeDigits(next.toFixed(decimals), lang);
  recalculateSoon();
}

function setUpSteppers() {
  let timer = 0;
  const stop = () => { clearTimeout(timer); clearInterval(timer); };
  for (const b of document.querySelectorAll('[data-step]')) {
    const press = () => stepInput(b.dataset.step, Number(b.dataset.dir));
    b.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      stop();
      press();
      timer = setTimeout(() => { timer = setInterval(press, 80); }, 400);   // held down: keep going
    });
    for (const name of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(name, stop);
    b.addEventListener('click', e => { if (e.detail === 0) press(); });   // keyboard
  }
  for (const el of document.querySelectorAll('input.num')) {
    el.addEventListener('input', recalculateSoon);
    el.addEventListener('change', calculate);
    el.addEventListener('keydown', e => {
      if (!el.step || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      stepInput(el.id, e.key === 'ArrowUp' ? 1 : -1);
    });
  }
}

// Planting can start tomorrow and ends on the date the farmer picks
function planWindow() {
  const start = todayInIndia() + DAY_MS;
  const latest = start + (MAX_SCAN_DAYS - 1) * DAY_MS;
  const wanted = lastDate ?? start + (SCAN_DAYS - 1) * DAY_MS;
  return { start, latest, end: Math.min(latest, Math.max(start, wanted)) };
}

// Own calendar, so that month names and digits follow the chosen language
function renderCalendar() {
  const { start, latest, end } = planWindow();
  const shown = new Date(calendarMonth);
  const year = shown.getUTCFullYear();
  const month = shown.getUTCMonth();
  const weekday = new Intl.DateTimeFormat([lang + '-IN', 'hi-IN'], { weekday: 'narrow', timeZone: 'UTC' });
  const names = WEEKDAY_NAMES[lang]?.split(' ') ?? [0, 1, 2, 3, 4, 5, 6].map(i => weekday.format(Date.UTC(2023, 0, 1 + i)));
  const head = names.map(n => `<span>${n}</span>`).join('');
  const blanks = '<span></span>'.repeat(new Date(calendarMonth).getUTCDay());
  let days = '';
  for (let d = 1; d <= new Date(Date.UTC(year, month + 1, 0)).getUTCDate(); d++) {
    const ms = Date.UTC(year, month, d);
    days += `<button type="button" data-date="${ms}" aria-pressed="${ms === end}" ${ms < start || ms > latest ? 'disabled' : ''}>${d}</button>`;
  }
  $('calendar').innerHTML = `
    <div class="calendar-head">
      <button type="button" data-month="-1" aria-label="&lt;" ${calendarMonth <= start ? 'disabled' : ''}>‹</button>
      <strong>${MONTH_NAMES[lang].split(' ')[month]} ${year}</strong>
      <button type="button" data-month="1" aria-label="&gt;" ${Date.UTC(year, month + 1, 1) > latest ? 'disabled' : ''}>›</button>
    </div>
    <div class="calendar-grid">${head}${blanks}${days}</div>`;
  localizePage($('calendar'), lang);
}

function showCalendar(open) {
  $('calendar').hidden = !open;
  $('last-date').setAttribute('aria-expanded', open);
  if (!open) return;
  const picked = new Date(planWindow().end);
  calendarMonth = Date.UTC(picked.getUTCFullYear(), picked.getUTCMonth(), 1);
  renderCalendar();
}

function onCalendarClick(e) {
  const button = e.target.closest('button');
  if (!button) return;
  if (button.dataset.month) {
    const m = new Date(calendarMonth);
    calendarMonth = Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + Number(button.dataset.month), 1);
    renderCalendar();
    return;
  }
  lastDate = Number(button.dataset.date);
  showCalendar(false);
  calculate();
}

// Ask the browser where the visitor is, and show that state, district and language.
// The position is only compared with places.json here; it is not sent anywhere.
function detectLocation() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    try {
      const place = nearestPlace(await getJson('data/places.json'), coords.latitude, coords.longitude);
      if (place && !userChose) showPlace(place.state, place.district);
    } catch { /* the chosen state and district stay */ }
  }, () => { /* refused or unavailable */ }, { timeout: 15000, maximumAge: 600000 });
}

function showPlace(state, district) {
  if (!model.geo[state]?.[district]) return;
  $('state').value = state;
  changeState(state);   // always opens in this state's own language, or Hindi
  fillDistricts();
  $('district').value = district;
  calculate();
}

function renderPicks() {
  const { picks, yields } = view;
  if (!picks.length) { $('picks').innerHTML = ''; return; }
  const money = p => yields[p.variety].expectedTonnes * p.row.priceTonne;
  const top = picks.reduce((a, b) => (money(b) > money(a) ? b : a));
  $('picks').innerHTML = [top, ...picks.filter(p => p !== top)].map(({ variety: v, row, fallback }) => `
    <article class="pick ${v === top.variety ? 'top' : ''}">
      <header>
        <h3>${t(v)}</h3>
        ${v === top.variety ? `<b>${t('topPick')}</b>` : ''}
      </header>
      <span class="caption">${t('price')}</span>
      <div class="big-price">₹${row.priceKg.toFixed(2)}<small>${t('perKg')}</small></div>
      <span class="caption">${t('perTonne', { n: inr(row.priceTonne) })}</span>
      <dl>
        <div><dt>${t('plantOn')}</dt><dd>${fmt(row.plant)}</dd></div>
        <div><dt>${t('sellOn')}</dt><dd>${fmt(row.harvest)}</dd></div>
        <div class="wide"><dt>${t('sellAt')}</dt><dd>${esc(row.mandi)}</dd><small>${t('trades', { n: row.dailyVol })}</small></div>
      </dl>
      <div class="earning"><span>${t('earning', { n: yields[v].expectedTonnes })}</span><strong>₹${inr(yields[v].expectedTonnes * row.priceTonne)}</strong></div>
      ${fallback ? `<p class="note warn">${t('fallback')}</p>` : ''}
    </article>`).join('');
}

function renderGov() {
  const { gov } = view;
  $('gov').hidden = gov.length === 0;   // shown only when there are government prices
  if (gov.length) {
    const ist = new Date(Date.parse(live.fetched_at) + 330 * 60000);   // India is UTC+5:30
    const time = `${fmt(ist.getTime())} ${String(ist.getUTCHours()).padStart(2, '0')}:${String(ist.getUTCMinutes()).padStart(2, '0')}`;
    $('gov-status').textContent = t('govUpdated', { time });
  }
  $('gov-list').innerHTML = gov.map(r => {
    const p = parseFloat(r.modal_price);
    return `<article class="commodity-card">
      <div class="commodity-copy"><h3>${esc(r.market)}</h3><span>${esc(r.variety)}</span><small>${t('auction', { date: esc(r.arrival_date) })}</small></div>
      <div class="commodity-price"><strong>${Number.isFinite(p) ? '₹' + (p / 100).toFixed(2) : '-'}<small>${t('perKg')}</small></strong></div>
    </article>`;
  }).join('');
}

function renderMandis() {
  $('chips').innerHTML = ['all', ...VARIETIES].map(v =>
    `<button type="button" data-variety="${v}" aria-pressed="${v === variety}">${t(v)}</button>`).join('');

  const query = $('search').value.trim().toLowerCase();
  const rows = view.best.filter(r => (variety === 'all' || r.variety === variety) && (r.mandi + ' ' + localizeText(r.mandi, lang)).toLowerCase().includes(asciiDigits(query)));
  const sort = $('sort').value;
  // Recommended: High mandis by price, then Medium by price, then Low by price
  if (sort === 'safe') rows.sort((a, b) => a.tier - b.tier || b.priceQ - a.priceQ);
  if (sort === 'price') rows.sort((a, b) => b.priceQ - a.priceQ);
  if (sort === 'name') rows.sort((a, b) => localizeText(a.mandi, lang).localeCompare(localizeText(b.mandi, lang), lang));

  $('mandi-list').innerHTML = rows.map(r => {
    const level = [['high', 'liqHigh'], ['mid', 'liqMid'], ['low', 'liqLow']][r.tier];
    return `<article class="commodity-card">
      <div class="commodity-copy">
        <h3>${esc(r.mandi)}</h3>
        <span>${t(r.variety)}</span>
        <small>${t('plantOn')}: ${fmt(r.plant)}</small>
        <small>${t('sellOn')}: ${fmt(r.harvest)}</small>
      </div>
      <div class="commodity-price">
        <strong>₹${r.priceKg.toFixed(2)}<small>${t('perKg')}</small></strong>
        <small>${t('perTonne', { n: inr(r.priceTonne) })}</small>
      </div>
      <div class="liquidity"><span class="${level[0]}">${t(level[1])}</span><small>${t('perDay', { n: r.dailyVol })}</small></div>
    </article>`;
  }).join('') || (view.best.length ? `<p class="note">${t('noMatch')}</p>` : '');
  showInputs();
  localizePage(shell, lang);
}

// Grouped horizontal bars: one card per mandi, one bar per variety
function renderChart() {
  const { best } = view;
  const max = Math.max(...best.map(r => r.priceKg));
  const mandis = [...new Set(best.map(r => r.mandi))];
  $('chart').innerHTML = mandis.map(m => `<div class="card group"><h3>${esc(m)}</h3>` +
    VARIETIES.map(v => {
      const r = best.find(x => x.mandi === m && x.variety === v);
      const tip = `${m} · ${t(v)}: ₹${r.priceKg}${t('perKg')} · ${t('plantOn')}: ${fmt(r.plant)}`;
      return `<div class="bar-row" tabindex="0" title="${esc(tip)}">
        <span class="bar-name">${t(v)}</span>
        <span class="track"><span class="bar ${v}" style="width:${Math.max(0, r.priceKg / max * 100)}%"></span></span>
        <span class="bar-value">₹${r.priceKg.toFixed(2)}</span>
        <small class="bar-date">${t('plantOn')}: ${fmt(r.plant)}</small></div>`;
    }).join('') + '</div>').join('');
}

function showScreen() {
  const wanted = location.hash.slice(1);
  const name = SCREENS.includes(wanted) ? wanted : 'home';
  for (const s of SCREENS) $('screen-' + s).hidden = !model || s !== name;
  for (const b of document.querySelectorAll('.bottom-nav button')) {
    if (b.dataset.go === name) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  $('scroll').scrollTop = 0;
}

async function getJson(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

async function init() {
  selectedState = remembered('state') || selectedState;
  const saved = remembered('lang');
  if (languagesFor(selectedState).includes(saved)) lang = saved;
  applyLanguage();

  $('language').addEventListener('click', () => {
    const offered = languagesFor(selectedState);
    lang = offered[(offered.indexOf(lang) + 1) % offered.length];
    remember('lang', lang);
    applyLanguage();
  });
  for (const b of document.querySelectorAll('[data-go]')) {
    b.addEventListener('click', () => { location.hash = b.dataset.go; });
  }
  window.addEventListener('hashchange', showScreen);
  showScreen();

  try {
    [model, live] = await Promise.all([
      getJson('data/model.json'),
      getJson('data/live.json', { cache: 'no-cache' }).catch(() => live)
    ]);
  } catch (e) {
    $('loading').dataset.i18n = 'loadError';
    $('loading').textContent = t('loadError');
    return;
  }

  fillSelect($('state'), Object.keys(model.geo).sort(), selectedState);
  selectedState = $('state').value;
  fillDistricts();
  $('state').addEventListener('change', () => { userChose = true; changeState($('state').value); fillDistricts(); calculate(); });
  $('district').addEventListener('change', () => { userChose = true; });
  $('staking').addEventListener('change', () => { stakingChoice = $('staking').value; });
  for (const id of ['district', 'variety', 'setup', 'spacing', 'staking', 'irrigation', 'season', 'vehicle', 'packaging']) {
    $(id).addEventListener('change', calculate);
  }
  setUpSteppers();
  $('last-date').addEventListener('click', () => showCalendar($('calendar').hidden));
  $('calendar').addEventListener('click', onCalendarClick);
  $('inputs').addEventListener('submit', e => { e.preventDefault(); calculate(); });
  $('search').addEventListener('input', renderMandis);
  $('sort').addEventListener('change', renderMandis);
  $('chips').addEventListener('click', e => {
    if (!e.target.dataset.variety) return;
    variety = e.target.dataset.variety;
    renderMandis();
  });
  $('location').addEventListener('click', () => {
    location.hash = 'home';
    setTimeout(() => { $('state').scrollIntoView({ block: 'center' }); $('state').focus(); }, 50);
  });

  $('loading').hidden = true;
  showScreen();
  calculate();
  detectLocation();
}

init();
