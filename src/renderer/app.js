import { h, clear, icons, iconButton } from './ui.js';
import { state, loadState, onChange, render, commit, flush } from './state.js';
import { renderMonth, renderYear, dayCard, statusFor } from './calendar.js';
import { renderLeft, renderRight, renderOnDuty, tickClock } from './panels.js';
import { openSettings, openPrint } from './dialogs.js';
import { openWallpaper } from './wallpaper.js';
import { renderWeather, ensureWeather } from './weather.js';
import { loadThemes, applyTheme, followSystem } from './theme.js';
import { loadCalendars, syncDue, openCalendars } from './calendars.js';
import { openDialog } from './dialogs.js';
import { upcomingReminders } from '../lib/reminders.js';
import { ZOOM_STEPS } from '../lib/store.js';
import { parseNamedays, setNamedays, hasNamedays } from '../lib/namedays.js';
import { toast } from './ui.js';

let lastReminders = '';
/** Hands the next shift reminders to the system (timers on desktop, OS alarms on phones). */
function syncReminders() {
  const s = state.data.settings;
  const list = s.reminders
    ? upcomingReminders(state.data, { teamId: state.data.myTeam, minutesBefore: s.remindMinutes, days: 21, limit: 60 })
    : [];
  const payload = list.map((r) => ({ id: r.id, at: r.at.toISOString(), title: r.title, body: r.body }));
  const key = JSON.stringify(payload);
  if (key === lastReminders || !window.skiftplan.setReminders) return;
  lastReminders = key;
  window.skiftplan.setReminders(payload).catch((err) => console.error('reminders', err));
}
import { MONTHS, day, today, fromKey, capitalize, sameDay, addDays } from '../lib/dates.js';

const $ = (id) => document.getElementById(id);

function setView(view) {
  state.ui.view = view;
  if (view !== 'weather') state.data.settings.view = view;
  commit();
}

function move(step) {
  const c = state.ui.cursor;
  state.ui.cursor = state.ui.view === 'year' ? day(c.getFullYear() + step, 0, 1) : day(c.getFullYear(), c.getMonth() + step, 1);
  render();
}

function goToday() {
  state.ui.cursor = day(today().getFullYear(), today().getMonth(), 1);
  state.ui.selected = today();
  if (state.ui.view === 'weather') state.ui.view = state.data.settings.view;
  render();
}

let fullscreen = false;

/** Collapsed side panels give the calendar the room. */
function applyLayout() {
  const s = state.data.settings;
  document.body.classList.toggle('hide-left', !!s.hideLeft);
  document.body.classList.toggle('hide-right', !!s.hideRight);
}

function togglePanel(key) {
  state.data.settings[key] = !state.data.settings[key];
  commit();
}

function setZoom(f, announce = true) {
  state.data.settings.zoom = f;
  window.skiftplan.setZoom(f);
  if (announce) toast(`Størrelse ${Math.round(f * 100)} %`);
  commit();
}

function stepZoom(dir) {
  const cur = state.data.settings.zoom;
  const i = ZOOM_STEPS.indexOf(cur);
  const next = dir === 0 ? 1 : ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, (i < 0 ? 4 : i) + dir))];
  if (next !== cur || dir === 0) setZoom(next);
}

async function toggleFullscreen() {
  fullscreen = await window.skiftplan.toggleFullscreen();
  renderBar();
}

