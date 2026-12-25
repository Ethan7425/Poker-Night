(function (PN) {
const { createStore, reducer, createInitialState, persistence, screens, net } = PN;

const root = document.getElementById('app');

// The one-phone game lives in `localStore`, on this device. While sitting at
// an online table, screens get `onlineStore` instead and the local game is
// left alone.
const localStore = createStore(reducer, persistence.load() || createInitialState());
const onlineStore = {
  getState: net.getState,
  dispatch: (action) => net.send(action).catch((e) => { console.error(e); return false; }),
  canUndo: net.canUndo,
};

let route = { screen: 'home', params: {} };
let mounted = null; // { unmount, update }
let overviewIdleTimer = null;

function clearOverviewIdleTimer() {
  clearTimeout(overviewIdleTimer);
  overviewIdleTimer = null;
}

// Passing one phone around, nobody should be stuck on the overview.
function scheduleOverviewAutoRevert() {
  clearOverviewIdleTimer();
  if (net.getRoom()) return;
  overviewIdleTimer = setTimeout(() => {
    const { street, bettingClosed } = localStore.getState().table;
    if (route.screen === 'overview' && street && !bettingClosed && !document.querySelector('dialog[open]')) navigate('turn');
  }, 6000);
}

function navigate(screen, params = {}) {
  clearOverviewIdleTimer();
  // Online nobody passes a phone: both turn screens are your seat.
  const target = net.getRoom() && ['turn', 'handoff'].includes(screen) ? 'live' : screen;
  route = { screen: target, params };
  render();
}

function render() {
  if (mounted) {
    try { mounted.unmount(); } catch (e) { console.error(e); }
    mounted = null;
  }
  root.innerHTML = '';
  const online = Boolean(net.getRoom());
  const store = online ? onlineStore : localStore;
  const result = screens[route.screen].mount(root, {
    state: store.getState(),
    dispatch: store.dispatch,
    store,
    online,
    isHost: !online || net.isHost(),
    navigate,
    params: route.params,
    scheduleOverviewAutoRevert,
    clearOverviewIdleTimer,
    persistence,
    joinTable,
    openTable,
    leaveTable,
  });
  mounted = typeof result === 'function' ? { unmount: result } : result;
}

localStore.subscribe((state) => {
  persistence.save(state);
  if (!net.getRoom()) render();
});

// ---- online tables ----

net.subscribe(() => {
  const room = net.getRoom();
  const state = net.getState();
  if (!room) return;
  if (room.gone) { leaveTable('This table was closed.'); return; }

  let allowed = ['lobby'];
  if (state) allowed = state.meta.phase === 'summary' ? ['summary'] : ['live', 'overview', 'history'];
  else if (!room.meta || !room.seatsLoaded || !room.gameLoaded) return; // still loading
  else if (!room.seats[net.me]) { leaveTable('The host removed you from the table.'); return; }

  if (!allowed.includes(route.screen)) navigate(allowed[0]);
  else if (mounted?.update) mounted.update();
  else if (route.screen === 'overview') render();
});

function connecting(text) {
  route = { screen: 'connecting', params: { text } };
  render();
}

async function joinTable(rawCode) {
  const code = String(rawCode).trim().toUpperCase();
  const profile = persistence.loadProfile();
  if (!profile) { navigate('profile', { joinCode: code }); return; }
  connecting(`Joining ${code}`);
  try {
    await net.join(code, profile);
    if (route.screen === 'home') net.leave(); // cancelled meanwhile
  } catch (e) {
    navigate('home', { error: e.message, code });
  }
}

async function openTable(config) {
  connecting('Opening the table');
  try {
    await net.createRoom(config, persistence.loadProfile());
    if (route.screen === 'home') net.leave(); // cancelled meanwhile
  } catch (e) {
    navigate('home', { error: e.message });
  }
}

function leaveTable(error) {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  net.leave();
  navigate('home', { error });
}

screens.connecting = {
  mount(host, ctx) {
    host.innerHTML = `<div class="center-msg"><h2>${PN.escapeHtml(ctx.params.text)}</h2><button class="btn btn--ghost">Cancel</button></div>`;
    host.querySelector('button').addEventListener('click', () => leaveTable());
    return () => { host.innerHTML = ''; };
  },
};

function codeFromLink() {
  const code = window.location.hash.match(/^#join=([A-Za-z]{4})$/)?.[1];
  if (code) window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return code;
}

window.addEventListener('hashchange', () => {
  const code = codeFromLink();
  if (!code) return;
  if (net.getRoom()) net.leave();
  joinTable(code);
});

window.addEventListener('beforeunload', () => {
  const s = localStore.getState();
  if (s.meta.phase === 'playing') persistence.saveImmediate(s);
});

document.addEventListener('pointerdown', PN.unlockAudio, { once: true });

const linkCode = codeFromLink();
const room = net.isAvailable() && (linkCode || net.savedRoom());
if (room) joinTable(room);
else navigate(localStore.getState().meta.phase === 'playing' ? 'turn' : 'home');

// Offline app shell. Not available under file:// or plain http.
if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

})(window.PN = window.PN || {});
