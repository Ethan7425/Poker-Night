(function (PN) {
const renderChipStack = PN.renderChipStack;
const formatMoney = PN.formatMoney;
const getActiveBlinds = PN.getActiveBlinds;
const computeMinRaiseTo = PN.computeMinRaiseTo;
const computePotSizedRaiseTo = PN.computePotSizedRaiseTo;
const playCoinChime = PN.playCoinChime;
const vibrate = PN.vibrate;
const mountBlindTimer = PN.screens.tournament.mountBlindTimer;

function mount(root, ctx) {
  const el = document.createElement('div');
  root.appendChild(el);
  const cleanups = [];

  function currentPlayer(state) {
    return state.players[state.table.currentPlayerIndex];
  }

  function fullRender() {
    const state = ctx.state;
    const player = currentPlayer(state);
    el.innerHTML = '';

    if (!player) {
      el.className = 'turn';
      el.innerHTML = `<div class="center-msg"><h2>No player to act</h2>
        <button class="btn btn--primary" data-to-overview>Go to Overview</button></div>`;
      el.querySelector('[data-to-overview]').addEventListener('click', () => ctx.navigate('overview'));
      return;
    }

    el.className = 'turn';

    const timerHost = document.createElement('div');
    el.appendChild(timerHost);
    const timerCleanup = mountBlindTimer(timerHost, ctx);
    if (timerCleanup) cleanups.push(timerCleanup);

    const cols = document.createElement('div');
    cols.className = 'turn__cols';
    el.appendChild(cols);

    const left = document.createElement('div');
    left.className = 'turn__left';
    const right = document.createElement('div');
    right.className = 'turn__right';
    cols.appendChild(left);
    cols.appendChild(right);

    const toCall = Math.max(0, state.table.currentRoundHighestBet - player.currentBet);
    const pot = state.players.reduce((s, p) => s + p.totalCommittedThisHand, 0);

    left.innerHTML = `
      <div class="turn__player">
        <div class="avatar turn__avatar" style="background:${player.colorTag}">${player.avatarInitials}</div>
        <div>
          <div class="turn__name" style="color:${player.colorTag}">${escapeHtml(player.name)}</div>
          <div class="turn__status">${statusLabel(player, state)}</div>
        </div>
      </div>
      <div class="turn__stats">
        <div class="stat-card"><div class="stat-card__label">Stack</div><div class="stat-card__value" data-stack>${formatMoney(player.stack)}</div></div>
        <div class="stat-card"><div class="stat-card__label">To Call</div><div class="stat-card__value ${toCall > 0 ? 'gold' : ''}">${toCall > 0 ? formatMoney(toCall) : '—'}</div></div>
        <div class="stat-card"><div class="stat-card__label">Pot</div><div class="stat-card__value gold">${formatMoney(pot)}</div></div>
      </div>
      <div class="turn__chips" data-chips></div>
    `;
    left.querySelector('[data-chips]').appendChild(
      renderChipStack(player.stack, state.settings.chipDenominations, {}),
    );

    renderActions(right, state, player, toCall);

    const handle = document.createElement('div');
    handle.className = 'overview-handle';
    handle.textContent = '▲ swipe up / tap for table overview';
    handle.addEventListener('click', () => { ctx.navigate('overview'); ctx.scheduleOverviewAutoRevert(); });
    el.appendChild(handle);

    let touchStartY = null;
    el.addEventListener('touchstart', (e) => { touchStartY = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (touchStartY == null) return;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (dy < -60) { ctx.navigate('overview'); ctx.scheduleOverviewAutoRevert(); }
      touchStartY = null;
    }, { passive: true });
  }

  function statusLabel(player, state) {
    if (player.status === 'folded') return 'Folded — waiting to pass turn';
    if (player.status === 'all-in') return 'All-in';
    return `Hand #${state.table.handNumber}`;
  }

  function renderActions(right, state, player, toCall) {
    right.innerHTML = '';
    const actions = document.createElement('div');
    actions.className = 'turn__actions';
    right.appendChild(actions);

    if (player.status !== 'active') {
      const msg = document.createElement('div');
      msg.className = 'center-msg';
      msg.style.padding = '0.5rem';
      msg.innerHTML = `<div>${player.status === 'folded' ? 'You folded this hand.' : 'You are all-in — no more actions.'}</div>`;
      actions.appendChild(msg);
      actions.appendChild(passTurnButton(state));
      return;
    }

    const row = document.createElement('div');
    row.className = 'action-row';

    const checkOrCallBtn = document.createElement('button');
    checkOrCallBtn.className = `btn action-btn--${toCall > 0 ? 'call' : 'check'}`;
    checkOrCallBtn.textContent = toCall > 0 ? `Call ${formatMoney(toCall)}` : 'Check';
    checkOrCallBtn.addEventListener('click', () => {
      confirmChime();
      ctx.dispatch({ type: toCall > 0 ? 'CALL' : 'CHECK', payload: { playerId: player.id } });
    });

    const foldBtn = document.createElement('button');
    foldBtn.className = 'btn action-btn--fold';
    foldBtn.textContent = 'Fold';
    foldBtn.addEventListener('click', () => {
      confirmChime();
      ctx.dispatch({ type: 'FOLD', payload: { playerId: player.id } });
    });

    const raiseBtn = document.createElement('button');
    raiseBtn.className = 'btn action-btn--raise';
    raiseBtn.textContent = state.table.currentRoundHighestBet > 0 ? 'Raise' : 'Bet';
    raiseBtn.addEventListener('click', () => openRaisePanel(actions, state, player));

    row.appendChild(checkOrCallBtn);
    row.appendChild(foldBtn);
    row.appendChild(raiseBtn);
    actions.appendChild(row);
    actions.appendChild(passTurnButton(state));
  }

  function passTurnButton(state) {
    const btn = document.createElement('button');
    btn.className = 'pass-turn-btn';
    btn.textContent = '✓ Done / Pass Turn';
    btn.addEventListener('click', () => {
      ctx.dispatch({ type: 'PASS_TURN' });
      const s = ctx.store.getState();
      ctx.navigate(s.table.bettingClosed ? 'overview' : 'handoff');
    });
    return btn;
  }

  function confirmChime() {
    playCoinChime();
    vibrate(15);
  }

  function openRaisePanel(actions, state, player) {
    const existing = actions.querySelector('.raise-panel');
    if (existing) { existing.remove(); return; }

    const isBet = state.table.currentRoundHighestBet === 0;
    const blinds = getActiveBlinds(state);
    const maxTo = player.currentBet + player.stack;
    const minTo = Math.min(maxTo, isBet ? Math.max(blinds.big, 1) : computeMinRaiseTo(state));
    const potTo = Math.min(maxTo, Math.max(minTo, Math.round(computePotSizedRaiseTo(state, player.id))));

    let amount = Math.max(minTo, Math.min(potTo, maxTo));

    const panel = document.createElement('div');
    panel.className = 'raise-panel';
    panel.innerHTML = `
      <div class="raise-panel__amount" data-amount></div>
      <input type="range" class="raise-panel__slider" min="${minTo}" max="${maxTo}" step="1" data-slider />
      <div class="raise-panel__shortcuts">
        <button class="btn btn--sm" data-set="${minTo}">Min</button>
        <button class="btn btn--sm" data-set="${potTo}">Pot</button>
        <button class="btn btn--sm" data-set="${maxTo}">All-in</button>
        <button class="btn btn--sm btn--ghost" data-keypad>#</button>
      </div>
      <div class="raise-panel__numpad" data-numpad hidden></div>
      <div class="raise-panel__confirm-row">
        <button class="btn btn--ghost" data-cancel>Cancel</button>
        <button class="btn btn--primary" data-confirm>${isBet ? 'Confirm Bet' : 'Confirm Raise'}</button>
      </div>
    `;
    actions.appendChild(panel);

    const amountEl = panel.querySelector('[data-amount]');
    const slider = panel.querySelector('[data-slider]');
    slider.value = String(amount);

    function setAmount(v) {
      amount = Math.max(minTo, Math.min(maxTo, Math.round(v)));
      amountEl.textContent = formatMoney(amount);
      slider.value = String(amount);
    }
    setAmount(amount);

    slider.addEventListener('input', (e) => setAmount(Number(e.target.value)));
    panel.querySelectorAll('[data-set]').forEach((b) => {
      b.addEventListener('click', () => setAmount(Number(b.dataset.set)));
    });

    const numpad = panel.querySelector('[data-numpad]');
    panel.querySelector('[data-keypad]').addEventListener('click', () => {
      numpad.hidden = !numpad.hidden;
      if (!numpad.hidden && !numpad.dataset.built) {
        numpad.dataset.built = '1';
        let entry = '';
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].forEach((k) => {
          const kb = document.createElement('button');
          kb.className = 'btn btn--sm';
          kb.textContent = k;
          kb.addEventListener('click', () => {
            if (k === 'C') entry = '';
            else if (k === '⌫') entry = entry.slice(0, -1);
            else entry += k;
            if (entry) setAmount(Number(entry));
          });
          numpad.appendChild(kb);
        });
      }
    });

    panel.querySelector('[data-cancel]').addEventListener('click', () => panel.remove());
    panel.querySelector('[data-confirm]').addEventListener('click', () => {
      confirmChime();
      ctx.dispatch({ type: isBet ? 'BET' : 'RAISE', payload: { playerId: player.id, amount } });
    });
  }

  function escapeHtml(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  fullRender();

  return () => {
    cleanups.forEach((fn) => fn());
    if (el.parentNode) root.removeChild(el);
  };
}

PN.screens = PN.screens || {};
PN.screens.turn = { mount };

})(window.PN = window.PN || {});
