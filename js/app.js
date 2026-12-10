import { loadLeague } from './data.js';
import { esc } from './format.js';
import { isUnlocked, tryUnlock, lock } from './auth.js';
import { openModal } from './modal.js';
import * as leaderboardView from './views/leaderboard.js';
import * as historyView from './views/history.js';
import * as manageView from './views/manage.js';
import * as synergyView from './views/synergy.js';
import * as profileView from './views/profile.js';
import * as inputView from './views/input.js';
import * as tournamentsView from './views/tournaments.js';
import * as tournamentModeView from './views/tournament-mode.js';

// Tabs are driven by the URL hash (e.g. #leaderboard) so each tab has a
// shareable link and the browser back button works on GitHub Pages.
// `admin` tabs (entering and managing data) sit at the far right of the menu.
const TABS = [
  { id: 'leaderboard', label: 'Leaderboard', view: leaderboardView },
  { id: 'history', label: 'Game History', view: historyView },
  { id: 'synergy', label: 'Synergy', view: synergyView },
  { id: 'players', label: 'Player Profile', view: profileView },
  { id: 'tournaments', label: 'Tournament Results', view: tournamentsView },
  { id: 'tournament-mode', label: 'Tournament Mode', view: tournamentModeView, admin: true },
  { id: 'input', label: 'Game Input', view: inputView, admin: true },
  { id: 'manage', label: 'Player Management', view: manageView, admin: true },
];

const nav = document.querySelector('.tabs');
const view = document.getElementById('view');
let league = null;
let loadError = null;

// The admin tabs only appear once unlocked, so the menu is rebuilt whenever
// the lock state changes.
function renderNav() {
  const tabs = TABS.filter((t) => !t.admin || isUnlocked());
  nav.innerHTML = tabs
    .map((t, i) => `<a role="tab" href="#${t.id}" data-tab="${t.id}"${t.admin && !tabs[i - 1]?.admin ? ' class="first-admin"' : ''}>${t.label}</a>`)
    .join('');
}

// A lock/unlock control in the header.
const lockBtn = document.createElement('button');
lockBtn.id = 'admin-lock';
lockBtn.className = 'admin-lock';
lockBtn.type = 'button';
document.querySelector('.site-header').append(lockBtn);
lockBtn.addEventListener('click', () => (isUnlocked() ? doLock() : unlockFlow()));

function renderLockBtn() {
  const on = isUnlocked();
  lockBtn.textContent = on ? '🔓 Admin' : '🔒 Admin';
  lockBtn.title = on ? 'Lock editing' : 'Unlock editing';
  lockBtn.setAttribute('aria-pressed', on);
}

// Ask for the passcode in a modal; loops on a wrong entry until it's correct
// or cancelled.
async function unlockFlow() {
  let error = '';
  for (;;) {
    const code = await promptPasscode(error);
    if (code == null) return; // cancelled
    if (await tryUnlock(code)) {
      renderNav();
      renderLockBtn();
      render();
      return;
    }
    error = 'Incorrect passcode. Try again.';
  }
}

function doLock() {
  lock();
  renderNav();
  renderLockBtn();
  // If you're on a tab you can no longer access, fall back to the first tab.
  const tabId = location.hash.slice(1).split('?')[0];
  if (TABS.find((t) => t.id === tabId)?.admin) location.hash = `#${TABS[0].id}`;
  else render();
}

function promptPasscode(error) {
  const content = document.createElement('div');
  const hint = document.createElement('p');
  hint.className = error ? 'error' : 'muted';
  hint.textContent = error || 'Enter the admin passcode to edit games.';
  const input = document.createElement('input');
  input.type = 'password';
  input.className = 'passcode-input';
  input.placeholder = 'Passcode';
  input.setAttribute('aria-label', 'Admin passcode');
  content.append(hint, input);
  const result = openModal({
    title: 'Admin access',
    content,
    actions: [
      { label: 'Cancel', value: false },
      { label: 'Unlock', value: true, variant: 'primary' },
    ],
  });
  input.focus();
  // Enter submits the passcode.
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    input.closest('dialog')?.querySelector('.modal-actions .primary')?.click();
  });
  return result.then((ok) => (ok ? input.value : null));
}

renderNav();
renderLockBtn();

// The hash is "#tab" or "#tab?name=value" (e.g. #players?p=4).
export function hashParams() {
  return new URLSearchParams(location.hash.split('?')[1] ?? '');
}

function render() {
  const tabId = location.hash.slice(1).split('?')[0];
  const current = TABS.find((t) => t.id === tabId) ?? TABS[0];
  for (const link of nav.querySelectorAll('a')) {
    const active = link.dataset.tab === current.id;
    link.setAttribute('aria-selected', active);
    if (active) link.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // Tournament Mode's fullscreen only applies on its own tab.
  if (current.id !== 'tournament-mode') {
    document.body.classList.remove('tm-focus');
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  const heading = `<h2>${current.label}</h2>`;
  // Admin tabs reached directly by URL while locked show an unlock prompt
  // instead of the editor.
  if (current.admin && !isUnlocked()) {
    view.innerHTML = `${heading}<p class="placeholder">This section is locked. <button type="button" id="unlock-inline" class="link">Unlock</button> to edit games.</p>`;
    view.querySelector('#unlock-inline').addEventListener('click', unlockFlow);
    return;
  }
  if (loadError) {
    view.innerHTML = `${heading}<p class="error">Couldn’t load league data: ${esc(loadError.message)}</p>`;
  } else if (!league) {
    view.innerHTML = `${heading}<p class="placeholder">Loading…</p>`;
  } else if (!current.view) {
    view.innerHTML = `${heading}<p class="placeholder">Coming soon.</p>`;
  } else {
    view.innerHTML = `${heading}<div class="view-body"></div>`;
    current.view.render(view.querySelector('.view-body'), league, { reload });
  }
}

// Views call this after saving so every tab sees the new data.
async function reload() {
  try {
    league = await loadLeague();
    loadError = null;
  } catch (err) {
    loadError = err;
    console.error(err);
  }
  render();
}

window.addEventListener('hashchange', render);
render();
reload();
