(function (PN) {
const { formatMoney, escapeHtml, icon, avatarHtml, playHandoffChime, vibrate } = PN;

const AUTO_CONTINUE_MS = 2000;

const LINES = [
  'Act natural.',
  'Your left eye is twitching.',
  'Grandma would call.',
  'It’s only chips. Breathe.',
  'They can smell fear.',
  'Confidence is free. Raises aren’t.',
  'Do the face. The poker one.',
  'Nobody saw your cards. Probably.',
  'Two seven is a lifestyle.',
];

const DEAL_TEXT = { flop: 'Deal the flop: 3 cards', turn: 'Deal the turn: 1 card', river: 'Deal the river: 1 card' };

function mount(root, ctx) {
  const { state } = ctx;
  const player = state.players[state.table.currentPlayerIndex];

  const el = document.createElement('div');
  el.className = 'handoff';
  root.appendChild(el);

  if (!player) {
    el.innerHTML = '<div class="center-msg"><h2>No active player</h2></div>';
    return () => root.removeChild(el);
  }

  el.style.setProperty('--player', player.colorTag);
  const toCall = Math.max(0, state.table.currentRoundHighestBet - player.currentBet);
  const streetJustStarted = state.players.every((p) => !p.hasActed);
  const deal = streetJustStarted ? DEAL_TEXT[state.table.street] : null;

  el.innerHTML = `
    <div class="topbar">
      <span class="icon-btn-gap"></span>
      <div class="topbar__title">Hand ${state.table.handNumber} · ${PN.STREET_LABELS[state.table.street] || ''}</div>
      <button class="icon-btn" data-status aria-label="Who did what">${icon('list')}</button>
    </div>
    <div class="handoff__main">
      ${deal ? `<div class="handoff__deal">${deal}</div>` : ''}
      <div class="handoff__bubble">${LINES[state.actionHistory.length % LINES.length]}</div>
      ${avatarHtml(player, { live: true, className: 'handoff__avatar' })}
      <div class="handoff__label">Pass the phone to</div>
      <h1 class="handoff__name">${escapeHtml(player.name)}</h1>
      <div class="handoff__sub">${formatMoney(player.stack)} in chips${toCall > 0 ? ` · ${formatMoney(toCall)} to call` : ''}</div>
    </div>
    <button class="btn btn--light btn--lg handoff__confirm" data-confirm>It’s me, let’s go</button>
  `;

  playHandoffChime();
  vibrate([40, 60, 90]);

  // Moves on by itself; tapping anywhere skips the wait. Reading the status
  // sheet pauses it.
  let timer = null;
  const next = () => ctx.navigate('turn');
  function startCountdown() {
    el.style.setProperty('--countdown', `${AUTO_CONTINUE_MS}ms`);
    el.classList.add('is-counting');
    timer = setTimeout(next, AUTO_CONTINUE_MS);
  }
  function stopCountdown() {
    el.classList.remove('is-counting');
    clearTimeout(timer);
  }

  el.addEventListener('click', next);
  el.querySelector('[data-status]').addEventListener('click', (e) => {
    e.stopPropagation();
    stopCountdown();
    PN.openStatusSheet(state, { onClose: () => { if (el.isConnected) startCountdown(); } });
  });
  startCountdown();

  return () => { stopCountdown(); root.removeChild(el); };
}

PN.screens = PN.screens || {};
PN.screens.handoff = { mount };

})(window.PN = window.PN || {});