function renderBar() {
  const { ui, data } = state;
  const mobile = !!window.skiftplan.mobile;
  const c = ui.cursor;
  const title = ui.view === 'year' ? String(c.getFullYear()) : ui.view === 'weather' ? 'Vær' : `${capitalize(MONTHS[c.getMonth()])} ${c.getFullYear()}`;
  const seg = (view, label) =>
    h('button', { class: ui.view === view ? 'on' : '', 'aria-pressed': String(ui.view === view), onclick: () => setView(view) }, label);

  clear(
    $('bar'),
    mobile ? null : iconButton(icons.panelLeft, data.settings.hideLeft ? 'Vis venstre panel' : 'Skjul venstre panel', () => togglePanel('hideLeft'), { class: `panel-toggle ${data.settings.hideLeft ? 'off' : ''}` }),
    h('div', { class: 'nav' },
      iconButton(icons.prev, ui.view === 'year' ? 'Forrige år' : 'Forrige måned', () => move(-1), { class: ui.view === 'weather' ? 'hide' : '' }),
      h('h1', null, title),
      iconButton(icons.next, ui.view === 'year' ? 'Neste år' : 'Neste måned', () => move(1), { class: ui.view === 'weather' ? 'hide' : '' }),
      h('button', { class: 'btn ghost', onclick: goToday }, 'I dag')),
    h('div', { class: 'seg' }, seg('month', 'Måned'), seg('year', 'År'), seg('weather', 'Vær')),
    h('div', { class: 'teams', role: 'group', 'aria-label': 'Vis lag' },
      data.teams.map((t) =>
        h('button', {
          class: `team-chip ${t.id === ui.team ? 'on' : ''} ${t.id === data.myTeam ? 'mine' : ''}`,
          title: t.id === data.myTeam ? `${t.name} (mitt lag)` : t.name,
          'aria-pressed': String(t.id === ui.team),
          onclick: () => { ui.team = t.id; render(); },
        }, t.id.length <= 2 ? t.id : t.name))),
    h('div', { class: 'actions' },
      iconButton(icons.calendar, 'Kalendere', () => openCalendars(openDialog)),
      window.skiftplan.mobile ? null : iconButton(icons.print, 'Skriv ut (Ctrl+P)', openPrint),
      iconButton(icons.image, 'Bakgrunnsbilde', openWallpaper),
      iconButton(icons.settings, 'Oppsett', () => openSettings()),
      mobile ? null : iconButton(fullscreen ? icons.fullscreenExit : icons.fullscreen, fullscreen ? 'Avslutt fullskjerm (F11)' : 'Fullskjerm (F11)', toggleFullscreen),
      mobile ? null : iconButton(icons.panelRight, data.settings.hideRight ? 'Vis høyre panel' : 'Skjul høyre panel', () => togglePanel('hideRight'), { class: `panel-toggle ${data.settings.hideRight ? 'off' : ''}` })),
  );
}

function renderMain() {
  const main = $('main');
  main.dataset.view = state.ui.view;
  const body = h('div', { class: 'main-body' });
  const banner = !state.data.configured
    ? h('div', { class: 'banner' },
        h('p', null, 'Hvilket lag går du på?'),
        h('div', { class: 'banner-teams' }, state.data.teams.map((t) => h('button', {
          class: 'team-chip',
          onclick: () => {
            state.data.myTeam = t.id;
            state.data.configured = true;
            state.ui.team = t.id;
            commit();
          },
        }, t.id.length <= 2 ? t.id : t.name))))
    : null;
  clear(main, banner, body);
  if (state.ui.view === 'year') renderYear(body);
  else if (state.ui.view === 'weather') renderWeather(body);
  else renderMonth(body);
}

function renderAll() {
  hideTip();
  applyTheme();
  applyLayout();
  renderBar();
  renderMain();
  renderLeft($('left'));
  renderRight($('right'));
  renderOnDuty($('on-duty'));
  syncReminders();
  if (state.data.settings.showNamedays && !hasNamedays()) loadNamedays();
}

// --- Hover card and selection ----------------------------------------------------

const tip = () => $('tip');
let tipDate = null;

function showTip(cell, x, y) {
  const key = cell.dataset.date;
  if (tipDate !== key) {
    clear(tip(), dayCard(fromKey(key)));
    tipDate = key;
  }
  tip().hidden = false;
  const r = tip().getBoundingClientRect();
  const left = Math.min(window.innerWidth - r.width - 12, x + 16);
  const top = y + r.height + 24 > window.innerHeight ? y - r.height - 12 : y + 18;
  tip().style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
}

function hideTip() {
  tip().hidden = true;
  tipDate = null;
}

function wireCalendar() {
  const main = $('main');
  main.addEventListener('mousemove', (e) => {
    const cell = e.target.closest('[data-date]');
    if (!cell) return hideTip();
    showTip(cell, e.clientX, e.clientY);
    $('hover-info').textContent = statusFor(fromKey(cell.dataset.date));
  });
  main.addEventListener('mouseleave', () => {
    hideTip();
    $('hover-info').textContent = '';
  });
  main.addEventListener('click', (e) => {
    const cell = e.target.closest('[data-date]');
    if (!cell) return;
    state.ui.selected = fromKey(cell.dataset.date);
    render();
  });
  main.addEventListener('dblclick', (e) => {
    if (e.target.closest('[data-date]')) document.querySelector('#right textarea.note')?.focus();
  });
}

