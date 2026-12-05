/* ===== Padel coach log — v0.2 =====
   Data lives in this browser's localStorage (keys below).
   The whole app shows ONE month at a time (switch it in the header). */

// Subjects grouped for faster picking. Edit freely.
const SUBJECT_GROUPS = [
  { name: 'Strokes',               items: ['Forehand', 'Backhand', 'Lobs'] },
  { name: 'Walls',                 items: ['Forehand of wall', 'Backhand of wall', 'Side wall', 'Double walls'] },
  { name: 'Volleys and overheads', items: ['Forehand volley', 'Backhand volley', 'Bandeja', 'Gancho', 'Bajada', 'Smash', 'Rulo'] },
  { name: 'Game',                  items: ['Defense', 'Attack drills', 'Situations', 'Footwork drills', 'Positioning'] }
];
const ALL_SUBJECTS = SUBJECT_GROUPS.flatMap((g) => g.items);

const KEYS = { players: 'padel.players', sessions: 'padel.sessions' };

const store = {
  load(key) {
    try { return JSON.parse(localStorage.getItem(key)) || []; }
    catch (e) { console.error('Load failed', e); return []; }
  },
  save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (e) { console.error('Save failed', e); alert('Could not save data in this browser.'); }
  }
};

let players  = store.load(KEYS.players);   // { id, name }
let sessions = store.load(KEYS.sessions);  // { id, date, start, end, playerIds, playerNames, subjects, notes }

