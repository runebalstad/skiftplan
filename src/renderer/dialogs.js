import { h, clear, icons, iconButton, toast, inkOn } from './ui.js';
import { state, commit, replaceData } from './state.js';
import { newId, normalize, PRESETS, ZOOM_STEPS } from '../lib/store.js';
import { today, toKey, fromKey, addDays, isValidKey, MONTHS, capitalize, formatShort } from '../lib/dates.js';
import { shiftCodeFor, unknownCodes, cleanPattern } from '../lib/shifts.js';
import { printYear, printMonths } from './print.js';
import { themeChoices, applyTheme } from './theme.js';
import { cssVars } from '../lib/themes.js';
import { shiftsToICS } from '../lib/shift-ics.js';

// --- Modal shell -----------------------------------------------------------------

export function openDialog({ title, body, actions = [], wide = false, onClose }) {
  const dlg = document.getElementById('dlg');
  dlg.className = wide ? 'wide' : '';
  const close = () => dlg.close();
  clear(
    dlg,
    h('form', { method: 'dialog', class: 'dlg', onsubmit: (e) => e.preventDefault() },
      h('header', null, h('h2', null, title), iconButton(icons.close, 'Lukk', close)),
      h('div', { class: 'dlg-body' }, body),
      actions.length ? h('footer', null, actions) : null),
  );
  dlg.onclose = () => onClose && onClose();
  dlg.showModal();
  const first = dlg.querySelector('input, select, textarea');
  if (first) first.focus();
  return close;
}

const field = (label, input, hint) => h('label', { class: 'field' }, h('span', null, label), input, hint ? h('small', null, hint) : null);
const btn = (label, onclick, kind = '') => h('button', { type: 'button', class: `btn ${kind}`, onclick }, label);

// --- Countdown ---------------------------------------------------------------------

export function editCountdown(existing) {
  const c = existing ? { ...existing } : { id: newId(), name: '', date: toKey(addDays(today(), 30)), repeat: false, show: true };
  const name = h('input', { type: 'text', value: c.name, maxlength: 80, placeholder: 'Sommerferie' });
  const date = h('input', { type: 'date', value: c.date });
  const repeat = h('input', { type: 'checkbox', checked: c.repeat });

  const save = () => {
    if (!name.value.trim()) return name.focus();
    if (!isValidKey(date.value)) return date.focus();
    Object.assign(c, { name: name.value.trim(), date: date.value, repeat: repeat.checked });
    const list = state.data.countdowns;
    const i = list.findIndex((x) => x.id === c.id);
    if (i >= 0) list[i] = c;
    else list.push(c);
    commit();
    close();
  };

  const close = openDialog({
    title: existing ? 'Endre nedtelling' : 'Ny nedtelling',
    body: [
      field('Hva', name),
      field('Dato', date),
      h('label', { class: 'check' }, repeat, 'Gjentas hvert år'),
    ],
    actions: [
      existing ? btn('Slett', () => {
        state.data.countdowns = state.data.countdowns.filter((x) => x.id !== c.id);
        commit();
        close();
      }, 'danger') : null,
      h('span', { class: 'grow' }),
      btn('Avbryt', () => close()),
      btn('Lagre', save, 'primary'),
    ],
  });
  name.addEventListener('keydown', (e) => e.key === 'Enter' && save());
}

// --- Friend --------------------------------------------------------------------------

export function editFriend(existing) {
  const f = existing ? { ...existing } : { id: newId(), name: '', team: state.data.myTeam };
  const name = h('input', { type: 'text', value: f.name, maxlength: 60 });
  const team = h('select', null, state.data.teams.map((t) => h('option', { value: t.id, selected: t.id === f.team }, t.name)));

  const save = () => {
    if (!name.value.trim()) return name.focus();
    Object.assign(f, { name: name.value.trim(), team: team.value });
    const list = state.data.friends;
    const i = list.findIndex((x) => x.id === f.id);
    if (i >= 0) list[i] = f;
    else list.push(f);
    list.sort((a, b) => a.name.localeCompare(b.name, 'nb'));
    commit();
    close();
  };

  const close = openDialog({
    title: existing ? 'Endre venn' : 'Ny venn',
    body: [field('Navn', name), field('Går på', team)],
    actions: [
      existing ? btn('Slett', () => {
        state.data.friends = state.data.friends.filter((x) => x.id !== f.id);
        commit();
        close();
      }, 'danger') : null,
      h('span', { class: 'grow' }),
      btn('Avbryt', () => close()),
      btn('Lagre', save, 'primary'),
    ],
  });
  name.addEventListener('keydown', (e) => e.key === 'Enter' && save());
}

