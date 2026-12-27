(function (PN) {
const getActiveBlinds = PN.getActiveBlinds;
const getLevelElapsedMs = PN.getLevelElapsedMs;
const playBlindLevelUp = PN.playBlindLevelUp;
const vibrate = PN.vibrate;

function formatClock(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Mounts a blind-timer bar into `container` for tournament mode. Returns an
// unmount function (or null if not in tournament mode / not applicable).
function mountBlindTimer(container, ctx) {
  const state = ctx.state;
  if (state.meta.mode !== 'tournament') return null;

  const el = document.createElement('div');
  el.className = 'blind-timer';
  container.appendChild(el);

  let advancedFrom = -1; // level this phone already moved on from

  function tick() {
    const s = ctx.store.getState();
    if (s.meta.mode !== 'tournament') return;
    const t = s.settings.tournament;
    const level = t.blindSchedule[t.currentLevelIndex];
    const durationMs = t.levelDurationMinutes * 60000;
    const elapsed = getLevelElapsedMs(s);
    const remaining = durationMs - elapsed;

    el.innerHTML = `
      <div>
        <div class="blind-timer__level">${PN.t('Level {n}', { n: t.currentLevelIndex + 1 })}</div>
        <div class="blind-timer__blinds">${level.small}/${level.big}${level.ante ? ` (${PN.t('ante {n}', { n: level.ante })})` : ''}</div>
      </div>
      <div class="blind-timer__clock${remaining <= 30000 ? ' low' : ''}">${formatClock(remaining)}</div>
    `;

    if (remaining <= 0 && advancedFrom !== t.currentLevelIndex && t.levelTimer.running) {
      advancedFrom = t.currentLevelIndex;
      playBlindLevelUp();
      vibrate([60, 40, 60, 40, 120]);
      ctx.dispatch({ type: 'ADVANCE_BLIND_LEVEL' });
    }
  }

  tick();
  const interval = setInterval(tick, 1000);
  return () => { clearInterval(interval); if (el.parentNode) el.parentNode.removeChild(el); };
}

function getBlindsSummary(state) {
  return getActiveBlinds(state);
}

PN.screens = PN.screens || {};
PN.screens.tournament = { mountBlindTimer, getBlindsSummary };

})(window.PN = window.PN || {});
