(function (PN) {
const { createStore, reducer, createInitialState, persistence, screens, net, t } = PN;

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
  const wasHome = route.screen === 'home';
  const isNew = target !== route.screen || !mounted;
  route = { screen: target, params };
  render();
  if (target === 'home') PN.closeCards((c) => !c.code);
  else if (wasHome) trackOpenGame();
  if (isNew) root.firstElementChild?.animate(
    // The live table changes while it appears: see the note on fading there.
    target === 'live' ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(14px) scale(0.985)' }, { opacity: 1, transform: 'none' }],
    { duration: PN.calm() ? 1 : 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
  );
}

function render() {
  if (mounted) {
    try { mounted.unmount(); } catch (e) { console.error(e); }
    mounted = null;
  }
  root.innerHTML = '';
  requestAnimationFrame(PN.placeToast);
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
    redraw: render,
  });
  mounted = typeof result === 'function' ? { unmount: result } : result;
}

let lastLocal = localStore.getState();
localStore.subscribe((state) => {
  persistence.save(state);
  PN.announce(lastLocal, state);
  lastLocal = state;
  if (net.getRoom()) return;
  render();
  // This phone keeps one such game: a new one replaces the last.
  PN.closeCards((c) => !c.code && c.session !== state.meta.sessionId);
  PN.trackGame(state);
});

// ---- online tables ----

let seen = { state: null, host: null, myTurn: false };

// Changes whenever the table itself does, unlike the one-second host clock.
const drawnFor = () => `${net.getRoom()?.game?.rev}/${net.getRoom()?.meta?.host}/${Object.keys(net.getRoom()?.online || {})}`;

// Who should lay out the cards: the dealer, or the host if that player has
// no phone here.
const iDeal = (dealer) => dealer.id === net.me || (net.isHost() && !net.isOnline(dealer.id));

// Tells players what changed, and brings them back to the table to play.
function followTable(room, state) {
  const { street, bettingClosed, currentPlayerIndex } = state?.table || {};
  const myTurn = Boolean(street) && !bettingClosed && state.players[currentPlayerIndex]?.id === net.me && PN.dealer.boardReady(state);
  const host = room.meta?.host || null;
  if (state !== seen.state) PN.announce(seen.state, state, net.me);
  if (seen.host && host && host !== seen.host && state) {
    const name = state.players.find((p) => p.id === host)?.name || '';
    PN.toast(host === net.me ? t('You run the table now') : t('{name} runs the table now', { name }));
  }
  const mustPlay = myTurn && !seen.myTurn;
  seen = { state, host, myTurn, drawn: drawnFor() };
  if (mustPlay) {
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    if (route.screen !== 'live' && route.screen !== 'connecting') {
      navigate('live');
      PN.toast(t('Your turn!'), { tone: 'raise' });
    }
  }
  PN.updateDealCall(state, iDeal);
}

net.subscribe(() => {
  const room = net.getRoom();
  const state = net.getState();
  if (!room) return;
  if (room.gone) { PN.closeCards((c) => c.code === room.code); leaveTable(t('This table was closed.')); return; }

  let allowed = ['lobby'];
  if (state?.meta.phase === 'summary') {
    // The end of the game takes everyone to the results; from there you may
    // look back.
    allowed = seen.state?.meta.phase === 'summary' ? ['summary', 'history'] : ['summary'];
  } else if (state) allowed = ['live', 'overview', 'history'];
  else if (!room.meta || !room.seatsLoaded || !room.gameLoaded) return; // still loading
  else if (!room.seats[net.me]) { leaveTable(t('The host removed you from the table.')); return; }

  if (state?.players.find((p) => p.id === net.me)?.kicked) { leaveTable(t('The host removed you from the game.')); return; }

  if (!allowed.includes(route.screen)) navigate(allowed[0]);
  else if (mounted?.update) mounted.update();
  else if (route.screen === 'overview' && drawnFor() !== seen.drawn) render();
  followTable(room, state);
  if (net.isHost()) PN.trackGame(state);
  else if (state && room.meta) PN.dropCard(state.meta.sessionId);
  PN.updatePlayers();
  PN.updateChat();
  PN.placeToast();
});
net.onChat(PN.updateChat);
net.onDeclined(() => PN.toast(t('The others said no for now'), { tone: 'fold' }));

function connecting(text) {
  route = { screen: 'connecting', params: { text } };
  render();
}

async function joinTable(rawCode) {
  const code = String(rawCode).trim().toUpperCase();
  const profile = persistence.loadProfile();
  if (!profile) { navigate('profile', { joinCode: code }); return; }
  connecting(t('Joining {code}', { code }));
  try {
    await net.join(code, profile);
    if (route.screen === 'home') net.leave(); // cancelled meanwhile
  } catch (e) {
    navigate('home', { error: e.message, code });
  }
}

async function openTable(config) {
  connecting(t('Opening the table'));
  try {
    await net.createRoom(config, persistence.loadProfile());
    if (route.screen === 'home') net.leave(); // cancelled meanwhile
  } catch (e) {
    navigate('home', { error: e.message });
  }
}

function quitTable() {
  const code = net.getRoom()?.code;
  net.leave();
  if (code) PN.closeCards((c) => c.code === code);
}

function leaveTable(error) {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  quitTable();
  seen = { state: null, host: null, myTurn: false };
  PN.hideDealCall();
  navigate('home', { error });
}

screens.connecting = {
  mount(host, ctx) {
    host.innerHTML = `<div class="center-msg"><h2>${PN.escapeHtml(ctx.params.text)}</h2><button class="btn btn--ghost">${t('Cancel')}</button></div>`;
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
  if (net.getRoom()) quitTable();
  joinTable(code);
});

window.addEventListener('beforeunload', () => {
  const s = localStore.getState();
  if (s.meta.phase === 'playing') persistence.saveImmediate(s);
});

// Stats: is the game on this phone being played right now?
function trackOpenGame() {
  if (net.getRoom()) { if (net.isHost()) PN.trackGame(net.getState()); }
  else if (!['home', 'setup', 'profile', 'connecting'].includes(route.screen)) PN.trackGame(localStore.getState());
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) trackOpenGame();
  else if (window.matchMedia('(pointer: coarse)').matches) PN.pauseCards();
});
window.addEventListener('pagehide', PN.pauseCards);
window.addEventListener('pageshow', (e) => { if (e.persisted) trackOpenGame(); });

document.addEventListener('pointerdown', PN.unlockAudio, { once: true });

const linkCode = codeFromLink();
const room = net.isAvailable() && (linkCode || net.savedRoom());
if (room) joinTable(room);
else navigate(localStore.getState().meta.phase === 'playing' ? 'turn' : 'home');
PN.closeCards((c) => !c.code && c.session !== localStore.getState().meta.sessionId);
if (!room) trackOpenGame();
PN.checkCards();

// Offline app shell. Not available under file:// or plain http.
if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

})(window.PN = window.PN || {});