// --- Settings ------------------------------------------------------------------------

export function openSettings(startTab = 'teams') {
  const draft = structuredClone(state.data);
  const tabs = { teams: 'Lag og rotasjon', shifts: 'Skift', alerts: 'Varsler', look: 'Utseende', place: 'Sted', data: 'Visning og data' };
  const body = h('div', { class: 'settings' });
  const nav = h('nav', { class: 'tabs', role: 'tablist' });
  const pane = h('div', { class: 'tab-pane' });
  body.append(nav, pane);
  let current = startTab;

  const show = (tab) => {
    current = tab;
    clear(nav, Object.entries(tabs).map(([k, label]) =>
      h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), onclick: () => show(k) }, label)));
    clear(pane, { teams: teamsTab, shifts: shiftsTab, alerts: alertsTab, look: lookTab, place: placeTab, data: dataTab }[tab](draft, () => show(current)));
  };
  show(startTab);

  const save = () => {
    for (const t of draft.teams) {
      const bad = unknownCodes(draft, t.pattern);
      if (bad.length) {
        show('teams');
        return toast(`${t.name}: rotasjonen bruker ${bad.join(', ')}, som ikke finnes under Skift.`, 'error');
      }
      if (!cleanPattern(t.pattern)) {
        show('teams');
        return toast(`${t.name} mangler rotasjon.`, 'error');
      }
    }
    draft.configured = true;
    draft.calendars = state.data.calendars; // managed in their own dialog, may have synced meanwhile
    const keepView = state.ui.team;
    const before = state.data.settings;
    replaceData(draft);
    if (state.data.teams.some((t) => t.id === keepView)) state.ui.team = keepView;
    const after = state.data.settings;
    if (!window.skiftplan.mobile) {
      if (after.background !== before.background) window.skiftplan.setBackground(after.background);
      if (after.appIcon !== before.appIcon) window.skiftplan.setAppIcon(after.appIcon);
      if (after.autostart !== before.autostart) window.skiftplan.setAutostart(after.autostart).catch((e) => toast(`Autostart: ${e.message}`, 'error'));
    }
    commit();
    close();
    toast('Oppsettet er lagret.');
  };

  const close = openDialog({
    title: 'Oppsett',
    wide: true,
    body,
    actions: [h('span', { class: 'grow' }), btn('Avbryt', () => close()), btn('Lagre', save, 'primary')],
    onClose: () => { applyTheme(); window.skiftplan.setZoom(state.data.settings.zoom); }, // undo previews if not saved
  });
}

function rotationPreview(draft, team, days = 28) {
  const start = today();
  return h('div', { class: 'preview' }, Array.from({ length: days }, (_, i) => {
    const d = addDays(start, i);
    const code = shiftCodeFor(team, d);
    const s = draft.shifts.find((x) => x.code === code);
    return h('span', {
      title: `${formatShort(d)}: ${s ? s.name : code ? `ukjent (${code})` : 'fri'}`,
      class: !s && code ? 'bad' : '',
      style: s ? { background: s.color, color: inkOn(s.color) } : null,
    }, code || '');
  }));
}

