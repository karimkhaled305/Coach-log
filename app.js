/* ===== Padel coach log — v0.1 =====
   Data lives in this browser's localStorage (keys below). */

// Subjects grouped for faster picking. Edit freely.
const SUBJECT_GROUPS = [
  { name: 'Strokes',            items: ['Forehand', 'Backhand', 'Lobs'] },
  { name: 'Walls',              items: ['Forehand of wall', 'Backhand of wall', 'Side wall', 'Double walls'] },
  { name: 'Volleys and overheads', items: ['Forehand volley', 'Backhand volley', 'Bandeja', 'Gancho', 'Bajada', 'Smash', 'Rulo'] },
  { name: 'Game',               items: ['Defense', 'Attack drills', 'Situations', 'Footwork drills', 'Positioning'] }
];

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

const $ = (id) => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/* ---------- Tabs ---------- */
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => showView(btn.dataset.view));
});
function showView(view) {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
  $('view-sessions').hidden = view !== 'sessions';
  $('view-players').hidden = view !== 'players';
}

/* ---------- Session form ---------- */
function todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function addHour(time) {
  const [h, m] = time.split(':').map(Number);
  return `${String((h + 1) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function selectedPlayerIds() {
  return [...document.querySelectorAll('#player-picker input:checked')].map((i) => i.value);
}
function selectedSubjects() {
  return [...document.querySelectorAll('#subject-picker input:checked')].map((i) => i.value);
}

function renderPlayerPicker() {
  const keep = new Set(selectedPlayerIds());
  const box = $('player-picker');
  box.replaceChildren();

  if (players.length === 0) {
    const p = el('p', 'hint', 'No players yet. ');
    const b = el('button', 'link-btn', 'Add your first player');
    b.type = 'button';
    b.addEventListener('click', () => showView('players'));
    p.append(b, '.');
    box.append(p);
  } else {
    players.forEach((pl) => {
      const label = el('label', 'chip');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = pl.id;
      input.checked = keep.has(pl.id);
      label.append(input, el('span', '', pl.name));
      box.append(label);
    });
  }
  updateSessionType();
}

function updateSessionType() {
  const n = selectedPlayerIds().length;
  let text = 'Pick one or more players.';
  if (n === 1) text = 'Individual session';
  else if (n === 2) text = 'Pair session';
  else if (n >= 3) text = `Group session · ${n} players`;
  $('session-type').textContent = text;
}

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

$('player-picker').addEventListener('change', updateSessionType);

$('session-form').addEventListener('submit', (e) => {
  e.preventDefault();
  $('form-ok').textContent = '';
  const date = $('s-date').value;
  const start = $('s-start').value;
  const end = $('s-end').value;
  const ids = selectedPlayerIds();
  const subjects = selectedSubjects();

  let error = '';
  if (!date || !start || !end) error = 'Fill in the date, start and end time.';
  else if (end <= start) error = 'The end time must be after the start time.';
  else if (ids.length === 0) error = 'Pick at least one player.';
  else if (subjects.length === 0) error = 'Pick at least one subject.';
  $('form-error').textContent = error;
  if (error) return;

  sessions.push({
    id: uid(),
    date, start, end,
    playerIds: ids,
    playerNames: ids.map((id) => (players.find((p) => p.id === id) || {}).name || 'Unknown'),
    subjects,
    notes: $('s-notes').value.trim(),
    createdAt: Date.now()
  });
  store.save(KEYS.sessions, sessions);

  // Reset for the next entry: next slot starts when this one ended
  document.querySelectorAll('#player-picker input, #subject-picker input').forEach((i) => (i.checked = false));
  $('s-notes').value = '';
  $('s-start').value = end;
  $('s-end').value = addHour(end);
  updateSessionType();
  renderHistory();
  $('form-ok').textContent = 'Session saved';
  setTimeout(() => ($('form-ok').textContent = ''), 2500);
});

/* ---------- History ---------- */
function renderFilter() {
  const select = $('filter-player');
  const current = select.value;
  select.replaceChildren();
  const all = el('option', '', 'All players');
  all.value = '';
  select.append(all);
  players.forEach((p) => {
    const o = el('option', '', p.name);
    o.value = p.id;
    select.append(o);
  });
  select.value = players.some((p) => p.id === current) ? current : '';
}
$('filter-player').addEventListener('change', renderHistory);

function formatDay(dateStr) {
  return new Date(dateStr + 'T00:00').toLocaleDateString(undefined, {
    weekday: 'long', day: 'numeric', month: 'short', year: 'numeric'
  });
}

function renderHistory() {
  const list = $('history-list');
  list.replaceChildren();
  const filter = $('filter-player').value;

  const rows = sessions
    .filter((s) => !filter || s.playerIds.includes(filter))
    .sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));

  if (rows.length === 0) {
    list.append(el('p', 'empty', sessions.length ? 'No sessions for this player yet.' : 'No sessions yet. Your saved sessions will show up here.'));
    return;
  }

  let lastDate = null;
  rows.forEach((s) => {
    if (s.date !== lastDate) {
      list.append(el('h3', 'day-heading', formatDay(s.date)));
      lastDate = s.date;
    }
    const card = el('article', 'session');
    const top = el('div', 'session-top');
    top.append(el('span', 'session-time', `${s.start} – ${s.end}`));
    const del = el('button', 'btn danger', 'Delete');
    del.type = 'button';
    del.addEventListener('click', () => {
      if (confirm('Delete this session?')) {
        sessions = sessions.filter((x) => x.id !== s.id);
        store.save(KEYS.sessions, sessions);
        renderHistory();
      }
    });
    top.append(del);

    const kind = s.playerNames.length === 1 ? 'Individual' : s.playerNames.length === 2 ? 'Pair' : `Group of ${s.playerNames.length}`;
    card.append(top, el('div', 'session-who', `${kind}: ${s.playerNames.join(', ')}`));

    const tags = el('div', 'tags');
    s.subjects.forEach((t) => tags.append(el('span', 'tag', t)));
    card.append(tags);
    if (s.notes) card.append(el('p', 'session-notes', s.notes));
    list.append(card);
  });
}

/* ---------- Players dashboard ---------- */
function renderPlayerList() {
  const ul = $('player-list');
  ul.replaceChildren();
  if (players.length === 0) {
    const li = el('li', 'empty', 'No players yet. Type a name above to add one.');
    ul.append(li);
    return;
  }
  players.forEach((p) => {
    const li = document.createElement('li');
    li.append(el('span', '', p.name));
    const del = el('button', 'btn danger', 'Delete');
    del.type = 'button';
    del.addEventListener('click', () => {
      if (confirm(`Delete ${p.name}? Past sessions keep their name.`)) {
        players = players.filter((x) => x.id !== p.id);
        store.save(KEYS.players, players);
        refreshPlayers();
      }
    });
    li.append(del);
    ul.append(li);
  });
}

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
  players.push({ id: uid(), name });
  players.sort((a, b) => a.name.localeCompare(b.name));
  store.save(KEYS.players, players);
  $('p-name').value = '';
  refreshPlayers();
  $('p-name').focus();
});

function refreshPlayers() {
  renderPlayerList();
  renderPlayerPicker();
  renderFilter();
  renderHistory();
}

/* ---------- Init ---------- */
$('s-date').value = todayStr();
$('s-start').value = '16:00';
$('s-end').value = '17:00';
renderSubjectPicker();
refreshPlayers();