/* ---------- Helpers ---------- */
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
const ym = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const todayStr = () => { const d = new Date(); return `${ym(d)}-${pad(d.getDate())}`; };
const monthLabel = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
};
const fmtDay = (dateStr) => new Date(dateStr + 'T00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
const fmtShortDay = (dateStr) => new Date(dateStr + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const sessionMinutes = (s) => Math.max(0, toMin(s.end) - toMin(s.start));
function fmtHours(min) {
  const h = Math.floor(min / 60), m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
const kindOf = (n) => (n === 1 ? 'Individual' : n === 2 ? 'Pair' : `Group of ${n}`);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const addHour = (time) => `${pad((Number(time.split(':')[0]) + 1) % 24)}:${time.split(':')[1]}`;
const newestFirst = (a, b) => (b.date + b.start).localeCompare(a.date + a.start);

/* ---------- Month state ---------- */
let viewMonth = ym(new Date());
const monthSessions = () => sessions.filter((s) => s.date.startsWith(viewMonth));

function shiftMonth(delta) {
  const [y, m] = viewMonth.split('-').map(Number);
  viewMonth = ym(new Date(y, m - 1 + delta, 1));
  onMonthChange();
}
$('month-prev').addEventListener('click', () => shiftMonth(-1));
$('month-next').addEventListener('click', () => shiftMonth(1));
$('month-today').addEventListener('click', () => { viewMonth = ym(new Date()); onMonthChange(); });

function syncDateInputs() {
  const [y, m] = viewMonth.split('-').map(Number);
  const min = `${viewMonth}-01`;
  const max = `${viewMonth}-${pad(new Date(y, m, 0).getDate())}`;
  ['s-date', 'f-date'].forEach((id) => { $(id).min = min; $(id).max = max; });
  const sd = $('s-date');
  if (!sd.value || !sd.value.startsWith(viewMonth)) sd.value = todayStr().startsWith(viewMonth) ? todayStr() : min;
  $('f-date').value = '';
}
function onMonthChange() {
  syncDateInputs();
  renderAll();
}

/* ---------- Tabs ---------- */
document.querySelectorAll('.tab').forEach((btn) => btn.addEventListener('click', () => showView(btn.dataset.view)));
function showView(view) {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
  ['log', 'history', 'players', 'overview'].forEach((v) => { $('view-' + v).hidden = v !== view; });
}

/* ---------- Shared session card ---------- */
function deleteSession(id) {
  if (!confirm('Delete this session?')) return;
  sessions = sessions.filter((x) => x.id !== id);
  store.save(KEYS.sessions, sessions);
  renderAll();
}
function sessionCard(s, showDay) {
  const card = el('article', 'session');
  const top = el('div', 'session-top');
  const time = `${s.start} – ${s.end}`;
  top.append(el('span', 'session-time', showDay ? `${fmtShortDay(s.date)}, ${time}` : time));
  const del = el('button', 'btn danger', 'Delete');
  del.type = 'button';
  del.addEventListener('click', () => deleteSession(s.id));
  top.append(del);
  card.append(top, el('div', 'session-who', `${kindOf(s.playerNames.length)}: ${s.playerNames.join(', ')}`));
  const tags = el('div', 'tags');
  s.subjects.forEach((t) => tags.append(el('span', 'tag', t)));
  card.append(tags);
  if (s.notes) card.append(el('p', 'session-notes', s.notes));
  return card;
}

/* ================= LOG SESSION ================= */
let selectedIds = [];          // players chosen for the session being logged
let activeIdx = -1;            // highlighted suggestion
let suggItems = [];
const searchInput = $('player-search');
const sugg = $('player-suggestions');

function renderSubjectPicker() {
  const box = $('subject-picker');
  box.replaceChildren();
  SUBJECT_GROUPS.forEach((group) => {
    const wrap = el('div', 'subject-group');
    wrap.append(el('h3', '', group.name));
    const chips = el('div', 'chips');
    group.items.forEach((name) => {
      const label = el('label', 'chip');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = name;
      label.append(input, el('span', '', name));
      chips.append(label);
    });
    wrap.append(chips);
    box.append(wrap);
  });
}
const selectedSubjects = () => [...document.querySelectorAll('#subject-picker input:checked')].map((i) => i.value);

function renderSelectedPlayers() {
  selectedIds = selectedIds.filter((id) => players.some((p) => p.id === id));
  const box = $('selected-players');
  box.replaceChildren();
  selectedIds.forEach((id) => {
    const p = players.find((x) => x.id === id);
    const tag = el('span', 'picked');
    tag.append(el('span', '', p.name));
    const x = el('button', '', '×');
    x.type = 'button';
    x.setAttribute('aria-label', `Remove ${p.name}`);
    x.addEventListener('click', () => removeSelected(id));
    tag.append(x);
    box.append(tag);
  });
  updateSessionType();
}
function updateSessionType() {
  const n = selectedIds.length;
  let text = 'Pick one or more players.';
  if (players.length === 0) text = 'No players yet. Add them in the Players tab first.';
  else if (n === 1) text = 'Individual session';
  else if (n === 2) text = 'Pair session';
  else if (n >= 3) text = `Group session, ${n} players`;
  $('session-type').textContent = text;
}

function addSelected(id) {
  if (!selectedIds.includes(id)) selectedIds.push(id);
  searchInput.value = '';
  activeIdx = -1;
  renderSelectedPlayers();
  openSuggestions();
}
function removeSelected(id) {
  selectedIds = selectedIds.filter((x) => x !== id);
  renderSelectedPlayers();
  if (!sugg.hidden) openSuggestions();
}

function openSuggestions() {
  const q = searchInput.value.trim().toLowerCase();
  suggItems = players.filter((p) => !selectedIds.includes(p.id) && p.name.toLowerCase().includes(q)).slice(0, 8);
  if (activeIdx >= suggItems.length) activeIdx = -1;
  sugg.replaceChildren();
  if (suggItems.length === 0) {
    let msg = 'No player matches.';
    if (players.length === 0) msg = 'No players yet. Add them in the Players tab.';
    else if (!q && selectedIds.length === players.length) msg = 'All players are already added.';
    const li = el('li', 'is-empty', msg);
    li.setAttribute('role', 'option');
    li.setAttribute('aria-disabled', 'true');
    sugg.append(li);
  } else {
    suggItems.forEach((p, i) => {
      const li = el('li', i === activeIdx ? 'is-active' : '', p.name);
      li.id = 'sugg-' + i;
      li.setAttribute('role', 'option');
      li.addEventListener('mousedown', (e) => { e.preventDefault(); addSelected(p.id); });
      sugg.append(li);
    });
  }
  sugg.hidden = false;
  searchInput.setAttribute('aria-expanded', 'true');
}
function closeSuggestions() {
  sugg.hidden = true;
  activeIdx = -1;
  searchInput.setAttribute('aria-expanded', 'false');
  searchInput.removeAttribute('aria-activedescendant');
}
function setActive(i) {
  activeIdx = i;
  [...sugg.children].forEach((li, idx) => li.classList.toggle('is-active', idx === i));
  if (i >= 0) {
    searchInput.setAttribute('aria-activedescendant', 'sugg-' + i);
    sugg.children[i].scrollIntoView({ block: 'nearest' });
  }
}

searchInput.addEventListener('focus', openSuggestions);
searchInput.addEventListener('click', openSuggestions);
searchInput.addEventListener('blur', closeSuggestions);
searchInput.addEventListener('input', () => { activeIdx = -1; openSuggestions(); });
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (sugg.hidden) openSuggestions();
    if (!suggItems.length) return;
    const step = e.key === 'ArrowDown' ? 1 : -1;
    setActive((activeIdx + step + suggItems.length) % suggItems.length);
  } else if (e.key === 'Enter') {
    e.preventDefault();               // never submit the form from the search box
    const hasQuery = searchInput.value.trim() !== '';
    if (suggItems.length && (activeIdx >= 0 || hasQuery)) addSelected(suggItems[activeIdx >= 0 ? activeIdx : 0].id);
  } else if (e.key === 'Escape') {
    closeSuggestions();
  } else if (e.key === 'Backspace' && searchInput.value === '' && selectedIds.length) {
    removeSelected(selectedIds[selectedIds.length - 1]);
  }
});