function teamsTab(draft, rerender) {
  const codes = draft.shifts.map((s) => `${s.code} = ${s.name.toLowerCase()}`).join(', ');
  const rows = draft.teams.map((t, idx) => {
    const preview = h('div', null, rotationPreview(draft, t));
    const refresh = () => clear(preview, rotationPreview(draft, t));
    return h('div', { class: 'team-row' },
      h('div', { class: 'team-top' },
        h('label', { class: 'mine', title: 'Mitt lag' },
          h('input', { type: 'radio', name: 'myTeam', checked: draft.myTeam === t.id, onchange: () => (draft.myTeam = t.id) }),
          'Mitt'),
        h('input', { type: 'text', class: 'team-name', value: t.name, maxlength: 40, oninput: (e) => (t.name = e.target.value || t.id) }),
        h('input', {
          type: 'text', class: 'pattern', value: t.pattern, spellcheck: 'false', 'aria-label': `Rotasjon for ${t.name}`,
          oninput: (e) => { t.pattern = cleanPattern(e.target.value); refresh(); },
        }),
        h('input', {
          type: 'date', value: t.anchor, title: 'Dato for første tegn i rotasjonen', 'aria-label': `Startdato for ${t.name}`,
          onchange: (e) => { if (isValidKey(e.target.value)) { t.anchor = e.target.value; refresh(); } },
        }),
        draft.teams.length > 1 ? iconButton(icons.trash, `Fjern ${t.name}`, () => {
          draft.teams.splice(idx, 1);
          if (draft.myTeam === t.id) draft.myTeam = draft.teams[0].id;
          rerender();
        }) : null),
      preview);
  });

  return [
    h('p', { class: 'help' },
      'Skriv rotasjonen med én bokstav per dag og - for fri, for eksempel FFEENN----. ',
      'Datoen er dagen laget står på første bokstav. ',
      `Koder: ${codes}.`),
    h('div', { class: 'team-list' }, rows),
    h('div', { class: 'row-actions' },
      btn('Legg til lag', () => {
        const used = new Set(draft.teams.map((t) => t.id));
        const id = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find((c) => !used.has(c)) || newId();
        draft.teams.push({ id, name: `${id}-skift`, pattern: draft.teams[0]?.pattern || 'F-', anchor: toKey(today()) });
        rerender();
      }),
      ...PRESETS.map((preset) => btn(`Bruk ${preset.name}`, () => {
        const std = preset.build();
        draft.shifts = std.shifts;
        draft.teams = std.teams;
        if (!draft.teams.some((t) => t.id === draft.myTeam)) draft.myTeam = 'A';
        rerender();
        toast(`${preset.name} er lagt inn. Trykk Lagre for å ta den i bruk.`);
      })),
      btn('Forskyv lagene jevnt', () => {
        // Same pattern for every team, each one starting a fixed number of days after the previous.
        const base = draft.teams[0];
        const len = cleanPattern(base.pattern).length;
        const step = Math.max(1, Math.round(len / draft.teams.length));
        draft.teams.forEach((t, i) => {
          t.pattern = base.pattern;
          t.anchor = toKey(addDays(fromKey(base.anchor), -step * i));
        });
        rerender();
      }),
    ),
  ];
}

