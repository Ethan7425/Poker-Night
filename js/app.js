(function (PN) {
const createStore = PN.createStore;
const reducer = PN.reducer;
const createInitialState = PN.createInitialState;
const persistence = PN.persistence;
const screens = PN.screens;
const unlockAudio = PN.unlockAudio;

const root = document.getElementById('app');

const loaded = persistence.load();
const store = createStore(reducer, loaded || createInitialState());

function initialScreenFor(state) {
  if (!state || state.meta.phase === 'setup') return 'setup';
  if (state.meta.phase === 'summary') return 'summary';
  return 'turn';
}

let route = { screen: initialScreenFor(store.getState()), params: {} };
let currentUnmount = null;
let overviewIdleTimer = null;

function clearOverviewIdleTimer() {
  if (overviewIdleTimer) {
    clearTimeout(overviewIdleTimer);
    overviewIdleTimer = null;
  }
}

function scheduleOverviewAutoRevert() {
  clearOverviewIdleTimer();
  overviewIdleTimer = setTimeout(() => {
    const { street, bettingClosed } = store.getState().table;
    if (route.screen === 'overview' && street && !bettingClosed && !document.querySelector('dialog[open]')) navigate('turn');
  }, 6000);
}

function navigate(screen, params = {}) {
  clearOverviewIdleTimer();
  route = { screen, params };
  render();
}

function render() {
  if (currentUnmount) {
    try { currentUnmount(); } catch (e) { console.error(e); }
    currentUnmount = null;
  }
  root.innerHTML = '';
  const mod = screens[route.screen];
  if (!mod) return;
  const ctx = {
    state: store.getState(),
    dispatch: store.dispatch,
    store,
    navigate,
    params: route.params,
    scheduleOverviewAutoRevert,
    clearOverviewIdleTimer,
    persistence,
  };
  currentUnmount = mod.mount(root, ctx) || null;
}

store.subscribe((state) => {
  persistence.save(state);
  render();
});

window.addEventListener('beforeunload', () => {
  persistence.saveImmediate(store.getState());
});

document.addEventListener('pointerdown', unlockAudio, { once: true });

render();

// Offline app-shell caching. Registration is a no-op (rejects silently)
// under file:// or plain http hosting that doesn't support service workers
// — the app already works fine without it in that case.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

})(window.PN = window.PN || {});