function wireKeys() {
  document.addEventListener('keydown', (e) => {
    // Size and fullscreen work everywhere, also with a dialog open.
    if (e.ctrlKey || e.metaKey) {
      if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') { e.preventDefault(); return stepZoom(1); }
      if (e.key === '-' || e.code === 'NumpadSubtract') { e.preventDefault(); return stepZoom(-1); }
      if (e.key === '0' || e.code === 'Numpad0') { e.preventDefault(); return stepZoom(0); }
    }
    if (e.key === 'F11' && !window.skiftplan.mobile) { e.preventDefault(); return toggleFullscreen(); }
    if (document.querySelector('dialog[open]')) return;
    const typing = e.target instanceof Element && e.target.closest('input, textarea, select');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      return openPrint();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
      e.preventDefault();
      return document.querySelector('#right textarea.note')?.focus();
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'PageUp') move(-1);
    else if (e.key === 'PageDown') move(1);
    else if (e.key === 'Home' || e.key.toLowerCase() === 't') goToday();
    else if (e.key.toLowerCase() === 'm') setView('month');
    else if (e.key.toLowerCase() === 'å' || e.key.toLowerCase() === 'y') setView('year');
    else if (e.key.toLowerCase() === 'v') setView('weather');
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && state.ui.view !== 'weather') {
      e.preventDefault();
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: state.ui.view === 'year' ? -31 : -7, ArrowDown: state.ui.view === 'year' ? 31 : 7 }[e.key];
      const next = state.ui.view === 'year' && Math.abs(delta) === 31
        ? day(state.ui.selected.getFullYear(), state.ui.selected.getMonth() + Math.sign(delta), state.ui.selected.getDate())
        : addDays(state.ui.selected, delta);
      state.ui.selected = next;
      const c = state.ui.cursor;
      if (state.ui.view === 'month' && (next.getMonth() !== c.getMonth() || next.getFullYear() !== c.getFullYear())) {
        state.ui.cursor = day(next.getFullYear(), next.getMonth(), 1);
      } else if (state.ui.view === 'year' && next.getFullYear() !== c.getFullYear()) {
        state.ui.cursor = day(next.getFullYear(), 0, 1);
      }
      render();
    }
  });
}

// --- Start ------------------------------------------------------------------------

/** Name days are fetched (and cached) only when they are switched on. */
let namedaysTried = false;
async function loadNamedays() {
  if (!state.data.settings.showNamedays || hasNamedays() || namedaysTried) return;
  namedaysTried = true; // once per start; a failed fetch is not retried on every redraw
  const map = parseNamedays(await window.skiftplan.namedays().catch(() => null));
  if (map) {
    setNamedays(map);
    render();
  }
}

async function start() {
  await loadState();
  await loadThemes();
  applyTheme();
  followSystem();
  await loadCalendars();
  onChange(renderAll);
  wireCalendar();
  wireKeys();
  window.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    stepZoom(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  window.skiftplan.onFullscreen((on) => { fullscreen = on; renderBar(); });
  if (state.data.settings.zoom !== 1) window.skiftplan.setZoom(state.data.settings.zoom);

  document.addEventListener('show-view', (e) => setView(e.detail));
  document.addEventListener('open-settings', (e) => openSettings(e.detail));
  document.addEventListener('notes-changed', () => renderMain());
  window.addEventListener('beforeunload', () => flush());

  renderAll();
  ensureWeather(render);
  loadNamedays();
  syncDue();

  let lastDay = today();
  let lastMinute = new Date().getMinutes();
  setInterval(() => {
    tickClock();
    const n = new Date();
    if (n.getMinutes() === lastMinute) return;
    lastMinute = n.getMinutes();
    if (!sameDay(lastDay, today())) {
      // Midnight: move "today" along if the user was looking at it.
      if (sameDay(state.ui.selected, lastDay)) state.ui.selected = today();
      lastDay = today();
      render();
    } else {
      renderOnDuty($('on-duty'));
    }
    ensureWeather(render);
    syncReminders();
    if (n.getMinutes() % 5 === 0) syncDue();
  }, 1000);
}

start().catch((err) => {
  document.body.textContent = `Skiftplan kunne ikke starte: ${err.message}`;
  console.error(err);
});