function shiftsTab(draft, rerender) {
  return [
    h('table', { class: 'shift-table' },
      h('thead', null, h('tr', null, h('th', null, 'Kode'), h('th', null, 'Navn'), h('th', null, 'Farge'), h('th', null, 'Fra'), h('th', null, 'Til'), h('th', null, 'Helg fra'), h('th', null, 'Helg til'), h('th'))),
      h('tbody', null, draft.shifts.map((s, i) =>
        h('tr', null,
          h('td', null, h('input', {
            type: 'text', value: s.code, maxlength: 1, class: 'code', 'aria-label': 'Kode',
            oninput: (e) => {
              const v = e.target.value.toUpperCase();
              if (/^[A-Z0-9]$/.test(v) && v !== '-' && !draft.shifts.some((o) => o !== s && o.code === v)) s.code = v;
              else e.target.value = s.code;
            },
          })),
          h('td', null, h('input', { type: 'text', value: s.name, maxlength: 40, 'aria-label': 'Navn', oninput: (e) => (s.name = e.target.value || s.code) })),
          h('td', null, h('input', { type: 'color', value: s.color, 'aria-label': 'Farge', oninput: (e) => (s.color = e.target.value) })),
          h('td', null, h('input', { type: 'time', value: s.start, 'aria-label': 'Starter', onchange: (e) => e.target.value && (s.start = e.target.value) })),
          h('td', null, h('input', { type: 'time', value: s.end, 'aria-label': 'Slutter', onchange: (e) => e.target.value && (s.end = e.target.value) })),
          h('td', null, h('input', { type: 'time', value: s.weekendStart, 'aria-label': 'Starter i helgen', onchange: (e) => (s.weekendStart = e.target.value) })),
          h('td', null, h('input', { type: 'time', value: s.weekendEnd, 'aria-label': 'Slutter i helgen', onchange: (e) => (s.weekendEnd = e.target.value) })),
          h('td', null, draft.shifts.length > 1 ? iconButton(icons.trash, `Fjern ${s.name}`, () => { draft.shifts.splice(i, 1); rerender(); }) : null),
        ),
      )),
    ),
    h('p', { class: 'help' }, 'Et skift som slutter tidligere enn det starter, går over midnatt. Helgetider gjelder lørdag og søndag; tomt betyr samme tider som ellers.'),
    h('div', { class: 'row-actions' }, btn('Legg til skift', () => {
      const used = new Set(draft.shifts.map((s) => s.code));
      const code = 'DKLMOPRSTUVXYZ'.split('').find((c) => !used.has(c));
      if (!code) return;
      draft.shifts.push({ code, name: 'Nytt skift', color: '#3c8a6e', start: '08:00', end: '16:00' });
      rerender();
    })),
  ];
}

function alertsTab(draft, rerender) {
  const mobile = !!window.skiftplan.mobile;
  const set = (key) => (e) => { draft.settings[key] = e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value); rerender(); };
  const minutes = h('select', { onchange: set('remindMinutes'), disabled: !draft.settings.reminders },
    [[10, '10 minutter'], [15, '15 minutter'], [30, '30 minutter'], [45, '45 minutter'], [60, '1 time'], [90, '1,5 time'], [120, '2 timer'], [180, '3 timer']]
      .map(([v, t]) => h('option', { value: v, selected: draft.settings.remindMinutes === v }, t)));
  const team = state.data.teams.find((t) => t.id === draft.myTeam);
  const months = h('select', null, [[3, '3 måneder'], [6, '6 måneder'], [12, '12 måneder'], [24, '2 år']].map(([v, t]) => h('option', { value: v, selected: v === 12 }, t)));

  return [
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: draft.settings.reminders, onchange: set('reminders') }),
      `Varsle før vakt${team ? ` (${team.name})` : ''}`),
    h('div', { class: 'inline narrow' }, field('Hvor lenge før', minutes)),
    window.skiftplan.web
      ? h('p', { class: 'help warn' }, 'Nettappen kan ikke sende varsler før vakt. Eksporter vaktene til telefonens kalender under, så varsler den deg i stedet.')
      : mobile
      ? h('p', { class: 'help' }, 'Telefonen sender varselet selv om appen er lukket. Åpne appen innimellom, så legges de neste ukene inn på nytt.')
      : [
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: draft.settings.background, onchange: set('background') }),
            'Fortsett i bakgrunnen når vinduet lukkes (ikon i systemfeltet)'),
          state.sandbox === 'store' ? null : h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: draft.settings.autostart, onchange: set('autostart') }),
            'Start Skiftplan skjult ved innlogging'),
          !draft.settings.background && draft.settings.reminders
            ? h('p', { class: 'help warn' }, 'Varslene kommer bare mens Skiftplan er åpen. Slå på bakgrunn for å få dem alltid.')
            : null,
        ],
    h('div', { class: 'row-actions' }, btn('Send et testvarsel', async () => {
      const ok = await window.skiftplan.testReminder();
      if (!ok) toast('Fikk ikke vist varselet. Sjekk at varsler er tillatt for Skiftplan.', 'error');
    })),
    h('h3', null, 'Vaktene i telefonens kalender'),
    h('p', { class: 'help' }, 'Lag en kalenderfil med alle vaktene og et varsel før hver. Åpne den på iPhone eller Android, eller importer den i Google eller Outlook. Da varsler telefonen selv om Skiftplan ikke er installert der.'),
    h('div', { class: 'inline narrow' }, field('Periode', months)),
    h('div', { class: 'row-actions' }, btn('Eksporter vaktene (.ics) …', async () => {
      try {
        const text = shiftsToICS(draft, { teamId: draft.myTeam, from: new Date(), months: Number(months.value), minutesBefore: draft.settings.reminders ? draft.settings.remindMinutes : 0 });
        const file = await window.skiftplan.exportShifts(text, `skiftplan-${(team?.name || 'vakter').toLowerCase().replace(/\s+/g, '-')}.ics`);
        if (file) toast(mobile ? 'Kalenderfilen er klar til deling.' : `Lagret ${file}`);
      } catch (err) {
        toast(`Kunne ikke eksportere: ${err.message}`, 'error');
      }
    }, 'primary')),
  ];
}

