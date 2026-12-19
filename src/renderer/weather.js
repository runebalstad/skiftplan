import { h, clear } from './ui.js';
import { state } from './state.js';
import { WEEKDAYS, weekdayIndex, day, diffDays, today, capitalize } from '../lib/dates.js';

let cache = null; // { key, at, series }
let loading = null;
let lastError = null;

const BASE_TEXT = {
  clearsky: 'Klarvær', fair: 'Lettskyet', partlycloudy: 'Delvis skyet', cloudy: 'Skyet', fog: 'Tåke',
  lightrain: 'Lett regn', rain: 'Regn', heavyrain: 'Kraftig regn',
  lightrainshowers: 'Lette regnbyger', rainshowers: 'Regnbyger', heavyrainshowers: 'Kraftige regnbyger',
  lightsleet: 'Lett sludd', sleet: 'Sludd', heavysleet: 'Kraftig sludd',
  lightsleetshowers: 'Lette sluddbyger', sleetshowers: 'Sluddbyger', heavysleetshowers: 'Kraftige sluddbyger',
  lightsnow: 'Lett snø', snow: 'Snø', heavysnow: 'Kraftig snø',
  lightsnowshowers: 'Lette snøbyger', snowshowers: 'Snøbyger', heavysnowshowers: 'Kraftige snøbyger',
};

export function symbolText(code) {
  if (!code) return '';
  let base = code.split('_')[0];
  const thunder = base.endsWith('andthunder');
  if (thunder) base = base.replace(/andthunder$/, '');
  const t = BASE_TEXT[base] || base;
  return thunder ? `${t} og torden` : t;
}

const COMPASS = ['nord', 'nordøst', 'øst', 'sørøst', 'sør', 'sørvest', 'vest', 'nordvest'];
export const windFrom = (deg) => COMPASS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];

/** Effective (wind chill) temperature, used below 10 °C with some wind. */
export function feelsLike(t, ms) {
  const v = ms * 3.6;
  if (t > 10 || v < 4.8) return t;
  return 13.12 + 0.6215 * t - 11.37 * v ** 0.16 + 0.3965 * t * v ** 0.16;
}

const round = (n) => Math.round(n);

function parse(body) {
  return (body?.properties?.timeseries || []).map((p) => {
    const i = p.data.instant.details;
    const n1 = p.data.next_1_hours;
    const n6 = p.data.next_6_hours;
    return {
      time: new Date(p.time),
      temp: i.air_temperature,
      wind: i.wind_speed,
      dir: i.wind_from_direction,
      pressure: i.air_pressure_at_sea_level,
      symbol: (n1 || n6)?.summary?.symbol_code,
      precip: n1 ? n1.details.precipitation_amount : n6 ? n6.details.precipitation_amount : null,
      precip6: n6?.details?.precipitation_amount ?? null,
    };
  });
}

/** Fetches (at most every 30 minutes) and re-renders when data arrives. */
export function ensureWeather(onReady) {
  const loc = state.data.settings.location;
  if (!loc) return;
  const key = `${loc.lat},${loc.lon}`;
  if (cache && cache.key === key && Date.now() - cache.at < 30 * 60 * 1000) return;
  if (loading) return;
  loading = window.skiftplan
    .weather(loc.lat, loc.lon)
    .then((body) => {
      cache = { key, at: Date.now(), series: parse(body) };
      lastError = null;
    })
    .catch((err) => {
      lastError = err.message || String(err);
    })
    .finally(() => {
      loading = null;
      onReady();
    });
}

const current = () => {
  if (!cache) return null;
  const now = Date.now();
  return cache.series.find((p) => p.time.getTime() + 3600 * 1000 > now) || cache.series[0];
};

/** Small block for the Today panel. */
export function weatherSummary() {
  const loc = state.data.settings.location;
  if (!loc) return null;
  const c = current();
  if (!c) return h('p', { class: 'weather-mini muted' }, lastError ? 'Værvarselet er ikke tilgjengelig.' : 'Henter vær …');
  return h(
    'button',
    { class: 'weather-mini', onclick: () => document.dispatchEvent(new CustomEvent('show-view', { detail: 'weather' })) },
    h('b', { class: c.temp < 0 ? 'cold' : 'warm' }, `${round(c.temp)}°`),
    h('span', null, symbolText(c.symbol), h('small', null, loc.name.split(',')[0])),
  );
}