$('session-form').addEventListener('submit', (e) => {
  e.preventDefault();
  $('form-ok').textContent = '';
  const date = $('s-date').value, start = $('s-start').value, end = $('s-end').value;
  const subjects = selectedSubjects();

  let error = '';
  if (!date || !start || !end) error = 'Fill in the date, start and end time.';
  else if (!date.startsWith(viewMonth)) error = `Pick a date in ${monthLabel(viewMonth)}, or change the month at the top.`;
  else if (end <= start) error = 'The end time must be after the start time.';
  else if (selectedIds.length === 0) error = 'Pick at least one player.';
  else if (subjects.length === 0) error = 'Pick at least one subject.';
  $('form-error').textContent = error;
  if (error) return;

  sessions.push({
    id: uid(), date, start, end,
    playerIds: [...selectedIds],
    playerNames: selectedIds.map((id) => (players.find((p) => p.id === id) || {}).name || 'Unknown'),
    subjects,
    notes: $('s-notes').value.trim(),
    createdAt: Date.now()
  });
  store.save(KEYS.sessions, sessions);

  // Reset for the next entry: next slot starts when this one ended
  selectedIds = [];
  document.querySelectorAll('#subject-picker input').forEach((i) => (i.checked = false));
  $('s-notes').value = '';
  $('s-start').value = end;
  $('s-end').value = addHour(end);
  renderAll();
  $('form-ok').textContent = 'Session saved';
  setTimeout(() => ($('form-ok').textContent = ''), 2500);
});

/* ================= HISTORY ================= */
function renderFilterOptions() {
  const sel = $('f-player');
  const current = sel.value;
  const names = new Set(players.map((p) => p.name));
  monthSessions().forEach((s) => s.playerNames.forEach((n) => names.add(n)));
  sel.replaceChildren();
  const all = el('option', '', 'All players');
  all.value = '';
  sel.append(all);
  [...names].sort((a, b) => a.localeCompare(b)).forEach((n) => {
    const o = el('option', '', n);
    o.value = n;
    sel.append(o);
  });
  sel.value = names.has(current) ? current : '';
}
function renderSubjectFilter() {
  const sel = $('f-subject');
  const all = el('option', '', 'All subjects');
  all.value = '';
  sel.append(all);
  ALL_SUBJECTS.forEach((n) => { const o = el('option', '', n); o.value = n; sel.append(o); });
}

function filteredSessions() {
  const date = $('f-date').value, from = $('f-from').value, to = $('f-to').value;
  const name = $('f-player').value, subj = $('f-subject').value;
  const q = $('f-text').value.trim().toLowerCase();
  return monthSessions()
    .filter((s) =>
      (!date || s.date === date) &&
      (!from || s.start >= from) &&
      (!to || s.start <= to) &&
      (!name || s.playerNames.includes(name)) &&
      (!subj || s.subjects.includes(subj)) &&
      (!q || (s.notes || '').toLowerCase().includes(q)))
    .sort(newestFirst);
}

function renderHistory() {
  const list = $('history-list');
  list.replaceChildren();
  const all = monthSessions();
  const rows = filteredSessions();
  $('history-count').textContent = all.length === rows.length
    ? `${plural(rows.length, 'session')} in ${monthLabel(viewMonth)}`
    : `${rows.length} of ${plural(all.length, 'session')} in ${monthLabel(viewMonth)}`;

  if (rows.length === 0) {
    list.append(el('p', 'empty', all.length ? 'No sessions match these filters.' : `No sessions in ${monthLabel(viewMonth)} yet.`));
    return;
  }
  let lastDate = null;
  rows.forEach((s) => {
    if (s.date !== lastDate) { list.append(el('h3', 'day-heading', fmtDay(s.date))); lastDate = s.date; }
    list.append(sessionCard(s, false));
  });
}
['f-date', 'f-from', 'f-to', 'f-player', 'f-subject', 'f-text'].forEach((id) => {
  $(id).addEventListener('input', renderHistory);
  $(id).addEventListener('change', renderHistory);
});
$('f-clear').addEventListener('click', () => {
  ['f-date', 'f-from', 'f-to', 'f-player', 'f-subject', 'f-text'].forEach((id) => ($(id).value = ''));
  renderHistory();
});

