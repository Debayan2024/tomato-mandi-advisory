/* User interface. Calculations live in engine.js. */
const $ = id => document.getElementById(id);
const ICONS = { Hybrid: '🍅', Deshi: '🌿', Other: '🌱' };

const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => Math.round(n).toLocaleString('en-IN');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmt(ms, withYear = true) {
  const d = new Date(ms);
  const s = String(d.getUTCDate()).padStart(2, '0') + '-' + MONTHS[d.getUTCMonth()];
  return withYear ? s + '-' + d.getUTCFullYear() : s;
}

let model = null;
let live = { records: [], fetched_at: null };
let sortState = null;   // {key, dir}; null = recommended order
let tableRows = [];

const COLUMNS = [
  { key: 'mandi', label: 'Mandi' },
  { key: 'variety', label: 'Variety' },
  { key: 'plant', label: 'Best Plant Date', show: r => fmt(r.plant) },
  { key: 'harvest', label: 'Expected Harvest Date', show: r => fmt(r.harvest) },
  { key: 'priceKg', label: 'Expected Price (₹/kg)', num: true, show: r => r.priceKg.toFixed(2) },
  { key: 'priceTonne', label: 'Expected Price (₹/tonne)', num: true, show: r => inr(r.priceTonne) },
  { key: 'dailyVol', label: 'Daily Vol (Tonnes)', num: true },
  { key: 'liquidity', label: 'Liquidity Status' }
];

function fillSelect(el, values, preferred) {
  el.innerHTML = values.map(v => `<option>${esc(v)}</option>`).join('');
  el.value = values.includes(preferred) ? preferred : values[0];
}

function fillDistricts() {
  fillSelect($('district'), Object.keys(model.geo[$('state').value]).sort(), 'Nashik');
}

function readNumber(id) {
  const el = $(id);
  const v = Number(el.value);
  if (el.value === '' || !Number.isFinite(v)) return Number(el.defaultValue);
  return Math.min(Number(el.max), Math.max(Number(el.min), v));
}

function liveRecords(state, district) {
  const norm = s => String(s ?? '').trim().toLowerCase();
  return live.records
    .filter(r => norm(r.state) === norm(state) && norm(r.district) === norm(district))
    .slice(0, 10);
}

function render() {
  const state = $('state').value;
  const district = $('district').value;
  const acres = readNumber('acres');
  const seeds = readNumber('seeds');
  const today = todayInIndia();
  const start = today + DAY_MS;
  const end = start + (SCAN_DAYS - 1) * DAY_MS;
  const plan = harvestPlan(acres, seeds);

  $('window').innerHTML = `📅 <b>Today:</b> ${fmt(today)}<br>🌱 <b>Planting window:</b> ${fmt(start, false)} to ${fmt(end)}`;

  const note = $('seed-note');
  note.hidden = false;
  if (plan.coverable < acres) {
    note.className = 'note warn';
    note.textContent = `⚠️ ${seeds} g seeds cover only ~${plan.planted.toFixed(2)} of your ${acres} acres. Harvest is calculated for the planted area.`;
  } else if (plan.coverable > acres * 1.2) {
    note.className = 'note';
    note.textContent = 'ℹ️ You have more seeds than your land needs. Extra seeds will not increase harvest.';
  } else {
    note.hidden = true;
  }
  $('harvest').innerHTML = `🌾 <b>Expected Total Harvest:</b> ~${plan.tonnes} Tonnes<br><i>(~${plan.trip} Tonnes per mandi trip)</i>`;

  const records = liveRecords(state, district);
  renderLive(records);

  const rows = scanPlantDates(model, state, district, start, plan.trip);
  $('results').hidden = rows.length === 0;
  $('empty').hidden = rows.length !== 0;
  if (!rows.length) return;

  const picks = bestPerVariety(rows);
  const points = picks.map(({ variety, row, fallback }) => {
    const money = plan.tonnes * row.priceTonne;
    const warn = fallback ? ' <i>(⚠️ no mandi here safely absorbs a full trip, showing the biggest market)</i>' : '';
    return `<p>${ICONS[variety]} <b>${variety}:</b> Plant <b>${variety}</b> on <b class="date">${fmt(row.plant)}</b>
      and sell at <b>${esc(row.mandi)}</b> on <b class="date">${fmt(row.harvest)}</b>
      (expected harvest date, mandi trades <b>${row.dailyVol} Tonnes/day</b>) so that you earn the most.${warn}<br>
      Expected maximum price: <span class="price">₹${row.priceKg}/kg (₹${inr(row.priceTonne)}/tonne)</span><br>
      For your <b>~${plan.tonnes} Tonnes</b> harvest, maximum expected earning: <span class="money">₹${inr(money)}/-</span></p>`;
  }).join('');

  $('story').innerHTML = `<h2>🏆 Your Optimal Planting &amp; Profit Recommendation</h2>
    <p>For your <b>${acres} Acre</b> land (with <b>${seeds}g seeds</b>), your expected tomato harvest will be
    <b>~${plan.tonnes} Tonnes</b>. Looking at the next ${SCAN_DAYS} days for planting
    (<b>${fmt(start)}</b> to <b>${fmt(end)}</b>, starting tomorrow):</p>${points}
    <p class="fine">Earning = harvest (Tonnes) x expected price. It is gross sales value, before seed, labour,
    transport and commission costs. Prices are estimates: in testing, the model was off by about ₹9 per kg on average.</p>`;

  $('cards').innerHTML = picks.map(({ variety, row }) => `<div class="card">
      <h3>${ICONS[variety]} ${variety} - Best Price</h3>
      <div class="big">₹${row.priceKg} / kg</div>
      <i>(₹${inr(row.priceTonne)} / tonne)</i><br>
      Plant: <b>${fmt(row.plant)}</b><br>
      Harvest/Sell: <b>${fmt(row.harvest)}</b><br>
      Mandi: <b>${esc(row.mandi)}</b><br>
      Total for ${plan.tonnes} Tonnes: <b>₹${inr(plan.tonnes * row.priceTonne)}/-</b>
    </div>`).join('');

  tableRows = bestRows(rows);
  renderTable();
  renderChart();
}