function lookTab(draft, rerender) {
  const roster = h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked: draft.settings.showRoster, onchange: (e) => (draft.settings.showRoster = e.target.checked) }),
    'Vis hvilke lag som er på jobb i hver dag');
  const card = (t) => {
    const v = cssVars(t.colors);
    const on = draft.settings.theme === t.id;
    return h('button', {
      type: 'button',
      class: `theme-card ${on ? 'on' : ''}`,
      'aria-pressed': String(on),
      onclick: () => { draft.settings.theme = t.id; applyTheme(t.id); rerender(); },
    },
    h('span', { class: 'theme-swatch', style: { background: v['--board'] } },
      h('span', { style: { background: v['--sheet'], color: v['--ink'] } }, 'Aa'),
      h('i', { style: { background: v['--accent'] } }),
      h('i', { style: { background: v['--red'] } })),
    h('span', { class: 'theme-name' }, t.name));
  };
  const iconCard = (id, label) => h('button', {
    type: 'button',
    class: `icon-card ${draft.settings.appIcon === id ? 'on' : ''}`,
    'aria-pressed': String(draft.settings.appIcon === id),
    onclick: () => { draft.settings.appIcon = id; rerender(); },
  }, h('span', { class: 'icon-preview' }, h('img', { src: `icons/${id}-64.png`, alt: '' })), h('span', null, label));
  const size = h('select', {
    onchange: (e) => {
      draft.settings.zoom = Number(e.target.value);
      window.skiftplan.setZoom(draft.settings.zoom); // preview now; kept if saved
    },
  }, ZOOM_STEPS.map((z) => h('option', { value: z, selected: draft.settings.zoom === z }, `${Math.round(z * 100)} %${z === 1 ? ' (standard)' : ''}`)));
  return [
    roster,
    h('div', { class: 'inline narrow' }, field('Størrelse', size, window.skiftplan.mobile ? null : 'Også Ctrl + Pluss / Minus, Ctrl + 0 for standard')),
    window.skiftplan.mobile ? null : [
      h('h3', null, 'Appikon'),
      h('div', { class: 'icon-choice' }, iconCard('clear', 'Gjennomsiktig'), iconCard('white', 'Hvit bakgrunn')),
    ],
    h('h3', null, 'Tema'),
    h('div', { class: 'theme-grid' }, themeChoices().map(card)),
  ];
}

function placeTab(draft, rerender) {
  const q = h('input', { type: 'search', placeholder: 'Sted, for eksempel Sunndalsøra', value: '' });
  const results = h('ul', { class: 'place-results' });
  const search = async () => {
    if (!q.value.trim()) return;
    clear(results, h('li', { class: 'muted' }, 'Søker …'));
    try {
      const list = await window.skiftplan.geoSearch(q.value);
      clear(results, list.length ? list.map((p) =>
        h('li', null, h('button', { type: 'button', class: 'row', onclick: () => {
          draft.settings.location = { name: p.name.split(',').slice(0, 2).join(','), lat: p.lat, lon: p.lon };
          rerender();
        } }, p.name)),
      ) : h('li', { class: 'muted' }, 'Fant ingen steder med det navnet.'));
    } catch (err) {
      clear(results, h('li', { class: 'error' }, `Søket feilet: ${err.message}. Sjekk nettforbindelsen.`));
    }
  };
  q.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), search()));
  const loc = draft.settings.location;
  return [
    h('p', { class: 'help' }, 'Stedet brukes til værvarselet.'),
    loc
      ? h('div', { class: 'place-current' }, h('b', null, loc.name), h('small', null, `${loc.lat.toFixed(3)}, ${loc.lon.toFixed(3)}`),
          btn('Fjern', () => { draft.settings.location = null; rerender(); }))
      : null,
    h('div', { class: 'search-row' }, q, btn('Søk', search)),
    results,
  ];
}

