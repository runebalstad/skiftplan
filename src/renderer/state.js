import { normalize } from '../lib/store.js';
import { today } from '../lib/dates.js';

const api = window.skiftplan;

export const state = {
  data: null,
  sandbox: '', // 'flatpak' | 'store' | ''
  dataDir: '',
  ui: {
    view: 'month', // month | year | weather
    cursor: today(), // month/year being shown
    selected: today(),
    team: null, // team shown in the calendar
  },
};

const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
export const render = () => listeners.forEach((fn) => fn());

let saveTimer;
/** Persist after a change. Rapid edits (typing a note) are batched. */
export function commit() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    api.save(state.data).catch((err) => console.error('save failed', err));
  }, 300);
  render();
}

export function flush() {
  clearTimeout(saveTimer);
  return api.save(state.data);
}

export async function loadState() {
  const { data, dir } = await api.load();
  state.sandbox = api.sandbox ? await api.sandbox().catch(() => '') : '';
  state.data = normalize(data);
  state.dataDir = dir;
  state.ui.view = state.data.settings.view;
  state.ui.team = state.data.myTeam;
}

export function replaceData(raw) {
  state.data = normalize(raw);
  state.ui.team = state.data.myTeam;
  commit();
}

export const teamById = (id) => state.data.teams.find((t) => t.id === id);