function renderLive(records) {
  const badge = $('badge');
  $('live').hidden = records.length === 0;
  if (!records.length) {
    badge.className = 'note';
    badge.textContent = '⚪ Running on Offline AI Model';
    return;
  }
  const updated = new Date(live.fetched_at).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short'
  });
  badge.className = 'note good';
  badge.textContent = '🟢 Government Mandi Data Available';
  $('live-title').textContent = `🟢 Agmarknet Government Feed: real mandi auctions (fetched ${updated} IST)`;
  $('live-table').innerHTML =
    '<thead><tr><th>Mandi</th><th>Variety</th><th class="num">Mandi Price (₹/kg)</th><th>Auction Date</th></tr></thead><tbody>' +
    records.map(r => {
      const p = parseFloat(r.modal_price);
      return `<tr><td>${esc(r.market)}</td><td>${esc(r.variety)}</td>
        <td class="num">${Number.isFinite(p) ? (p / 100).toFixed(2) : '-'}</td><td>${esc(r.arrival_date)}</td></tr>`;
    }).join('') + '</tbody>';
}

function renderTable() {
  const rows = [...tableRows];
  if (sortState) {
    const { key, dir } = sortState;
    rows.sort((a, b) => dir * (typeof a[key] === 'string' ? a[key].localeCompare(b[key]) : a[key] - b[key]));
  }
  const head = COLUMNS.map(c => {
    const arrow = sortState && sortState.key === c.key ? (sortState.dir > 0 ? ' ▲' : ' ▼') : '';
    return `<th class="${c.num ? 'num' : ''}"><button type="button" data-key="${c.key}">${c.label}${arrow}</button></th>`;
  }).join('');
  const body = rows.map(r => '<tr>' + COLUMNS.map(c =>
    `<td class="${c.num ? 'num' : ''}">${esc(c.show ? c.show(r) : r[c.key])}</td>`).join('') + '</tr>').join('');
  $('table').innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
}

// Grouped horizontal bars: one group per mandi, one bar per variety
function renderChart() {
  const max = Math.max(...tableRows.map(r => r.priceKg));
  const mandis = [...new Set(tableRows.map(r => r.mandi))];
  $('chart').innerHTML = mandis.map(m => `<div class="group"><div class="mandi">${esc(m)}</div>` +
    VARIETIES.map(v => {
      const r = tableRows.find(x => x.mandi === m && x.variety === v);
      const tip = `${m} · ${v}: ₹${r.priceKg}/kg, plant ${fmt(r.plant)}`;
      return `<div class="bar-row" tabindex="0" title="${esc(tip)}">
        <span class="bar-name">${v}</span>
        <span class="track"><span class="bar ${v}" style="width:${Math.max(0, r.priceKg / max * 100)}%"></span></span>
        <span class="bar-value">₹${r.priceKg.toFixed(2)}</span></div>`;
    }).join('') + '</div>').join('');
}

function showTab(name) {
  for (const t of ['table', 'chart']) {
    $('tab-' + t).setAttribute('aria-selected', String(t === name));
    $('panel-' + t).hidden = t !== name;
  }
}

async function getJson(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

async function init() {
  try {
    [model, live] = await Promise.all([
      getJson('data/model.json'),
      getJson('data/live.json', { cache: 'no-cache' }).catch(() => live)
    ]);
  } catch (e) {
    $('loading').textContent = 'Could not load the price model. Please check your internet and reload the page.';
    return;
  }
  fillSelect($('state'), Object.keys(model.geo).sort(), 'Maharashtra');
  fillDistricts();
  $('state').addEventListener('change', () => { fillDistricts(); render(); });
  for (const id of ['district', 'acres', 'seeds']) $(id).addEventListener('change', render);
  $('inputs').addEventListener('submit', e => { e.preventDefault(); render(); });
  $('table').addEventListener('click', e => {
    const key = e.target.dataset.key;
    if (!key) return;
    sortState = { key, dir: sortState && sortState.key === key ? -sortState.dir : 1 };
    renderTable();
  });
  $('tab-table').addEventListener('click', () => showTab('table'));
  $('tab-chart').addEventListener('click', () => showTab('chart'));
  $('loading').hidden = true;
  render();
}

init();
