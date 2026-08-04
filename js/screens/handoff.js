(function (PN) {
const formatMoney = PN.formatMoney;
const playHandoffChime = PN.playHandoffChime;
const vibrate = PN.vibrate;

function mount(root, ctx) {
  const { state } = ctx;
  const player = state.players[state.table.currentPlayerIndex];

  const el = document.createElement('div');
  el.className = 'handoff';
  el.style.background = player
    ? `radial-gradient(circle at 50% 20%, color-mix(in srgb, ${player.colorTag} 55%, #0b0f0e), #0b0f0e 75%)`
    : '';

  if (!player) {
    el.innerHTML = `<div class="center-msg"><h2>No active player</h2></div>`;
    root.appendChild(el);
    return () => root.removeChild(el);
  }

  const toCall = Math.max(0, state.table.currentRoundHighestBet - player.currentBet);

  el.innerHTML = `
    <div class="handoff__label">Pass the device to</div>
    <div class="avatar handoff__avatar" style="background:${player.colorTag}">${player.avatarInitials}</div>
    <div class="handoff__name">${escapeHtml(player.name)}</div>
    <div class="handoff__sub">Stack ${formatMoney(player.stack)}${toCall > 0 ? ` &middot; to call ${formatMoney(toCall)}` : ''}</div>
    <button class="handoff__confirm" data-confirm>I'm ready ▸</button>
  `;
  root.appendChild(el);

  playHandoffChime();
  vibrate([40, 60, 90]);

  el.querySelector('[data-confirm]').addEventListener('click', () => {
    ctx.navigate('turn');
  });

  return () => { root.removeChild(el); };
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

PN.screens = PN.screens || {};
PN.screens.handoff = { mount };

})(window.PN = window.PN || {});