function dataTab(draft, rerender) {
  const check = (key, label) =>
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: draft.settings[key], onchange: (e) => (draft.settings[key] = e.target.checked) }), label);
  return [
    h('div', { class: 'checks' }, check('showObservances', 'Vis merkedager i kalenderen'), check('showNamedays', 'Vis navnedager'), check('showSchool', 'Vis skolerute 2027 (skoleferier og planleggingsdager)')),
    h('h3', null, 'Sikkerhetskopi'),
    h('p', { class: 'help' }, 'Eksporten tar med skift, lag, venner, nedtellinger og merknader.'),
    h('div', { class: 'row-actions' },
      btn('Eksporter …', async () => {
        const file = await window.skiftplan.exportData(state.data);
        if (file) toast(`Eksportert til ${file}`);
      }),
      btn('Importer …', async () => {
        try {
          const raw = await window.skiftplan.importData();
          if (!raw) return;
          Object.assign(draft, normalize({ ...raw, configured: true }));
          rerender();
          toast('Importert. Trykk Lagre for å ta det i bruk.');
        } catch (err) {
          toast(`Kunne ikke importere: ${err.message}`, 'error');
        }
      }),
      window.skiftplan.mobile ? null : btn('Åpne datamappen', () => window.skiftplan.openDataFolder()),
    ),
    h('p', { class: 'muted small' }, state.dataDir),
  ];
}

// --- Print -----------------------------------------------------------------------------

export function openPrint() {
  const y = state.ui.cursor.getFullYear();
  const team = h('select', null, state.data.teams.map((t) => h('option', { value: t.id, selected: t.id === state.ui.team }, t.name)));
  const what = h('select', null,
    h('option', { value: 'year' }, `Hele ${y} på ett ark`),
    h('option', { value: 'months', selected: state.ui.view === 'month' }, 'Måneder, én per side'));
  const from = h('select', null, MONTHS.map((m, i) => h('option', { value: i, selected: i === state.ui.cursor.getMonth() }, capitalize(m))));
  const count = h('input', { type: 'number', min: 1, max: 24, value: 3 });
  const monthsRow = h('div', { class: 'inline' }, field('Fra', from), field('Antall', count));
  const sync = () => (monthsRow.hidden = what.value !== 'months');
  what.addEventListener('change', sync);
  sync();

  const prepare = () => {
    if (what.value === 'year') printYear(y, team.value);
    else printMonths(y, Number(from.value), Math.min(24, Math.max(1, Number(count.value) || 1)), team.value);
    return { landscape: true, name: what.value === 'year' ? `skiftplan-${y}` : `skiftplan-${y}-${Number(from.value) + 1}` };
  };

  const close = openDialog({
    title: 'Skriv ut',
    body: [field('Lag', team), field('Hva', what), monthsRow],
    actions: [
      h('span', { class: 'grow' }),
      btn('Lagre som PDF …', async () => {
        const opts = prepare();
        close();
        const file = await window.skiftplan.savePdf(opts);
        if (file) toast(`Lagret ${file}`);
      }),
      btn('Skriv ut …', async () => {
        prepare();
        close();
        const r = await window.skiftplan.print();
        if (!r.ok && r.reason && r.reason !== 'cancelled') toast(`Utskriften feilet: ${r.reason}`, 'error');
      }, 'primary'),
    ],
  });
}