export function renderWeather(root) {
  const loc = state.data.settings.location;
  if (!loc) {
    clear(root, h('div', { class: 'weather empty' },
      h('p', null, 'Velg et sted for å se værvarselet.'),
      h('button', { class: 'btn primary', onclick: () => document.dispatchEvent(new CustomEvent('open-settings', { detail: 'place' })) }, 'Velg sted')));
    return;
  }
  const c = current();
  if (!c) {
    clear(root, h('div', { class: 'weather empty' }, h('p', null, lastError ? `Fikk ikke hentet været: ${lastError}` : 'Henter vær …')));
    return;
  }

  const now = Date.now();
  const hours = cache.series.filter((p) => p.time.getTime() >= now - 3600 * 1000).slice(0, 24);

  // Day summaries: min/max and precipitation, symbol near midday.
  const days = new Map();
  for (const p of cache.series) {
    const d = day(p.time.getFullYear(), p.time.getMonth(), p.time.getDate());
    const k = d.getTime();
    if (diffDays(today(), d) < 0) continue;
    if (!days.has(k)) days.set(k, { d, min: Infinity, max: -Infinity, precip: 0, symbol: null, seen6: new Set() });
    const x = days.get(k);
    x.min = Math.min(x.min, p.temp);
    x.max = Math.max(x.max, p.temp);
    const hr = p.time.getHours();
    if (p.precip6 != null && hr % 6 === 0 && !x.seen6.has(hr)) {
      x.precip += p.precip6;
      x.seen6.add(hr);
    }
    if (p.symbol && (!x.symbol || Math.abs(hr - 13) < Math.abs(x.symbolHour - 13))) {
      x.symbol = p.symbol;
      x.symbolHour = hr;
    }
  }
  const daily = [...days.values()].slice(0, 9);
  const fl = feelsLike(c.temp, c.wind);
  const time = (d) => `${String(d.getHours()).padStart(2, '0')}`;

  clear(
    root,
    h('div', { class: 'weather' },
      h('header', { class: 'weather-now' },
        h('div', { class: `w-temp ${c.temp < 0 ? 'cold' : 'warm'}` }, `${round(c.temp)}°`),
        h('div', { class: 'w-desc' },
          h('h2', null, symbolText(c.symbol)),
          h('p', null, `${loc.name}`),
          h('p', null,
            Math.round(fl) !== Math.round(c.temp) ? `Føles som ${round(fl)}°. ` : '',
            `${c.wind.toFixed(1).replace('.', ',')} m/s fra ${windFrom(c.dir)}. `,
            c.precip ? `${String(c.precip).replace('.', ',')} mm neste time.` : 'Ikke nedbør neste time.')),
      ),
      h('div', { class: 'w-cols' },
        h('table', { class: 'w-table' },
          h('caption', null, 'Neste døgn'),
          h('thead', null, h('tr', null, h('th', null, 'Kl.'), h('th', null, 'Vær'), h('th', { class: 'n' }, 'Temp'), h('th', { class: 'n' }, 'Nedbør'), h('th', { class: 'n' }, 'Vind'))),
          h('tbody', null, hours.map((p) => h('tr', null,
            h('td', null, time(p.time)),
            h('td', null, symbolText(p.symbol)),
            h('td', { class: `n ${p.temp < 0 ? 'cold' : 'warm'}` }, `${round(p.temp)}°`),
            h('td', { class: 'n' }, p.precip ? `${String(p.precip).replace('.', ',')} mm` : ''),
            h('td', { class: 'n' }, `${round(p.wind)} m/s`, h('span', { class: 'arrow', style: { transform: `rotate(${p.dir + 180}deg)` } }, '↑')))))),
        h('table', { class: 'w-table' },
          h('caption', null, 'Langtidsvarsel'),
          h('thead', null, h('tr', null, h('th', null, 'Dag'), h('th', null, 'Vær'), h('th', { class: 'n' }, 'Min / maks'), h('th', { class: 'n' }, 'Nedbør'))),
          h('tbody', null, daily.map((x) => h('tr', null,
            h('td', null, diffDays(today(), x.d) === 0 ? 'I dag' : `${capitalize(WEEKDAYS[weekdayIndex(x.d)])} ${x.d.getDate()}.`),
            h('td', null, symbolText(x.symbol)),
            h('td', { class: 'n' }, `${round(x.min)}° / ${round(x.max)}°`),
            h('td', { class: 'n' }, x.precip ? `${x.precip.toFixed(1).replace('.', ',')} mm` : '')))))),
      h('p', { class: 'credit' }, 'Værdata fra Meteorologisk institutt (CC BY 4.0).'),
    ),
  );
}
