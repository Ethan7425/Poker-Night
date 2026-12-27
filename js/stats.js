// Tells the maker of the app that a game started. Off unless PN.LAUNCH_HOOK
// is filled in (config.js). Sends counts only: no names, no table code.
(function (PN) {

function reportLaunch(state) {
  const { hostname } = window.location;
  if (!PN.LAUNCH_HOOK || !hostname || hostname === 'localhost') return;
  const online = Boolean(PN.net.getRoom());
  const kind = [
    `${state.players.length} players`,
    state.meta.mode === 'tournament' ? 'tournament' : 'cash game',
    online ? 'own phones' : 'one phone',
    state.settings.appCards ? 'cards in the app' : 'real cards',
    PN.getLang().toUpperCase(),
  ].join(', ');
  fetch(PN.LAUNCH_HOOK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: `♠️ New game: ${kind}`, allowed_mentions: { parse: [] } }),
    keepalive: true,
  }).catch(() => {}); // stats must never get in the way of a game
}

PN.reportLaunch = reportLaunch;

})(window.PN = window.PN || {});
