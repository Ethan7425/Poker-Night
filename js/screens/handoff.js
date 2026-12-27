(function (PN) {
const { t, formatMoney, escapeHtml, icon, avatarHtml, playHandoffChime, vibrate } = PN;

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

function mount(root, ctx) {
  const { state } = ctx;
  const player = state.players[state.table.currentPlayerIndex];

  const el = document.createElement('div');
  el.className = 'handoff';
  root.appendChild(el);

  if (!player) {
    el.innerHTML = `<div class="center-msg"><h2>${t('No active player')}</h2></div>`;
    return () => root.removeChild(el);
  }

  el.style.setProperty('--player', player.colorTag);
  const toCall = Math.max(0, state.table.currentRoundHighestBet - player.currentBet);

  el.innerHTML = `
    <div class="topbar">
      <span class="icon-btn-gap"></span>
      <div class="topbar__title">${t('Hand {n}', { n: state.table.handNumber })} · ${t(PN.STREET_LABELS[state.table.street] || '')}</div>
      <button class="icon-btn" data-status aria-label="${t('Who did what')}">${icon('list')}</button>
    </div>
    <div class="handoff__main">
      <div class="handoff__bubble">${t(LINES[state.actionHistory.length % LINES.length])}</div>
      ${avatarHtml(player, { live: true, className: 'handoff__avatar' })}
      <div class="handoff__label">${t('Pass the phone to')}</div>
      <h1 class="handoff__name">${escapeHtml(player.name)}</h1>
      <div class="handoff__sub">${t('{n} in chips', { n: formatMoney(player.stack) })}${toCall > 0 ? ` · ${t('{n} to call', { n: formatMoney(toCall) })}` : ''}</div>
    </div>
    <button class="btn btn--light btn--lg handoff__confirm" data-confirm>${t('It’s me, let’s go')}</button>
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
