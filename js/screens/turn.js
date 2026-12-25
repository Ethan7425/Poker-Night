(function (PN) {
const renderChipStack = PN.renderChipStack;
const createChipEl = PN.createChipEl;
const breakdownStack = PN.breakdownStack;
const formatMoney = PN.formatMoney;
const roundToChipUnit = PN.roundToChipUnit;
const getActiveBlinds = PN.getActiveBlinds;
const computeMinRaiseTo = PN.computeMinRaiseTo;
const computePotSizedRaiseTo = PN.computePotSizedRaiseTo;
const playCheckChime = PN.playCheckChime;
const playRaiseChime = PN.playRaiseChime;
const playFoldChime = PN.playFoldChime;
const playChipTick = PN.playChipTick;
const vibrate = PN.vibrate;
const { escapeHtml, icon, avatarHtml, moodFor, actionLabel } = PN;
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

    const { street, bettingClosed } = state.table;
    el.className = 'turn';

    if (!player || !street || bettingClosed) {
      el.innerHTML = `<div class="center-msg"><h2>${street ? 'Betting is done' : 'Between hands'}</h2>
        <button class="btn btn--primary btn--lg" data-to-overview>Go to the table</button></div>`;
      el.querySelector('[data-to-overview]').addEventListener('click', () => ctx.navigate('overview'));
      return;
    }

    const topbar = document.createElement('div');
    topbar.className = 'topbar';
    topbar.innerHTML = `
      <button class="icon-btn" data-overview-btn aria-label="Table overview">${icon('table')}</button>
      <div class="topbar__title">Hand ${state.table.handNumber} · ${PN.STREET_LABELS[street]}</div>
      <button class="icon-btn" data-undo-btn aria-label="Undo last action" ${ctx.store.canUndo() ? '' : 'disabled'}>${icon('undo')}</button>
    `;
    topbar.querySelector('[data-overview-btn]').addEventListener('click', () => {
      ctx.navigate('overview');
      ctx.scheduleOverviewAutoRevert();
    });
    topbar.querySelector('[data-undo-btn]').addEventListener('click', () => ctx.dispatch({ type: 'UNDO' }));
    el.appendChild(topbar);

    const timerHost = document.createElement('div');
    el.appendChild(timerHost);
    const timerCleanup = mountBlindTimer(timerHost, ctx);
    if (timerCleanup) cleanups.push(timerCleanup);

    el.appendChild(PN.createStatusRail(state));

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
      <div class="turn__stage" style="--player:${player.colorTag}">
        <div class="turn__pot"><span>Pot</span><b>${formatMoney(pot)}</b></div>
        <div class="turn__player">
          ${avatarHtml(player, { live: true, mood: moodFor(player), className: 'turn__avatar' })}
          <div>
            <h1 class="turn__name">${escapeHtml(player.name)}</h1>
            <div class="turn__status">${statusLabel(player, toCall)}</div>
          </div>
        </div>
        <div class="turn__chips" data-chips></div>
        <dl class="turn__stats">
          <div><dt>Your stack</dt><dd>${formatMoney(player.stack)}</dd></div>
          <div><dt>In the pot</dt><dd>${formatMoney(player.totalCommittedThisHand)}</dd></div>
          <div class="${toCall > 0 ? 'is-hot' : ''}"><dt>To call</dt><dd>${formatMoney(toCall)}</dd></div>
        </dl>
      </div>
    `;
    left.querySelector('[data-chips]').appendChild(
      renderChipStack(player.stack, state.settings.chipDenominations, {}),
    );

    renderActions(right, state, player, toCall);

    let touchStartY = null;
    el.addEventListener('touchstart', (e) => { touchStartY = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (touchStartY == null) return;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (dy < -60) { ctx.navigate('overview'); ctx.scheduleOverviewAutoRevert(); }
      touchStartY = null;
    }, { passive: true });
  }

  function statusLabel(player, toCall) {
    if (player.hasActed && player.lastAction) return actionLabel(player.lastAction.type, player.lastAction.amount);
    if (player.status === 'all-in') return 'All-in';
    return toCall > 0 ? `Your turn · ${formatMoney(toCall)} to call` : 'Your turn · free to check';
  }

  function renderActions(right, state, player, toCall) {
    right.innerHTML = '';
    const actions = document.createElement('div');
    actions.className = 'turn__actions';
    right.appendChild(actions);

    // Only reachable in games saved before actions passed the turn themselves.
    if (player.status !== 'active' || player.hasActed) {
      actions.appendChild(passTurnButton());
      return;
    }

    const row = document.createElement('div');
    row.className = 'action-row';

    const checkOrCallBtn = document.createElement('button');
    checkOrCallBtn.className = `btn action-btn--${toCall > 0 ? 'call' : 'check'}`;
    checkOrCallBtn.textContent = toCall > 0 ? `Call ${formatMoney(toCall)}` : 'Check';
    checkOrCallBtn.addEventListener('click', () => {
      playCheckChime();
      vibrate(15);
      takeTurn({ type: toCall > 0 ? 'CALL' : 'CHECK', payload: { playerId: player.id } });
    });

    const foldBtn = document.createElement('button');
    foldBtn.className = 'btn action-btn--fold';
    foldBtn.textContent = 'Fold';
    foldBtn.addEventListener('click', () => {
      playFoldChime();
      vibrate(15);
      takeTurn({ type: 'FOLD', payload: { playerId: player.id } });
    });

    const raiseBtn = document.createElement('button');
    raiseBtn.className = 'btn action-btn--raise';
    raiseBtn.textContent = state.table.currentRoundHighestBet > 0 ? 'Raise' : 'Bet';
    raiseBtn.addEventListener('click', () => openRaisePanel(actions, state, player));

    row.appendChild(foldBtn);
    row.appendChild(checkOrCallBtn);
    row.appendChild(raiseBtn);
    actions.appendChild(row);
  }

  // Every action hands off to the next player right away.
  function takeTurn(action) {
    ctx.dispatch({ type: 'TAKE_TURN', payload: action });
    goToNextPlayer();
  }

  function goToNextPlayer() {
    const s = ctx.store.getState();
    ctx.navigate(s.table.bettingClosed ? 'overview' : 'handoff');
  }

  function passTurnButton() {
    const btn = document.createElement('button');
    btn.className = 'btn btn--primary btn--lg btn--block';
    btn.textContent = 'Done, pass the phone';
    btn.addEventListener('click', () => {
      ctx.dispatch({ type: 'PASS_TURN' });
      goToNextPlayer();
    });
    return btn;
  }

  function openRaisePanel(actions, state, player) {
    const isBet = state.table.currentRoundHighestBet === 0;
    const blinds = getActiveBlinds(state);
    const denominations = [...state.settings.chipDenominations].sort((a, b) => a.value - b.value);
    const alreadyIn = player.currentBet;
    const maxTo = player.currentBet + player.stack;
    // Legal min-raise per hold'em rules (big blind for a first bet, previous
    // bet/raise size otherwise), rounded up to an amount actually payable
    // with the chips on the table — never below the true minimum.
    const rawMinTo = isBet ? Math.max(blinds.big, 1) : computeMinRaiseTo(state);
    const minTo = Math.min(maxTo, roundToChipUnit(rawMinTo, denominations, 'up'));
    const rawPotTo = computePotSizedRaiseTo(state, player.id);
    const potTo = Math.min(maxTo, Math.max(minTo, roundToChipUnit(rawPotTo, denominations, 'nearest')));
    const maxAdd = maxTo - alreadyIn;

    let addedAmount = 0;
    let pileChips = []; // literal denominations added, in click order — what's shown in the pile
    const undoStack = []; // snapshots of {addedAmount, pileChips} taken before each change

    const panel = document.createElement('div');
    panel.className = 'raise-panel';
    panel.innerHTML = `
      <div class="raise-panel__amount-row">
        <div class="raise-panel__amount-label">${isBet ? 'Betting' : 'Raising to'}</div>
        <div class="raise-panel__amount" data-amount></div>
        <div class="raise-panel__split">${formatMoney(alreadyIn)} already in + <b data-adding>0</b></div>
      </div>
      <div class="raise-panel__pile" data-pile></div>
      <div class="raise-panel__hint" data-hint></div>
      <div class="raise-panel__shortcuts">
        <button class="btn btn--sm" data-set="${minTo}">Min</button>
        <button class="btn btn--sm" data-set="${potTo}">Pot</button>
        <button class="btn btn--sm" data-set="${maxTo}">All-in</button>
      </div>
      <div class="raise-panel__chip-picker" data-picker></div>
      <div class="raise-panel__tools">
        <button class="btn btn--sm btn--ghost" data-undo-chip disabled>Remove last</button>
        <button class="btn btn--sm btn--ghost" data-clear disabled>Reset</button>
      </div>
      <div class="raise-panel__confirm-row">
        <button class="btn btn--ghost" data-cancel>Cancel</button>
        <button class="btn btn--primary" data-confirm disabled>${isBet ? 'Confirm bet' : 'Confirm raise'}</button>
      </div>
    `;
    actions.appendChild(panel);
    el.classList.add('is-raising');

    const amountEl = panel.querySelector('[data-amount]');
    const addingEl = panel.querySelector('[data-adding]');
    const pileEl = panel.querySelector('[data-pile]');
    const hintEl = panel.querySelector('[data-hint]');
    const undoChipBtn = panel.querySelector('[data-undo-chip]');
    const clearBtn = panel.querySelector('[data-clear]');
    const confirmBtn = panel.querySelector('[data-confirm]');

    function total() {
      return alreadyIn + addedAmount;
    }

    const MAX_PILE_CHIPS_SHOWN = 40;

    function refresh() {
      addingEl.textContent = formatMoney(addedAmount);
      amountEl.textContent = formatMoney(total());

      pileEl.innerHTML = '';
      pileChips.slice(0, MAX_PILE_CHIPS_SHOWN).forEach((d) => {
        pileEl.appendChild(createChipEl(d, 30));
      });
      if (pileChips.length > MAX_PILE_CHIPS_SHOWN) {
        const more = document.createElement('div');
        more.className = 'raise-panel__pile-more';
        more.textContent = `+${pileChips.length - MAX_PILE_CHIPS_SHOWN} more`;
        pileEl.appendChild(more);
      }

      const legal = total() >= minTo;
      confirmBtn.disabled = !legal;
      undoChipBtn.disabled = undoStack.length === 0;
      clearBtn.disabled = addedAmount === 0;
      hintEl.textContent = legal ? '' : `Minimum ${isBet ? 'bet' : 'raise'} is ${formatMoney(minTo)}`;
    }

    function snapshot() {
      undoStack.push({ addedAmount, pileChips: pileChips.slice() });
    }

    // Tapping a chip adds it (clamped so you can never push in more than
    // you actually have) — chips are meant to be clicked repeatedly, just
    // like physically grabbing more off your stack. The pile always shows
    // literally what was clicked, not a re-optimized breakdown.
    denominations.forEach((d) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-picker-btn';
      btn.setAttribute('aria-label', `Add ${d.value}`);
      btn.appendChild(createChipEl(d, 46));
      btn.addEventListener('click', () => {
        const room = maxAdd - addedAmount;
        if (room <= 0) return;
        snapshot();
        addedAmount += Math.min(d.value, room);
        pileChips.push(d);
        playChipTick();
        vibrate(10);
        refresh();
      });
      panel.querySelector('[data-picker]').appendChild(btn);
    });

    panel.querySelectorAll('[data-set]').forEach((b) => {
      b.addEventListener('click', () => {
        const target = Math.max(alreadyIn, Math.min(maxTo, Number(b.dataset.set)));
        const newAdded = target - alreadyIn;
        if (newAdded === addedAmount) return;
        snapshot();
        addedAmount = newAdded;
        pileChips = breakdownStack(newAdded, denominations)
          .flatMap((d) => Array(d.count).fill(d));
        playChipTick();
        vibrate(10);
        refresh();
      });
    });

    undoChipBtn.addEventListener('click', () => {
      if (!undoStack.length) return;
      const prev = undoStack.pop();
      addedAmount = prev.addedAmount;
      pileChips = prev.pileChips;
      vibrate(10);
      refresh();
    });

    clearBtn.addEventListener('click', () => {
      if (addedAmount === 0) return;
      snapshot();
      addedAmount = 0;
      pileChips = [];
      refresh();
    });

    panel.querySelector('[data-cancel]').addEventListener('click', () => { panel.remove(); el.classList.remove('is-raising'); });
    panel.querySelector('[data-confirm]').addEventListener('click', () => {
      if (confirmBtn.disabled) return;
      playRaiseChime();
      vibrate(20);
      takeTurn({ type: isBet ? 'BET' : 'RAISE', payload: { playerId: player.id, amount: total() } });
    });

    refresh();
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