/* ================= PLAYERS ================= */
let selectedProfileId = null;

function renderPlayerList() {
  const q = $('player-filter').value.trim().toLowerCase();
  const ul = $('player-list');
  ul.replaceChildren();
  const list = players.filter((p) => p.name.toLowerCase().includes(q));
  if (players.length === 0) { ul.append(el('li', 'empty', 'No players yet. Type a name above to add one.')); return; }
  if (list.length === 0) { ul.append(el('li', 'empty', 'No player matches.')); return; }

  const month = monthSessions();
  list.forEach((p) => {
    const n = month.filter((s) => s.playerIds.includes(p.id)).length;
    const li = document.createElement('li');
    const btn = el('button', 'pick-btn' + (p.id === selectedProfileId ? ' is-selected' : ''));
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(p.id === selectedProfileId));
    btn.append(el('span', '', p.name), el('span', 'pick-count', plural(n, 'session')));
    btn.addEventListener('click', () => {
      selectedProfileId = p.id;
      renderPlayerList();
      renderProfile();
      if (window.innerWidth < 900) $('player-profile').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    li.append(btn);
    ul.append(li);
  });
}

function deletePlayer(p) {
  if (!confirm(`Delete ${p.name}? Past sessions keep their name.`)) return;
  players = players.filter((x) => x.id !== p.id);
  if (selectedProfileId === p.id) selectedProfileId = null;
  store.save(KEYS.players, players);
  renderAll();
}

function renderProfile() {
  const box = $('player-profile');
  box.replaceChildren();
  const p = players.find((x) => x.id === selectedProfileId);
  if (!p) {
    box.append(el('p', 'empty', `Select a player to see their sessions in ${monthLabel(viewMonth)}.`));
    return;
  }
  const list = monthSessions().filter((s) => s.playerIds.includes(p.id)).sort(newestFirst);
  const mins = list.reduce((sum, s) => sum + sessionMinutes(s), 0);

  const head = el('div', 'profile-head');
  head.append(el('h2', '', p.name));
  const del = el('button', 'btn danger', 'Delete player');
  del.type = 'button';
  del.addEventListener('click', () => deletePlayer(p));
  head.append(del);
  box.append(head);

  const stats = el('div', 'profile-stats');
  [[String(list.length), list.length === 1 ? 'session' : 'sessions'], [fmtHours(mins), 'on court']].forEach(([num, cap]) => {
    const d = el('div');
    d.append(el('span', 'stat-num', num), el('span', 'stat-cap', cap));
    stats.append(d);
  });
  box.append(stats);

  if (list.length === 0) {
    box.append(el('p', 'empty', `No sessions with ${p.name} in ${monthLabel(viewMonth)}.`));
    return;
  }

  const counts = new Map();
  list.forEach((s) => s.subjects.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
  box.append(el('h3', 'sub', 'Most worked on'));
  const tags = el('div', 'tags');
  [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
    .forEach(([t, n]) => tags.append(el('span', 'tag', `${t} (${n})`)));
  box.append(tags);

  box.append(el('h3', 'sub', `Sessions in ${monthLabel(viewMonth)}`));
  list.forEach((s) => box.append(sessionCard(s, true)));
}

$('player-filter').addEventListener('input', renderPlayerList);
$('player-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('p-name').value.trim().replace(/\s+/g, ' ');
  const err = $('player-error');
  if (!name) { err.textContent = 'Type a player name first.'; return; }
  if (players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    err.textContent = 'This player is already in your list.';
    return;
  }
  err.textContent = '';
  const player = { id: uid(), name };
  players.push(player);
  players.sort((a, b) => a.name.localeCompare(b.name));
  store.save(KEYS.players, players);
  $('p-name').value = '';
  $('player-filter').value = '';
  selectedProfileId = player.id;
  renderAll();
  $('p-name').focus();
});

/* ================= OVERVIEW ================= */
function barList(container, entries, emptyText) {
  container.replaceChildren();
  if (entries.length === 0) { container.append(el('p', 'empty', emptyText)); return; }
  const max = Math.max(...entries.map((e) => e[1]));
  entries.forEach(([label, count]) => {
    const row = el('div', 'bar-row');
    const track = el('div', 'bar-track');
    const fill = el('div', 'bar-fill');
    fill.style.width = `${(count / max) * 100}%`;
    track.append(fill);
    row.append(el('span', 'bar-label', label), track, el('span', 'bar-count', String(count)));
    container.append(row);
  });
}
const tally = (items) => {
  const m = new Map();
  items.forEach((k) => m.set(k, (m.get(k) || 0) + 1));
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

function renderOverview() {
  const list = monthSessions();
  const mins = list.reduce((sum, s) => sum + sessionMinutes(s), 0);
  const names = list.flatMap((s) => s.playerNames);

  $('ov-total').textContent = String(list.length);
  $('ov-total-label').textContent = `${list.length === 1 ? 'session' : 'sessions'} in ${monthLabel(viewMonth)}`;
  $('ov-hours').textContent = fmtHours(mins);
  $('ov-players').textContent = String(new Set(names).size);

  const split = $('ov-split');
  split.replaceChildren();
  [['Individual', list.filter((s) => s.playerNames.length === 1).length],
   ['Pair',       list.filter((s) => s.playerNames.length === 2).length],
   ['Group',      list.filter((s) => s.playerNames.length >= 3).length]].forEach(([label, n]) => {
    const row = el('div');
    row.append(el('span', '', label), el('strong', '', String(n)));
    split.append(row);
  });

  barList($('ov-by-player'), tally(names), 'No sessions this month.');
  barList($('ov-by-subject'), tally(list.flatMap((s) => s.subjects)), 'No sessions this month.');
}

/* ---------- Backup ---------- */
$('btn-export').addEventListener('click', () => {
  const data = JSON.stringify({ app: 'padel-coach-log', version: 2, exportedAt: new Date().toISOString(), players, sessions }, null, 2);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `padel-backup-${todayStr()}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  backupStatus('Backup file downloaded');
});
$('btn-import').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.players) || !Array.isArray(data.sessions)) throw new Error('bad format');

    const idMap = new Map();      // imported player id -> id used here
    let addedPlayers = 0, addedSessions = 0;
    data.players.forEach((p) => {
      if (!p || !p.id || typeof p.name !== 'string') return;
      const same = players.find((x) => x.id === p.id) || players.find((x) => x.name.toLowerCase() === p.name.toLowerCase());
      if (same) { idMap.set(p.id, same.id); return; }
      players.push({ id: p.id, name: p.name });
      idMap.set(p.id, p.id);
      addedPlayers++;
    });
    data.sessions.forEach((s) => {
      if (!s || !s.id || typeof s.date !== 'string' || !s.start || !s.end || !Array.isArray(s.playerNames) || !Array.isArray(s.subjects)) return;
      if (sessions.some((x) => x.id === s.id)) return;
      sessions.push({
        id: s.id, date: s.date, start: s.start, end: s.end,
        playerIds: (Array.isArray(s.playerIds) ? s.playerIds : []).map((id) => idMap.get(id) || id),
        playerNames: s.playerNames,
        subjects: s.subjects,
        notes: typeof s.notes === 'string' ? s.notes : '',
        createdAt: s.createdAt || Date.now()
      });
      addedSessions++;
    });
    players.sort((a, b) => a.name.localeCompare(b.name));
    store.save(KEYS.players, players);
    store.save(KEYS.sessions, sessions);
    renderAll();
    backupStatus(`Imported ${plural(addedSessions, 'session')} and ${plural(addedPlayers, 'player')}`);
  } catch (err) {
    console.error(err);
    alert('This file could not be imported. Choose a backup file exported from this app.');
  }
});
function backupStatus(text) {
  $('backup-status').textContent = text;
  setTimeout(() => ($('backup-status').textContent = ''), 4000);
}

/* ================= Render everything ================= */
function renderAll() {
  $('month-label').textContent = monthLabel(viewMonth);
  $('month-today').hidden = viewMonth === ym(new Date());
  renderSelectedPlayers();
  renderFilterOptions();
  renderHistory();
  renderPlayerList();
  renderProfile();
  renderOverview();
}

/* ---------- Init ---------- */
$('s-start').value = '16:00';
$('s-end').value = '17:00';
renderSubjectPicker();
renderSubjectFilter();
syncDateInputs();
renderAll();
