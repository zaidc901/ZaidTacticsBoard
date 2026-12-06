/* The Dugout — online 1v1 rooms. A tiny shared store with two backends:
   - Firebase Realtime Database over plain REST + EventSource (no SDK), when DB is set below.
   - This browser's localStorage, for testing with two windows on one computer.
   A room is { v, created, seed, asst, host: { p, r, s }, guest: { p, r, s } }. Every value under host/guest is a JSON string,
   so Firebase never reshapes arrays or drops empty objects. Each player only writes its own side. */
(function () {
  // Paste your Firebase Realtime Database URL here, e.g. 'https://dugout-online-2a0df-default-rtdb.europe-west1.firebasedatabase.app'.
  const DB = 'https://dugout-online-2a0df-default-rtdb.europe-west1.firebasedatabase.app';
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, they look like 1 and 0
  const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
  const valid = code => /^[A-HJ-NP-Z]{4}$/.test(code || '');
  const local = !DB;

  // ---------- Local backend (one browser, many windows) ----------
  const key = code => 'dugout-room-' + code;
  const readLocal = code => { try { return JSON.parse(localStorage.getItem(key(code))); } catch { return null; } };
  const setPath = (obj, path, value) => { const parts = path.split('/').filter(Boolean); let o = obj; parts.slice(0, -1).forEach(k => { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }); if (parts.length) { if (value === null) delete o[parts[parts.length - 1]]; else o[parts[parts.length - 1]] = value; } return obj; };

  // ---------- Firebase backend (REST) ----------
  const url = path => `${DB.replace(/\/$/, '')}/rooms/${path}.json`;
  async function fbGet(code) { const r = await fetch(url(code)); if (!r.ok) throw new Error('Could not reach the game server'); return r.json(); }
  async function fbPut(path, value) { const r = await fetch(url(path), { method: 'PUT', body: JSON.stringify(value) }); if (!r.ok) throw new Error('Could not save to the game server'); }

  async function get(code) { return local ? readLocal(code) : fbGet(code); }
  async function put(code, path, value) {
    if (local) { const room = readLocal(code) || {}; setPath(room, path, value); localStorage.setItem(key(code), JSON.stringify(room)); return; }
    return fbPut(code + '/' + path, value);
  }

  // Create a room with a fresh code. Returns the code.
  async function create(init) {
    for (let k = 0; k < 8; k++) {
      const code = newCode();
      if (await get(code)) continue;
      const room = { v: 1, created: Date.now(), ...init };
      if (local) localStorage.setItem(key(code), JSON.stringify(room)); else await fbPut(code, room);
      return code;
    }
    throw new Error('Could not find a free code, try again');
  }

  // Live view of a room: onChange(room) on every change (from either player). Returns { write, close }.
  function open(code, onChange) {
    let room = null; let closed = false; let es = null; let poll = null;
    const emit = () => { if (!closed) onChange(room); };
    if (local) {
      room = readLocal(code); setTimeout(emit, 0);
      const onStorage = e => { if (e.key === key(code)) { room = readLocal(code); emit(); } };
      window.addEventListener('storage', onStorage);
      return {
        async write(path, value) { await put(code, path, value); room = readLocal(code); emit(); },
        close() { closed = true; window.removeEventListener('storage', onStorage); },
      };
    }
    const connect = () => {
      es = new EventSource(url(code));
      const apply = (ev, merge) => { const { path, data } = JSON.parse(ev.data); if (path === '/' && !merge) room = data; else if (merge) Object.entries(data || {}).forEach(([k, v]) => { room = room || {}; setPath(room, path + '/' + k, v); }); else { room = room || {}; setPath(room, path, data); } emit(); };
      es.addEventListener('put', ev => apply(ev, false));
      es.addEventListener('patch', ev => apply(ev, true));
      es.onerror = () => { /* EventSource reconnects by itself */ };
    };
    connect();
    // Belt and braces: a slow poll in case a phone suspended the stream.
    poll = setInterval(async () => { try { const r = await fbGet(code); if (JSON.stringify(r) !== JSON.stringify(room)) { room = r; emit(); } } catch { /* offline for now */ } }, 15000);
    return {
      async write(path, value) { await fbPut(code + '/' + path, value); room = setPath(room || {}, path, value); emit(); },
      close() { closed = true; if (es) es.close(); clearInterval(poll); },
    };
  }

  // ---------- Seed of the week: the world leaderboard ----------
  // /weekly/<2026-W49>/<player id> = { n, s, t, f, pk, tr, at }. The database only lets each id write once, so it is one try per player.
  const wurl = (week, q = '') => `${DB.replace(/\/$/, '')}/weekly/${week}.json${q}`;
  async function weeklyPost(week, pid, entry) {
    if (local) return false;
    const r = await fetch(`${DB.replace(/\/$/, '')}/weekly/${week}/${pid}.json`, { method: 'PUT', body: JSON.stringify({ ...entry, at: { '.sv': 'timestamp' } }) });
    return r.ok;
  }
  async function weeklyTop(week, n = 200) {
    if (local) return [];
    const r = await fetch(wurl(week, `?orderBy=%22s%22&limitToLast=${n}`)); if (!r.ok) throw new Error('Could not load the leaderboard');
    const d = await r.json() || {};
    return Object.entries(d).map(([id, e]) => ({ id, ...e })).sort((a, b) => b.s - a.s || a.at - b.at);
  }
  window.DUGOUT_NET = { local, valid, create, get, open, weeklyPost, weeklyTop, available: !local || /[?&]online\b/.test(location.search) };
})();
